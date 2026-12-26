import { domainOf } from "./normalize";

/**
 * This is a public demo that anyone can type into, so it only accepts names
 * that RFC 2606 and RFC 6761 set aside and that can never belong to a real person.
 */
const RESERVED = /(^|\.)(example|test|invalid|localhost|example\.(com|net|org))$/;

export function isReservedDomain(domain: string): boolean {
  return RESERVED.test(domain);
}

/** Service identifiers such as "github:acme-org" have no domain and are allowed. */
export function isSafeIdentifier(identifier: string): boolean {
  const domain = domainOf(identifier);
  return domain === null ? identifier.includes(":") : isReservedDomain(domain);
}
