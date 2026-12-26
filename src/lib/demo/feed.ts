import type { FeedRecord } from "../domain/pipeline";
import type { CredentialType } from "../domain/types";

/**
 * Builds the synthetic breach feed. Everything is invented: names, reserved
 * domains, and secrets that say they are fake. The same seed and clock always
 * give the same 500 records.
 */

const SOURCES = [
  "Public paste site",
  "Infected computer logs",
  "Stolen password list",
  "Forum dump",
  "Chat channel relay",
  "Public code search",
  "Marketplace listing",
] as const;

interface Leak {
  identifier: string;
  credentialType: CredentialType;
  service: string;
  /** Age of the most recent sighting. Repeats are the same age or older. */
  daysAgo: number;
  /** How far back the earlier sightings go. */
  spanDays: number;
  copies: number;
}

/** The leaks that matter: each should collapse to one incident. */
const LEAKS: Leak[] = [
  { identifier: "deploy-admin@acme.example", credentialType: "cloud_key", service: "cloud.acme.example", daysAgo: 1, spanDays: 3, copies: 14 },
  { identifier: "nadia.okafor@acme.example", credentialType: "password", service: "vpn.acme.example", daysAgo: 5, spanDays: 2, copies: 12 },
  { identifier: "teo.lindqvist@acme.example", credentialType: "password", service: "db.acme.example", daysAgo: 19, spanDays: 8, copies: 11 },
  { identifier: "github:acme-org/ci-runner", credentialType: "api_key", service: "git.acme.example", daysAgo: 4, spanDays: 2, copies: 9 },
  { identifier: "sam.whitfield@acme.example", credentialType: "session_token", service: "vpn.acme.example", daysAgo: 2, spanDays: 2, copies: 10 },
  { identifier: "ren.aoki@acmepay.example", credentialType: "api_key", service: "gateway.acmepay.example", daysAgo: 200, spanDays: 60, copies: 13 },
  { identifier: "omar.haddad@acme.example", credentialType: "password", service: "mail.acme.example", daysAgo: 75, spanDays: 20, copies: 12 },
  { identifier: "ivy.marchetti@acme.example", credentialType: "password", service: "crm.acme.example", daysAgo: 21, spanDays: 6, copies: 9 },
  // Not in the identity directory: a former employee whose account outlived them.
  { identifier: "former.employee@acme.example", credentialType: "password", service: "people.acme.example", daysAgo: 500, spanDays: 90, copies: 8 },
  { identifier: "lena.brandt@contractors.partner.example", credentialType: "password", service: "wiki.acme.example", daysAgo: 4, spanDays: 2, copies: 8 },
  { identifier: "june.castellano@acme.example", credentialType: "password", service: "people.acme.example", daysAgo: 640, spanDays: 120, copies: 6 },
  { identifier: "victor.sorensen@acme.example", credentialType: "password", service: "wiki.acme.example", daysAgo: 900, spanDays: 200, copies: 6 },
];

/** Look like ours, are not ours. */
const NEAR_MISS_DOMAINS = [
  "notacme.example",
  "acme.example.attacker.example",
  "acme-example.example",
  "acmee.example",
  "myacmepay.example",
  "acmepay.example.login.example",
  "partner.example",
  "subcontractors.partner.example",
];

const OTHER_DOMAINS = [
  "globex.example",
  "initech.example",
  "umbrella.example",
  "hooli.example",
  "stark.example",
  "wayne.example",
  "tyrell.example",
  "wonka.example",
  "cyberdyne.test",
  "soylent.test",
  "oscorp.test",
  "aperture.test",
];

const FIRST = ["alex", "blair", "casey", "devon", "emery", "finley", "gray", "harper", "indigo", "jules", "kai", "logan"];
const LAST = ["abbott", "barker", "cole", "dunn", "ellis", "frost", "grant", "hale", "irwin", "joyce", "kent", "lowe"];
const HEX = "abcdefghjkmnpqrstuvwxyz23456789";

const NEAR_MISS_COUNT = 62;
const MALFORMED_COUNT = 8;
export const FEED_SIZE = 500;

/** mulberry32: a tiny seeded generator, so the demo is repeatable. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The same account, written the way different dumps tend to write it. */
function disguise(identifier: string, variant: number): string {
  const [local, domain] = identifier.split("@");
  switch (variant % 5) {
    case 1:
      return identifier.toUpperCase();
    case 2:
      return ` ${identifier}  `;
    case 3:
      return domain ? `${local}+signup@${domain}` : identifier;
    case 4:
      return domain ? `${local}@${domain.toUpperCase()}` : identifier;
    default:
      return identifier;
  }
}

export function buildDemoFeed(now: Date, seed = 20261226): FeedRecord[] {
  const random = seededRandom(seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  const chars = (n: number) => Array.from({ length: n }, () => pick([...HEX])).join("");
  const fakeSecret = () => `${chars(2)}-fake-demo-value-${chars(4)}`;
  const daysBefore = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

  const records: Omit<FeedRecord, "recordId">[] = [];

  for (const leak of LEAKS) {
    const secret = fakeSecret();
    for (let copy = 0; copy < leak.copies; copy++) {
      records.push({
        source: SOURCES[copy % SOURCES.length],
        identifier: disguise(leak.identifier, copy),
        credentialType: leak.credentialType,
        secret,
        service: copy % 2 === 0 ? leak.service : `https://${leak.service.toUpperCase()}/login`,
        leakedAt: daysBefore(leak.daysAgo + (leak.spanDays * copy) / leak.copies),
      });
    }
  }

  const bystander = (domain: string) => ({
    source: pick(SOURCES),
    identifier: `${pick(FIRST)}.${pick(LAST)}@${domain}`,
    credentialType: random() < 0.8 ? "password" : "session_token",
    secret: fakeSecret(),
    service: `login.${domain}`,
    leakedAt: daysBefore(1 + Math.floor(random() * 1200)),
  });

  for (let i = 0; i < NEAR_MISS_COUNT; i++) {
    records.push(bystander(NEAR_MISS_DOMAINS[i % NEAR_MISS_DOMAINS.length]));
  }
  for (let i = 0; i < MALFORMED_COUNT; i++) {
    const record = bystander("acme.example");
    if (i % 4 === 0) record.identifier = "acme.example";
    if (i % 4 === 1) record.secret = "";
    if (i % 4 === 2) record.leakedAt = "not-a-date";
    if (i % 4 === 3) record.leakedAt = daysBefore(-90);
    records.push(record);
  }
  while (records.length < FEED_SIZE) records.push(bystander(pick(OTHER_DOMAINS)));

  // Fisher-Yates, so related records do not arrive next to each other.
  for (let i = records.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [records[i], records[j]] = [records[j], records[i]];
  }

  return records.map((record, index) => ({
    ...record,
    recordId: `demo-${seed}-${String(index + 1).padStart(4, "0")}`,
  }));
}
