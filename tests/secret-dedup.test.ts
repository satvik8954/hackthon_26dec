import { describe, expect, it } from "vitest";
import { dedupKey } from "@/lib/domain/dedup";
import { processRecord, type PipelineContext } from "@/lib/domain/pipeline";
import { fingerprintSecret, maskSecret } from "@/lib/domain/secret";

const now = new Date("2026-12-26T00:00:00Z");
const context: PipelineContext = {
  assets: [{ id: 1, kind: "domain", value: "acme.example" }],
  identities: [],
  services: [],
  hmacKey: "test-key",
  now,
};
const secret = "k7-fake-demo-value-9xqz";
const record = {
  source: "Paste mirror",
  recordId: "1",
  identifier: "mira@acme.example",
  credentialType: "password",
  secret,
  service: "mail.acme.example",
  leakedAt: "2026-12-20T00:00:00Z",
};

describe("maskSecret", () => {
  it("shows at most four characters and hides the length", () => {
    expect(maskSecret(secret)).toBe("k7••••••••qz");
    expect(maskSecret(secret + "extra")).toHaveLength(maskSecret(secret).length);
  });

  it("shows less of short secrets", () => {
    expect(maskSecret("short")).toBe("••••••••");
    expect(maskSecret("twelve-chars")).toBe("t••••••••");
  });
});

describe("fingerprintSecret", () => {
  it("is stable, keyed and one-way in shape", () => {
    expect(fingerprintSecret(secret, "a")).toBe(fingerprintSecret(secret, "a"));
    expect(fingerprintSecret(secret, "a")).not.toBe(fingerprintSecret(secret, "b"));
    expect(fingerprintSecret(secret, "a")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses to run without a key", () => {
    expect(() => fingerprintSecret(secret, "")).toThrow();
  });
});

describe("dedupKey", () => {
  const base = { identifier: "a@acme.example", serviceHost: "mail.acme.example", credentialType: "password", fingerprint: "f1" } as const;

  it("changes when any part changes", () => {
    const keys = [
      dedupKey(base),
      dedupKey({ ...base, identifier: "b@acme.example" }),
      dedupKey({ ...base, serviceHost: "crm.acme.example" }),
      dedupKey({ ...base, credentialType: "api_key" }),
      dedupKey({ ...base, fingerprint: "f2" }),
    ];
    expect(new Set(keys).size).toBe(5);
  });
});

describe("processRecord", () => {
  it("never lets the plaintext secret out", () => {
    for (const input of [record, { ...record, identifier: "x@other.example" }, { ...record, leakedAt: secret }]) {
      expect(JSON.stringify(processRecord(input, context))).not.toContain(secret);
    }
  });

  it("gives differently written copies the same dedup key", () => {
    const a = processRecord(record, context);
    const b = processRecord(
      { ...record, recordId: "2", source: "Combo list", identifier: " MIRA+x@Acme.Example ", service: "https://MAIL.acme.example/login" },
      context,
    );
    expect(a?.outcome).toBe("matched");
    expect(b).toMatchObject({ dedupKey: (a as { dedupKey: string }).dedupKey });
  });

  it("keeps only the domain of accounts that are not ours", () => {
    expect(processRecord({ ...record, identifier: "private.person@globex.example" }, context)).toMatchObject({
      outcome: "unmatched",
      identifier: "*@globex.example",
    });
  });

  it.each([
    [{ identifier: "acme.example" }, "Invalid identifier"],
    [{ secret: "" }, "Invalid secret"],
    [{ leakedAt: "not-a-date" }, "Invalid leakedAt"],
    [{ leakedAt: "2027-06-01T00:00:00Z" }, "Leak date is in the future"],
    [{ credentialType: "retina" }, "Invalid credentialType"],
  ])("rejects %j", (change, reason) => {
    expect(processRecord({ ...record, ...change }, context)).toMatchObject({ outcome: "rejected", reason });
  });

  it("discards records with no source or id", () => {
    expect(processRecord({ ...record, source: "" }, context)).toBeNull();
    expect(processRecord("nonsense", context)).toBeNull();
  });
});
