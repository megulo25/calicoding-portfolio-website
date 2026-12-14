// Enumerations and labels shared by the server, the browser UI and the tests.
// Keep these in sync with docs/DATA.md.

export const STAGES = [
  'not_started',
  'in_development',
  'waiting_on_client',
  'deployed_production',
  'maintenance',
  'adding_feature',
  'bug_fixing',
];

export const STAGE_LABELS = {
  not_started: 'Not started',
  in_development: 'In development',
  waiting_on_client: 'Waiting on client',
  deployed_production: 'Deployed to production',
  maintenance: 'Maintenance',
  adding_feature: 'Adding feature',
  bug_fixing: 'Bug fixing',
};

export const PROJECT_TYPES = ['website', 'mobile_app'];
export const PROJECT_TYPE_LABELS = { website: 'Website', mobile_app: 'Mobile app' };

export const CHANNELS = ['sms', 'email', 'phone', 'other'];
export const CHANNEL_LABELS = { sms: 'SMS', email: 'Email', phone: 'Phone', other: 'Other' };

export const BLOCKER_STATUSES = ['open', 'resolved'];
export const CHANGELOG_TYPES = ['ui', 'feature', 'fix', 'other'];
export const CHANGELOG_LABELS = { ui: 'UI', feature: 'Feature', fix: 'Fix', other: 'Other' };

export const REQUEST_SOURCES = ['client_sms', 'own_idea', 'voice', 'feature_gap'];
export const REQUEST_SOURCE_LABELS = {
  client_sms: 'Client SMS',
  own_idea: 'My idea',
  voice: 'Voice',
  feature_gap: 'Feature gap',
};
export const REQUEST_KINDS = ['new_feature', 'bug_fix', 'maintenance'];
export const REQUEST_KIND_LABELS = { new_feature: 'New feature', bug_fix: 'Bug fix', maintenance: 'Maintenance' };
export const REQUEST_STATUSES = ['open', 'in_progress', 'waiting_on_client', 'done', 'declined'];
export const REQUEST_STATUS_LABELS = {
  open: 'Open',
  in_progress: 'In progress',
  waiting_on_client: 'Waiting on client',
  done: 'Done',
  declined: 'Declined',
};
export const OPEN_REQUEST_STATUSES = ['open', 'in_progress', 'waiting_on_client'];
export const CONFIDENCES = ['high', 'medium', 'low'];

export const FEATURE_CATEGORIES = ['feature', 'technology'];
export const SUGGESTION_STATUSES = ['proposed', 'accepted', 'rejected', 'done'];
export const GAP_DECISIONS = ['approved', 'dismissed', 'not_applicable', 'snoozed'];

export const REVIEW_STATUSES = [
  'unchecked',
  'up_to_date',
  'stale',
  'draft_requested',
  'draft_ready',
  'approved_for_publish',
  'published_manually',
  'dismissed',
];
export const REVIEW_STATUS_LABELS = {
  unchecked: 'Unchecked',
  up_to_date: 'Up to date',
  stale: 'Stale',
  draft_requested: 'Draft requested',
  draft_ready: 'Draft ready',
  approved_for_publish: 'Approved for publishing',
  published_manually: 'Published manually',
  dismissed: 'Dismissed',
};

export const DEFAULT_SETTINGS = { followUpAfterDays: 3, portfolioStaleAfterDays: 180 };

export const SCHEMA_VERSION = 1;
