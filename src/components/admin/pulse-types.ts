// Shape of the Pulse board as the admin reads it (GET /api/admin/pulse).
// The full schema lives in worker/pulse/lib/validate.js; only the fields the
// Pulse tab shows are typed here.

export type Stage =
  | "not_started"
  | "in_development"
  | "waiting_on_client"
  | "deployed_production"
  | "maintenance"
  | "adding_feature"
  | "bug_fixing"

export const STAGE_LABEL: Record<Stage, string> = {
  not_started: "Not started",
  in_development: "In development",
  waiting_on_client: "Waiting on client",
  deployed_production: "Live",
  maintenance: "Maintenance",
  adding_feature: "Adding a feature",
  bug_fixing: "Fixing bugs",
}

export const TYPE_LABEL: Record<string, string> = { website: "Website", mobile_app: "Mobile app" }

export interface PulseContact {
  id: string
  name: string
}

export interface PulseBlocker {
  id: string
  need: string
  contactId: string
  sentAt: string
  createdAt: string
  status: "open" | "resolved"
}

export interface PulseProject {
  id: string
  name: string
  client: string
  type: string
  stage: Stage
  statusNote: string
  url: string
  contacts: PulseContact[]
  blockers: PulseBlocker[]
  updatedAt: string
}

export interface PulseWork {
  id: string
  projectId: string
  title: string
  status: "active" | "waiting" | "paused" | "done" | "stopped"
  agent: string
  startedAt: string
  updatedAt: string
  endedAt: string
  latest: string
  summary: string
  context: string
  leftOff: string
  nextStep: string
}

export interface PulseAsk {
  id: string
  projectId: string
  text: string
  agent: string
  status: "open" | "done"
  createdAt: string
}

export interface PulseTask {
  id: string
  title: string
  details: string
  kind: "all" | "website" | "mobile_app"
  includeNew: boolean
  appliesTo: string[]
  status: "open" | "archived"
  createdAt: string
  results: Record<string, { state: "done" | "skipped"; at: string; agent: string; note: string }>
}

export interface PulseActivity {
  id: string
  at: string
  projectId: string
  agent: string
  type: string
  text: string
}

export interface PulseData {
  settings: { followUpAfterDays: number }
  projects: PulseProject[]
  work: PulseWork[]
  asks: PulseAsk[]
  tasks: PulseTask[]
  activity: PulseActivity[]
}
