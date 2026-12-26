import { z } from "zod";
import { dedupKey } from "./dedup";
import { matchAsset } from "./match";
import { domainOf, isCleanIdentifier, normalizeDomain, normalizeIdentifier, normalizeServiceHost } from "./normalize";
import { fingerprintSecret, maskSecret } from "./secret";
import { CREDENTIAL_TYPES, type Asset, type CredentialType, type Identity, type Service } from "./types";

/**
 * Ingest -> validate -> normalise -> match -> enrich -> build dedup key.
 * Pure: no database and no clock. The plaintext secret enters in a FeedRecord
 * and does not appear anywhere in the output.
 */

const CLOCK_SKEW_MS = 86_400_000;
const OLDEST_LEAK = new Date("1990-01-01T00:00:00Z");

/** Without these two fields a record cannot be stored or de-duplicated at all. */
export const envelopeSchema = z.object({
  source: z.string().trim().min(1).max(80),
  recordId: z.string().trim().min(1).max(120),
});

const bodySchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3)
    .max(254)
    .refine((value) => /^[^@\s]+@[^@\s]+\.[^@\s]+$|^[^@\s]+:[^@\s]+$/.test(value), {
      message: "not an email or service identifier",
    })
    .transform(normalizeIdentifier)
    .refine(isCleanIdentifier, { message: "has something attached to it" }),
  credentialType: z.enum(CREDENTIAL_TYPES),
  secret: z.string().min(1).max(4096),
  service: z.string().trim().max(253).nullish(),
  leakedAt: z.coerce.date().min(OLDEST_LEAK),
});

export interface FeedRecord {
  source: string;
  recordId: string;
  identifier: string;
  credentialType: string;
  secret: string;
  service?: string | null;
  leakedAt: string;
}

export interface PipelineContext {
  assets: readonly Asset[];
  identities: readonly Identity[];
  services: readonly Service[];
  hmacKey: string;
  now: Date;
}

interface Envelope {
  source: string;
  recordId: string;
}

export interface RejectedExposure extends Envelope {
  outcome: "rejected";
  reason: string;
}

interface ValidExposure extends Envelope {
  identifier: string;
  credentialType: CredentialType;
  maskedSecret: string;
  fingerprint: string;
  serviceHost: string | null;
  leakedAt: Date;
}

export interface UnmatchedExposure extends ValidExposure {
  outcome: "unmatched";
}

export interface MatchedExposure extends ValidExposure {
  outcome: "matched";
  asset: Asset;
  identity: Identity | null;
  service: Service | null;
  dedupKey: string;
}

export type ProcessedExposure = RejectedExposure | UnmatchedExposure | MatchedExposure;

/**
 * Accounts that belong to someone else are none of our business, so only the
 * domain (or identifier scheme) is kept for records that match no asset.
 */
export function redactUnmatched(identifier: string): string {
  const domain = domainOf(identifier);
  return domain ? `*@${domain}` : `${identifier.split(":")[0]}:*`;
}

/** Returns null when the record has no usable envelope and must be discarded. */
export function processRecord(input: unknown, context: PipelineContext): ProcessedExposure | null {
  const envelope = envelopeSchema.safeParse(input);
  if (!envelope.success) return null;
  const { source, recordId } = envelope.data;

  const body = bodySchema.safeParse(input);
  if (!body.success) {
    // Field names only. Zod messages can echo input, which may hold a secret.
    const fields = [...new Set(body.error.issues.map((issue) => String(issue.path[0] ?? "record")))];
    return { outcome: "rejected", source, recordId, reason: `Invalid ${fields.join(", ")}` };
  }
  const { credentialType, secret, leakedAt } = body.data;
  if (leakedAt.getTime() > context.now.getTime() + CLOCK_SKEW_MS) {
    return { outcome: "rejected", source, recordId, reason: "Leak date is in the future" };
  }

  const { identifier } = body.data;
  const host = normalizeServiceHost(body.data.service);
  const service = context.services.find((s) => s.host === host) ?? null;
  // Some leaks repeat the secret in the service column. Unless it names a known service, drop it rather than store it.
  const serviceHost = !service && host?.includes(normalizeDomain(secret) || secret) ? null : host;
  const fingerprint = fingerprintSecret(secret, context.hmacKey);
  const common = {
    source,
    recordId,
    credentialType,
    serviceHost,
    leakedAt,
    fingerprint,
    maskedSecret: maskSecret(secret),
  };

  const asset = matchAsset(identifier, context.assets);
  if (!asset) {
    return { ...common, outcome: "unmatched", identifier: redactUnmatched(identifier) };
  }

  return {
    ...common,
    outcome: "matched",
    identifier,
    asset,
    identity:
      context.identities.find((i) => i.email === identifier || i.externalId === identifier) ?? null,
    service,
    dedupKey: dedupKey({ identifier, serviceHost, credentialType, fingerprint }),
  };
}
