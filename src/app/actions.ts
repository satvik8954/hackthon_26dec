"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getDb, getHmacKey, type Database } from "@/lib/db/client";
import { INCIDENT_STATUSES, ROLES, type Actor } from "@/lib/domain/types";
import { addAsset, removeAsset } from "@/lib/services/assets";
import {
  approveContainment,
  rejectContainment,
  requestContainment,
  retryContainment,
  setAutoContain,
  testLeak,
  triageIncident,
} from "@/lib/services/containment";
import { UserError } from "@/lib/services/errors";
import { importCsv, MAX_CSV_BYTES } from "@/lib/services/import";
import { resetDemo, simulateBreach, type IngestResult } from "@/lib/services/ingest";
import { getActor, setRole } from "@/lib/session";

/**
 * Server Actions are public HTTP endpoints. Each one parses its own input and
 * calls a service that checks the role again; hidden buttons are not security.
 */
export interface ActionResult {
  ok: boolean;
  message: string;
}

const id = z.coerce.number().int().positive().max(2_147_483_647); // the largest Postgres integer
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

async function perform(work: (db: Database, actor: Actor) => Promise<ActionResult | string>): Promise<ActionResult> {
  try {
    const result = await work(await getDb(), await getActor());
    refresh();
    return typeof result === "string" ? { ok: true, message: result } : result;
  } catch (error) {
    if (error instanceof UserError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) return { ok: false, message: "That request wasn't valid. Reload the page and try again." };
    console.error("action failed", error);
    return { ok: false, message: "Something failed on the server and nothing was confirmed. Try again." };
  }
}

function describe(result: IngestResult): string {
  if (result.added === 0) {
    return `Same leak again: LeakGuard recognised all ${result.received} records, so it raised no duplicate alerts.`;
  }
  return `${result.added} leaked ${result.added === 1 ? "record" : "records"} checked. ${plural(result.created, "new incident")} found.`;
}

export async function switchRole(form: FormData): Promise<ActionResult> {
  const role = z.enum(ROLES).safeParse(form.get("role"));
  if (!role.success) return { ok: false, message: "Unknown role." };
  await setRole(role.data);
  return { ok: true, message: `${role.data === "analyst" ? "You are now the Analyst. You find leaks and ask for the fix." : "You are now the Approver. You say yes or no to what the Analyst asks for."}` };
}

export async function simulate(): Promise<ActionResult> {
  return perform(async (db, actor) => describe(await simulateBreach(db, actor, { hmacKey: getHmacKey() })));
}

export async function reset(): Promise<ActionResult> {
  return perform(async (db, actor) => {
    await resetDemo(db, actor);
    await setRole("analyst"); // so the next person starts at the first step
    return "Demo reset. You are the Analyst again.";
  });
}

export async function importFeed(form: FormData): Promise<ActionResult> {
  return perform(async (db, actor) => {
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new UserError("Choose a CSV file first.");
    if (file.size > MAX_CSV_BYTES) throw new UserError("That file is too large. The limit is 500 KB.");
    return describe(await importCsv(db, actor, { name: file.name, text: await file.text() }, { hmacKey: getHmacKey() }));
  });
}

export async function requestActions(form: FormData): Promise<ActionResult> {
  return perform(async (db, actor) => {
    const actionId = form.get("actionId");
    const { requested, ran } = await requestContainment(
      db, actor, id.parse(form.get("incidentId")), actionId ? [id.parse(actionId)] : undefined,
    );
    if (requested === 0) return "Nothing left to request.";
    return ran ? `Policy allowed ${plural(requested, "action")} to run.` : `${plural(requested, "action")} sent for approval.`;
  });
}

export async function approveActions(form: FormData): Promise<ActionResult> {
  return perform(async (db, actor) => {
    const actionId = form.get("actionId");
    const { succeeded, failed } = await approveContainment(
      db, actor, id.parse(form.get("incidentId")), actionId ? [id.parse(actionId)] : undefined,
    );
    if (succeeded + failed === 0) return "Nothing was waiting for approval.";
    return failed > 0
      ? { ok: false, message: `${succeeded} succeeded and ${failed} failed. Retry the failed ${failed === 1 ? "action" : "actions"}.` }
      : `Approved. ${plural(succeeded, "action")} succeeded.`;
  });
}

export async function rejectAction(form: FormData): Promise<ActionResult> {
  return perform(async (db, actor) => {
    await rejectContainment(db, actor, id.parse(form.get("incidentId")), id.parse(form.get("actionId")));
    return "Rejected. The action is back to recommended.";
  });
}

export async function retryAction(form: FormData): Promise<ActionResult> {
  return perform(async (db, actor) => {
    const outcome = await retryContainment(db, actor, id.parse(form.get("incidentId")), id.parse(form.get("actionId")));
    if (outcome === "needs_approval") return "This leak now needs an approver, so the action was sent for approval.";
    return outcome === "succeeded" ? "Retry succeeded." : { ok: false, message: "The retry failed too. You can try again." };
  });
}

export async function tryStolenCopy(form: FormData): Promise<ActionResult> {
  return perform(async (db, actor) =>
    (await testLeak(db, actor, id.parse(form.get("incidentId")))) ? "The thief got in. Lock this leak down." : "Refused. The stolen copy no longer works.",
  );
}

export async function changeStatus(form: FormData): Promise<ActionResult> {
  return perform(async (db, actor) => {
    const status = z.enum(INCIDENT_STATUSES).parse(form.get("status"));
    const reason = z.string().max(200).catch("").parse(form.get("reason") ?? "");
    await triageIncident(db, actor, id.parse(form.get("incidentId")), status, reason);
    return `Incident is now ${status}.`;
  });
}

export async function changePolicy(form: FormData): Promise<ActionResult> {
  return perform(async (db, actor) => {
    const enabled = form.get("enabled") === "true";
    await setAutoContain(db, actor, enabled);
    return enabled
      ? "Automatic containment is on. New non-critical incidents will be contained without approval."
      : "Automatic containment is off. Every action needs approval.";
  });
}

export async function createAsset(form: FormData): Promise<ActionResult> {
  return perform(async (db, actor) => {
    const value = await addAsset(db, actor, { kind: form.get("kind"), value: form.get("value") });
    return `${value} is now monitored.`;
  });
}

export async function deleteAsset(form: FormData): Promise<ActionResult> {
  return perform(async (db, actor) => `${await removeAsset(db, actor, id.parse(form.get("id")))} is no longer monitored.`);
}
