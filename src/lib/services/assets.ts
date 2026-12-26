import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/client";
import { monitoredAssets } from "../db/schema";
import { normalizeDomain, normalizeIdentifier } from "../domain/normalize";
import { isReservedDomain } from "../domain/reserved";
import { ASSET_KINDS, type Actor } from "../domain/types";
import { UserError } from "./errors";
import { audit, authorize } from "./shared";

const RESERVED_HINT = "Use a reserved domain such as acme.example. This demo doesn't accept real ones.";
const LABEL = "[a-z0-9](?:[a-z0-9-]*[a-z0-9])?";
const DOMAIN = new RegExp(`^${LABEL}(?:\\.${LABEL})+$`);

export const assetInput = z
  .object({ kind: z.enum(ASSET_KINDS), value: z.string().trim().min(1, "Enter a value to monitor.").max(253) })
  .transform(({ kind, value }) => ({
    kind,
    value: kind === "domain" ? normalizeDomain(value) : normalizeIdentifier(value),
  }))
  .superRefine(({ kind, value }, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (kind === "service_identifier") {
      if (!/^[a-z0-9-]+:[a-z0-9._/-]*[a-z0-9]$/.test(value)) fail("Use the form provider:name, such as github:acme-org.");
      return;
    }
    const parts = value.split("@");
    if (kind === "email_pattern" && (parts.length !== 2 || !/^[a-z0-9._*-]+$/.test(parts[0]))) {
      return fail("Use the form *@team.acme.example. An asterisk stands for any characters before the @.");
    }
    const domain = kind === "domain" ? value : parts[1];
    if (!DOMAIN.test(domain)) fail("That isn't a complete domain. Try one like acme.example.");
    else if (!isReservedDomain(domain)) fail(RESERVED_HINT);
  });

export async function addAsset(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorize(actor, "asset.add");
  const parsed = assetInput.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  const { kind, value } = parsed.data;

  await db.transaction(async (tx) => {
    const added = await tx.insert(monitoredAssets).values({ kind, value }).onConflictDoNothing().returning();
    if (added.length === 0) throw new UserError(`${value} is already monitored.`);
    await audit(tx, { actor: actor.id, action: "asset.added", target: value });
  });
  return value;
}

export async function removeAsset(db: Database, actor: Actor, id: number): Promise<string> {
  authorize(actor, "asset.remove");
  return db.transaction(async (tx) => {
    const [removed] = await tx.delete(monitoredAssets).where(eq(monitoredAssets.id, id)).returning();
    if (!removed) throw new UserError("That asset has already been removed.");
    await audit(tx, { actor: actor.id, action: "asset.removed", target: removed.value });
    return removed.value;
  });
}
