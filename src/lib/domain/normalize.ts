/**
 * Canonical forms. Two feed records that describe the same account must
 * normalise to the same string, otherwise dedup cannot see that they match.
 */

const INVISIBLE = /[\s\u200B-\u200D\u2060\uFEFF]+/g;

export function normalizeDomain(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .toLowerCase()
    .replace(/\.+$/, "");
}

/** Lowercases, strips whitespace, and drops the "+tag" from email addresses. */
export function normalizeIdentifier(raw: string): string {
  const clean = raw
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .toLowerCase()
    .replace(/^mailto:/, "");

  const at = clean.lastIndexOf("@");
  if (at === -1) return clean;

  const local = clean.slice(0, at);
  const plus = local.indexOf("+");
  // A leading "+" is part of the name, not a tag.
  const base = plus > 0 ? local.slice(0, plus) : local;
  return `${base}@${normalizeDomain(clean.slice(at + 1))}`;
}

const HOST = /^[\p{L}\p{M}\p{N}_-]+(\.[\p{L}\p{M}\p{N}_-]+)*$/u;

/**
 * Leaked lists often glue the password on, as in "mira@acme.example:password".
 * Nothing after a separator may be kept as part of the name, so such values are refused.
 */
export function isCleanIdentifier(identifier: string): boolean {
  const at = identifier.lastIndexOf("@");
  if (at === -1) return /^[a-z0-9-]+:[a-z0-9._/-]+$/.test(identifier);
  return /^[^\s:;|,/\\@]+$/.test(identifier.slice(0, at)) && HOST.test(identifier.slice(at + 1));
}

/**
 * Reduces a URL or host to a bare hostname, so "https://VPN.acme.example/login" becomes "vpn.acme.example".
 * A URL can carry "user:password@", so that part is cut and anything that is not a plain hostname is dropped.
 */
export function normalizeServiceHost(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const host = normalizeDomain(raw)
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/^.*@/, "")
    .replace(/:\d+$/, "");
  return HOST.test(host) ? host : null;
}

export function domainOf(identifier: string): string | null {
  const at = identifier.lastIndexOf("@");
  return at === -1 ? null : identifier.slice(at + 1);
}
