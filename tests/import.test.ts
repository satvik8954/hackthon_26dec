import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectPglite, type Database } from "@/lib/db/client";
import { seedIfEmpty } from "@/lib/db/seed";
import { parseCsv } from "@/lib/domain/csv";
import { importCsv } from "@/lib/services/import";
import { resetDemo } from "@/lib/services/ingest";

const analyst = { id: "demo-analyst", role: "analyst" } as const;
const options = { hmacKey: "test-key", now: new Date("2026-12-26T12:00:00Z") };
const HEADER = "source,identifier,credential_type,secret,leaked_at";

describe("parseCsv", () => {
  it("handles quotes, commas, blank lines and CRLF", () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n\r\n1,')).toEqual([["a", "b"], ["x, y", 'say "hi"'], ["1", ""]]);
  });
});

describe("importCsv", () => {
  let db: Database;
  let close: () => Promise<void>;
  beforeAll(async () => {
    ({ db, close } = await connectPglite());
    await seedIfEmpty(db);
  });
  afterAll(() => close());
  beforeEach(() => resetDemo(db, analyst));

  it("imports the sample file and is idempotent", async () => {
    const file = { name: "sample", text: readFileSync("public/sample-feed.csv", "utf8") };
    expect(await importCsv(db, analyst, file, options)).toMatchObject({ received: 4, matched: 3, created: 2 });
    expect(await importCsv(db, analyst, file, options)).toMatchObject({ added: 0, created: 0 });
  });

  it("refuses the whole file if any domain could be real, without echoing the secret", async () => {
    const text = `${HEADER}\nPaste,a@acme.example,password,one-fake-value,2026-12-20\nPaste,b@acme.com,password,two-fake-value,2026-12-20`;
    const attempt = importCsv(db, analyst, { name: "bad", text }, options);
    await expect(attempt).rejects.toThrow("Record 2");
    await expect(attempt).rejects.not.toThrow("two-fake-value");
  });

  it("names missing columns", async () => {
    await expect(importCsv(db, analyst, { name: "bad", text: "source,secret\na,b" }, options)).rejects.toThrow("identifier, credential_type, leaked_at");
  });
});
