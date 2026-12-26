import { sql } from "drizzle-orm";
import { DEMO_ASSETS, DEMO_IDENTITIES, DEMO_SERVICES } from "../demo/directory";
import type { Database, Executor } from "./client";
import { auditLog, identities, identityAccess, monitoredAssets, services, settings } from "./schema";

const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000);

async function insertReferenceData(tx: Executor, now: Date): Promise<void> {
  await tx.insert(settings).values({ id: 1, autoContain: false });
  await tx.insert(monitoredAssets).values(DEMO_ASSETS);

  const serviceRows = await tx.insert(services).values(DEMO_SERVICES).returning();
  const identityRows = await tx
    .insert(identities)
    .values(
      DEMO_IDENTITIES.map((identity) => ({
        email: identity.email,
        externalId: identity.externalId ?? null,
        role: identity.role,
        privilege: identity.privilege,
        mfaEnabled: identity.mfaEnabled,
        lastPasswordChange: daysBefore(now, identity.changedDaysAgo),
      })),
    )
    .returning();

  const serviceIds = new Map(serviceRows.map((row) => [row.host, row.id]));
  const identityIds = new Map(identityRows.map((row) => [row.email, row.id]));
  await tx.insert(identityAccess).values(
    DEMO_IDENTITIES.flatMap((identity) =>
      identity.access.map((host) => ({
        identityId: identityIds.get(identity.email)!,
        serviceId: serviceIds.get(host)!,
      })),
    ),
  );
}

export async function seedIfEmpty(db: Database, now = new Date()): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Two deployments may start at the same moment.
    await tx.execute(sql`select pg_advisory_xact_lock(726355)`);
    const existing = await tx.select({ id: settings.id }).from(settings).limit(1);
    if (existing.length > 0) return false;
    await insertReferenceData(tx, now);
    return true;
  });
}

/**
 * TRUNCATE is the one way past the append-only audit trigger, and only "Reset demo" uses it.
 * Tables are locked in the order listed. Containment locks incidents first and the
 * audit log last, so this does the same and the two can't deadlock.
 */
export async function resetDemoData(tx: Executor, actor: string, now: Date): Promise<void> {
  await tx.execute(sql`truncate table
    incidents, settings, containment_actions, incident_exposures, raw_exposures,
    identity_access, identities, services, monitored_assets, audit_log
    restart identity cascade`);
  await insertReferenceData(tx, now);
  await tx.insert(auditLog).values({
    actor,
    action: "demo.reset",
    target: "Demo data",
    detail: "Cleared all records and restored the starting assets and directory",
    at: now,
  });
}

/**
 * The demo directory stores real dates but the feed is dated relative to today.
 * Refreshing before the first simulation keeps "changed after the leak" true
 * however long ago the database was seeded.
 */
export async function refreshDirectoryDates(tx: Executor, now: Date): Promise<void> {
  const dates = DEMO_IDENTITIES.map(
    ({ email, changedDaysAgo }) => sql`(${email}, ${daysBefore(now, changedDaysAgo).toISOString()}::timestamptz)`,
  );
  await tx.execute(sql`
    update identities set last_password_change = fresh.changed_at
    from (values ${sql.join(dates, sql`, `)}) as fresh (email, changed_at)
    where identities.email = fresh.email`);
}
