import type { ActionStatus, ActionType, AssetKind, CredentialType, IncidentStatus, Role, Severity } from "./domain/types";

export const SEVERITY_LABEL: Record<Severity, string> = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };
export const STATUS_LABEL: Record<IncidentStatus, string> = {
  open: "Open",
  investigating: "Investigating",
  contained: "Contained",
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
export const ACTION_STATUS_LABEL: Record<ActionStatus, string> = {
  recommended: "Recommended",
  pending_approval: "Waiting for approval",
  executing: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
};
export const ASSET_LABEL: Record<AssetKind, string> = {
  domain: "Domain",
  email_pattern: "Email pattern",
  service_identifier: "Service identifier",
};
export const ROLE_LABEL: Record<Role, string> = { analyst: "Analyst", approver: "Approver" };

export const EVENT_LABEL: Record<string, string> = {
  "feed.ingested": "Feed ingested",
  "incident.created": "Incident created",
  "incident.contained": "Incident contained",
  "incident.status_changed": "Status changed",
  "containment.requested": "Containment requested",
  "containment.approved": "Containment approved",
  "containment.rejected": "Containment rejected",
  "containment.retried": "Containment retried",
  "containment.succeeded": "Containment succeeded",
  "containment.failed": "Containment failed",
  "policy.changed": "Policy changed",
  "asset.added": "Asset added",
  "asset.removed": "Asset removed",
  "demo.reset": "Demo reset",
};

const ACTORS: Record<string, string> = {
  "demo-analyst": "Analyst",
  "demo-approver": "Approver",
  pipeline: "Pipeline",
  connector: "Connector (simulated)",
  "policy:auto-contain": "Automatic policy",
};
export const actorName = (id: string) => ACTORS[id] ?? id;

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const timeWithSeconds = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });
export const formatDate = (value: Date) => date.format(value);
export const formatTime = (value: Date, seconds = false) => (seconds ? timeWithSeconds : time).format(value);
export const formatNumber = (value: number) => value.toLocaleString("en-GB");
