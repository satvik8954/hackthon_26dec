import { describe, expect, it } from "vitest";
import { domainMatches, matchAsset, patternMatches, serviceIdentifierMatches } from "@/lib/domain/match";
import { isCleanIdentifier, normalizeIdentifier, normalizeServiceHost } from "@/lib/domain/normalize";
import { isReservedDomain } from "@/lib/domain/reserved";
import type { Asset } from "@/lib/domain/types";

const assets: Asset[] = [
  { id: 1, kind: "domain", value: "acme.example" },
  { id: 2, kind: "email_pattern", value: "*@contractors.partner.example" },
  { id: 3, kind: "service_identifier", value: "github:acme-org" },
];

describe("normalizeIdentifier", () => {
  it.each([
    ["  Mira@ACME.example ", "mira@acme.example"],
    ["mira+news@acme.example", "mira@acme.example"],
    ["mira+a+b@acme.example", "mira@acme.example"],
    ["mailto:mira@acme.example", "mira@acme.example"],
    ["mira@acme.example.", "mira@acme.example"],
    ["mi\u200Bra@acme.example", "mira@acme.example"],
    ["+mira@acme.example", "+mira@acme.example"],
    ["GitHub:Acme-Org/CI", "github:acme-org/ci"],
  ])("turns %j into %j", (raw, expected) => {
    expect(normalizeIdentifier(raw)).toBe(expected);
  });

  it("does not merge different people", () => {
    expect(normalizeIdentifier("mira.a@acme.example")).not.toBe(normalizeIdentifier("miraa@acme.example"));
  });
});

describe("normalizeServiceHost", () => {
  it.each([
    ["https://VPN.acme.example/login?x=1", "vpn.acme.example"],
    ["vpn.acme.example:8443", "vpn.acme.example"],
    ["https://sam:hunter2-fake@vpn.acme.example/login", "vpn.acme.example"],
    ["https://sam:p@ss-fake@vpn.acme.example:8443", "vpn.acme.example"],
    ["https://sam:pa/ss-fake@vpn.acme.example", null],
    ["vpn.acme.example:hunter2-fake", null],
    ["", null],
    [null, null],
  ])("turns %j into %j", (raw, expected) => {
    expect(normalizeServiceHost(raw)).toBe(expected);
  });
});

describe("isCleanIdentifier", () => {
  it.each(["mira@acme.example", "o'neil_1+@acme.example", "github:acme-org/ci-runner"])("accepts %s", (value) => {
    expect(isCleanIdentifier(value)).toBe(true);
  });

  it.each(["mira@acme.example:hunter2", "mira:hunter2@acme.example", "mira|x@acme.example", "github:acme-org/ci:hunter2"])(
    "refuses %s, which has a password attached",
    (value) => expect(isCleanIdentifier(value)).toBe(false),
  );
});

describe("domain matching", () => {
  it.each(["acme.example", "mail.acme.example", "a.b.acme.example"])("accepts %s", (domain) => {
    expect(domainMatches(domain, "acme.example")).toBe(true);
  });

  it.each([
    "notacme.example",
    "acme.example.attacker.example",
    "acme-example.example",
    "acmee.example",
    "example",
    "xacme.example",
  ])("rejects the near miss %s", (domain) => {
    expect(domainMatches(domain, "acme.example")).toBe(false);
  });
});

describe("matchAsset", () => {
  it("matches each kind of asset", () => {
    expect(matchAsset("mira@mail.acme.example", assets)?.id).toBe(1);
    expect(matchAsset("lena@contractors.partner.example", assets)?.id).toBe(2);
    expect(matchAsset("github:acme-org/ci", assets)?.id).toBe(3);
  });

  it("is not fooled by our domain in the local part", () => {
    expect(matchAsset("mira@acme.example@evil.example", assets)).toBeNull();
    expect(matchAsset("acme.example@evil.example", assets)).toBeNull();
  });

  it("rejects neighbours of patterns and service identifiers", () => {
    expect(matchAsset("lena@partner.example", assets)).toBeNull();
    expect(matchAsset("lena@subcontractors.partner.example", assets)).toBeNull();
    expect(matchAsset("github:acme-organics/ci", assets)).toBeNull();
    expect(serviceIdentifierMatches("github:acme-org", "github:acme-org")).toBe(true);
  });

  it("treats regex characters in patterns literally", () => {
    expect(patternMatches("aXb@acme.example", "a.b@acme.example")).toBe(false);
    expect(patternMatches("svc-build@acme.example", "svc-*@acme.example")).toBe(true);
    expect(patternMatches("svc-@acme.example", "svc-*@acme.example")).toBe(false);
    expect(patternMatches("a1b2c", "a*b*c")).toBe(true);
    expect(patternMatches("abc", "a*b*c")).toBe(false);
  });
});

describe("isReservedDomain", () => {
  it("only accepts names nobody can own", () => {
    expect(isReservedDomain("acme.example")).toBe(true);
    expect(isReservedDomain("example.com")).toBe(true);
    expect(isReservedDomain("notexample.com")).toBe(false);
    expect(isReservedDomain("acme.com")).toBe(false);
  });
});
