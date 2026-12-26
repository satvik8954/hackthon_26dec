import { count, countDistinct, eq, max, min } from "drizzle-orm";
import type { Database, Executor } from "../db/client";
import {
  containmentActions,
  identities,
  incidentExposures,
  incidents,
  monitoredAssets,
  rawExposures,
  services,
} from "../db/schema";
import { refreshDirectoryDates, resetDemoData } from "../db/seed";
import { buildDemoFeed } from "../demo/feed";
import { recommendActions, requiresApproval } from "../domain/containment";
import { processRecord, type MatchedExposure, type PipelineContext, type ProcessedExposure } from "../domain/pipeline";
import { scoreExposure } from "../domain/score";
import type { Actor } from "../domain/types";
import { runAutomatically } from "./containment";
import { audit, authorize, isAutoContainOn, lockPipeline } from "./shared";

export interface IngestResult {
  received: number;
  /** Not seen before. Records already stored are skipped. */
  added: number;
  matched: number;
  created: number;
  updated: number;
}

const INSERT_BATCH = 500;

export async function ingestFeed(
  db: Database,
  actor: Actor,
  feed: { name: string; records: readonly unknown[] },
  options: { hmacKey: string; now?: Date },
): Promise<IngestResult> {
  authorize(actor, "feed.ingest");
  const now = options.now ?? new Date();

  const { result, automatic } = await db.transaction(async (tx) => {
    await lockPipeline(tx);
    return ingestInTransaction(tx, actor, feed, { hmacKey: options.hmacKey, now });
  });

  // Runs after commit: a slow or failing connector must never roll back evidence.
  await runAutomatically(db, automatic);
  return result;
}

async function ingestInTransaction(
  tx: Executor,
  actor: Actor,
  feed: { name: string; records: readonly unknown[] },
  options: { hmacKey: string; now: Date },
): Promise<{ result: IngestResult; automatic: number[] }> {
  const [assets, directory, serviceList] = await Promise.all([
    tx.select().from(monitoredAssets),
    tx.select().from(identities),
    tx.select().from(services),
  ]);
  const context: PipelineContext = {
    assets,
    identities: directory,
    services: serviceList,
    ...options,
  };

  const processed = feed.records
    .map((record) => processRecord(record, context))
    .filter((record): record is ProcessedExposure => record !== null);

  const newIds = await storeRawExposures(tx, processed, options.now);
  const fresh = processed.filter((record) => newIds.has(recordKey(record)));
  const matched = fresh.filter((record): record is MatchedExposure => record.outcome === "matched");

  const { created, updated, automatic } = await upsertIncidents(tx, matched, newIds, options.now);

  const result: IngestResult = {
    received: feed.records.length,
    added: fresh.length,
    matched: matched.length,
    created: created.length,
    updated,
  };
  await audit(tx, [
    {
      actor: actor.id,
      action: "feed.ingested",
      target: feed.name,
      detail: `${result.received} received, ${result.added} new, ${result.matched} matched, ${result.created} incidents created, ${result.updated} updated`,
    },
    ...created.map((incident) => ({
      actor: "pipeline",
      action: "incident.created",
      target: incident.identifier,
      detail: `Scored ${incident.score} (${incident.severity})`,
      incidentId: incident.id,
    })),
  ]);
  return { result, automatic };
}

const recordKey = (record: { source: string; recordId: string }) =>
  JSON.stringify([record.source, record.recordId]);

/** Returns the database id of every record that had not been stored before. */
async function storeRawExposures(
  tx: Executor,
  processed: ProcessedExposure[],
  now: Date,
): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  for (let start = 0; start < processed.length; start += INSERT_BATCH) {
    const rows = processed.slice(start, start + INSERT_BATCH).map((record) => {
      const base = { source: record.source, sourceRecordId: record.recordId, outcome: record.outcome, ingestedAt: now };
      if (record.outcome === "rejected") return { ...base, rejectReason: record.reason };
      return {
        ...base,
        identifier: record.identifier,
        credentialType: record.credentialType,
        maskedSecret: record.maskedSecret,
        fingerprint: record.fingerprint,
        serviceHost: record.serviceHost,
        leakedAt: record.leakedAt,
        matchedAssetId: record.outcome === "matched" ? record.asset.id : null,
      };
    });
    const inserted = await tx
      .insert(rawExposures)
      .values(rows)
      .onConflictDoNothing({ target: [rawExposures.source, rawExposures.sourceRecordId] })
      .returning({ id: rawExposures.id, source: rawExposures.source, recordId: rawExposures.sourceRecordId });
    for (const row of inserted) ids.set(recordKey(row), row.id);
  }
  return ids;
}

async function upsertIncidents(
  tx: Executor,
  matched: MatchedExposure[],
  rawIds: Map<string, number>,
  now: Date,
) {
  const groups = new Map<string, MatchedExposure[]>();
  for (const record of matched) {
    const group = groups.get(record.dedupKey);
    if (group) group.push(record);
    else groups.set(record.dedupKey, [record]);
  }

  const autoContain = await isAutoContainOn(tx);
  const created: { id: number; identifier: string; score: number; severity: string }[] = [];
  const automatic: number[] = [];

  // Queries on one connection are pipelined, so running the groups side by side
  // costs a handful of round trips in total rather than a handful per incident.
  await Promise.all([...groups].map(async ([key, group]) => {
    const { identifier, identity, service, serviceHost, credentialType } = group[0];
    const provisional = scoreExposure({ identity, service, leakedAt: latest(group), now });

    // The unique constraint decides whether this is new, not a prior SELECT.
    const [inserted] = await tx
      .insert(incidents)
      .values({
        dedupKey: key,
        identifier,
        identityId: identity?.id ?? null,
        serviceId: service?.id ?? null,
        serviceHost,
        credentialType,
        score: provisional.score,
        severity: provisional.severity,
        scoreBreakdown: provisional.breakdown,
        firstSeen: latest(group),
        lastSeen: latest(group),
        sourceCount: 1,
        createdAt: now,
      })
      .onConflictDoNothing({ target: incidents.dedupKey })
      .returning({ id: incidents.id });

    const incidentId =
      inserted?.id ??
      (await tx.select({ id: incidents.id }).from(incidents).where(eq(incidents.dedupKey, key)))[0].id;

    await tx.insert(incidentExposures).values(
      group.map((record) => ({ incidentId, rawExposureId: rawIds.get(recordKey(record))! })),
    );

    // Recomputed from the evidence, so arrival order cannot change the outcome.
    const [facts] = await tx
      .select({
        firstSeen: min(rawExposures.leakedAt),
        lastSeen: max(rawExposures.leakedAt),
        sourceCount: countDistinct(rawExposures.source),
      })
      .from(incidentExposures)
      .innerJoin(rawExposures, eq(rawExposures.id, incidentExposures.rawExposureId))
      .where(eq(incidentExposures.incidentId, incidentId));

    const lastSeen = facts.lastSeen ?? latest(group);
    const { score, severity, breakdown } = scoreExposure({ identity, service, leakedAt: lastSeen, now });
    await tx
      .update(incidents)
      .set({
        firstSeen: facts.firstSeen ?? lastSeen,
        lastSeen,
        sourceCount: facts.sourceCount,
        score,
        severity,
        scoreBreakdown: breakdown,
      })
      .where(eq(incidents.id, incidentId));

    if (inserted) {
      await tx
        .insert(containmentActions)
        .values(recommendActions({ credentialType, severity, identity }).map((type) => ({ incidentId, type })))
        .onConflictDoNothing();
      created.push({ id: incidentId, identifier, score, severity });
      if (!requiresApproval(severity, autoContain)) automatic.push(incidentId);
    }
  }));
  created.sort((a, b) => a.id - b.id);
  return { created, updated: groups.size - created.length, automatic };
}

function latest(group: MatchedExposure[]): Date {
  return new Date(Math.max(...group.map((record) => record.leakedAt.getTime())));
}

export async function simulateBreach(
  db: Database,
  actor: Actor,
  options: { hmacKey: string; now?: Date },
): Promise<IngestResult> {
  authorize(actor, "feed.ingest");
  const now = options.now ?? new Date();
  await db.transaction(async (tx) => {
    await lockPipeline(tx);
    const [{ total }] = await tx.select({ total: count() }).from(rawExposures);
    if (total === 0) await refreshDirectoryDates(tx, now);
  });
  return ingestFeed(
    db,
    actor,
    { name: "Simulated breach feed", records: buildDemoFeed(now) },
    { hmacKey: options.hmacKey, now },
  );
}

export async function resetDemo(db: Database, actor: Actor, now = new Date()): Promise<void> {
  authorize(actor, "demo.reset");
  await db.transaction(async (tx) => {
    await lockPipeline(tx);
    await resetDemoData(tx, actor.id, now);
  });
}
