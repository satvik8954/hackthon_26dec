import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { connectPglite, connectPostgres, type Database } from "@/lib/db/client";
import { auditLog, containmentActions, incidents, rawExposures } from "@/lib/db/schema";
import { seedIfEmpty } from "@/lib/db/seed";
import { buildDemoFeed, FEED_SIZE } from "@/lib/demo/feed";
import { addAsset, removeAsset } from "@/lib/services/assets";
import {
  approveContainment,
  rejectContainment,
  requestContainment,
  retryContainment,
  runAutomatically,
  setAutoContain,
  testLeak,
  triageIncident,
} from "@/lib/services/containment";
import { connectors } from "@/lib/services/connectors";
import { PermissionError, UserError } from "@/lib/services/errors";
import { ingestFeed, resetDemo, simulateBreach } from "@/lib/services/ingest";
import { getDashboard, getIncident, listIncidents } from "@/lib/services/queries";

/**
 * Runs against in-memory Postgres (PGlite) by default. Set TEST_DATABASE_URL to
 * a migrated, disposable database to run the same tests on a real server.
 */
const analyst = { id: "demo-analyst", role: "analyst" } as const;
const approver = { id: "demo-approver", role: "approver" } as const;
const options = { hmacKey: "test-key", now: new Date() };

let db: Database;
let close: () => Promise<void>;

beforeAll(async () => {
  const url = process.env.TEST_DATABASE_URL;
  ({ db, close } = url ? await connectPostgres(url) : await connectPglite());
  await seedIfEmpty(db);
});
afterAll(() => close());
beforeEach(() => resetDemo(db, approver));

const bySeverity = async (severity: "critical" | "high" | "medium" | "low") =>
  (await listIncidents(db, { severity })).rows;
const actionsOf = (incidentId: number) =>
  db.select().from(containmentActions).where(eq(containmentActions.incidentId, incidentId)).orderBy(asc(containmentActions.id));

describe("demo feed", () => {
  it("is deterministic and the promised size", () => {
    expect(buildDemoFeed(options.now)).toEqual(buildDemoFeed(options.now));
    expect(buildDemoFeed(options.now)).toHaveLength(FEED_SIZE);
  });

  it("turns 500 records into 12 incidents with one critical", async () => {
    const result = await simulateBreach(db, analyst, options);
    expect(result).toMatchObject({ received: 500, added: 500, created: 12 });
    const dashboard = await getDashboard(db);
    expect(dashboard).toMatchObject({ rawTotal: 500, incidentTotal: 12, openCriticals: 1 });
    expect(dashboard.noiseReduction).toBeCloseTo(97.6);
    expect((await listIncidents(db, {})).rows.map((row) => row.score)).toEqual([100, 79, 78, 63, 63, 58, 51, 49, 40, 35, 25, 20]);
  });

  it("raises nothing for near-miss domains", async () => {
    await simulateBreach(db, analyst, options);
    const { rows } = await listIncidents(db, {});
    for (const row of rows) expect(row.identifier).toMatch(/[@.](acme|acmepay|contractors\.partner)\.example$|^github:acme-org\//);
  });
});

describe("idempotent ingest", () => {
  it("changes nothing when the same feed arrives again", async () => {
    await simulateBreach(db, analyst, options);
    const before = await db.select().from(incidents).orderBy(asc(incidents.id));
    const again = await simulateBreach(db, analyst, options);
    expect(again).toMatchObject({ added: 0, created: 0, updated: 0 });
    expect(await db.select().from(incidents).orderBy(asc(incidents.id))).toEqual(before);
  });

  it("updates last seen and source count when a new source repeats a leak", async () => {
    const record = {
      source: "First source", recordId: "1", identifier: "sam.whitfield@acme.example",
      credentialType: "password", secret: "zz-fake-demo-value-0000", service: "crm.acme.example",
      leakedAt: new Date(options.now.getTime() - 40 * 86_400_000).toISOString(),
    };
    await ingestFeed(db, analyst, { name: "one", records: [record] }, options);
    const later = new Date(options.now.getTime() - 86_400_000);
    const result = await ingestFeed(
      db, analyst,
      { name: "two", records: [{ ...record, source: "Second source", identifier: "SAM.Whitfield+x@acme.example", leakedAt: later.toISOString() }] },
      options,
    );
    expect(result).toMatchObject({ created: 0, updated: 1 });
    const rows = await db.select().from(incidents);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ sourceCount: 2, lastSeen: later });
  });

  it("creates no duplicates when two people simulate at once", async () => {
    await Promise.all([simulateBreach(db, analyst, options), simulateBreach(db, approver, options)]);
    expect(await getDashboard(db)).toMatchObject({ rawTotal: 500, incidentTotal: 12 });
  });

  it("stores no plaintext secret anywhere", async () => {
    await simulateBreach(db, analyst, options);
    const secrets = buildDemoFeed(options.now).map((record) => record.secret).filter(Boolean);
    const dump = JSON.stringify([
      await db.select().from(rawExposures), await db.select().from(incidents), await db.select().from(auditLog),
    ]);
    expect(secrets.some((secret) => dump.includes(secret))).toBe(false);
    expect(dump).not.toContain("fake-demo-value");
  });
});

describe("approval", () => {
  beforeEach(async () => void (await simulateBreach(db, analyst, options)));

  it("takes a critical incident from request to contained, with an audit trail", async () => {
    const [critical] = await bySeverity("critical");
    expect(await requestContainment(db, analyst, critical.id)).toEqual({ requested: 4, ran: false });
    expect((await actionsOf(critical.id)).every((action) => action.status === "pending_approval")).toBe(true);

    expect(await approveContainment(db, approver, critical.id)).toEqual({ succeeded: 4, failed: 0 });
    const detail = await getIncident(db, critical.id);
    expect(detail?.incident.status).toBe("contained");
    expect(detail?.history.map((entry) => entry.action)).toEqual(
      expect.arrayContaining(["incident.created", "containment.requested", "containment.approved", "containment.succeeded", "incident.contained"]),
    );
    expect((await getDashboard(db)).openCriticals).toBe(0);
  });

  it("lets the thief in before the lockdown and refuses them after it", async () => {
    await simulateBreach(db, analyst, options);
    const [incident] = await bySeverity("critical");
    expect(await testLeak(db, analyst, incident.id)).toBe(true);
    await requestContainment(db, analyst, incident.id);
    expect(await testLeak(db, analyst, incident.id)).toBe(true); // asking changes nothing yet
    await approveContainment(db, approver, incident.id);
    expect(await testLeak(db, analyst, incident.id)).toBe(false);
    const tries = await db.select().from(auditLog).where(eq(auditLog.action, "leak.tested")).orderBy(asc(auditLog.id));
    expect(tries.slice(-3).map(({ detail }) => detail)).toEqual([
      "Simulated: stolen copy accepted, open session accepted",
      "Simulated: stolen copy accepted, open session accepted",
      "Simulated: stolen copy refused, open session refused",
    ]);
  });

  it("refuses an analyst who tries to approve", async () => {
    const [critical] = await bySeverity("critical");
    await requestContainment(db, analyst, critical.id);
    await expect(approveContainment(db, analyst, critical.id)).rejects.toThrow(PermissionError);
    expect((await actionsOf(critical.id)).some((action) => action.attempts > 0)).toBe(false);
  });

  it("does not run anything that was never requested", async () => {
    const [critical] = await bySeverity("critical");
    expect(await approveContainment(db, approver, critical.id)).toEqual({ succeeded: 0, failed: 0 });
  });

  it("blocks unapproved execution in the database itself", async () => {
    const [critical] = await bySeverity("critical");
    await expect(
      db.update(containmentActions).set({ status: "executing" }).where(eq(containmentActions.incidentId, critical.id)),
    ).rejects.toThrow();
  });

  it("runs each action once when approved twice at the same time", async () => {
    const [critical] = await bySeverity("critical");
    await requestContainment(db, analyst, critical.id);
    await Promise.all([approveContainment(db, approver, critical.id), approveContainment(db, approver, critical.id)]);
    expect((await actionsOf(critical.id)).map((action) => action.attempts)).toEqual([1, 1, 1, 1]);
  });

  it("returns a rejected action to recommended", async () => {
    const [critical] = await bySeverity("critical");
    await requestContainment(db, analyst, critical.id);
    const [first] = await actionsOf(critical.id);
    await rejectContainment(db, approver, critical.id, first.id);
    expect((await actionsOf(critical.id))[0]).toMatchObject({ status: "recommended", requestedBy: null });
  });

  it("shows a connector failure and recovers on retry", async () => {
    const incident = (await bySeverity("high")).find((row) => row.serviceHost === "vpn.acme.example")!;
    await requestContainment(db, analyst, incident.id);
    expect((await approveContainment(db, approver, incident.id)).failed).toBe(1);
    expect((await getIncident(db, incident.id))?.incident.status).toBe("investigating");

    const failed = (await actionsOf(incident.id)).find((action) => action.status === "failed")!;
    expect(failed.result).toContain("timed out");
    expect(await retryContainment(db, analyst, incident.id, failed.id)).toBe("succeeded");
    expect((await getIncident(db, incident.id))?.incident.status).toBe("contained");
    await expect(retryContainment(db, analyst, incident.id, failed.id)).rejects.toThrow(UserError);
  });
});

describe("automatic containment policy", () => {
  it("can only be changed by an approver", async () => {
    await expect(setAutoContain(db, analyst, true)).rejects.toThrow(PermissionError);
  });

  it("runs lower severities on ingest but leaves the critical one for a person", async () => {
    await setAutoContain(db, approver, true);
    await simulateBreach(db, analyst, options);
    const [critical] = await bySeverity("critical");
    expect(critical.status).toBe("open");
    expect((await actionsOf(critical.id)).every((action) => action.status === "recommended")).toBe(true);
    expect((await bySeverity("low")).every((row) => row.status === "contained")).toBe(true);
    // Even an explicit request on the critical one still waits.
    expect(await requestContainment(db, analyst, critical.id)).toMatchObject({ ran: false });
  });
});

describe("containment safeguards", () => {
  const vpnLeak = (daysAgo: number, recordId: string) => ({
    source: "Paste", recordId, identifier: "nadia.okafor@acme.example", credentialType: "password",
    secret: "zz-fake-demo-value-0001", service: "vpn.acme.example",
    leakedAt: new Date(options.now.getTime() - daysAgo * 86_400_000).toISOString(),
  });
  const send = (record: object) => ingestFeed(db, analyst, { name: "one", records: [record] }, options);

  it("asks a person when a leak turns critical after policy already ran it", async () => {
    await setAutoContain(db, approver, true);
    await send(vpnLeak(20, "1"));
    const [before] = (await listIncidents(db, {})).rows;
    expect(before).toMatchObject({ severity: "high", status: "open" });
    await send(vpnLeak(0.01, "2"));
    expect((await listIncidents(db, {})).rows[0].severity).toBe("critical");

    const failed = (await actionsOf(before.id)).find((action) => action.status === "failed")!;
    expect(await retryContainment(db, analyst, before.id, failed.id)).toBe("needs_approval");
    expect((await actionsOf(before.id)).find((action) => action.id === failed.id)).toMatchObject({
      status: "pending_approval", requestedBy: analyst.id, approvedBy: null, attempts: 1,
    });
    expect((await getIncident(db, before.id))?.incident.status).not.toBe("contained");
    expect(await approveContainment(db, approver, before.id)).toEqual({ succeeded: 1, failed: 0 });
    expect((await getIncident(db, before.id))?.incident.status).toBe("contained");
  });

  it("counts an approver's own retry as the approval", async () => {
    await setAutoContain(db, approver, true);
    await send(vpnLeak(20, "1"));
    await send(vpnLeak(0.01, "2"));
    const [incident] = (await listIncidents(db, {})).rows;
    const failed = (await actionsOf(incident.id)).find((action) => action.status === "failed")!;
    expect(await retryContainment(db, approver, incident.id, failed.id)).toBe("succeeded");
    expect((await actionsOf(incident.id)).find((action) => action.id === failed.id)?.approvedBy).toBe(approver.id);
  });

  it("does not run automatically on a leak someone has dismissed", async () => {
    await send(vpnLeak(20, "1"));
    const [incident] = (await listIncidents(db, {})).rows;
    await triageIncident(db, analyst, incident.id, "dismissed", "Old test account");
    await setAutoContain(db, approver, true);
    await runAutomatically(db, [incident.id]);
    expect((await actionsOf(incident.id)).every((action) => action.status === "recommended")).toBe(true);
  });

  it("refuses to let the requester approve, whatever role they hold", async () => {
    await send(vpnLeak(1, "1"));
    const [incident] = (await listIncidents(db, {})).rows;
    await requestContainment(db, analyst, incident.id);
    await expect(approveContainment(db, { id: analyst.id, role: "approver" }, incident.id)).rejects.toThrow("requested yourself");
  });

  it("only takes over a running action once its worker is long gone", async () => {
    await send(vpnLeak(1, "1"));
    const [incident] = (await listIncidents(db, {})).rows;
    await requestContainment(db, analyst, incident.id);
    const [action] = await actionsOf(incident.id);
    const running = (updatedAt: Date) =>
      db.update(containmentActions).set({ status: "executing", approvedBy: approver.id, attempts: 1, updatedAt }).where(eq(containmentActions.id, action.id));
    await running(new Date());
    await expect(retryContainment(db, analyst, incident.id, action.id)).rejects.toThrow("still running");
    await running(new Date(Date.now() - 61_000));
    expect(await retryContainment(db, analyst, incident.id, action.id)).toBe("succeeded");
  });

  it("ignores a connector answer that arrives after the action has moved on", async () => {
    await send(vpnLeak(1, "1"));
    const [incident] = (await listIncidents(db, {})).rows;
    await requestContainment(db, analyst, incident.id);
    const [action] = await actionsOf(incident.id);
    const slow = vi.spyOn(connectors, action.type).mockImplementation(async () => {
      await db.update(containmentActions).set({ status: "pending_approval", approvedBy: null }).where(eq(containmentActions.id, action.id));
      return { ok: true, message: "late" };
    });
    await approveContainment(db, approver, incident.id, [action.id]);
    slow.mockRestore();
    expect((await actionsOf(incident.id))[0]).toMatchObject({ status: "pending_approval", result: null });
  });

  it("survives resets racing approvals", async () => {
    for (let round = 0; round < 5; round++) {
      await send(vpnLeak(1, "1"));
      const [incident] = (await listIncidents(db, {})).rows;
      await requestContainment(db, analyst, incident.id);
      const [approval, reset] = await Promise.allSettled([approveContainment(db, approver, incident.id), resetDemo(db, approver)]);
      expect(reset.status).toBe("fulfilled");
      if (approval.status === "rejected") expect(approval.reason).toBeInstanceOf(UserError);
    }
  });
});

describe("triage, assets and audit", () => {
  it("lets only an approver dismiss a critical incident", async () => {
    await simulateBreach(db, analyst, options);
    const [critical] = await bySeverity("critical");
    await expect(triageIncident(db, analyst, critical.id, "dismissed", "Test key")).rejects.toThrow(PermissionError);
    await expect(triageIncident(db, approver, critical.id, "contained")).rejects.toThrow(UserError);
    await expect(triageIncident(db, approver, critical.id, "dismissed")).rejects.toThrow("safe to ignore");
    await triageIncident(db, approver, critical.id, "dismissed", "Test key");
    await expect(requestContainment(db, analyst, critical.id)).rejects.toThrow(UserError);
  });

  it("normalises assets, rejects duplicates and refuses real domains", async () => {
    expect(await addAsset(db, analyst, { kind: "domain", value: " Globex.Example " })).toBe("globex.example");
    await expect(addAsset(db, analyst, { kind: "domain", value: "globex.example" })).rejects.toThrow("already monitored");
    await expect(addAsset(db, analyst, { kind: "domain", value: "acme.com" })).rejects.toThrow("reserved domain");
    await expect(addAsset(db, analyst, { kind: "email_pattern", value: "globex.example" })).rejects.toThrow(UserError);
    await expect(removeAsset(db, analyst, 1)).rejects.toThrow(PermissionError);
  });

  it("keeps the audit log append-only", async () => {
    await expect(db.execute(sql`update audit_log set actor = 'someone else'`)).rejects.toThrow();
    await expect(db.execute(sql`delete from audit_log`)).rejects.toThrow();
  });
});
