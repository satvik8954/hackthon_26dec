export const CREDENTIAL_TYPES = ["password", "api_key", "cloud_key", "session_token"] as const;
export type CredentialType = (typeof CREDENTIAL_TYPES)[number];

export const PRIVILEGES = ["admin", "privileged", "standard"] as const;
export type Privilege = (typeof PRIVILEGES)[number];

export const CRITICALITIES = ["critical", "high", "medium", "low"] as const;
export type Criticality = (typeof CRITICALITIES)[number];

export const SEVERITIES = ["critical", "high", "medium", "low"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const INCIDENT_STATUSES = ["open", "investigating", "contained", "dismissed"] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

/** Statuses that still need someone's attention. */
export const ACTIVE_STATUSES: readonly IncidentStatus[] = ["open", "investigating"];

export const ASSET_KINDS = ["domain", "email_pattern", "service_identifier"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export const ACTION_TYPES = [
  "rotate_credential",
  "invalidate_sessions",
  "enforce_mfa",
  "notify_owner",
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export const ACTION_STATUSES = [
  "recommended",
  "pending_approval",
  "executing",
  "succeeded",
  "failed",
] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];

export const ROLES = ["analyst", "approver"] as const;
export type Role = (typeof ROLES)[number];

export interface Actor {
  id: string;
  role: Role;
}

export interface Asset {
  id: number;
  kind: AssetKind;
  value: string;
}

export interface Identity {
  id: number;
  email: string;
  externalId: string | null;
  privilege: Privilege;
  mfaEnabled: boolean;
  lastPasswordChange: Date;
}

export interface Service {
  id: number;
  name: string;
  host: string;
  criticality: Criticality;
}
