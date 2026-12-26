import { domainOf } from "./normalize";
import type { Asset, AssetKind } from "./types";

/** Exact domain or a true subdomain. The "." boundary is what rejects notacme.example. */
export function domainMatches(candidate: string, monitored: string): boolean {
  return candidate === monitored || candidate.endsWith(`.${monitored}`);
}

/** Glob match where "*" stands for one or more characters. No regex is built from user input. */
export function patternMatches(value: string, pattern: string): boolean {
  const parts = pattern.split("*");
  if (parts.length === 1) return value === pattern;

  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!value.startsWith(first)) return false;

  let position = first.length;
  for (const part of parts.slice(1, -1)) {
    const found = value.indexOf(part, position + 1);
    if (found === -1) return false;
    position = found + part.length;
  }
  return value.endsWith(last) && value.length - last.length > position;
}

/** "aws:acme-prod" covers itself and anything below it, such as "aws:acme-prod/deploy". */
export function serviceIdentifierMatches(candidate: string, monitored: string): boolean {
  return candidate === monitored || candidate.startsWith(`${monitored}/`);
}

/** The most specific kinds are tried first so the recorded match is the most informative one. */
const PRECEDENCE: readonly AssetKind[] = ["service_identifier", "email_pattern", "domain"];

/** Expects an identifier that has already been through normalizeIdentifier. */
export function matchAsset(identifier: string, assets: readonly Asset[]): Asset | null {
  const domain = domainOf(identifier);

  for (const kind of PRECEDENCE) {
    const hit = assets.find((asset) => {
      if (asset.kind !== kind) return false;
      if (kind === "service_identifier") return serviceIdentifierMatches(identifier, asset.value);
      if (domain === null) return false;
      return kind === "domain"
        ? domainMatches(domain, asset.value)
        : patternMatches(identifier, asset.value);
    });
    if (hit) return hit;
  }
  return null;
}
