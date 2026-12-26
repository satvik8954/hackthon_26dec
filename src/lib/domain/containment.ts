import type { ActionStatus, ActionType, Actor, CredentialType, Role, Severity } from "./types";

/** Recorded as the approver when policy, not a person, allowed an action to run. */
export const POLICY_ACTOR = "policy:auto-contain";

export const ACTION_TRANSITIONS: Record<ActionStatus, readonly ActionStatus[]> = {
  recommended: ["pending_approval", "executing"],
  pending_approval: ["executing", "recommended"],
  executing: ["succeeded", "failed"],
  failed: ["executing"],
  succeeded: [],
};

export function canTransition(from: ActionStatus, to: ActionStatus): boolean {
  return ACTION_TRANSITIONS[from].includes(to);
}

/** Critical incidents always need a person. Others do too, unless the policy toggle is on. */
export function requiresApproval(severity: Severity, autoContain: boolean): boolean {
  return severity === "critical" || !autoContain;
}

export function recommendActions(input: {
  credentialType: CredentialType;
  severity: Severity;
  identity: { mfaEnabled: boolean } | null;
}): ActionType[] {
  const actions: ActionType[] = ["rotate_credential"];
  const sessionBearing = input.credentialType === "password" || input.credentialType === "session_token";
  if (input.severity !== "low" && (sessionBearing || input.severity === "critical")) {
    actions.push("invalidate_sessions");
  }
  if (input.identity && !input.identity.mfaEnabled) actions.push("enforce_mfa");
  actions.push("notify_owner");
  return actions;
}

export const PERMISSIONS = {
  "feed.ingest": ["analyst", "approver"],
  "demo.reset": ["analyst", "approver"],
  "incident.triage": ["analyst", "approver"],
  "incident.dismiss_critical": ["approver"],
  "containment.request": ["analyst"],
  "containment.approve": ["approver"],
  "containment.retry": ["analyst", "approver"],
  "policy.change": ["approver"],
  "asset.add": ["analyst", "approver"],
  "asset.remove": ["approver"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** Four-eyes rule: nobody approves their own request, whatever role they hold. */
export function canApprove(actor: Actor, requestedBy: string | null): boolean {
  return can(actor.role, "containment.approve") && actor.id !== requestedBy;
}
