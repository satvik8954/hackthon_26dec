import type { ActionStatus, ActionType, AssetKind, CredentialType, IncidentStatus, Role, Severity } from "./domain/types";

export const SEVERITY_LABEL: Record<Severity, string> = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };
export const STATUS_LABEL: Record<IncidentStatus, string> = {
  open: "Open",
  investigating: "Investigating",
  contained: "Locked down",
  dismissed: "Dismissed",
};
export const CREDENTIAL_LABEL: Record<CredentialType, string> = {
  password: "Password",
  api_key: "API key",
  cloud_key: "Cloud key",
  session_token: "Session token",
};
export const ACTION_LABEL: Record<ActionType, string> = {
  rotate_credential: "Rotate credential",
  invalidate_sessions: "Invalidate sessions",
  enforce_mfa: "Enforce MFA",
  notify_owner: "Notify owner",
};
/** What each step achieves, for readers who don't know the term. */
export const ACTION_HELP: Record<ActionType, string> = {
  rotate_credential: "Swap in a new one, so the leaked copy is useless",
  invalidate_sessions: "Sign out anyone using it right now",
  enforce_mfa: "Require a second step at sign-in",
  notify_owner: "Tell the account's owner what happened",
};
export const ACTION_STATUS_LABEL: Record<ActionStatus, string> = {
  recommended: "To do",
  pending_approval: "Needs approval",
  executing: "Running",
  succeeded: "Done",
  failed: "Failed",
};
export const ASSET_LABEL: Record<AssetKind, string> = {
  domain: "Domain",
  email_pattern: "Email pattern",
  service_identifier: "Service identifier",
};
export const ROLE_LABEL: Record<Role, string> = { analyst: "Analyst", approver: "Approver" };
/** What each person does, in the few words that fit under their name. */
export const ROLE_JOB: Record<Role, string> = { analyst: "Asks for the fix", approver: "Says yes or no" };

export const EVENT_LABEL: Record<string, string> = {
  "feed.ingested": "Feed ingested",
  "incident.created": "Incident created",
  "incident.contained": "Locked down",
  "incident.status_changed": "Status changed",
  "containment.requested": "Containment requested",
  "containment.approved": "Containment approved",
  "containment.rejected": "Containment rejected",
  "containment.retried": "Containment retried",
  "containment.succeeded": "Containment succeeded",
  "containment.failed": "Containment failed",
  "leak.tested": "Stolen copy tried",
  "policy.changed": "Policy changed",
  "asset.added": "Asset added",
  "asset.removed": "Asset removed",
  "demo.reset": "Demo reset",
};

const ACTORS: Record<string, string> = {
  "demo-analyst": "Analyst",
  "demo-approver": "Approver",
  pipeline: "LeakGuard",
  connector: "Connector (simulated)",
  "policy:auto-contain": "Automatic policy",
};
export const actorName = (id: string) => ACTORS[id] ?? id;
/** Audit details store actor ids. Readers get the names used everywhere else. */
export const readableDetail = (detail: string) => detail.replace(/\b(demo-analyst|demo-approver|pipeline|policy:auto-contain)\b/g, actorName);

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const timeWithSeconds = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });
export const formatDate = (value: Date) => date.format(value);
export const formatTime = (value: Date, seconds = false) => (seconds ? timeWithSeconds : time).format(value);
export const formatNumber = (value: number) => value.toLocaleString("en-GB");
