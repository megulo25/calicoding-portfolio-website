// Normalise and validate a dataset that may have been hand-edited or
// imported. Never throws on bad records:
//  * missing optional fields get defaults,
//  * small problems (unknown optional enum values, bad dates) are fixed up and
//    reported as warnings,
//  * records that can't be used at all (no id, duplicate id, no name, unknown
//    stage, ...) are moved to `data.quarantine` so the rest still renders AND
//    nothing is lost on the next save. Fix them in the file and "Reload data";
//    quarantined records are re-validated every time.

import {
  STAGES, PROJECT_TYPES, CHANNELS, CHANGELOG_TYPES, REQUEST_SOURCES, REQUEST_KINDS,
  REQUEST_STATUSES, CONFIDENCES, FEATURE_CATEGORIES, SUGGESTION_STATUSES, GAP_DECISIONS,
  REVIEW_STATUSES, DEFAULT_SETTINGS, SCHEMA_VERSION, BLOCKER_STATUSES,
} from './constants.js';
import { isValidDate, isValidDateOrDateTime } from './dates.js';
import { blockerWarnings } from './blockers.js';
import { WORK_STATUSES } from './work.js';

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const strArr = (v) => (Array.isArray(v) ? v.filter((x) => x != null && x !== '').map(String) : []);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function label(rec, fallback) {
  return rec && (rec.name || rec.title || rec.shownTitle || rec.id) ? `"${rec.name || rec.title || rec.shownTitle || rec.id}"` : fallback;
}

/** Create an empty dataset with all collections. */
export function emptyData() {
  return {
    version: SCHEMA_VERSION,
    settings: { ...DEFAULT_SETTINGS },
    projects: [],
    requests: [],
    features: [],
    suggestions: [],
    gapDecisions: [],
    portfolio: [],
    work: [],
    asks: [],
    tasks: [],
    activity: [],
    quarantine: [],
  };
}

/**
 * Normalise a raw dataset.
 * Returns { data, invalid: [{collection, label, problems[]}], warnings: string[] }.
 */
export function normalizeData(raw) {
  const warnings = [];
  const invalid = [];
  const input = isObj(raw) ? raw : {};
  if (!isObj(raw)) warnings.push('Data file did not contain an object; starting from an empty dataset.');
  const data = emptyData();
  data.version = Number(input.version) || SCHEMA_VERSION;

  // Settings
  const s = isObj(input.settings) ? input.settings : {};
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    const n = Number(s[k]);
    if (s[k] === undefined) data.settings[k] = def;
    else if (Number.isFinite(n) && n >= 0) data.settings[k] = n;
    else {
      data.settings[k] = def;
      warnings.push(`Setting ${k} = ${JSON.stringify(s[k])} is not a number; using ${def}.`);
    }
  }
  for (const [k, v] of Object.entries(s)) if (!(k in data.settings)) data.settings[k] = v;

  // Re-validate previously quarantined records together with the live ones.
  const pending = { projects: [], requests: [], features: [], suggestions: [], gapDecisions: [], portfolio: [] };
  for (const key of Object.keys(pending)) {
    if (input[key] !== undefined && !Array.isArray(input[key])) warnings.push(`"${key}" should be a list; ignored.`);
    pending[key] = Array.isArray(input[key]) ? [...input[key]] : [];
  }
  for (const q of Array.isArray(input.quarantine) ? input.quarantine : []) {
    if (q && pending[q.collection]) pending[q.collection].push(q.record);
  }

  const seen = new Set();
  const quarantine = (collection, rec, problems) => {
    invalid.push({ collection, label: label(rec, `(record in ${collection})`), problems });
    data.quarantine.push({ collection, record: rec, problems });
  };
  const checkId = (rec, problems) => {
    if (!rec || typeof rec.id !== 'string' || !rec.id.trim()) problems.push('missing "id"');
    else if (seen.has(rec.id)) problems.push(`duplicate id "${rec.id}"`);
  };
  const fixEnum = (value, allowed, def, where) => {
    if (value === undefined || value === null || value === '') return def;
    if (allowed.includes(value)) return value;
    warnings.push(`${where}: "${value}" is not one of ${allowed.join(', ')}; using "${def}".`);
    return def;
  };
  const fixDate = (value, where, allowTime = false) => {
    if (value === undefined || value === null || value === '') return '';
    const ok = allowTime ? isValidDateOrDateTime(value) : isValidDate(value) || isValidDateOrDateTime(value);
    if (ok) return value;
    warnings.push(`${where}: "${value}" is not a valid ISO date; cleared.`);
    return '';
  };

  // Projects
  for (let rec of pending.projects) {
    const problems = [];
    if (!isObj(rec)) { quarantine('projects', rec, ['not an object']); continue; }
    // Client projects never drop off the board: repair what's wrong instead of setting the project aside.
    if (!str(rec.name).trim()) {
      rec = { ...rec, name: str(rec.id) || 'Unnamed project' };
      warnings.push(`A project had no name; showing it as "${rec.name}".`);
    }
    if (typeof rec.id !== 'string' || !rec.id.trim() || seen.has(rec.id)) {
      let id = `proj-${rec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unnamed'}`;
      for (let i = 2; seen.has(id); i++) id = id.replace(/-\d+$/, '') + `-${i}`;
      warnings.push(`Project "${rec.name}" had a missing or duplicate id; it is now ${id}.`);
      rec = { ...rec, id };
    }
    if (rec.stage !== undefined && !STAGES.includes(rec.stage)) {
      warnings.push(`Project "${rec.name}": unknown stage "${rec.stage}"; showing it as Not started.`);
      rec = { ...rec, stage: 'not_started' };
    }
    seen.add(rec.id);
    const where = `Project "${rec.name}"`;
    const contacts = [];
    for (const c of Array.isArray(rec.contacts) ? rec.contacts : []) {
      if (!isObj(c) || !str(c.id) || !str(c.name)) { warnings.push(`${where}: a contact without id or name was ignored.`); continue; }
      seen.add(c.id);
      contacts.push({ ...c, id: c.id, name: str(c.name), channel: fixEnum(c.channel, CHANNELS, 'other', `${where} contact ${c.name}`), handle: str(c.handle) });
    }
    const blockers = [];
    for (const b of Array.isArray(rec.blockers) ? rec.blockers : []) {
      if (!isObj(b) || !str(b.id) || !str(b.need).trim()) { warnings.push(`${where}: a blocker without id or "need" was ignored.`); continue; }
      seen.add(b.id);
      blockers.push({
        ...b,
        id: b.id,
        need: str(b.need),
        contactId: str(b.contactId),
        sentAt: fixDate(b.sentAt, `${where} blocker sentAt`),
        sentVia: b.sentVia ? fixEnum(b.sentVia, CHANNELS, 'other', `${where} blocker sentVia`) : '',
        requestId: str(b.requestId),
        status: fixEnum(b.status, BLOCKER_STATUSES, 'open', `${where} blocker status`),
        createdAt: fixDate(b.createdAt, `${where} blocker createdAt`),
        resolvedAt: fixDate(b.resolvedAt, `${where} blocker resolvedAt`),
        resolutionNote: str(b.resolutionNote),
      });
    }
    const changelog = [];
    for (const c of Array.isArray(rec.changelog) ? rec.changelog : []) {
      if (!isObj(c) || !str(c.summary)) { warnings.push(`${where}: a changelog entry without summary was ignored.`); continue; }
      changelog.push({ ...c, date: fixDate(c.date, `${where} changelog date`), type: fixEnum(c.type, CHANGELOG_TYPES, 'other', `${where} changelog type`), summary: str(c.summary) });
    }
    changelog.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    data.projects.push({
      ...rec,
      id: rec.id,
      name: str(rec.name),
      client: str(rec.client),
      clientType: str(rec.clientType),
      type: fixEnum(rec.type, PROJECT_TYPES, 'website', `${where} type`),
      stage: rec.stage || 'not_started',
      stageBeforeWaiting: rec.stageBeforeWaiting && STAGES.includes(rec.stageBeforeWaiting) && rec.stageBeforeWaiting !== 'waiting_on_client' ? rec.stageBeforeWaiting : '',
      statusNote: str(rec.statusNote),
      contacts,
      blockers,
      keywords: strArr(rec.keywords),
      techStack: strArr(rec.techStack),
      features: strArr(rec.features),
      url: str(rec.url),
      lastMajorUiChange: fixDate(rec.lastMajorUiChange, `${where} lastMajorUiChange`),
      changelog,
      updatedAt: fixDate(rec.updatedAt, `${where} updatedAt`, true),
    });
  }

  // Requests
  for (const rec of pending.requests) {
    const problems = [];
    if (!isObj(rec)) { quarantine('requests', rec, ['not an object']); continue; }
    checkId(rec, problems);
    if (!str(rec.title).trim()) problems.push('missing "title"');
    if (problems.length) { quarantine('requests', rec, problems); continue; }
    seen.add(rec.id);
    const where = `Request "${rec.title}"`;
    const out = {
      ...rec,
      projectId: str(rec.projectId),
      source: fixEnum(rec.source, REQUEST_SOURCES, 'own_idea', `${where} source`),
      kind: fixEnum(rec.kind, REQUEST_KINDS, 'new_feature', `${where} kind`),
      title: str(rec.title),
      details: str(rec.details),
      status: fixEnum(rec.status, REQUEST_STATUSES, 'open', `${where} status`),
      blockerId: str(rec.blockerId),
      createdAt: fixDate(rec.createdAt, `${where} createdAt`, true),
    };
    if (out.source === 'voice') {
      out.transcript = str(rec.transcript);
      out.matchConfidence = fixEnum(rec.matchConfidence, CONFIDENCES, 'low', `${where} matchConfidence`);
      out.candidates = strArr(rec.candidates);
      out.needsReview = Boolean(rec.needsReview);
    }
    if (out.source === 'feature_gap') {
      out.gapFeatureId = str(rec.gapFeatureId);
      out.gapSourceProjectIds = strArr(rec.gapSourceProjectIds);
    }
    if (!out.projectId && !out.needsReview) warnings.push(`${where} has no project.`);
    data.requests.push(out);
  }

  // Shared features
  for (const rec of pending.features) {
    const problems = [];
    if (!isObj(rec)) { quarantine('features', rec, ['not an object']); continue; }
    checkId(rec, problems);
    if (!str(rec.name).trim()) problems.push('missing "name"');
    if (problems.length) { quarantine('features', rec, problems); continue; }
    seen.add(rec.id);
    const where = `Feature "${rec.name}"`;
    const appliesTo = strArr(rec.appliesTo).filter((t) => {
      if (PROJECT_TYPES.includes(t)) return true;
      warnings.push(`${where}: appliesTo value "${t}" ignored.`);
      return false;
    });
    data.features.push({
      ...rec,
      name: str(rec.name),
      category: fixEnum(rec.category, FEATURE_CATEGORIES, 'feature', `${where} category`),
      description: str(rec.description),
      appliesTo: appliesTo.length ? appliesTo : [...PROJECT_TYPES],
      usedIn: strArr(rec.usedIn),
    });
  }

  // Suggestions
  for (const rec of pending.suggestions) {
    const problems = [];
    if (!isObj(rec)) { quarantine('suggestions', rec, ['not an object']); continue; }
    checkId(rec, problems);
    if (!rec.featureId || !rec.toProjectId) problems.push('needs featureId and toProjectId');
    if (problems.length) { quarantine('suggestions', rec, problems); continue; }
    seen.add(rec.id);
    data.suggestions.push({
      ...rec,
      featureId: str(rec.featureId),
      fromProjectId: str(rec.fromProjectId),
      toProjectId: str(rec.toProjectId),
      note: str(rec.note),
      status: fixEnum(rec.status, SUGGESTION_STATUSES, 'proposed', `Suggestion ${rec.id} status`),
      createdAt: fixDate(rec.createdAt, `Suggestion ${rec.id} createdAt`, true),
    });
  }

  // Gap decisions
  for (const rec of pending.gapDecisions) {
    const problems = [];
    if (!isObj(rec)) { quarantine('gapDecisions', rec, ['not an object']); continue; }
    checkId(rec, problems);
    if (!rec.featureId || !rec.projectId) problems.push('needs featureId and projectId');
    if (!GAP_DECISIONS.includes(rec.decision)) problems.push(`unknown decision "${rec.decision}"`);
    if (problems.length) { quarantine('gapDecisions', rec, problems); continue; }
    seen.add(rec.id);
    data.gapDecisions.push({
      ...rec,
      featureId: str(rec.featureId),
      projectId: str(rec.projectId),
      snoozeUntil: fixDate(rec.snoozeUntil, `Gap decision ${rec.id} snoozeUntil`),
      note: str(rec.note),
      requestId: str(rec.requestId),
      decidedAt: fixDate(rec.decidedAt, `Gap decision ${rec.id} decidedAt`, true),
    });
  }

  // Portfolio entries
  for (const rec of pending.portfolio) {
    const problems = [];
    if (!isObj(rec)) { quarantine('portfolio', rec, ['not an object']); continue; }
    checkId(rec, problems);
    if (problems.length) { quarantine('portfolio', rec, problems); continue; }
    seen.add(rec.id);
    const where = `Portfolio entry "${rec.shownTitle || rec.id}"`;
    const d = isObj(rec.draft) ? rec.draft : null;
    data.portfolio.push({
      ...rec,
      projectId: str(rec.projectId),
      shownTitle: str(rec.shownTitle) || rec.id,
      shownDescription: str(rec.shownDescription),
      shownStatus: str(rec.shownStatus),
      shownStage: rec.shownStage && STAGES.includes(rec.shownStage) ? rec.shownStage : rec.shownStage ? (warnings.push(`${where}: unknown shownStage "${rec.shownStage}" cleared.`), '') : '',
      shownFeatures: strArr(rec.shownFeatures),
      shownLink: str(rec.shownLink),
      shownScreenshots: strArr(rec.shownScreenshots),
      lastUpdatedOnPortfolio: fixDate(rec.lastUpdatedOnPortfolio, `${where} lastUpdatedOnPortfolio`),
      reviewStatus: fixEnum(rec.reviewStatus, REVIEW_STATUSES, 'unchecked', `${where} reviewStatus`),
      draft: d
        ? {
            title: str(d.title), description: str(d.description), statusText: str(d.statusText),
            features: strArr(d.features), link: str(d.link), screenshotsNeeded: strArr(d.screenshotsNeeded),
            screenshotsToUse: strArr(d.screenshotsToUse), reasons: strArr(d.reasons),
            createdAt: str(d.createdAt), editedAt: str(d.editedAt),
          }
        : null,
    });
  }

  // Work items (written by agents through bin/pulse.js)
  const workIds = new Set();
  for (const w of Array.isArray(input.work) ? input.work : []) {
    if (!isObj(w) || !str(w.id) || !str(w.title).trim() || !str(w.projectId) || workIds.has(w.id)) {
      warnings.push(`A work item without id, title or project (or with a duplicate id) was ignored: ${JSON.stringify(w).slice(0, 80)}`);
      continue;
    }
    workIds.add(w.id);
    data.work.push({
      ...w,
      title: str(w.title),
      projectId: str(w.projectId),
      status: fixEnum(w.status, WORK_STATUSES, 'active', `Work ${w.id} status`),
      agent: str(w.agent) || 'agent',
      requestId: str(w.requestId),
      blockerId: str(w.blockerId),
      startedAt: fixDate(w.startedAt, `Work ${w.id} startedAt`, true),
      updatedAt: fixDate(w.updatedAt, `Work ${w.id} updatedAt`, true),
      endedAt: fixDate(w.endedAt, `Work ${w.id} endedAt`, true),
      latest: str(w.latest),
      summary: str(w.summary),
      context: str(w.context),
      leftOff: str(w.leftOff),
      nextStep: str(w.nextStep),
    });
  }
  // Tasks for all projects (set on the board or with pulse task-add)
  const taskIds = new Set();
  for (const t of Array.isArray(input.tasks) ? input.tasks : []) {
    if (!isObj(t) || !str(t.id) || !str(t.title).trim() || taskIds.has(t.id)) {
      warnings.push(`A task without id or title was ignored: ${JSON.stringify(t).slice(0, 80)}`);
      continue;
    }
    taskIds.add(t.id);
    const results = {};
    for (const [pid, r] of Object.entries(isObj(t.results) ? t.results : {})) {
      if (!isObj(r)) continue;
      results[pid] = { state: r.state === 'skipped' ? 'skipped' : 'done', at: fixDate(r.at, `Task ${t.id} result`, true), agent: str(r.agent) || 'agent', note: str(r.note), workId: str(r.workId) };
    }
    data.tasks.push({
      ...t, id: t.id, title: str(t.title), details: str(t.details),
      kind: ['all', 'website', 'mobile_app'].includes(t.kind) ? t.kind : 'all',
      includeNew: t.includeNew !== false, appliesTo: strArr(t.appliesTo),
      status: t.status === 'archived' ? 'archived' : 'open',
      createdAt: fixDate(t.createdAt, `Task ${t.id} createdAt`, true), createdBy: str(t.createdBy) || 'you', results,
    });
  }
  // Things agents need from me (bin/pulse.js ask-you)
  const askIds = new Set();
  for (const a of Array.isArray(input.asks) ? input.asks : []) {
    if (!isObj(a) || !str(a.id) || !str(a.text).trim() || askIds.has(a.id)) {
      warnings.push(`A "needs you" item without id or text was ignored: ${JSON.stringify(a).slice(0, 80)}`);
      continue;
    }
    askIds.add(a.id);
    data.asks.push({
      ...a,
      projectId: str(a.projectId), workId: str(a.workId), text: str(a.text), agent: str(a.agent) || 'agent',
      status: a.status === 'done' ? 'done' : 'open',
      createdAt: fixDate(a.createdAt, `Item ${a.id} createdAt`, true), doneAt: fixDate(a.doneAt, `Item ${a.id} doneAt`, true),
      doneBy: str(a.doneBy), note: str(a.note),
    });
  }
  // Activity log (append-only; malformed lines are dropped quietly)
  for (const a of Array.isArray(input.activity) ? input.activity : []) {
    if (!isObj(a) || !str(a.text) || !isValidDateOrDateTime(a.at)) continue;
    data.activity.push({ id: str(a.id), at: a.at, projectId: str(a.projectId), workId: str(a.workId), agent: str(a.agent) || 'agent', type: str(a.type) || 'note', text: str(a.text) });
  }
  data.activity.sort((a, b) => String(a.at).localeCompare(String(b.at)));

  // Cross-record consistency (warnings only; data kept as-is).
  const projectIds = new Set(data.projects.map((p) => p.id));
  for (const r of data.requests) {
    if (r.projectId && !projectIds.has(r.projectId)) warnings.push(`Request "${r.title}" refers to unknown project ${r.projectId}.`);
  }
  warnings.push(...blockerWarnings(data));
  for (const w of data.work) if (!projectIds.has(w.projectId)) warnings.push(`Work "${w.title}" refers to unknown project ${w.projectId}.`);
  // usedIn/features disagreements are shown (with a Fix button) in Shared Features.

  return { data, invalid, warnings };
}
