// Pulse commands, run inside the PulseStore Durable Object.
//
// Ported from the local Pulse app's bin/pulse.js. The command line on the Mac
// (tools/pulse/pulse.mjs) now only parses arguments and sends them here, so
// every agent keeps the same commands, flags, output and exit codes, while the
// data lives in the admin at meguloabebe.com/admin.
//
// Changes from the local version:
//  * reads and writes go through `store` (the Durable Object) instead of a file;
//  * output is collected and returned, not printed;
//  * `task-add --current-only` now works (the flag is camel-cased by the parser).

import { STAGE_LABELS, PROJECT_TYPE_LABELS, OPEN_REQUEST_STATUSES } from './constants.js';
import { openBlockers, daysWaiting } from './blockers.js';
import * as ops from './work.js';

export const OpError = ops.OpError;

const HELP = `pulse: keep the Pulse project board up to date.

Who you are (shown on the board):  --agent "name"  or env PULSE_AGENT
Projects can be named by id (proj-sunrise-bakery-app) or a unique part of the name (bakery).

LOOK
  pulse list                              All projects with stage and open work
  pulse show <project>                    Status, open work, blockers and requests (with ids)
  pulse work [<project>]                  Open work items and their ids

WORK (one work item per thread of work; parallel work = several items)
  pulse start <project> "what you're doing" [--context "what was asked, key decisions"] [--request <req-id>]
                                          Prints the new work id (w-xxxxx). Keep it.
  pulse progress <work-id> "what changed"     (also resumes paused work)
  pulse context <work-id> "background from the conversation"   Replaces the background notes
  pulse pause <work-id> "where it was left" [--next "the next step"]
                                          End of session, work not finished
  pulse done <work-id> ["summary"] [--changelog feature|fix|ui|other]
  pulse stop <work-id> ["why"]            Abandoned or handed off

TASKS FOR ALL PROJECTS (set by Megulo, e.g. "add a 'Built by Megulo' footer")
  pulse tasks [project]                   Open tasks, and which projects still need each
  pulse task-done <task-id> <project> ["what you did"] [--work <work-id>]
  pulse task-skip <task-id> <project> "why it doesn't fit this project"
  pulse task-add "title" [--details "..."] [--kind website|mobile_app] [--current-only]
                                          Only when Megulo asks you to add one

NEEDS MEGULO (not the client): approvals, decisions, logins, checking an inbox...
  pulse ask-you <project> "what Megulo needs to do" [--work <work-id>]
  pulse resolve <ask-id> ["note"]         When it's been done

PROJECT STATUS
  pulse set <project> [--stage <stage>] [--note "one-line status"] [--url <url>]
        [--client "Name"] [--tech "a,b"] [--keywords "a,b"] [--ui-changed today|YYYY-MM-DD]
        [--add-feature <feature>] [--remove-feature <feature>]
        [--add-contact "Name" --channel sms|email|phone|other --handle "..."]
     stages: not_started, in_development, deployed_production, maintenance, adding_feature, bug_fixing
  pulse new-project "Name" --type website|mobile_app [--client "..."] [--stage ...] [--url ...]

WAITING ON THE CLIENT
  pulse wait <project> "what is needed" [--work <work-id>] [--contact "Maria"]
        [--via sms|email|phone|other] [--asked-on today|"not yet"|YYYY-MM-DD] [--keep-stage]
  pulse asked <blocker-id> [--on today|YYYY-MM-DD]     Record a follow-up you were told about
  pulse resolve <blocker-id> ["note"]
     Examples: client must approve a design, send copy, or check their email and
     click a verification link.

REQUESTS AND FEATURES
  pulse request <project> "title" [--kind new_feature|bug_fix|maintenance] [--source client_sms|own_idea]
  pulse request-status <req-id> open|in_progress|done|declined
  pulse feature "Name" [--category feature|technology] [--applies website,mobile_app]

Add --json to any command for machine-readable output.
Pulse never sends messages, deploys, or publishes. The board is at
meguloabebe.com/admin (Pulse tab). Feature-gap approvals and
portfolio publishing are decided by a person in the dashboard, not here.`;

function ago(iso) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}


/**
 * Runs one command. `store` has read() returning normalized data and
 * write(fn) running fn on the data and saving it. Returns { output, code }.
 */
export function runCommand(store, { pos, flags, envAgent = '' }) {
  pos = [...pos];
  const cmd = pos.shift() || 'help';
  const agent = String(flags.agent || envAgent || 'agent').slice(0, 60);
  const asJson = Boolean(flags.json);
  const explicitAgent = flags.agent || envAgent ? agent : '';
  const printed = [];
  const out = (text, json) => printed.push(asJson ? JSON.stringify(json ?? text, null, 2) : text);
  const need = (v, what) => {
    if (v === undefined || v === true || v === '') throw new ops.OpError(`Missing ${what}. Run \`pulse help\`.`);
    return v;
  };
  const read = () => store.read();
  const write = (fn) => store.write(fn);

  const commands = {
    help: () => out(HELP),
  
    list() {
      const d = read();
      const rows = d.projects.map((p) => ({ id: p.id, name: p.name, stage: p.stage, openWork: ops.openWork(d, p.id).length, waitingOn: openBlockers(p).length }));
      out(rows.map((r) => `${r.id.padEnd(30)} ${STAGE_LABELS[r.stage].padEnd(24)} ${r.openWork ? `${r.openWork} open work` : ''}${r.waitingOn ? `  waiting on client (${r.waitingOn})` : ''}`).join('\n') || 'No projects yet.', rows);
    },
  
    show() {
      const d = read();
      const p = ops.resolveProject(d, need(pos[0], 'project'));
      const work = ops.openWork(d, p.id);
      const blockers = openBlockers(p);
      const reqs = d.requests.filter((r) => r.projectId === p.id && OPEN_REQUEST_STATUSES.includes(r.status));
      const asks = ops.openAsks(d, p.id);
      const todo = ops.tasksToDo(d, p.id);
      const lines = [
        `${p.name}  (${p.id})`,
        `${p.client || 'No client'} · ${PROJECT_TYPE_LABELS[p.type]} · ${STAGE_LABELS[p.stage]}${p.stageBeforeWaiting ? ` (was ${STAGE_LABELS[p.stageBeforeWaiting]})` : ''}`,
        p.statusNote ? `Note: ${p.statusNote}` : 'Note: none',
        '',
        `Open work (${work.length}):`,
        ...work.map((w) => `  ${w.id}  ${w.status !== 'active' ? `[${w.status}] ` : ''}${w.title}  · ${w.agent}, updated ${ago(w.updatedAt)}${w.latest ? `\n           latest: ${w.latest}` : ''}${w.leftOff ? `\n           left off: ${w.leftOff}` : ''}${w.nextStep ? `\n           next: ${w.nextStep}` : ''}${w.context ? `\n           background: ${w.context}` : ''}`),
        '',
        `Tasks for all projects, still to do here (${todo.length}):`,
        ...todo.map((t) => `  ${t.id}  ${t.title}${t.details ? `\n             ${t.details}` : ''}`),
        '',
        `Needs Megulo (${asks.length}):`,
        ...asks.map((a) => `  ${a.id}  ${a.text}  · ${a.agent}, ${ago(a.createdAt)}`),
        '',
        `Waiting on client (${blockers.length}):`,
        ...blockers.map((b) => `  ${b.id}  ${b.need}  · ${daysWaiting(b)} day${daysWaiting(b) === 1 ? '' : 's'}`),
        '',
        `Open requests (${reqs.length}):`,
        ...reqs.map((r) => `  ${r.id}  [${r.status}] ${r.title}`),
        '',
        `Contacts: ${p.contacts.map((c) => c.name).join(', ') || 'none'}`,
      ];
      out(lines.join('\n'), { project: p, openWork: work, blockers, asks, tasks: todo, requests: reqs });
    },
  
    work() {
      const d = read();
      const pid = pos[0] ? ops.resolveProject(d, pos[0]).id : '';
      const work = ops.openWork(d, pid);
      const name = (id) => d.projects.find((p) => p.id === id)?.name || id;
      out(work.map((w) => `${w.id}  ${name(w.projectId)}: ${w.title}  · ${w.status}, ${w.agent}, ${ago(w.updatedAt)}`).join('\n') || 'No open work.', work);
    },
  
    start() {
      const w = write((d) => ops.startWork(d, need(pos[0], 'project'), { title: need(pos[1], '"what you are doing"'), requestId: flags.request || '', context: typeof flags.context === 'string' ? flags.context : '' }, agent));
      out(`${w.id}\nStarted "${w.title}". Use this id: pulse progress ${w.id} "..." / pulse done ${w.id}`, w);
    },
  
    progress() {
      const w = write((d) => ops.progress(d, need(pos[0], 'work id'), need(pos[1], '"what changed"'), explicitAgent));
      out(`Logged on ${w.id}.`, w);
    },
  
    done() {
      const w = write((d) => ops.finishWork(d, need(pos[0], 'work id'), { summary: pos[1] || '', changelog: flags.changelog || '' }, explicitAgent));
      out(`Done: ${w.title}`, w);
    },
  
    pause() {
      const w = write((d) => ops.pauseWork(d, need(pos[0], 'work id'), { leftOff: need(pos[1], '"where it was left"'), next: typeof flags.next === 'string' ? flags.next : '' }, explicitAgent));
      out(`Paused: ${w.title}. Resume later with: pulse progress ${w.id} "..."`, w);
    },
  
    context() {
      const w = write((d) => ops.setContext(d, need(pos[0], 'work id'), need(pos[1], '"background"'), explicitAgent));
      out(`Background saved on ${w.id}.`, w);
    },
  
    tasks() {
      const d = read();
      const open = (d.tasks || []).filter((t) => t.status === 'open');
      if (pos[0]) {
        const p = ops.resolveProject(d, pos[0]);
        const todo = ops.tasksToDo(d, p.id);
        return out(todo.length ? todo.map((t) => `${t.id}  ${t.title}${t.details ? `\n            ${t.details}` : ''}`).join('\n') : `No open tasks for ${p.name}.`, todo);
      }
      if (!open.length) return out('No tasks for all projects.', []);
      out(open.map((t) => {
        const need = d.projects.filter((p) => ops.taskApplies(t, p));
        const left = need.filter((p) => !t.results[p.id]);
        return `${t.id}  ${t.title}  · ${need.length - left.length} of ${need.length} projects handled${t.details ? `\n            ${t.details}` : ''}${left.length ? `\n            still to do: ${left.map((p) => p.name).join(', ')}` : ''}`;
      }).join('\n'), open);
    },
  
    'task-done'() {
      const t = write((d) => ops.finishTask(d, need(pos[0], 'task id'), need(pos[1], 'project'), { note: pos[2] || '', workId: flags.work || '' }, explicitAgent || (flags.work ? '' : agent)));
      out(`Done for that project: ${t.title}`, t);
    },
  
    'task-skip'() {
      const t = write((d) => ops.finishTask(d, need(pos[0], 'task id'), need(pos[1], 'project'), { note: need(pos[2], '"why"'), workId: flags.work || '', skip: true }, explicitAgent || (flags.work ? '' : agent)));
      out(`Skipped for that project: ${t.title}`, t);
    },
  
    'task-add'() {
      const t = write((d) => ops.addTask(d, { title: need(pos[0], '"title"'), details: typeof flags.details === 'string' ? flags.details : '', kind: flags.kind || 'all', includeNew: !flags.currentOnly }, agent));
      out(`${t.id}\nAdded for ${t.appliesTo.length} project${t.appliesTo.length === 1 ? '' : 's'}${t.includeNew ? ' and any added later' : ''}.`, t);
    },
  
    'ask-you'() {
      const a = write((d) => ops.askYou(d, need(pos[0], 'project'), need(pos[1], '"what you need"'), { workId: flags.work || '' }, explicitAgent || (flags.work ? '' : agent)));
      out(`${a.id}\nShown on the board under "Needs you". When it's done: pulse resolve ${a.id}`, a);
    },
  
    stop() {
      const w = write((d) => ops.stopWork(d, need(pos[0], 'work id'), pos[1] || '', explicitAgent));
      out(`Stopped: ${w.title}`, w);
    },
  
    set() {
      const f = {};
      for (const k of ['stage', 'note', 'url', 'client', 'clientType', 'tech', 'keywords', 'uiChanged', 'addFeature', 'removeFeature']) if (flags[k] !== undefined && flags[k] !== true) f[k] = flags[k];
      if (flags.addContact) f.addContact = { name: flags.addContact, channel: flags.channel, handle: flags.handle };
      if (!Object.keys(f).length) throw new ops.OpError('Nothing to change. Run `pulse help` for the options of `pulse set`.');
      const p = write((d) => ops.updateProject(d, need(pos[0], 'project'), f, agent));
      out(`Updated ${p.name}: ${STAGE_LABELS[p.stage]}${p.statusNote ? ` · ${p.statusNote}` : ''}`, p);
    },
  
    'new-project'() {
      const p = write((d) => ops.addProject(d, { name: need(pos[0], 'name'), type: flags.type || 'website', client: flags.client || '', clientType: flags.clientType || '', stage: flags.stage || 'not_started', url: flags.url || '', keywords: flags.keywords || '', tech: flags.tech || '', note: flags.note || '' }, agent));
      out(`Added ${p.name} (${p.id})`, p);
    },
  
    wait() {
      const b = write((d) => ops.waitOnClient(d, need(pos[0], 'project'), need(pos[1], '"what is needed"'), { workId: flags.work, contact: flags.contact, via: flags.via, askedOn: flags.askedOn, keepStage: Boolean(flags.keepStage) }, agent));
      out(`${b.id}\nWaiting on client: ${b.need}. Resolve with: pulse resolve ${b.id}`, b);
    },
  
    asked() {
      const b = write((d) => ops.askedAgain(d, need(pos[0], 'blocker id'), { on: flags.on || 'today' }, agent));
      out(`Recorded follow-up on ${b.sentAt}: ${b.need}`, b);
    },
  
    resolve() {
      const b = write((d) => ops.resolveWait(d, need(pos[0], 'blocker id'), pos[1] || '', agent));
      out(`Resolved: ${b.need || b.text}`, b);
    },
  
    request() {
      const r = write((d) => ops.addRequest(d, need(pos[0], 'project'), { title: need(pos[1], '"title"'), kind: flags.kind || 'new_feature', source: flags.source || 'own_idea', details: flags.details || '' }, agent));
      out(`${r.id}\nAdded request: ${r.title}`, r);
    },
  
    'request-status'() {
      const r = write((d) => ops.setRequestStatus(d, need(pos[0], 'request id'), need(pos[1], 'status'), agent));
      out(`${r.title}: ${r.status}`, r);
    },
  
    feature() {
      const f = write((d) => ops.addFeature(d, { name: need(pos[0], '"name"'), category: flags.category || 'feature', appliesTo: flags.applies || '', description: flags.description || '' }, agent));
      out(`Added feature ${f.name} (${f.id}). Mark projects with: pulse set <project> --add-feature ${f.id}`, f);
    },
  };
  

  try {
    const fn = commands[cmd];
    if (!fn) throw new ops.OpError(`Unknown command "${cmd}". Run \`pulse help\`.`);
    fn();
    return { output: printed.join('\n'), code: 0 };
  } catch (err) {
    return { output: `pulse: ${err.message}`, code: err instanceof ops.OpError ? 2 : 1 };
  }
}
