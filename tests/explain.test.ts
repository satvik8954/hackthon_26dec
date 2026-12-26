import { describe, expect, it } from "vitest";
import { dangerSummary, leakHeadline } from "@/lib/domain/explain";
import { scoreExposure } from "@/lib/domain/score";

const now = new Date("2026-12-26T00:00:00Z");
const leakedAt = new Date("2026-12-20T00:00:00Z");
const factors = (mfaEnabled: boolean, changed: string) =>
  scoreExposure({
    identity: { privilege: "admin", mfaEnabled, lastPasswordChange: new Date(changed) },
    service: { name: "Cloud", criticality: "critical" },
    leakedAt,
    now,
  }).breakdown;
const usable = factors(false, "2025-01-01T00:00:00Z");
const dead = factors(true, "2026-12-25T00:00:00Z");

describe("plain-language explanations", () => {
  it("names whose credential leaked", () => {
    expect(leakHeadline("admin", "cloud_key")).toBe("An admin’s cloud key has leaked");
    expect(leakHeadline(null, "password")).toBe("An unknown account’s password has leaked");
  });

  it("urges action only while the credential may still work", () => {
    const base = { status: "open", replaced: false, credentialType: "cloud_key", reachable: ["Cloud", "Payments", "Wiki"] } as const;
    const live = dangerSummary({ ...base, reachable: [...base.reachable], factors: usable });
    expect(live).toBe("The stolen cloud key may still work. It opens 3 systems, including Cloud and Payments. Lock it down now.");
    const stale = dangerSummary({ ...base, reachable: [...base.reachable], factors: dead });
    expect(stale).toContain("should no longer work");
    expect(stale).not.toContain("Lock it down");
    expect(stale).toContain("still ranks high");
  });

  it("stops saying the credential works once it has been replaced", () => {
    const text = dangerSummary({ status: "investigating", credentialType: "cloud_key", factors: usable, replaced: true, reachable: ["Cloud"] });
    expect(text).toContain("no longer works");
    expect(text).not.toContain("may still work");
  });

  it("handles one service, none, and an account outside the directory", () => {
    const base = { status: "open", replaced: false, credentialType: "password", factors: usable } as const;
    expect(dangerSummary({ ...base, reachable: ["Email"] })).toContain("It opens Email.");
    expect(dangerSummary({ ...base, reachable: [] })).toBe("The stolen password may still work. Lock it down now.");
    expect(dangerSummary({ ...base, reachable: null })).toContain("Find its owner");
  });
});
