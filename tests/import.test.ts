import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connectPglite, type Database } from "@/lib/db/client";
import { seedIfEmpty } from "@/lib/db/seed";
import { parseCsv } from "@/lib/domain/csv";
import { incidents, rawExposures } from "@/lib/db/schema";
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

  it("counts a repeated row once instead of failing the file", async () => {
    const row = "Paste,mira@acme.example,password,one-fake-value,2026-12-20";
    const sameId = `source,record_id,identifier,credential_type,secret,leaked_at\nPaste,7,a@acme.example,password,x-fake,2026-12-20\nPaste,7,b@acme.example,password,y-fake,2026-12-20`;
    expect(await importCsv(db, analyst, { name: "a", text: [HEADER, row, row].join("\n") }, options)).toMatchObject({ received: 2, added: 1, created: 1 });
    expect(await importCsv(db, analyst, { name: "b", text: sameId }, options)).toMatchObject({ received: 2, added: 1, created: 1 });
  });

  it("never stores a password that is glued to a name or a URL", async () => {
    const text = `${HEADER},service
Paste,mira@acme.example,password,hunter2-fake,2026-12-20,https://mira:hunter2-fake@vpn.acme.example/login
Paste,mira:hunter2-fake@acme.example,password,hunter2-fake,2026-12-20,vpn.acme.example
Paste,github:acme-org/ci:hunter2-fake,password,hunter2-fake,2026-12-20,
Paste,mira@acme.example:hunter2-fake,password,hunter2-fake,2026-12-20,
Paste,omar.haddad@acme.example,password,hunter2-fake,2026-12-20,Hunter2-fake vpn.acme.example`;
    await importCsv(db, analyst, { name: "glued", text }, options);
    const stored = [await db.select().from(rawExposures), await db.select().from(incidents)];
    expect(JSON.stringify(stored)).not.toContain("hunter2");
    expect(stored[1]).toMatchObject([
      { identifier: "mira@acme.example", serviceHost: "vpn.acme.example" },
      { identifier: "omar.haddad@acme.example", serviceHost: null },
    ]);
  });

  it("keeps a known service even when a weak password is part of its name", async () => {
    await importCsv(db, analyst, { name: "weak", text: `${HEADER},service\nPaste,mira@acme.example,password,example,2026-12-20,vpn.acme.example` }, options);
    expect(await db.select().from(incidents)).toMatchObject([{ serviceHost: "vpn.acme.example" }]);
  });

  it("refuses real service domains and files that are not text", async () => {
    const text = `${HEADER},service\nPaste,a@acme.example,password,x-fake,2026-12-20,https://bank.com/`;
    await expect(importCsv(db, analyst, { name: "bad", text }, options)).rejects.toThrow("Record 1");
    await expect(importCsv(db, analyst, { name: "bad", text: `${HEADER}\n\0` }, options)).rejects.toThrow("plain text");
  });

  it("names missing columns", async () => {
    await expect(importCsv(db, analyst, { name: "bad", text: "source,secret\na,b" }, options)).rejects.toThrow("identifier, credential_type, leaked_at");
  });
});
