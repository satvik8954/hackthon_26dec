import { createHash } from "node:crypto";
import type { CredentialType } from "./types";

export interface DedupParts {
  identifier: string;
  serviceHost: string | null;
  credentialType: CredentialType;
  fingerprint: string;
}

/**
 * One incident per leaked credential, however many sources repeat it.
 * JSON-encoding the parts keeps their boundaries unambiguous.
 */
export function dedupKey(parts: DedupParts): string {
  const material = JSON.stringify([
    parts.identifier,
    parts.serviceHost ?? "",
    parts.credentialType,
    parts.fingerprint,
  ]);
  return createHash("sha256").update(material).digest("hex");
}
