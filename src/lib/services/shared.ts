import { eq, sql } from "drizzle-orm";
import type { Executor } from "../db/client";
import { auditLog, settings } from "../db/schema";
import { can, type Permission } from "../domain/containment";
import type { Actor } from "../domain/types";
import { PermissionError } from "./errors";

export interface AuditEntry {
  actor: string;
  action: string;
  target: string;
  detail?: string;
  incidentId?: number;
}

export async function audit(tx: Executor, entries: AuditEntry | AuditEntry[]): Promise<void> {
  const rows = Array.isArray(entries) ? entries : [entries];
  if (rows.length > 0) await tx.insert(auditLog).values(rows);
}

/** Every service function that changes data calls this first. The UI only mirrors it. */
export function authorize(actor: Actor, permission: Permission): void {
  if (!can(actor.role, permission)) {
    throw new PermissionError(`The ${actor.role} role can't do this.`);
  }
}

/** Serialises ingest and reset, so two people pressing the button at once is safe. */
export async function lockPipeline(tx: Executor): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(726354)`);
}

export async function isAutoContainOn(tx: Executor): Promise<boolean> {
  const [row] = await tx.select().from(settings).where(eq(settings.id, 1));
  return row?.autoContain ?? false;
}
