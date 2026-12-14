// Waiting-on-client blockers: pure-ish helpers that operate on the dataset.
//
// Mutating helpers change the `data` object passed in (the UI always passes
// a cloned working copy and only commits it after a successful save), and
// return a small result object describing what happened.
//
// Rules implemented here (see docs/DATA.md, "Blocker consistency rules"):
//  * Entering waiting_on_client records stageBeforeWaiting.
//  * A project in waiting_on_client must have >= 1 open blocker.
//  * Resolving the last open blocker can return the project to stageBeforeWaiting.
//  * A request linked to an open blocker has status waiting_on_client.

import { daysBetween, dateOnly, todayISO } from './dates.js';
import { newId, allIds } from './ids.js';

export const FALLBACK_STAGE = 'in_development';

export function findProject(data, projectId) {
  return (data.projects || []).find((p) => p.id === projectId) || null;
}

export function openBlockers(project) {
  return (project?.blockers || []).filter((b) => b.status === 'open');
}

/** Days a blocker has been waiting: today minus sentAt (or createdAt). */
export function daysWaiting(blocker, today = todayISO()) {
  const start = dateOnly(blocker.sentAt) || dateOnly(blocker.createdAt);
  if (!start) return 0;
  return Math.max(0, daysBetween(start, today));
}

export function isFollowUpDue(blocker, settings, today = todayISO()) {
  if (blocker.status !== 'open') return false;
  const after = Number(settings?.followUpAfterDays ?? 3);
  return daysWaiting(blocker, today) >= after;
}

/** Every open blocker across all projects, longest-waiting first. */
export function allOpenBlockers(data, today = todayISO()) {
  const rows = [];
  for (const project of data.projects || []) {
    for (const blocker of openBlockers(project)) {
      const contact = (project.contacts || []).find((c) => c.id === blocker.contactId) || null;
      rows.push({
        project,
        blocker,
        contact,
        days: daysWaiting(blocker, today),
        followUpDue: isFollowUpDue(blocker, data.settings, today),
      });
    }
  }
  rows.sort((a, b) => b.days - a.days || a.project.name.localeCompare(b.project.name));
  return rows;
}

/**
 * Change a project's stage, keeping stageBeforeWaiting consistent.
 * Entering waiting_on_client records the previous stage; leaving it clears
 * the record. (The UI requires a blocker before entering waiting; see
 * addBlocker which does both in one step.)
 */
export function setStage(data, projectId, stage, now = new Date().toISOString()) {
  const project = findProject(data, projectId);
  if (!project) throw new Error(`Unknown project ${projectId}`);
  if (project.stage === stage) return { changed: false };
  if (stage === 'waiting_on_client') {
    project.stageBeforeWaiting = project.stage;
  } else {
    project.stageBeforeWaiting = '';
  }
  project.stage = stage;
  project.updatedAt = now;
  return { changed: true };
}

/**
 * Add a blocker to a project.
 * input: { need (required), contactId?, newContact?: {name, channel, handle?},
 *          sentAt?, sentVia?, requestId? }
 * options: { moveToWaiting = true, today }
 * Returns { blocker, contact, movedToWaiting }.
 */
export function addBlocker(data, projectId, input, { moveToWaiting = true, today = todayISO(), now } = {}) {
  const project = findProject(data, projectId);
  if (!project) throw new Error(`Unknown project ${projectId}`);
  const need = String(input.need || '').trim();
  if (!need) throw new Error('A blocker needs a short description of what is needed.');
  const ids = allIds(data);
  project.contacts = project.contacts || [];
  project.blockers = project.blockers || [];

  let contactId = input.contactId || '';
  let contact = null;
  if (input.newContact && String(input.newContact.name || '').trim()) {
    contact = {
      id: newId('contact', `${project.id.replace(/^proj-/, '')}-${input.newContact.name}`, ids),
      name: String(input.newContact.name).trim(),
      channel: input.newContact.channel || 'other',
      handle: input.newContact.handle || '',
    };
    project.contacts.push(contact);
    ids.add(contact.id);
    contactId = contact.id;
  } else if (contactId) {
    contact = project.contacts.find((c) => c.id === contactId) || null;
  }

  const blocker = {
    id: newId('blk', null, ids),
    need,
    contactId,
    sentAt: input.sentAt === undefined ? today : input.sentAt || '',
    sentVia: input.sentVia || '',
    requestId: input.requestId || '',
    status: 'open',
    createdAt: today,
    resolvedAt: '',
    resolutionNote: '',
  };
  project.blockers.push(blocker);

  if (blocker.requestId) {
    const req = (data.requests || []).find((r) => r.id === blocker.requestId);
    if (req) {
      req.status = 'waiting_on_client';
      req.blockerId = blocker.id;
    }
  }

  let movedToWaiting = false;
  if (moveToWaiting && project.stage !== 'waiting_on_client') {
    setStage(data, projectId, 'waiting_on_client', now);
    movedToWaiting = true;
  }
  project.updatedAt = now || new Date().toISOString();
  return { blocker, contact, movedToWaiting };
}

/**
 * Resolve a blocker.
 * options: { note, restoreStage = true, requestStatus = 'open', today }
 * Returns { wasLast, restoredStage, request }.
 */
export function resolveBlocker(
  data,
  projectId,
  blockerId,
  { note = '', restoreStage = true, requestStatus = 'open', today = todayISO(), now } = {},
) {
  const project = findProject(data, projectId);
  if (!project) throw new Error(`Unknown project ${projectId}`);
  const blocker = (project.blockers || []).find((b) => b.id === blockerId);
  if (!blocker) throw new Error(`Unknown blocker ${blockerId}`);
  blocker.status = 'resolved';
  blocker.resolvedAt = today;
  blocker.resolutionNote = note || '';

  // Move a linked request back out of waiting_on_client.
  let request = null;
  for (const req of data.requests || []) {
    if (req.blockerId === blockerId || (blocker.requestId && req.id === blocker.requestId)) {
      if (req.status === 'waiting_on_client') req.status = requestStatus === 'in_progress' ? 'in_progress' : 'open';
      if (req.blockerId === blockerId) req.blockerId = '';
      request = req;
    }
  }

  const wasLast = openBlockers(project).length === 0;
  let restoredStage = '';
  if (wasLast && restoreStage && project.stage === 'waiting_on_client') {
    restoredStage = project.stageBeforeWaiting || FALLBACK_STAGE;
    project.stage = restoredStage;
    project.stageBeforeWaiting = '';
  }
  project.updatedAt = now || new Date().toISOString();
  return { wasLast, restoredStage, request };
}

/** "Mark followed up today": only updates sentAt. Never sends anything. */
export function markFollowedUp(data, projectId, blockerId, today = todayISO()) {
  const project = findProject(data, projectId);
  const blocker = project && (project.blockers || []).find((b) => b.id === blockerId);
  if (!blocker) throw new Error(`Unknown blocker ${blockerId}`);
  blocker.sentAt = today;
  project.updatedAt = new Date().toISOString();
  return blocker;
}

/** Consistency warnings for hand-edited data (never throws). */
export function blockerWarnings(data) {
  const warnings = [];
  const reqById = new Map((data.requests || []).map((r) => [r.id, r]));
  for (const p of data.projects || []) {
    const open = openBlockers(p);
    if (p.stage === 'waiting_on_client' && open.length === 0) {
      warnings.push(`Project "${p.name}" is Waiting on client but has no open blocker.`);
    }
    if (p.stage === 'waiting_on_client' && !p.stageBeforeWaiting) {
      warnings.push(`Project "${p.name}" is Waiting on client but stageBeforeWaiting is empty (will return to "In development").`);
    }
    // A project can be in development while some items wait on the client (parallel work), so
    // open blockers with another stage are normal and not warned about.
    for (const b of p.blockers || []) {
      if (b.contactId && !(p.contacts || []).some((c) => c.id === b.contactId)) {
        warnings.push(`Blocker "${b.need}" on "${p.name}" refers to unknown contact ${b.contactId}.`);
      }
      if (b.requestId && !reqById.has(b.requestId)) {
        warnings.push(`Blocker "${b.need}" on "${p.name}" refers to unknown request ${b.requestId}.`);
      }
    }
  }
  for (const r of data.requests || []) {
    if (r.status === 'waiting_on_client') {
      const blocker = findBlockerById(data, r.blockerId);
      if (!blocker || blocker.blocker.status !== 'open') {
        warnings.push(`Request "${r.title}" is Waiting on client but is not linked to an open blocker.`);
      }
    }
  }
  return warnings;
}

export function findBlockerById(data, blockerId) {
  if (!blockerId) return null;
  for (const project of data.projects || []) {
    const blocker = (project.blockers || []).find((b) => b.id === blockerId);
    if (blocker) return { project, blocker };
  }
  return null;
}
