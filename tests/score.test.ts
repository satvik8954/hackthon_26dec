import { describe, expect, it } from "vitest";
import { recommendActions, requiresApproval, canApprove, canTransition } from "@/lib/domain/containment";
import { freshnessPoints, scoreExposure, severityFor } from "@/lib/domain/score";

const now = new Date("2026-12-26T00:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
const identity = { privilege: "admin", mfaEnabled: false, lastPasswordChange: daysAgo(100) } as const;
const service = { name: "Cloud production", criticality: "critical" } as const;

describe("severity boundaries", () => {
  it.each([
    [100, "critical"], [80, "critical"], [79, "high"], [60, "high"],
    [59, "medium"], [35, "medium"], [34, "low"], [0, "low"],
  ])("%i is %s", (score, severity) => expect(severityFor(score)).toBe(severity));
});

describe("freshness boundaries", () => {
  it.each([[0, 20], [7, 20], [7.01, 14], [30, 14], [30.01, 8], [365, 8], [365.01, 5]])(
    "%d days gives %i points",
    (age, points) => expect(freshnessPoints(age)).toBe(points),
  );
});

describe("scoreExposure", () => {
  it("reaches 100 for a fresh, usable admin key on a critical service", () => {
    const result = scoreExposure({ identity, service, leakedAt: daysAgo(1), now });
    expect(result).toMatchObject({ score: 100, severity: "critical" });
  });

  it("returns a breakdown that adds up to the score", () => {
    const { score, breakdown } = scoreExposure({ identity, service, leakedAt: daysAgo(40), now });
    expect(breakdown.map((factor) => factor.points)).toEqual([40, 25, 8, 15]);
    expect(breakdown.reduce((sum, factor) => sum + factor.points, 0)).toBe(score);
    expect(breakdown.reduce((sum, factor) => sum + factor.max, 0)).toBe(100);
  });

  it.each([
    ["MFA off, changed since", false, 1, 15],
    ["MFA on, unchanged", true, 100, 15],
    ["MFA on, changed since", true, 1, 0],
  ])("still usable: %s", (_name, mfaEnabled, changed, points) => {
    const { breakdown } = scoreExposure({
      identity: { privilege: "standard", mfaEnabled, lastPasswordChange: daysAgo(changed) },
      service,
      leakedAt: daysAgo(10),
      now,
    });
    expect(breakdown[3].points).toBe(points);
  });

  it("assumes the worst about usability for unknown accounts, without inflating privilege", () => {
    const { breakdown } = scoreExposure({ identity: null, service: null, leakedAt: daysAgo(1), now });
    expect(breakdown.map((factor) => factor.points)).toEqual([10, 5, 20, 15]);
  });
});

describe("containment rules", () => {
  it("always requires approval for critical incidents", () => {
    expect(requiresApproval("critical", true)).toBe(true);
    expect(requiresApproval("critical", false)).toBe(true);
    expect(requiresApproval("high", true)).toBe(false);
    expect(requiresApproval("low", false)).toBe(true);
  });

  it("only lets a different person with the approver role approve", () => {
    expect(canApprove({ id: "b", role: "approver" }, "a")).toBe(true);
    expect(canApprove({ id: "a", role: "approver" }, "a")).toBe(false);
    expect(canApprove({ id: "b", role: "analyst" }, "a")).toBe(false);
  });

  it("does not allow skipping or undoing states", () => {
    expect(canTransition("recommended", "succeeded")).toBe(false);
    expect(canTransition("succeeded", "executing")).toBe(false);
    expect(canTransition("failed", "executing")).toBe(true);
  });

  it("recommends MFA only when it is off", () => {
    const base = { credentialType: "password", severity: "high" } as const;
    expect(recommendActions({ ...base, identity: { mfaEnabled: false } })).toContain("enforce_mfa");
    expect(recommendActions({ ...base, identity: { mfaEnabled: true } })).not.toContain("enforce_mfa");
    expect(recommendActions({ ...base, identity: null })).not.toContain("enforce_mfa");
  });
});
