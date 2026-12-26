import type { ActionStatus, ActionType, CredentialType } from "./types";

/**
 * Plays the thief: would the stolen copy still get in? This is a simulated
 * sign-in. It is decided by which lockdown steps have finished, not by
 * contacting a service, so a failed step shows up as a door left open.
 */
export interface ThiefAttempt {
  credentialWorks: boolean;
  /** Null when closing sessions isn't one of this incident's steps. */
  sessionWorks: boolean | null;
}

export function tryAsThief(input: {
  credentialType: CredentialType;
  /** False when the credential was already changed after the leak. */
  stillWorks: boolean;
  actions: readonly { type: ActionType; status: ActionStatus }[];
}): ThiefAttempt {
  const done = (type: ActionType) => input.actions.some((action) => action.type === type && action.status === "succeeded");
  // A stolen session token is itself the open session, so closing sessions kills it.
  const isSession = input.credentialType === "session_token";
  return {
    credentialWorks: input.stillWorks && !done("rotate_credential") && !(isSession && done("invalidate_sessions")),
    sessionWorks:
      isSession || !input.actions.some((action) => action.type === "invalidate_sessions") ? null : !done("invalidate_sessions"),
  };
}

export const thiefGotIn = (attempt: ThiefAttempt) => attempt.credentialWorks || attempt.sessionWorks === true;

const word = (works: boolean) => (works ? "accepted" : "refused");

/** The audit log is the only record of an attempt, so its wording is written and read here. */
export function describeAttempt({ credentialWorks, sessionWorks }: ThiefAttempt): string {
  return `Simulated: stolen copy ${word(credentialWorks)}${sessionWorks === null ? "" : `, open session ${word(sessionWorks)}`}`;
}

export function readAttempt(detail: string | null): ThiefAttempt | null {
  const match = /^Simulated: stolen copy (accepted|refused)(?:, open session (accepted|refused))?$/.exec(detail ?? "");
  if (!match) return null;
  return { credentialWorks: match[1] === "accepted", sessionWorks: match[2] ? match[2] === "accepted" : null };
}
