import { and, asc, count, desc, eq, ilike, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import type { Database } from "../db/client";
import {
  auditLog,
  containmentActions,
  identities,
  identityAccess,
  incidentExposures,
  incidents,
  monitoredAssets,
  rawExposures,
  services,
} from "../db/schema";
import { ACTIVE_STATUSES, SEVERITIES, type IncidentStatus, type Severity } from "../domain/types";

const ACTIVE = [...ACTIVE_STATUSES];

/** True when at least one containment action is waiting for an approver. */
const WAITING = sql<boolean>`exists (
  select 1 from ${containmentActions}
  where ${containmentActions.incidentId} = ${incidents.id} and ${containmentActions.status} = 'pending_approval'
)`;

/** True once containment has replaced the leaked credential. */
const REPLACED = sql<boolean>`exists (
  select 1 from ${containmentActions}
  where ${containmentActions.incidentId} = ${incidents.id}
    and ${containmentActions.type} = 'rotate_credential' and ${containmentActions.status} = 'succeeded'
)`;

export async function getDashboard(db: Database) {
  const [outcomes, bySeverity, activeIncidents, activity, [{ total: waiting }], [lastLockedDown], stream] = await Promise.all([
    db.select({ outcome: rawExposures.outcome, total: count() }).from(rawExposures).groupBy(rawExposures.outcome),
    db
      .select({ severity: incidents.severity, status: incidents.status, total: count() })
      .from(incidents)
      .groupBy(incidents.severity, incidents.status),
    db
      .select({
        id: incidents.id,
        identifier: incidents.identifier,
        score: incidents.score,
        severity: incidents.severity,
        serviceName: services.name,
        credentialType: incidents.credentialType,
        scoreBreakdown: incidents.scoreBreakdown,
        privilege: identities.privilege,
        replaced: REPLACED,
      })
      .from(incidents)
      .leftJoin(services, eq(services.id, incidents.serviceId))
      .leftJoin(identities, eq(identities.id, incidents.identityId))
      .where(inArray(incidents.status, ACTIVE))
      .orderBy(desc(incidents.score), asc(incidents.id))
      .limit(60),
    db.select().from(auditLog).orderBy(desc(auditLog.id)).limit(80),
    db.select({ total: count() }).from(incidents).where(WAITING),
    db
      .select({ id: incidents.id, identifier: incidents.identifier, score: incidents.score })
      .from(auditLog)
      .innerJoin(incidents, eq(incidents.id, auditLog.incidentId))
      .where(and(eq(auditLog.action, "incident.contained"), eq(incidents.status, "contained")))
      .orderBy(desc(auditLog.id))
      .limit(1),
    db
      .select({ outcome: rawExposures.outcome, incidentId: incidents.id, severity: incidents.severity, identifier: incidents.identifier, status: incidents.status })
      .from(rawExposures)
      .leftJoin(incidentExposures, eq(incidentExposures.rawExposureId, rawExposures.id))
      .leftJoin(incidents, eq(incidents.id, incidentExposures.incidentId))
      .orderBy(asc(rawExposures.id))
      .limit(STREAM_LIMIT),
  ]);

  const outcome = (name: string) => outcomes.find((row) => row.outcome === name)?.total ?? 0;
  const matched = outcome("matched");
  const rejected = outcome("rejected");
  const rawTotal = matched + rejected + outcome("unmatched");
  const incidentTotal = bySeverity.reduce((sum, row) => sum + row.total, 0);

  const severities = SEVERITIES.map((severity) => {
    const rows = bySeverity.filter((row) => row.severity === severity);
    const active = rows.filter((row) => ACTIVE.includes(row.status)).reduce((sum, row) => sum + row.total, 0);
    return { severity, active, closed: rows.reduce((sum, row) => sum + row.total, 0) - active };
  });

  return {
    rawTotal,
    valid: rawTotal - rejected,
    matched,
    incidentTotal,
    noiseReduction: rawTotal === 0 ? null : (1 - incidentTotal / rawTotal) * 100,
    openCriticals: severities[0].active,
    severities,
    activeIncidents,
    activity,
    waiting,
    lastLockedDown: lastLockedDown ?? null,
    stream: markFirstSightings(stream),
  };
}

const STREAM_LIMIT = 2000;

export type StreamMark =
  | { kind: "rejected" | "unmatched" | "repeat" }
  | { kind: "incident"; id: number; severity: Severity; identifier: string; closed: boolean };

/** The first record of each incident is the signal. Later ones are repeats that dedup absorbed. */
function markFirstSightings(
  stream: { outcome: string; incidentId: number | null; severity: Severity | null; identifier: string | null; status: IncidentStatus | null }[],
): StreamMark[] {
  const seen = new Set<number>();
  return stream.map((record) => {
    if (record.outcome === "rejected") return { kind: "rejected" };
    if (record.incidentId === null || !record.severity || !record.identifier) return { kind: "unmatched" };
    if (seen.has(record.incidentId)) return { kind: "repeat" };
    seen.add(record.incidentId);
    return { kind: "incident", id: record.incidentId, severity: record.severity, identifier: record.identifier, closed: record.status !== null && !ACTIVE.includes(record.status) };
  });
}

export interface IncidentFilters {
  q?: string;
  severity?: Severity;
  status?: IncidentStatus | "active" | "waiting";
  service?: number;
}

const INCIDENT_LIMIT = 200;

export async function listIncidents(db: Database, filters: IncidentFilters) {
  const conditions: (SQL | undefined)[] = [];
  if (filters.q) {
    const term = `%${filters.q.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(or(ilike(incidents.identifier, term), ilike(services.name, term), ilike(identities.role, term)));
  }
  if (filters.severity) conditions.push(eq(incidents.severity, filters.severity));
  if (filters.status === "waiting") conditions.push(WAITING);
  else if (filters.status === "active") conditions.push(inArray(incidents.status, ACTIVE));
  else if (filters.status) conditions.push(eq(incidents.status, filters.status));
  if (filters.service) conditions.push(eq(incidents.serviceId, filters.service));

  const [rows, [{ total }], serviceOptions] = await Promise.all([
    db
      .select({
        id: incidents.id,
        identifier: incidents.identifier,
        role: identities.role,
        serviceName: services.name,
        serviceHost: incidents.serviceHost,
        credentialType: incidents.credentialType,
        score: incidents.score,
        severity: incidents.severity,
        status: incidents.status,
        lastSeen: incidents.lastSeen,
        waiting: WAITING,
      })
      .from(incidents)
      .leftJoin(services, eq(services.id, incidents.serviceId))
      .leftJoin(identities, eq(identities.id, incidents.identityId))
      .where(and(...conditions))
      // Leaks that still need work come before finished ones.
      .orderBy(desc(inArray(incidents.status, ACTIVE)), desc(incidents.score), asc(incidents.id))
      .limit(INCIDENT_LIMIT),
    db.select({ total: count() }).from(incidents),
    db.select({ id: services.id, name: services.name }).from(services).orderBy(asc(services.name)),
  ]);
  return { rows, total, serviceOptions };
}

export async function getIncident(db: Database, id: number) {
  const [row] = await db
    .select({ incident: incidents, identity: identities, service: services })
    .from(incidents)
    .leftJoin(identities, eq(identities.id, incidents.identityId))
    .leftJoin(services, eq(services.id, incidents.serviceId))
    .where(eq(incidents.id, id));
  if (!row) return null;

  const [evidence, reachable, actions, history] = await Promise.all([
    db
      .select({
        id: rawExposures.id,
        source: rawExposures.source,
        maskedSecret: rawExposures.maskedSecret,
        fingerprint: rawExposures.fingerprint,
        leakedAt: rawExposures.leakedAt,
      })
      .from(incidentExposures)
      .innerJoin(rawExposures, eq(rawExposures.id, incidentExposures.rawExposureId))
      .where(eq(incidentExposures.incidentId, id))
      .orderBy(asc(rawExposures.leakedAt), asc(rawExposures.id))
      .limit(500),
    row.identity
      ? db
          .select({ id: services.id, name: services.name, host: services.host, criticality: services.criticality })
          .from(identityAccess)
          .innerJoin(services, eq(services.id, identityAccess.serviceId))
          .where(eq(identityAccess.identityId, row.identity.id))
      : [],
    db.select().from(containmentActions).where(eq(containmentActions.incidentId, id)).orderBy(asc(containmentActions.id)),
    db.select().from(auditLog).where(eq(auditLog.incidentId, id)).orderBy(desc(auditLog.id)).limit(50),
  ]);
  return { ...row, evidence, reachable, actions, history };
}

export async function listAssets(db: Database) {
  return db
    .select({
      id: monitoredAssets.id,
      kind: monitoredAssets.kind,
      value: monitoredAssets.value,
      matches: count(rawExposures.id),
    })
    .from(monitoredAssets)
    .leftJoin(rawExposures, eq(rawExposures.matchedAssetId, monitoredAssets.id))
    .groupBy(monitoredAssets.id)
    .orderBy(asc(monitoredAssets.kind), asc(monitoredAssets.value));
}

const AUDIT_PAGE = 50;

/** Keyset pagination: stays correct while new entries are being written. */
export async function listAudit(db: Database, before?: number) {
  const rows = await db
    .select()
    .from(auditLog)
    .where(before ? lt(auditLog.id, before) : undefined)
    .orderBy(desc(auditLog.id))
    .limit(AUDIT_PAGE + 1);
  const page = rows.slice(0, AUDIT_PAGE);
  return { rows: page, nextBefore: rows.length > AUDIT_PAGE ? page[page.length - 1].id : null };
}
