import { count, countDistinct, eq, inArray, max, min } from "drizzle-orm";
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

  // A feed can list the same record twice. The first copy wins, as it would across two feeds.
  const unique = new Map<string, ProcessedExposure>();
  for (const input of feed.records) {
    const record = processRecord(input, context);
    if (record && !unique.has(recordKey(record))) unique.set(recordKey(record), record);
  }
  const processed = [...unique.values()];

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
      detail: result.added === 0
        ? `${result.received} records checked, nothing new`
        : `${result.received} records checked, ${result.matched} yours, ${result.created} incidents created${result.updated ? `, ${result.updated} updated` : ""}`,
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

/**
 * Written as a few set-based statements rather than a loop of small ones: the
 * database may be a long network round trip away.
 */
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
  if (groups.size === 0) return { created: [], updated: 0, automatic: [] };

  // The unique constraint decides which of these are new, not a prior SELECT.
  const inserted = await tx
    .insert(incidents)
    .values(
      [...groups].map(([key, group]) => {
        const { identifier, identity, service, serviceHost, credentialType } = group[0];
        const lastSeen = latest(group);
        const { score, severity, breakdown } = scoreExposure({ identity, service, leakedAt: lastSeen, now });
        return {
          dedupKey: key,
          identifier,
          identityId: identity?.id ?? null,
          serviceId: service?.id ?? null,
          serviceHost,
          credentialType,
          score,
          severity,
          scoreBreakdown: breakdown,
          firstSeen: earliest(group),
          lastSeen,
          sourceCount: new Set(group.map((record) => record.source)).size,
          createdAt: now,
        };
      }),
    )
    .onConflictDoNothing({ target: incidents.dedupKey })
    .returning();
  const createdKeys = new Set(inserted.map((incident) => incident.dedupKey));

  const known = await tx
    .select({ id: incidents.id, key: incidents.dedupKey })
    .from(incidents)
    .where(inArray(incidents.dedupKey, [...groups.keys()]));
  const idByKey = new Map(known.map((row) => [row.key, row.id]));

  await tx.insert(incidentExposures).values(
    matched.map((record) => ({
      incidentId: idByKey.get(record.dedupKey)!,
      rawExposureId: rawIds.get(recordKey(record))!,
    })),
  );

  const repeated = [...groups].filter(([key]) => !createdKeys.has(key));
  await refreshFromEvidence(tx, repeated.map(([key, group]) => ({ id: idByKey.get(key)!, ...group[0] })), now);

  if (inserted.length > 0) {
    await tx.insert(containmentActions).values(
      inserted.flatMap(({ id, dedupKey, credentialType, severity }) =>
        recommendActions({ credentialType, severity, identity: groups.get(dedupKey)![0].identity }).map((type) => ({
          incidentId: id,
          type,
        })),
      ),
    );
  }

  const autoContain = await isAutoContainOn(tx);
  return {
    created: inserted,
    updated: repeated.length,
    automatic: inserted.filter(({ severity }) => !requiresApproval(severity, autoContain)).map(({ id }) => id),
  };
}

/** Existing incidents are recomputed from all their evidence, so arrival order cannot change the outcome. */
async function refreshFromEvidence(
  tx: Executor,
  targets: Pick<MatchedExposure & { id: number }, "id" | "identity" | "service">[],
  now: Date,
): Promise<void> {
  if (targets.length === 0) return;
  const facts = await tx
    .select({
      id: incidentExposures.incidentId,
      firstSeen: min(rawExposures.leakedAt),
      lastSeen: max(rawExposures.leakedAt),
      sourceCount: countDistinct(rawExposures.source),
    })
    .from(incidentExposures)
    .innerJoin(rawExposures, eq(rawExposures.id, incidentExposures.rawExposureId))
    .where(inArray(incidentExposures.incidentId, targets.map((target) => target.id)))
    .groupBy(incidentExposures.incidentId);

  for (const { id, firstSeen, lastSeen, sourceCount } of facts) {
    const target = targets.find((candidate) => candidate.id === id);
    if (!target || !firstSeen || !lastSeen) continue;
    const { score, severity, breakdown } = scoreExposure({ ...target, leakedAt: lastSeen, now });
    await tx
      .update(incidents)
      .set({ firstSeen, lastSeen, sourceCount, score, severity, scoreBreakdown: breakdown })
      .where(eq(incidents.id, id));
  }
}

const leakTimes = (group: MatchedExposure[]) => group.map((record) => record.leakedAt.getTime());
const latest = (group: MatchedExposure[]) => new Date(Math.max(...leakTimes(group)));
const earliest = (group: MatchedExposure[]) => new Date(Math.min(...leakTimes(group)));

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
