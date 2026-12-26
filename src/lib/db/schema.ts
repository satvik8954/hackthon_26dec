import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { ScoreFactor } from "../domain/score";
import {
  ACTION_STATUSES,
  ACTION_TYPES,
  ASSET_KINDS,
  CREDENTIAL_TYPES,
  CRITICALITIES,
  INCIDENT_STATUSES,
  PRIVILEGES,
  SEVERITIES,
} from "../domain/types";

const at = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** Renders a constant list as SQL literals. Only ever called with the arrays above. */
const oneOf = (values: readonly string[]) => sql.raw(values.map((value) => `'${value}'`).join(", "));

export const monitoredAssets = pgTable(
  "monitored_assets",
  {
    id: serial("id").primaryKey(),
    kind: text("kind", { enum: ASSET_KINDS }).notNull(),
    value: text("value").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("monitored_assets_kind_value").on(t.kind, t.value),
    check("monitored_assets_kind_valid", sql`${t.kind} in (${oneOf(ASSET_KINDS)})`),
  ],
);

export const identities = pgTable(
  "identities",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull().unique(),
    /** Non-email name for machine accounts, for example "github:acme-org/ci-runner". */
    externalId: text("external_id").unique(),
    role: text("role").notNull(),
    privilege: text("privilege", { enum: PRIVILEGES }).notNull(),
    mfaEnabled: boolean("mfa_enabled").notNull(),
    /** For machine accounts this is the last key rotation. */
    lastPasswordChange: at("last_password_change").notNull(),
  },
  (t) => [check("identities_privilege_valid", sql`${t.privilege} in (${oneOf(PRIVILEGES)})`)],
);

export const services = pgTable(
  "services",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    host: text("host").notNull().unique(),
    criticality: text("criticality", { enum: CRITICALITIES }).notNull(),
  },
  (t) => [check("services_criticality_valid", sql`${t.criticality} in (${oneOf(CRITICALITIES)})`)],
);

export const identityAccess = pgTable(
  "identity_access",
  {
    identityId: integer("identity_id").notNull().references(() => identities.id, { onDelete: "cascade" }),
    serviceId: integer("service_id").notNull().references(() => services.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.identityId, t.serviceId] }),
    index("identity_access_service").on(t.serviceId),
  ],
);

/** Every feed record, including the ones that matched nothing. There is no column for a plaintext secret. */
export const rawExposures = pgTable(
  "raw_exposures",
  {
    id: serial("id").primaryKey(),
    source: text("source").notNull(),
    sourceRecordId: text("source_record_id").notNull(),
    outcome: text("outcome", { enum: ["matched", "unmatched", "rejected"] }).notNull(),
    rejectReason: text("reject_reason"),
    identifier: text("identifier"),
    credentialType: text("credential_type", { enum: CREDENTIAL_TYPES }),
    maskedSecret: text("masked_secret"),
    fingerprint: text("fingerprint"),
    serviceHost: text("service_host"),
    matchedAssetId: integer("matched_asset_id").references(() => monitoredAssets.id, { onDelete: "set null" }),
    leakedAt: at("leaked_at"),
    ingestedAt: at("ingested_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("raw_exposures_source_record").on(t.source, t.sourceRecordId),
    index("raw_exposures_outcome").on(t.outcome),
    index("raw_exposures_asset").on(t.matchedAssetId),
    check(
      "raw_exposures_complete",
      sql`${t.outcome} = 'rejected' or (${t.identifier} is not null and ${t.credentialType} is not null and ${t.maskedSecret} is not null and ${t.fingerprint} is not null and ${t.leakedAt} is not null)`,
    ),
  ],
);

export const incidents = pgTable(
  "incidents",
  {
    id: serial("id").primaryKey(),
    /** The constraint behind "a repeat never creates a second incident". */
    dedupKey: text("dedup_key").notNull().unique(),
    identifier: text("identifier").notNull(),
    identityId: integer("identity_id").references(() => identities.id),
    serviceId: integer("service_id").references(() => services.id),
    serviceHost: text("service_host"),
    credentialType: text("credential_type", { enum: CREDENTIAL_TYPES }).notNull(),
    score: integer("score").notNull(),
    severity: text("severity", { enum: SEVERITIES }).notNull(),
    scoreBreakdown: jsonb("score_breakdown").$type<ScoreFactor[]>().notNull(),
    status: text("status", { enum: INCIDENT_STATUSES }).notNull().default("open"),
    firstSeen: at("first_seen").notNull(),
    lastSeen: at("last_seen").notNull(),
    sourceCount: integer("source_count").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("incidents_status_score").on(t.status, t.score),
    index("incidents_identity").on(t.identityId),
    index("incidents_service").on(t.serviceId),
    check("incidents_score_range", sql`${t.score} between 0 and 100`),
    check("incidents_severity_valid", sql`${t.severity} in (${oneOf(SEVERITIES)})`),
    check("incidents_status_valid", sql`${t.status} in (${oneOf(INCIDENT_STATUSES)})`),
  ],
);

export const incidentExposures = pgTable(
  "incident_exposures",
  {
    incidentId: integer("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
    /** Primary key on its own: one raw record is evidence for exactly one incident. */
    rawExposureId: integer("raw_exposure_id")
      .primaryKey()
      .references(() => rawExposures.id, { onDelete: "cascade" }),
  },
  (t) => [index("incident_exposures_incident").on(t.incidentId)],
);

export const containmentActions = pgTable(
  "containment_actions",
  {
    id: serial("id").primaryKey(),
    incidentId: integer("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
    type: text("type", { enum: ACTION_TYPES }).notNull(),
    status: text("status", { enum: ACTION_STATUSES }).notNull().default("recommended"),
    requestedBy: text("requested_by"),
    approvedBy: text("approved_by"),
    result: text("result"),
    attempts: integer("attempts").notNull().default(0),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("containment_actions_incident_type").on(t.incidentId, t.type),
    check("containment_actions_type_valid", sql`${t.type} in (${oneOf(ACTION_TYPES)})`),
    check("containment_actions_status_valid", sql`${t.status} in (${oneOf(ACTION_STATUSES)})`),
    // Even a buggy code path cannot run an action that nobody approved.
    check(
      "containment_actions_approved_before_running",
      sql`${t.status} in ('recommended', 'pending_approval') or ${t.approvedBy} is not null`,
    ),
    check(
      "containment_actions_four_eyes",
      sql`${t.approvedBy} is null or ${t.approvedBy} <> coalesce(${t.requestedBy}, '')`,
    ),
  ],
);

/** Append-only: a trigger in the migrations rejects UPDATE and DELETE. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: serial("id").primaryKey(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    target: text("target").notNull(),
    detail: text("detail"),
    incidentId: integer("incident_id"),
    at: at("at").notNull().defaultNow(),
  },
  (t) => [index("audit_log_incident").on(t.incidentId)],
);

export const settings = pgTable(
  "settings",
  {
    /** Always 1, so there can only be one settings row. */
    id: integer("id").primaryKey().default(1),
    autoContain: boolean("auto_contain").notNull().default(false),
  },
  (t) => [check("settings_single_row", sql`${t.id} = 1`)],
);
