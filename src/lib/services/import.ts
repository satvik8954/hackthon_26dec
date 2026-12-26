import type { Database } from "../db/client";
import { parseCsv } from "../domain/csv";
import { isCleanIdentifier, normalizeIdentifier, normalizeServiceHost } from "../domain/normalize";
import { isReservedDomain, isSafeIdentifier } from "../domain/reserved";
import { fingerprintSecret } from "../domain/secret";
import type { Actor } from "../domain/types";
import { UserError } from "./errors";
import { ingestFeed, type IngestResult } from "./ingest";
import { authorize } from "./shared";

export const MAX_CSV_BYTES = 500_000;
export const MAX_CSV_ROWS = 1000;
const REQUIRED = ["source", "identifier", "credential_type", "secret", "leaked_at"];

/** Error messages name row numbers only, because a cell could hold a secret. */
export async function importCsv(
  db: Database,
  actor: Actor,
  file: { name: string; text: string },
  options: { hmacKey: string; now?: Date },
): Promise<IngestResult> {
  authorize(actor, "feed.ingest");
  if (file.text.length > MAX_CSV_BYTES) throw new UserError("That file is too large. The limit is 500 KB.");

  if (file.text.includes("\0")) throw new UserError("That file isn't plain text. Save it as a CSV file and try again.");

  const [header, ...rows] = parseCsv(file.text);
  if (!header || rows.length === 0) throw new UserError("That file has no records. Add a header row and at least one record.");
  if (rows.length > MAX_CSV_ROWS) throw new UserError(`That file has ${rows.length} records. The limit is ${MAX_CSV_ROWS}.`);

  const columns = header.map((name) => name.trim().toLowerCase());
  const missing = REQUIRED.filter((name) => !columns.includes(name));
  if (missing.length > 0) throw new UserError(`The header row is missing: ${missing.join(", ")}.`);

  const records = rows.map((row, index) => {
    const cell = (name: string) => row[columns.indexOf(name)] ?? "";
    const identifier = cell("identifier");
    const host = normalizeServiceHost(cell("service"));
    const account = normalizeIdentifier(identifier);
    // Malformed accounts are left for the pipeline, which rejects just that record.
    const realAccount = account.includes("@") && isCleanIdentifier(account) && !isSafeIdentifier(account);
    const realService = host !== null && host.includes(".") && !isReservedDomain(host);
    if (realAccount || realService) {
      throw new UserError(
        `Record ${index + 1} uses a domain that could be real, so nothing was imported. Use reserved domains such as acme.example.`,
      );
    }
    return {
      source: cell("source"),
      // Without an id from the source, identical content counts as the same record.
      recordId: cell("record_id").trim() || `csv-${fingerprintSecret(JSON.stringify(row), options.hmacKey).slice(0, 32)}`,
      identifier,
      credentialType: cell("credential_type").trim().toLowerCase(),
      secret: cell("secret"),
      service: cell("service") || null,
      leakedAt: cell("leaked_at"),
    };
  });
  return ingestFeed(db, actor, { name: file.name.slice(0, 80), records }, options);
}
