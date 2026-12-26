import { SEVERITY_FLOOR, type ScoreFactor } from "./score";
import type { CredentialType, IncidentStatus, Privilege } from "./types";

/** Turns an incident into sentences that someone outside security can follow. */

const OWNER: Record<Privilege, string> = {
  admin: "An admin’s",
  privileged: "A privileged user’s",
  standard: "A staff member’s",
};
const CREDENTIAL: Record<CredentialType, string> = {
  password: "password",
  api_key: "API key",
  cloud_key: "cloud key",
  session_token: "session token",
};

export function leakHeadline(privilege: Privilege | null, credentialType: CredentialType): string {
  return `${privilege ? OWNER[privilege] : "An unknown account’s"} ${CREDENTIAL[credentialType]} has leaked`;
}

/** Reads the stored score, so the words can never disagree with the number. */
export function stillWorks(factors: ScoreFactor[]): boolean {
  return factors.some((factor) => factor.key === "usable" && factor.points > 0);
}

function list(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function dangerSummary(input: {
  status: IncidentStatus;
  credentialType: CredentialType;
  factors: ScoreFactor[];
  /** True once containment has replaced the credential, even if other steps remain. */
  replaced: boolean;
  /** Names of the services the account can reach, or null when the account isn't in the directory. */
  reachable: string[] | null;
}): string {
  const thing = CREDENTIAL[input.credentialType];
  if (input.status === "contained") return `Locked down. Every step to shut out this ${thing} has succeeded.`;
  if (input.status === "dismissed") return "Dismissed. Someone decided this leak needs no action. The reason is in the history.";
  if (input.replaced) return "It has been replaced, so the stolen copy no longer works. Finish the remaining steps.";
  if (!stillWorks(input.factors)) {
    const score = input.factors.reduce((sum, factor) => sum + factor.points, 0);
    const why = score >= SEVERITY_FLOOR.high ? " It still ranks high because this account can open so much." : "";
    return `The ${thing} was changed after the leak and MFA is on, so the stolen copy should no longer work. Check for misuse before the change.${why}`;
  }
  if (input.reachable === null) return `The ${thing} may still work, and nobody knows what this account can open. Find its owner.`;
  const [first, second, ...rest] = input.reachable;
  const opens =
    input.reachable.length === 0
      ? ""
      : `. It opens ${rest.length === 0 ? list([first, second].filter(Boolean)) : `${input.reachable.length} systems, including ${first} and ${second}`}`;
  return `The stolen ${thing} may still work${opens}. Lock it down now.`;
}
