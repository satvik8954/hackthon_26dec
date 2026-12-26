import { createHmac } from "node:crypto";

const DOTS = "••••••••";

/**
 * A preview for humans. The dot count is constant so the length is not leaked,
 * and short secrets show less because each character gives away more of them.
 */
export function maskSecret(secret: string): string {
  const chars = [...secret];
  if (chars.length < 8) return DOTS;
  if (chars.length < 16) return `${chars[0]}${DOTS}`;
  return `${chars.slice(0, 2).join("")}${DOTS}${chars.slice(-2).join("")}`;
}

/**
 * A keyed hash rather than a plain one: leaked passwords are guessable, so an
 * unkeyed SHA-256 in a stolen database could be reversed with a wordlist.
 */
export function fingerprintSecret(secret: string, key: string): string {
  if (!key) throw new Error("A fingerprint key is required");
  return createHmac("sha256", key).update(secret, "utf8").digest("hex");
}
