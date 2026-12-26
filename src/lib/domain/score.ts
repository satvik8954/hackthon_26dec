import type { Criticality, Privilege, Severity } from "./types";

export const PRIVILEGE_POINTS: Record<Privilege, number> = { admin: 40, privileged: 25, standard: 10 };
export const CRITICALITY_POINTS: Record<Criticality, number> = { critical: 25, high: 18, medium: 10, low: 5 };
export const USABLE_POINTS = 15;
export const SEVERITY_FLOOR = { critical: 80, high: 60, medium: 35, low: 0 } as const;

const DAY_MS = 86_400_000;

export interface ScoreFactor {
  key: "privilege" | "service" | "freshness" | "usable";
  label: string;
  points: number;
  max: number;
  reason: string;
}

export interface ScoreResult {
  score: number;
  severity: Severity;
  breakdown: ScoreFactor[];
}

export interface ScoreInput {
  /** null when the account is on a monitored asset but not in the directory. */
  identity: { privilege: Privilege; mfaEnabled: boolean; lastPasswordChange: Date } | null;
  service: { name: string; criticality: Criticality } | null;
  leakedAt: Date;
  now: Date;
}

export function severityFor(score: number): Severity {
  if (score >= SEVERITY_FLOOR.critical) return "critical";
  if (score >= SEVERITY_FLOOR.high) return "high";
  if (score >= SEVERITY_FLOOR.medium) return "medium";
  return "low";
}

export function freshnessPoints(ageDays: number): number {
  if (ageDays <= 7) return 20;
  if (ageDays <= 30) return 14;
  if (ageDays <= 365) return 8;
  return 5;
}

function describeAge(ageDays: number): string {
  if (ageDays < 1) return "Leaked within the last day";
  const days = Math.floor(ageDays);
  return `Leaked ${days} ${days === 1 ? "day" : "days"} ago`;
}

function usableFactor(identity: ScoreInput["identity"], leakedAt: Date): ScoreFactor {
  const base = { key: "usable", label: "Still usable", max: USABLE_POINTS } as const;
  if (!identity) {
    return { ...base, points: USABLE_POINTS, reason: "Not in the directory, so assumed usable" };
  }
  const reasons: string[] = [];
  if (!identity.mfaEnabled) reasons.push("MFA is off");
  if (identity.lastPasswordChange <= leakedAt) reasons.push("credential unchanged since the leak");
  if (reasons.length === 0) {
    return { ...base, points: 0, reason: "MFA is on and the credential changed after the leak" };
  }
  const text = reasons.join(" and ");
  return { ...base, points: USABLE_POINTS, reason: text[0].toUpperCase() + text.slice(1) };
}

export function scoreExposure({ identity, service, leakedAt, now }: ScoreInput): ScoreResult {
  const ageDays = Math.max(0, (now.getTime() - leakedAt.getTime()) / DAY_MS);
  const privilege = identity?.privilege ?? "standard";
  const criticality = service?.criticality ?? "low";

  const breakdown: ScoreFactor[] = [
    {
      key: "privilege",
      label: "Privilege",
      points: PRIVILEGE_POINTS[privilege],
      max: 40,
      reason: identity ? `${capitalise(privilege)} account` : "Not in the directory, scored as standard",
    },
    {
      key: "service",
      label: "Service criticality",
      points: CRITICALITY_POINTS[criticality],
      max: 25,
      reason: service
        ? `${service.name} is rated ${criticality}`
        : "Service not recognised, scored as low",
    },
    {
      key: "freshness",
      label: "Freshness",
      points: freshnessPoints(ageDays),
      max: 20,
      reason: describeAge(ageDays),
    },
    usableFactor(identity, leakedAt),
  ];

  const score = breakdown.reduce((sum, factor) => sum + factor.points, 0);
  return { score, severity: severityFor(score), breakdown };
}

function capitalise(text: string): string {
  return text[0].toUpperCase() + text.slice(1);
}
