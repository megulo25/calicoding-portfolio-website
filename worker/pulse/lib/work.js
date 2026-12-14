// Agent-facing operations. Every change an agent makes goes through one of
// these functions (via bin/pulse.js), and each one appends a line to the
// activity log so the board can show who did what, and when.
//
// A "work item" is one thread of work an agent is doing on a project
// ("Build the reservation widget"). A project can have several active work
// items at once: that is how parallel work shows up on the board.

import { STAGES, STAGE_LABELS, PROJECT_TYPES, REQUEST_KINDS, REQUEST_STATUSES, CHANGELOG_TYPES, CHANNELS, FEATURE_CATEGORIES } from './constants.js';
import { setStage, addBlocker, resolveBlocker, markFollowedUp, findBlockerById, openBlockers } from './blockers.js';
import { setFeatureUse } from './gaps.js';
import { newId, allIds, slugify } from './ids.js';
import { todayISO } from './dates.js';

export const WORK_STATUSES = ['active', 'waiting', 'paused', 'done', 'stopped'];
/** Not finished: being worked on, blocked on the client, or paused between sessions. */
export const OPEN_WORK = ['active', 'waiting', 'paused'];
export const ACTIVITY_TYPES = [
  'project_added', 'project_updated', 'stage', 'note',
  'work_started', 'progress', 'work_done', 'work_stopped',
  'waiting', 'asked', 'resolved',
  'request_added', 'request_status',
  'feature', 'decision', 'paused', 'context', 'ask', 'ask_done', 'task', 'task_done', 'task_skipped',
];
/** Activity older than this many entries is dropped (oldest first) to keep the file small. */
export const MAX_ACTIVITY = 3000;

export class OpError extends Error {}
const fail = (msg) => { throw new OpError(msg); };

const now = () => new Date().toISOString();
const clean = (s) => String(s ?? '').trim();
const list = (s) => (Array.isArray(s) ? s : String(s ?? '').split(',')).map((x) => String(x).trim()).filter(Boolean);

function shortId(prefix, data) {
  const taken = new Set([...(data.work || []), ...(data.activity || []), ...(data.asks || []), ...(data.tasks || [])].map((x) => x.id));
  let id;
  do id = `${prefix}-${Math.random().toString(36).slice(2, 7)}`;
  while (taken.has(id));
  return id;
}

/** Append one line to the activity log. */
export function log(data, { projectId = '', workId = '', agent = 'agent', type, text, at = now() }) {
  data.activity = data.activity || [];
  const entry = { id: shortId('a', data), at, projectId, workId, agent: clean(agent) || 'agent', type, text: clean(text) };
  data.activity.push(entry);
  if (data.activity.length > MAX_ACTIVITY) data.activity.splice(0, data.activity.length - MAX_ACTIVITY);
  return entry;
}

// ------------------------------------------------------------- lookups

/** Find a project by id, slug, or a unique piece of its name. */
export function resolveProject(data, ref) {
  const r = clean(ref).toLowerCase();
  if (!r) fail('Which project? Give its id or name (see `pulse list`).');
  const ps = data.projects;
  const exact = ps.find((p) => p.id.toLowerCase() === r || p.id.toLowerCase() === `proj-${r}` || p.name.toLowerCase() === r);
  if (exact) return exact;
  const s = slugify(r);
  const hits = ps.filter((p) => p.id.includes(s) || slugify(p.name).includes(s) || slugify(p.client).includes(s));
  if (hits.length === 1) return hits[0];
  if (!hits.length) fail(`No project matches "${ref}". Run \`pulse list\` to see project ids.`);
  fail(`"${ref}" matches several projects: ${hits.map((p) => p.id).join(', ')}. Use the full id.`);
}

export function findWork(data, id) {
  const w = (data.work || []).find((x) => x.id === clean(id));
  if (!w) fail(`No work item "${id}". Run \`pulse work\` to see open work ids.`);
  return w;
}

function findRequest(data, id) {
  const r = data.requests.find((x) => x.id === clean(id));
  if (!r) fail(`No request "${id}". Run \`pulse show <project>\` to see request ids.`);
  return r;
}

function checkEnum(value, allowed, what) {
  if (!allowed.includes(value)) fail(`Unknown ${what} "${value}". Use one of: ${allowed.join(', ')}.`);
  return value;
}

function touch(project, at = now()) {
  project.updatedAt = at;
}

// ------------------------------------------------------------- projects

export function addProject(data, { name, type = 'website', client = '', clientType = '', stage = 'not_started', url = '', keywords = '', tech = '', note = '' }, agent) {
  name = clean(name);
  if (!name) fail('A project needs a name.');
  if (data.projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail(`A project named "${name}" already exists.`);
  checkEnum(type, PROJECT_TYPES, 'type');
  checkEnum(stage, STAGES.filter((s) => s !== 'waiting_on_client'), 'stage');
  const p = {
    id: newId('proj', name, allIds(data)), name, client: clean(client), clientType: clean(clientType), type, stage,
    stageBeforeWaiting: '', statusNote: clean(note), contacts: [], blockers: [], keywords: list(keywords), techStack: list(tech),
    features: [], url: clean(url), lastMajorUiChange: '', changelog: [], updatedAt: now(),
  };
  data.projects.push(p);
  log(data, { projectId: p.id, agent, type: 'project_added', text: `Added project ${name} (${STAGE_LABELS[stage]})` });
  return p;
}

/**
 * Update a project. Fields: stage, note, url, client, clientType, tech, keywords,
 * uiChanged (date), addFeature, removeFeature, addContact ({name, channel, handle}).
 */
export function updateProject(data, ref, f, agent) {
  const p = resolveProject(data, ref);
  const changes = [];
  if (f.stage !== undefined) {
    checkEnum(f.stage, STAGES, 'stage');
    if (f.stage === 'waiting_on_client' && !openBlockers(p).length) fail('To mark a project as waiting on the client, use `pulse wait <project> "what you need"` so the board shows what you are waiting for.');
    if (p.stage !== f.stage) {
      const from = p.stage;
      setStage(data, p.id, f.stage);
      log(data, { projectId: p.id, agent, type: 'stage', text: `Stage: ${STAGE_LABELS[from]} → ${STAGE_LABELS[f.stage]}` });
    }
  }
  if (f.note !== undefined && clean(f.note) !== p.statusNote) {
    p.statusNote = clean(f.note);
    log(data, { projectId: p.id, agent, type: 'note', text: p.statusNote || 'Cleared the status note' });
  }
  const simple = { url: 'url', client: 'client', clientType: 'clientType' };
  for (const [k, field] of Object.entries(simple)) {
    if (f[k] !== undefined && clean(f[k]) !== p[field]) { p[field] = clean(f[k]); changes.push(k); }
  }
  if (f.tech !== undefined) { p.techStack = list(f.tech); changes.push('tech stack'); }
  if (f.keywords !== undefined) { p.keywords = list(f.keywords); changes.push('keywords'); }
  if (f.uiChanged !== undefined) {
    const d = clean(f.uiChanged) === 'today' ? todayISO() : clean(f.uiChanged);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) fail('--ui-changed needs a date like 2026-12-14 or "today".');
    p.lastMajorUiChange = d;
    changes.push('last UI change');
  }
  for (const ref2 of list(f.addFeature)) {
    const feat = resolveFeature(data, ref2);
    setFeatureUse(data, feat.id, p.id, true);
    log(data, { projectId: p.id, agent, type: 'feature', text: `Now has ${feat.name}` });
  }
  for (const ref2 of list(f.removeFeature)) {
    const feat = resolveFeature(data, ref2);
    setFeatureUse(data, feat.id, p.id, false);
    log(data, { projectId: p.id, agent, type: 'feature', text: `No longer has ${feat.name}` });
  }
  if (f.addContact) {
    const name = clean(f.addContact.name);
    if (!name) fail('A contact needs a name.');
    const channel = f.addContact.channel ? checkEnum(f.addContact.channel, CHANNELS, 'channel') : 'other';
    const c = { id: newId('contact', `${p.id.replace(/^proj-/, '')}-${name}`, allIds(data)), name, channel, handle: clean(f.addContact.handle) };
    p.contacts.push(c);
    changes.push(`contact ${name}`);
  }
  if (changes.length) log(data, { projectId: p.id, agent, type: 'project_updated', text: `Updated ${changes.join(', ')}` });
  touch(p);
  return p;
}

// ------------------------------------------------------------- work items

export function startWork(data, ref, { title, requestId = '', context = '' }, agent) {
  const p = resolveProject(data, ref);
  title = clean(title);
  if (!title) fail('Describe the work in a few words, e.g. pulse start bakery "Add gluten-free menu tab".');
  if (requestId) {
    const r = findRequest(data, requestId);
    if (r.projectId && r.projectId !== p.id) fail(`Request ${r.id} belongs to another project.`);
    if (r.status === 'open') r.status = 'in_progress';
  }
  const at = now();
  const w = { id: shortId('w', data), projectId: p.id, title, status: 'active', agent: clean(agent) || 'agent', requestId: clean(requestId), blockerId: '', startedAt: at, updatedAt: at, endedAt: '', latest: '', summary: '', context: clean(context), leftOff: '', nextStep: '' };
  data.work = data.work || [];
  data.work.push(w);
  log(data, { projectId: p.id, workId: w.id, agent, type: 'work_started', text: title, at });
  touch(p, at);
  return w;
}

export function progress(data, workId, text, agent) {
  const w = findWork(data, workId);
  text = clean(text);
  if (!text) fail('Say what changed, e.g. pulse progress w-abc12 "Menu page layout done".');
  if (!OPEN_WORK.includes(w.status)) fail(`Work ${w.id} is ${w.status}. Start a new work item instead.`);
  const at = now();
  if (w.status === 'paused') w.status = w.blockerId ? 'waiting' : 'active';
  // A new update supersedes the last session's "left off" note.
  w.leftOff = '';
  w.nextStep = '';
  w.latest = text;
  w.updatedAt = at;
  log(data, { projectId: w.projectId, workId: w.id, agent: agent || w.agent, type: 'progress', text, at });
  const p = data.projects.find((x) => x.id === w.projectId);
  if (p) touch(p, at);
  return w;
}

export function finishWork(data, workId, { summary = '', changelog = '' } = {}, agent) {
  const w = findWork(data, workId);
  if (!OPEN_WORK.includes(w.status)) fail(`Work ${w.id} is already ${w.status}.`);
  const at = now();
  w.status = 'done';
  w.summary = clean(summary);
  w.leftOff = '';
  w.nextStep = '';
  w.updatedAt = at;
  w.endedAt = at;
  const p = data.projects.find((x) => x.id === w.projectId);
  if (changelog && p) {
    checkEnum(changelog, CHANGELOG_TYPES, 'changelog type');
    p.changelog.push({ date: todayISO(), type: changelog, summary: w.summary || w.title });
    if (changelog === 'ui') p.lastMajorUiChange = todayISO();
  }
  if (w.requestId) {
    const r = data.requests.find((x) => x.id === w.requestId);
    if (r && r.status !== 'declined') {
      r.status = 'done';
      log(data, { projectId: w.projectId, workId: w.id, agent: agent || w.agent, type: 'request_status', text: `Request done: ${r.title}`, at });
    }
  }
  log(data, { projectId: w.projectId, workId: w.id, agent: agent || w.agent, type: 'work_done', text: w.summary ? `${w.title}: ${w.summary}` : w.title, at });
  if (p) touch(p, at);
  return w;
}

export function stopWork(data, workId, reason = '', agent) {
  const w = findWork(data, workId);
  if (!OPEN_WORK.includes(w.status)) fail(`Work ${w.id} is already ${w.status}.`);
  const at = now();
  w.status = 'stopped';
  w.summary = clean(reason);
  w.leftOff = '';
  w.nextStep = '';
  w.updatedAt = at;
  w.endedAt = at;
  if (w.requestId) {
    const r = data.requests.find((x) => x.id === w.requestId);
    if (r && r.status === 'in_progress') r.status = 'open';
  }
  log(data, { projectId: w.projectId, workId: w.id, agent: agent || w.agent, type: 'work_stopped', text: reason ? `${w.title}: ${clean(reason)}` : w.title, at });
  return w;
}

/**
 * End of a session with the work not finished: record where it left off and
 * the next step, so the board (and the next session) can pick it up.
 */
export function pauseWork(data, workId, { leftOff, next = '' }, agent) {
  const w = findWork(data, workId);
  leftOff = clean(leftOff);
  if (!leftOff) fail('Say where things were left, e.g. pulse pause w-abc12 "Form built, not yet tested" --next "Test on iPhone".');
  if (!OPEN_WORK.includes(w.status)) fail(`Work ${w.id} is already ${w.status}.`);
  const at = now();
  if (w.status === 'active') w.status = 'paused';
  w.leftOff = leftOff;
  w.nextStep = clean(next);
  w.updatedAt = at;
  log(data, { projectId: w.projectId, workId: w.id, agent: agent || w.agent, type: 'paused', text: w.nextStep ? `Left off: ${leftOff}. Next: ${w.nextStep}` : `Left off: ${leftOff}`, at });
  return w;
}

/** Background from the conversation: what was asked, decisions made, constraints. Replaces the previous context. */
export function setContext(data, workId, text, agent) {
  const w = findWork(data, workId);
  w.context = clean(text);
  w.updatedAt = now();
  log(data, { projectId: w.projectId, workId: w.id, agent: agent || w.agent, type: 'context', text: 'Updated the background notes' });
  return w;
}

// ------------------------------------------------------------- things only Megulo can do

/**
 * Something the agent needs from me (not the client): approve a design, check an
 * inbox, accept a verification code, make a decision, provide a login...
 */
export function askYou(data, ref, text, { workId = '' } = {}, agent) {
  const p = resolveProject(data, ref);
  text = clean(text);
  if (!text) fail('Say what you need, e.g. pulse ask-you bakery "Approve the new logo" --work w-abc12.');
  const w = workId ? findWork(data, workId) : null;
  if (w && w.projectId !== p.id) fail(`Work ${w.id} belongs to another project.`);
  const a = { id: shortId('ask', data), projectId: p.id, workId: w?.id || '', text, agent: clean(agent) || w?.agent || 'agent', status: 'open', createdAt: now(), doneAt: '', doneBy: '', note: '' };
  data.asks = data.asks || [];
  data.asks.push(a);
  log(data, { projectId: p.id, workId: a.workId, agent: a.agent, type: 'ask', text });
  return a;
}

export function finishAsk(data, id, { note = '', by = 'agent' } = {}) {
  const a = (data.asks || []).find((x) => x.id === clean(id));
  if (!a) fail(`No request-for-you "${id}". Run \`pulse show <project>\` to see ids.`);
  if (a.status === 'done') fail('That is already done.');
  a.status = 'done';
  a.doneAt = now();
  a.doneBy = clean(by) || 'agent';
  a.note = clean(note);
  log(data, { projectId: a.projectId, workId: a.workId, agent: a.doneBy, type: 'ask_done', text: note ? `${a.text}: ${clean(note)}` : a.text });
  return a;
}

export const openAsks = (data, projectId) => (data.asks || []).filter((a) => a.status === 'open' && (!projectId || a.projectId === projectId));

// ------------------------------------------------------------- waiting on clients

/**
 * Record that something is needed from the client.
 * opts: { workId, contact (name), via, askedOn ('today' | date | 'not yet'), keepStage }
 */
export function waitOnClient(data, ref, need, opts = {}, agent) {
  const p = resolveProject(data, ref);
  need = clean(need);
  if (!need) fail('Say what is needed from the client.');
  const w = opts.workId ? findWork(data, opts.workId) : null;
  if (w && w.projectId !== p.id) fail(`Work ${w.id} belongs to another project.`);
  let contactId = '';
  let newContact = null;
  if (opts.contact) {
    // "Priya" or "Nair" matches "Dr. Priya Nair": exact name first, then any whole word of the name.
    const want = clean(opts.contact).toLowerCase();
    const words = (n) => n.toLowerCase().split(/[\s.,]+/).filter(Boolean);
    const c = p.contacts.find((x) => x.name.toLowerCase() === want)
      || p.contacts.find((x) => want.split(/\s+/).every((wd) => words(x.name).includes(wd)));
    if (c) contactId = c.id;
    else newContact = { name: clean(opts.contact), channel: opts.via || 'other' };
  }
  if (opts.via) checkEnum(opts.via, CHANNELS, 'channel');
  const asked = clean(opts.askedOn || 'today');
  const sentAt = asked === 'today' ? todayISO() : asked === 'not yet' || asked === 'no' ? '' : asked;
  if (sentAt && !/^\d{4}-\d{2}-\d{2}$/.test(sentAt)) fail('--asked-on needs "today", "not yet", or a date like 2026-12-14.');
  const fromStage = p.stage;
  const { blocker, movedToWaiting } = addBlocker(data, p.id, { need, contactId, newContact, sentAt, sentVia: opts.via || '', requestId: w?.requestId || '' }, { moveToWaiting: !opts.keepStage });
  if (w) {
    w.status = 'waiting';
    w.blockerId = blocker.id;
    w.updatedAt = now();
  }
  log(data, { projectId: p.id, workId: w?.id || '', agent, type: 'waiting', text: need });
  if (movedToWaiting) log(data, { projectId: p.id, agent, type: 'stage', text: `Stage: ${STAGE_LABELS[fromStage]} → Waiting on client` });
  return blocker;
}

export function resolveWait(data, blockerId, note = '', agent) {
  if (clean(blockerId).startsWith('ask-')) return finishAsk(data, blockerId, { note, by: agent });
  const found = findBlockerById(data, clean(blockerId));
  if (!found) fail(`No blocker "${blockerId}". Run \`pulse show <project>\` to see blocker ids.`);
  const { project, blocker } = found;
  if (blocker.status === 'resolved') fail('That blocker is already resolved.');
  const { restoredStage } = resolveBlocker(data, project.id, blocker.id, { note: clean(note) });
  for (const w of data.work || []) {
    if (w.blockerId === blocker.id && w.status === 'waiting') {
      w.status = 'active';
      w.blockerId = '';
      w.updatedAt = now();
    }
  }
  log(data, { projectId: project.id, agent, type: 'resolved', text: note ? `${blocker.need}: ${clean(note)}` : blocker.need });
  if (restoredStage) log(data, { projectId: project.id, agent, type: 'stage', text: `Stage: Waiting on client → ${STAGE_LABELS[restoredStage]}` });
  return blocker;
}

/** Record that the client was asked (again). Pulse itself never contacts anyone. */
export function askedAgain(data, blockerId, { on = 'today' } = {}, agent) {
  const found = findBlockerById(data, clean(blockerId));
  if (!found) fail(`No blocker "${blockerId}".`);
  const date = on === 'today' ? todayISO() : clean(on);
  markFollowedUp(data, found.project.id, found.blocker.id, date);
  log(data, { projectId: found.project.id, agent, type: 'asked', text: `Followed up: ${found.blocker.need}` });
  return found.blocker;
}

// ------------------------------------------------------------- requests and features

export function addRequest(data, ref, { title, kind = 'new_feature', source = 'own_idea', details = '' }, agent) {
  const p = resolveProject(data, ref);
  title = clean(title);
  if (!title) fail('A request needs a title.');
  checkEnum(kind, REQUEST_KINDS, 'kind');
  checkEnum(source, ['client_sms', 'own_idea', 'voice'], 'source');
  const r = { id: newId('req', null, allIds(data)), projectId: p.id, source, kind, title, details: clean(details), status: 'open', blockerId: '', createdAt: now() };
  data.requests.push(r);
  log(data, { projectId: p.id, agent, type: 'request_added', text: title });
  return r;
}

export function setRequestStatus(data, id, status, agent) {
  const r = findRequest(data, id);
  checkEnum(status, REQUEST_STATUSES.filter((s) => s !== 'waiting_on_client'), 'status');
  if (r.status === status) return r;
  r.status = status;
  log(data, { projectId: r.projectId, agent, type: 'request_status', text: `${r.title}: ${status.replace(/_/g, ' ')}` });
  return r;
}

export function resolveFeature(data, ref) {
  const r = clean(ref).toLowerCase();
  const f = data.features.find((x) => x.id === r || x.id === `feat-${slugify(r)}` || x.name.toLowerCase() === r);
  if (!f) fail(`No shared feature "${ref}". Known: ${data.features.map((x) => x.id).join(', ') || 'none'}. Add one with \`pulse feature "Name"\`.`);
  return f;
}

export function addFeature(data, { name, category = 'feature', appliesTo = '', description = '' }, agent) {
  name = clean(name);
  if (!name) fail('A feature needs a name.');
  if (data.features.some((f) => f.name.toLowerCase() === name.toLowerCase())) fail(`Feature "${name}" already exists.`);
  checkEnum(category, FEATURE_CATEGORIES, 'category');
  const applies = list(appliesTo);
  applies.forEach((t) => checkEnum(t, PROJECT_TYPES, 'project type'));
  const f = { id: newId('feat', name, allIds(data)), name, category, description: clean(description), appliesTo: applies.length ? applies : [...PROJECT_TYPES], usedIn: [] };
  data.features.push(f);
  log(data, { agent, type: 'feature', text: `New shared feature: ${name}` });
  return f;
}

// ------------------------------------------------------------- reading

export const openWork = (data, projectId) => (data.work || []).filter((w) => OPEN_WORK.includes(w.status) && (!projectId || w.projectId === projectId));

// ------------------------------------------------------------- tasks for all projects

/**
 * A task I set once for many projects (e.g. "add a 'Built by Megulo' footer").
 * Each project then shows it as to-do until an agent marks it done or skipped
 * for that project. Nothing runs by itself: agents do it during a session.
 *   appliesTo: project ids at the time it was created; includeNew: projects added later get it too.
 *   kind: 'all' | 'website' | 'mobile_app' limits it to one kind of project.
 *   results: { [projectId]: { state: 'done' | 'skipped', at, agent, note, workId } }
 */
export const TASK_KINDS = ['all', 'website', 'mobile_app'];

export function addTask(data, { title, details = '', kind = 'all', includeNew = true }, by = 'you') {
  title = clean(title);
  if (!title) fail('A task needs a title, e.g. "Add a \'Built by Megulo\' footer".');
  if (!TASK_KINDS.includes(kind)) fail(`kind must be one of ${TASK_KINDS.join(', ')}.`);
  const t = {
    id: shortId('task', data), title, details: clean(details), kind, includeNew: !!includeNew,
    appliesTo: data.projects.map((p) => p.id), status: 'open', createdAt: now(), createdBy: clean(by) || 'you', results: {},
  };
  data.tasks = data.tasks || [];
  data.tasks.push(t);
  log(data, { agent: t.createdBy, type: 'task', text: `New task for all projects: ${title}` });
  return t;
}

export function findTask(data, id) {
  const t = (data.tasks || []).find((x) => x.id === clean(id));
  if (!t) fail(`No task "${id}". Run \`pulse tasks\` to see them.`);
  return t;
}

/** Does this task apply to this project (ignoring whether it's done)? */
export function taskApplies(t, p) {
  if (t.status !== 'open') return false;
  if (t.kind !== 'all' && p.type !== t.kind) return false;
  return t.includeNew || t.appliesTo.includes(p.id);
}

/** Tasks this project still has to do. */
export function tasksToDo(data, projectId) {
  const p = data.projects.find((x) => x.id === projectId);
  if (!p) return [];
  return (data.tasks || []).filter((t) => taskApplies(t, p) && !t.results[p.id]);
}

/** Mark a task done (or skipped, with a reason) for one project. */
export function finishTask(data, taskId, ref, { note = '', workId = '', skip = false } = {}, agent) {
  const t = findTask(data, taskId);
  const p = resolveProject(data, ref);
  if (!taskApplies(t, p)) fail(`Task ${t.id} doesn't apply to ${p.name}.`);
  note = clean(note);
  if (skip && !note) fail('Say why it was skipped, e.g. "No footer on this app; added to the About screen instead".');
  const w = workId ? findWork(data, workId) : null;
  t.results[p.id] = { state: skip ? 'skipped' : 'done', at: now(), agent: clean(agent) || w?.agent || 'agent', note, workId: w?.id || '' };
  log(data, { projectId: p.id, workId: w?.id || '', agent: t.results[p.id].agent, type: skip ? 'task_skipped' : 'task_done', text: note ? `${t.title}: ${note}` : t.title });
  return t;
}

/** I can archive a task when I no longer want it shown (results are kept). */
export function archiveTask(data, taskId, by = 'you') {
  const t = findTask(data, taskId);
  t.status = 'archived';
  log(data, { agent: by, type: 'task', text: `Archived task: ${t.title}` });
  return t;
}
