// Feature-gap analysis. Gap tickets are NOT stored: they are recomputed from
// the data every time (on load and on "Re-check"). Only my decisions on them
// (gapDecisions) are saved.
//
// Gap tickets are the single review queue for "this project could reuse that
// feature". Older hand-made suggestions (data.suggestions) are folded into
// the matching ticket as a note; approving or dismissing the ticket updates
// the suggestion's status too. Nothing here creates requests; approving a
// ticket is a separate, explicit, per-ticket action in the UI (approveGap).

import { OPEN_REQUEST_STATUSES } from './constants.js';
import { todayISO, dateOnly } from './dates.js';
import { newId, allIds } from './ids.js';

/** A project uses a feature if either side lists it. */
export function usesFeature(feature, project) {
  return (feature.usedIn || []).includes(project.id) || (project.features || []).includes(feature.id);
}

/** Projects using a feature (union of usedIn and project.features). */
export function usersOf(feature, projects) {
  return (projects || []).filter((p) => usesFeature(feature, p));
}

/**
 * Places where feature.usedIn and project.features disagree.
 * Returns [{ featureId, projectId, missingFrom: 'usedIn' | 'project.features' }].
 */
export function featureDisagreements(data) {
  const out = [];
  const projectIds = new Set((data.projects || []).map((p) => p.id));
  for (const f of data.features || []) {
    for (const p of data.projects || []) {
      const inUsed = (f.usedIn || []).includes(p.id);
      const inProj = (p.features || []).includes(f.id);
      if (inUsed && !inProj) out.push({ featureId: f.id, projectId: p.id, missingFrom: 'project.features' });
      if (!inUsed && inProj) out.push({ featureId: f.id, projectId: p.id, missingFrom: 'usedIn' });
    }
    for (const id of f.usedIn || []) {
      if (!projectIds.has(id)) out.push({ featureId: f.id, projectId: id, missingFrom: 'project' });
    }
  }
  return out;
}

/** One-click "Fix": make both sides list the feature (or drop an unknown project id). */
export function fixDisagreement(data, featureId, projectId) {
  const f = (data.features || []).find((x) => x.id === featureId);
  const p = (data.projects || []).find((x) => x.id === projectId);
  if (!f) return false;
  if (!p) {
    f.usedIn = (f.usedIn || []).filter((id) => id !== projectId);
    return true;
  }
  f.usedIn = f.usedIn || [];
  p.features = p.features || [];
  if (!f.usedIn.includes(projectId)) f.usedIn.push(projectId);
  if (!p.features.includes(featureId)) p.features.push(featureId);
  return true;
}

/** Set or clear a feature for a project on both sides at once. */
export function setFeatureUse(data, featureId, projectId, used) {
  const f = (data.features || []).find((x) => x.id === featureId);
  const p = (data.projects || []).find((x) => x.id === projectId);
  if (!f || !p) return;
  f.usedIn = (f.usedIn || []).filter((id) => id !== projectId);
  p.features = (p.features || []).filter((id) => id !== featureId);
  if (used) {
    f.usedIn.push(projectId);
    p.features.push(featureId);
  }
}

export function appliesToType(feature, type) {
  const list = Array.isArray(feature.appliesTo) && feature.appliesTo.length ? feature.appliesTo : ['website', 'mobile_app'];
  return list.includes(type);
}

export function ticketId(featureId, projectId) {
  return `gap:${featureId}:${projectId}`;
}

export function suggestedGapTitle(feature, project, sources) {
  const from = sources.map((s) => s.name);
  return `Add ${feature.name.charAt(0).toLowerCase() + feature.name.slice(1)} to ${project.name}${from.length ? `, as used in ${from.join(', ')}` : ''}`;
}

/** Latest decision per feature+project. */
function decisionMap(data) {
  const m = new Map();
  for (const d of data.gapDecisions || []) {
    const k = ticketId(d.featureId, d.projectId);
    const prev = m.get(k);
    if (!prev || String(d.decidedAt || '') >= String(prev.decidedAt || '')) m.set(k, d);
  }
  return m;
}

/**
 * Compute all gap tickets.
 * options: { today, showNotStarted = false, showTechnology = false }
 * Each ticket: { id, featureId, projectId, feature, project, sources[], sourceProjectIds[],
 *   status: 'suggested' | 'approved' | 'hidden', decision,
 *   alreadyProposed: null | {type: 'request', id}  (an open request already covers it),
 *   suggestion: null | suggestion record (a note I made earlier), projectBlocked, title }
 */
export function computeGaps(data, { today = todayISO(), showNotStarted = false, showTechnology = false } = {}) {
  const decisions = decisionMap(data);
  const tickets = [];
  const projects = data.projects || [];
  for (const feature of data.features || []) {
    if (feature.category === 'technology' && !showTechnology) continue;
    const sources = usersOf(feature, projects);
    if (!sources.length) continue;
    for (const project of projects) {
      if (usesFeature(feature, project)) continue;
      if (!appliesToType(feature, project.type)) continue;
      if (project.stage === 'not_started' && !showNotStarted) continue;
      const id = ticketId(feature.id, project.id);
      const decision = decisions.get(id) || null;
      let status = 'suggested';
      if (decision) {
        if (decision.decision === 'approved') status = 'approved';
        else if (decision.decision === 'dismissed' || decision.decision === 'not_applicable') status = 'hidden';
        else if (decision.decision === 'snoozed') status = dateOnly(decision.snoozeUntil) > today ? 'hidden' : 'suggested';
      }
      const suggestion = (data.suggestions || []).find(
        (s) => s.featureId === feature.id && s.toProjectId === project.id && (s.status === 'proposed' || s.status === 'accepted'),
      );
      const request = (data.requests || []).find(
        (r) => r.gapFeatureId === feature.id && r.projectId === project.id && OPEN_REQUEST_STATUSES.includes(r.status),
      );
      const alreadyProposed = status === 'suggested' && request ? { type: 'request', id: request.id } : null;
      tickets.push({
        id,
        featureId: feature.id,
        projectId: project.id,
        feature,
        project,
        sources,
        sourceProjectIds: sources.map((s) => s.id),
        status,
        decision,
        alreadyProposed,
        suggestion: suggestion || null,
        projectBlocked: project.stage === 'waiting_on_client',
        title: suggestedGapTitle(feature, project, sources),
      });
    }
  }
  return tickets;
}

/** Open (actionable) tickets: suggested and not already proposed. */
export function openGapTickets(tickets) {
  return tickets.filter((t) => t.status === 'suggested' && !t.alreadyProposed);
}

/** Record a decision for a ticket, replacing earlier ones for the same feature+project. */
export function decideGap(data, featureId, projectId, decision, { note = '', snoozeUntil = '', requestId = '', today = todayISO() } = {}) {
  data.gapDecisions = (data.gapDecisions || []).filter((d) => !(d.featureId === featureId && d.projectId === projectId));
  const rec = {
    id: newId('gapd', null, allIds(data)),
    featureId,
    projectId,
    decision,
    snoozeUntil: decision === 'snoozed' ? snoozeUntil : '',
    note,
    requestId: decision === 'approved' ? requestId : '',
    decidedAt: today,
  };
  data.gapDecisions.push(rec);
  // Keep any earlier suggestion for the same feature + project in step.
  if (decision !== 'snoozed') {
    for (const s of data.suggestions || []) {
      if (s.featureId === featureId && s.toProjectId === projectId && (s.status === 'proposed' || s.status === 'accepted')) {
        s.status = decision === 'approved' ? 'accepted' : 'rejected';
      }
    }
  }
  return rec;
}

/** "Restore": remove the decision so the ticket is suggested again. */
export function restoreGap(data, featureId, projectId) {
  data.gapDecisions = (data.gapDecisions || []).filter((d) => !(d.featureId === featureId && d.projectId === projectId));
}

/**
 * Approve ONE ticket. Called only from the per-ticket confirmation dialog.
 * Creates exactly one request (source feature_gap, status open) and an
 * approved decision. Never starts work.
 */
export function approveGap(data, ticket, { title, kind = 'new_feature', details = '', today = todayISO(), now } = {}) {
  if (!ticket || !ticket.featureId || !ticket.projectId) throw new Error('approveGap needs a single ticket');
  const request = {
    id: newId('req', null, allIds(data)),
    projectId: ticket.projectId,
    source: 'feature_gap',
    kind,
    title: title || ticket.title,
    details,
    status: 'open',
    blockerId: '',
    createdAt: now || new Date().toISOString(),
    gapFeatureId: ticket.featureId,
    gapSourceProjectIds: [...ticket.sourceProjectIds],
  };
  data.requests = data.requests || [];
  data.requests.push(request);
  const decision = decideGap(data, ticket.featureId, ticket.projectId, 'approved', { requestId: request.id, today });
  return { request, decision };
}
