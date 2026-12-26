import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import type { Database, Executor } from "../db/client";
import { containmentActions, incidents, services, settings } from "../db/schema";
import { canApprove, POLICY_ACTOR, requiresApproval } from "../domain/containment";
import { stillWorks } from "../domain/explain";
import { describeAttempt, thiefGotIn, tryAsThief } from "../domain/thief";
import { ACTIVE_STATUSES, type Actor, type ActionType, type IncidentStatus } from "../domain/types";
import { connectors } from "./connectors";
import { PermissionError, UserError } from "./errors";
import { audit, authorize, isAutoContainOn } from "./shared";

type Action = typeof containmentActions.$inferSelect;
type Incident = typeof incidents.$inferSelect;

/** An action still "executing" after this long lost its worker, so it may be claimed again. */
const STALE_MS = 60_000;

const ACTION_NAMES: Record<ActionType, string> = {
  rotate_credential: "Rotate credential",
  invalidate_sessions: "Invalidate sessions",
  enforce_mfa: "Enforce MFA",
  notify_owner: "Notify owner",
};

const target = (action: Action, incident: Incident) => `${ACTION_NAMES[action.type]} for ${incident.identifier}`;

/** Locks the incident row, so approval rules are checked against a severity that cannot shift underneath. */
async function loadIncident(tx: Executor, incidentId: number): Promise<Incident> {
  const [incident] = await tx.select().from(incidents).where(eq(incidents.id, incidentId)).for("update");
  if (!incident) throw new UserError("That incident no longer exists. The demo may have been reset.");
  return incident;
}

function assertActive(incident: Incident): void {
  if (!ACTIVE_STATUSES.includes(incident.status)) {
    throw new UserError(`This incident is ${incident.status}, so containment can't be changed.`);
  }
}

const actionsWith = (tx: Executor, incidentId: number, statuses: Action["status"][], actionIds?: number[]) =>
  tx
    .select()
    .from(containmentActions)
    .where(
      and(
        eq(containmentActions.incidentId, incidentId),
        inArray(containmentActions.status, statuses),
        actionIds ? inArray(containmentActions.id, actionIds) : undefined,
      ),
    )
    .orderBy(asc(containmentActions.id));

/**
 * Analyst asks for the recommended actions. They either wait for an approver
 * or, on a non-critical incident with the policy on, run straight away.
 * Omit actionIds to request everything that is still only recommended.
 */
export async function requestContainment(
  db: Database,
  actor: Actor,
  incidentId: number,
  actionIds?: number[],
): Promise<{ requested: number; ran: boolean }> {
  authorize(actor, "containment.request");

  const { requested, claimed } = await db.transaction(async (tx) => {
    const incident = await loadIncident(tx, incidentId);
    assertActive(incident);
    const needsApproval = requiresApproval(incident.severity, await isAutoContainOn(tx));
    const pending = await actionsWith(tx, incidentId, ["recommended"], actionIds);

    await submit(tx, pending, actor.id);
    await audit(
      tx,
      pending.map((action) => ({
        actor: actor.id,
        action: "containment.requested",
        target: target(action, incident),
        detail: needsApproval ? "Waiting for an approver" : "Allowed by policy without approval",
        incidentId,
      })),
    );
    if (pending.length > 0 && incident.status === "open") {
      await tx.update(incidents).set({ status: "investigating" }).where(eq(incidents.id, incidentId));
    }
    return { requested: pending.length, claimed: needsApproval ? [] : await claim(tx, pending, POLICY_ACTOR) };
  });

  await runAll(db, incidentId, claimed);
  return { requested, ran: claimed.length > 0 };
}

/** Approver signs off. Omit actionIds to approve everything waiting on the incident. */
export async function approveContainment(
  db: Database,
  actor: Actor,
  incidentId: number,
  actionIds?: number[],
): Promise<{ succeeded: number; failed: number }> {
  authorize(actor, "containment.approve");

  const approved = await db.transaction(async (tx) => {
    const incident = await loadIncident(tx, incidentId);
    assertActive(incident);
    const waiting = await actionsWith(tx, incidentId, ["pending_approval"], actionIds);
    for (const action of waiting) {
      if (!canApprove(actor, action.requestedBy)) {
        throw new PermissionError("You can't approve an action you requested yourself.");
      }
    }
    await audit(
      tx,
      waiting.map((action) => ({
        actor: actor.id,
        action: "containment.approved",
        target: target(action, incident),
        detail: `Requested by ${action.requestedBy}`,
        incidentId,
      })),
    );
    return claim(tx, waiting, actor.id);
  });

  return runAll(db, incidentId, approved);
}

/** Sends a waiting action back to recommended. */
export async function rejectContainment(db: Database, actor: Actor, incidentId: number, actionId: number): Promise<void> {
  authorize(actor, "containment.approve");
  await db.transaction(async (tx) => {
    const incident = await loadIncident(tx, incidentId);
    const [action] = await actionsWith(tx, incidentId, ["pending_approval"], [actionId]);
    if (!action) throw new UserError("That action is no longer waiting for approval.");
    await withdraw(tx, [action]);
    await audit(tx, {
      actor: actor.id,
      action: "containment.rejected",
      target: target(action, incident),
      detail: `Requested by ${action.requestedBy}`,
      incidentId,
    });
  });
}

async function withdraw(tx: Executor, actions: Action[]): Promise<void> {
  if (actions.length === 0) return;
  await tx
    .update(containmentActions)
    .set({ status: "recommended", requestedBy: null, updatedAt: new Date() })
    .where(inArray(containmentActions.id, actions.map((action) => action.id)));
}

/**
 * A person's approval still stands, so their retry needs no second one. Policy
 * approval only holds while policy still allows it: a newer sighting may have
 * made the incident critical, and then a person has to approve.
 */
export async function retryContainment(
  db: Database,
  actor: Actor,
  incidentId: number,
  actionId: number,
): Promise<"succeeded" | "failed" | "needs_approval"> {
  authorize(actor, "containment.retry");
  const action = await db.transaction(async (tx) => {
    const incident = await loadIncident(tx, incidentId);
    assertActive(incident);
    const [found] = await actionsWith(tx, incidentId, ["failed", "executing"], [actionId]);
    if (!found) throw new UserError("That action has nothing to retry.");
    if (found.status === "executing" && !isStale(found)) throw new UserError("That action is still running.");

    let approvedBy = found.approvedBy!;
    if (approvedBy === POLICY_ACTOR && requiresApproval(incident.severity, await isAutoContainOn(tx))) {
      if (!canApprove(actor, found.requestedBy)) {
        await submit(tx, [found], actor.id);
        await audit(tx, {
          actor: actor.id,
          action: "containment.requested",
          target: target(found, incident),
          detail: "Policy no longer allows this, so it is waiting for an approver",
          incidentId,
        });
        return null;
      }
      approvedBy = actor.id;
      await audit(tx, {
        actor: actor.id,
        action: "containment.approved",
        target: target(found, incident),
        detail: `Requested by ${found.requestedBy}`,
        incidentId,
      });
    }
    await audit(tx, {
      actor: actor.id,
      action: "containment.retried",
      target: target(found, incident),
      detail: `Attempt ${found.attempts + 1}`,
      incidentId,
    });
    const [claimed] = await claim(tx, [found], approvedBy);
    return claimed;
  });
  if (!action) return "needs_approval";
  const { succeeded } = await runAll(db, incidentId, [action]);
  return succeeded === 1 ? "succeeded" : "failed";
}

/** Simulates the thief using the stolen copy, and keeps the answer in the audit log. */
export async function testLeak(db: Database, actor: Actor, incidentId: number): Promise<boolean> {
  authorize(actor, "leak.test");
  return db.transaction(async (tx) => {
    const incident = await loadIncident(tx, incidentId);
    const actions = await tx.select().from(containmentActions).where(eq(containmentActions.incidentId, incidentId));
    const attempt = tryAsThief({ credentialType: incident.credentialType, stillWorks: stillWorks(incident.scoreBreakdown), actions });
    await audit(tx, { actor: actor.id, action: "leak.tested", target: incident.identifier, detail: describeAttempt(attempt), incidentId });
    return thiefGotIn(attempt);
  });
}

/** True when the worker that was running this action has gone away. */
export function isStale(action: { updatedAt: Date }): boolean {
  return Date.now() - action.updatedAt.getTime() > STALE_MS;
}

async function submit(tx: Executor, actions: Action[], requestedBy: string): Promise<void> {
  if (actions.length === 0) return;
  await tx
    .update(containmentActions)
    .set({ status: "pending_approval", requestedBy, approvedBy: null, result: null, updatedAt: new Date() })
    .where(inArray(containmentActions.id, actions.map((action) => action.id)));
}

/**
 * Moves actions to "executing". Always called while the incident row is
 * locked, so a double click or a second approver finds nothing left to claim.
 */
async function claim(tx: Executor, actions: Action[], approvedBy: string): Promise<Action[]> {
  if (actions.length === 0) return [];
  return tx
    .update(containmentActions)
    .set({ status: "executing", approvedBy, attempts: sql`${containmentActions.attempts} + 1`, updatedAt: new Date() })
    .where(inArray(containmentActions.id, actions.map((action) => action.id)))
    .returning();
}

/**
 * Calls the connectors for claimed actions side by side, then records every
 * outcome in one transaction. The calls happen outside any transaction, so a
 * slow provider never holds a lock.
 */
async function runAll(
  db: Database,
  incidentId: number,
  actions: Action[],
): Promise<{ succeeded: number; failed: number }> {
  const tally = { succeeded: 0, failed: 0 };
  if (actions.length === 0) return tally;

  const [row] = await db
    .select({ incident: incidents, serviceName: services.name })
    .from(incidents)
    .leftJoin(services, eq(services.id, incidents.serviceId))
    .where(eq(incidents.id, incidentId));
  if (!row) throw new UserError("The demo was reset before this could run.");
  const outcomes = await Promise.all(
    actions.map(async (action) => ({
      action,
      ...(await callConnector(action, row.incident, row.serviceName ?? row.incident.serviceHost ?? "an unknown service")),
    })),
  );

  await db.transaction(async (tx) => {
    const incident = await loadIncident(tx, incidentId);
    const recorded = await Promise.all(
      outcomes.map(({ action, ok, message }) =>
        tx
          .update(containmentActions)
          .set({ status: ok ? "succeeded" : "failed", result: message, updatedAt: new Date() })
          // Ignore a late answer if the action has moved on without it.
          .where(
            and(
              eq(containmentActions.id, action.id),
              eq(containmentActions.status, "executing"),
              eq(containmentActions.attempts, action.attempts),
            ),
          )
          .returning({ id: containmentActions.id }),
      ),
    );
    await audit(
      tx,
      outcomes
        .filter((_, index) => recorded[index].length > 0)
        .map(({ action, ok, message }) => ({
          actor: "connector",
          action: ok ? "containment.succeeded" : "containment.failed",
          target: target(action, incident),
          detail: message,
          incidentId,
        })),
    );

    const [unfinished] = await tx
      .select({ id: containmentActions.id })
      .from(containmentActions)
      .where(and(eq(containmentActions.incidentId, incidentId), ne(containmentActions.status, "succeeded")))
      .limit(1);
    if (!unfinished && incident.status !== "contained") {
      await tx.update(incidents).set({ status: "contained" }).where(eq(incidents.id, incidentId));
      await audit(tx, {
        actor: "pipeline",
        action: "incident.contained",
        target: incident.identifier,
        detail: "Every containment action succeeded",
        incidentId,
      });
    }
  });

  for (const { ok } of outcomes) tally[ok ? "succeeded" : "failed"]++;
  return tally;
}

async function callConnector(action: Action, incident: Incident, serviceName: string) {
  try {
    return await connectors[action.type]({
      idempotencyKey: `containment-${action.id}`,
      identifier: incident.identifier,
      serviceName,
      serviceHost: incident.serviceHost,
      attempt: action.attempts,
    });
  } catch (error) {
    console.error("connector threw", { actionId: action.id, type: action.type, error });
    return { ok: false, message: "The connector stopped unexpectedly" };
  }
}

const AUTOMATIC_BATCH = 10;

/** Called after ingest for new incidents the policy allows to run on their own. */
export async function runAutomatically(db: Database, incidentIds: number[]): Promise<void> {
  for (let start = 0; start < incidentIds.length; start += AUTOMATIC_BATCH) {
    await Promise.all(incidentIds.slice(start, start + AUTOMATIC_BATCH).map((id) => runOneAutomatically(db, id)));
  }
}

async function runOneAutomatically(db: Database, incidentId: number): Promise<void> {
  const claimed = await db.transaction(async (tx) => {
    const incident = await loadIncident(tx, incidentId);
    // Someone may have dismissed it, or the severity or policy may have changed, since ingest.
    if (!ACTIVE_STATUSES.includes(incident.status)) return [];
    if (requiresApproval(incident.severity, await isAutoContainOn(tx))) return [];
    const actions = await actionsWith(tx, incidentId, ["recommended"]);
    await submit(tx, actions, "pipeline");
    await audit(
      tx,
      actions.map((action) => ({
        actor: POLICY_ACTOR,
        action: "containment.requested",
        target: target(action, incident),
        detail: "Allowed by policy without approval",
        incidentId,
      })),
    );
    return claim(tx, actions, POLICY_ACTOR);
  });
  await runAll(db, incidentId, claimed);
}

const TRIAGE: Record<IncidentStatus, readonly IncidentStatus[]> = {
  open: ["investigating", "dismissed"],
  investigating: ["open", "dismissed"],
  dismissed: ["open"],
  contained: [],
};

/** Manual status changes. "contained" is missing on purpose: only finished actions can set it. */
export async function triageIncident(
  db: Database,
  actor: Actor,
  incidentId: number,
  status: IncidentStatus,
  reason = "",
): Promise<void> {
  authorize(actor, "incident.triage");
  await db.transaction(async (tx) => {
    const incident = await loadIncident(tx, incidentId);
    if (incident.status === status) return;
    if (!TRIAGE[incident.status].includes(status)) {
      throw new UserError(`An incident that is ${incident.status} can't be moved to ${status}.`);
    }
    if (status === "dismissed") {
      if (reason.trim().length < 5) throw new UserError("Say in a few words why this leak is safe to ignore.");
      if (incident.severity === "critical") authorize(actor, "incident.dismiss_critical");
      await withdraw(tx, await actionsWith(tx, incidentId, ["pending_approval"]));
    }
    await tx.update(incidents).set({ status }).where(eq(incidents.id, incidentId));
    await audit(tx, {
      actor: actor.id,
      action: "incident.status_changed",
      target: incident.identifier,
      detail: `${incident.status} to ${status}${status === "dismissed" ? `. Reason: ${reason.trim()}` : ""}`,
      incidentId,
    });
  });
}

export async function setAutoContain(db: Database, actor: Actor, enabled: boolean): Promise<void> {
  authorize(actor, "policy.change");
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(settings).where(eq(settings.id, 1)).for("update");
    if (before?.autoContain === enabled) return;
    await tx
      .insert(settings)
      .values({ id: 1, autoContain: enabled })
      .onConflictDoUpdate({ target: settings.id, set: { autoContain: enabled } });
    await audit(tx, {
      actor: actor.id,
      action: "policy.changed",
      target: "Automatic containment",
      detail: enabled ? "Turned on for non-critical incidents" : "Turned off",
    });
  });
}
