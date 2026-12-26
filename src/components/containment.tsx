import Link from "next/link";
import { approveActions, rejectAction, requestActions, retryAction, switchRole } from "@/app/actions";
import { can, requiresApproval } from "@/lib/domain/containment";
import { ACTIVE_STATUSES, ROLES, type ActionStatus, type ActionType, type IncidentStatus, type Role, type Severity } from "@/lib/domain/types";
import { ACTION_HELP, ACTION_LABEL, ACTION_STATUS_LABEL, actorName, ROLE_JOB, ROLE_LABEL } from "@/lib/format";
import { isStale } from "@/lib/services/containment";
import { ActionForm } from "./action-form";

interface Action {
  id: number;
  type: ActionType;
  status: ActionStatus;
  requestedBy: string | null;
  approvedBy: string | null;
  result: string | null;
  attempts: number;
  updatedAt: Date;
}

interface Props {
  incident: { id: number; severity: Severity; status: IncidentStatus };
  actions: Action[];
  role: Role;
  autoContain: boolean;
  /** False when the credential was already changed after the leak. */
  stillWorks: boolean;
}

const everyOne = (count: number) => (count === 2 ? "both" : `all ${count}`);

export function Containment({ incident, actions, role, autoContain, stillWorks }: Props) {
  const active = ACTIVE_STATUSES.includes(incident.status);
  const recommended = actions.filter((action) => action.status === "recommended").length;
  const waiting = actions.filter((action) => action.status === "pending_approval").length;
  const retriable = actions.filter((action) => action.status === "failed" || (action.status === "executing" && isStale(action)));
  const needsApproval = requiresApproval(incident.severity, autoContain);
  const canRequest = can(role, "containment.request");
  const canApprove = can(role, "containment.approve");

  return (
    <section aria-labelledby="containment" className="tile order-1">
      <h2 id="containment">{incident.status === "contained" ? "Locked down" : active ? "Lock it down" : "No action needed"}</h2>
      <p className="mt-1.5 text-muted">
        {incident.status === "contained"
          ? "Every containment step is done, so this leak no longer pulls the clock towards midnight."
          : !active
            ? "This leak was dismissed. Reopen it to use these steps."
            : needsApproval
              ? retriable.length > 0 && waiting === 0 ? "Next: retry the step that failed." : "This takes two people, and you play both."
              : "Policy lets this severity run without approval."}{" "}
        {active || incident.status === "contained" ? "Simulated: no real system is touched." : ""}
      </p>

      {incident.status === "contained" && <Link href="/" className="btn btn-primary mt-4 w-full">See where the clock is now</Link>}
      {active && needsApproval && waiting + recommended > 0 && (
        <ol className="mt-4 grid grid-cols-2 gap-x-4">
          {ROLES.map((person, index) => {
            const turn = person === (waiting > 0 ? "approver" : "analyst");
            return (
              <li key={person} aria-current={turn ? "step" : undefined} className={`border-t-2 pt-2 ${turn ? "border-bone" : "border-line text-muted"}`}>
                <span className="font-semibold">{index + 1}. {ROLE_LABEL[person]}</span>
                <span className="block text-[0.9375rem]">{ROLE_JOB[person]}</span>
                <span className="block text-[0.9375rem] text-muted">{person === "analyst" && waiting > 0 ? "Done" : turn ? person === role ? "Your turn" : "Their turn" : "After that"}</span>
              </li>
            );
          })}
        </ol>
      )}
      {active && (
        <div className="mt-5 space-y-3">
          {waiting > 0 && canApprove && (
            <ActionForm action={approveActions} fields={{ incidentId: incident.id }} label={waiting === 1 ? "Approve and run" : `Approve and run ${everyOne(waiting)}`} busy="Running containment" variant="primary" buttonClassName="w-full" />
          )}
          {waiting > 0 && !canApprove && (
            <Handover to="approver" text="Sent. Now the Approver, such as the head of security, has to say yes. In this demo you play them too." />
          )}
          {retriable.length === 1 && (
            <ActionForm action={retryAction} fields={{ incidentId: incident.id, actionId: retriable[0].id }} label="Retry the failed step" busy="Retrying" describe={ACTION_LABEL[retriable[0].type]} variant={waiting > 0 ? "plain" : "primary"} buttonClassName="w-full" />
          )}
          {recommended > 0 && canRequest && (
            <ActionForm action={requestActions} fields={{ incidentId: incident.id }} label={needsApproval ? `Request approval for ${recommended === 1 ? "this action" : everyOne(recommended)}` : `Run ${recommended === 1 ? "this action" : everyOne(recommended)}`} busy="Sending" variant={waiting + retriable.length > 0 ? "plain" : "primary"} buttonClassName="w-full" />
          )}
          {recommended > 0 && !canRequest && waiting + retriable.length === 0 && (
            <Handover to="analyst" text="You are the Approver, but there is nothing to approve yet. The Analyst has to ask first, so no one person can do this alone." secondary />
          )}
        </div>
      )}

      <ul className="mt-4 divide-y divide-line">
        {actions.map((action) => (
          <li key={action.id} className="py-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold whitespace-nowrap">{ACTION_LABEL[action.type]}</span>
              {(active || action.status !== "recommended") && <StatusText status={action.status} />}
            </div>
            {!action.result && (
              <div className="flex items-center justify-between gap-3">
                <p className="mt-1 text-[0.9375rem] text-muted">{action.type === "rotate_credential" && !stillWorks ? "Already changed after the leak. Doing it again is a precaution" : ACTION_HELP[action.type]}</p>
                {active && canRequest && action.status === "recommended" && recommended > 1 && (
                  <ActionForm action={requestActions} fields={{ incidentId: incident.id, actionId: action.id }} label={needsApproval ? "Request this" : "Run this"} busy="Sending" variant="quiet" describe={ACTION_LABEL[action.type]} buttonClassName="lg:!min-h-9 !min-h-11 !px-0 !text-[0.9375rem] whitespace-nowrap" />
                )}
              </div>
            )}
            {action.result && <p className="mt-1 text-[0.9375rem] text-muted">{action.result}</p>}
            {action.requestedBy && (
              <p className="mt-1 text-[0.9375rem] text-muted">
                Requested by {actorName(action.requestedBy)}
                {action.approvedBy && `, approved by ${actorName(action.approvedBy)}`}
                {action.attempts > 1 && `, ${action.attempts} attempts`}
              </p>
            )}
            {active && canApprove && action.status === "pending_approval" && (
              <div className="mt-2 flex gap-2">
                {waiting > 1 && <ActionForm action={approveActions} fields={{ incidentId: incident.id, actionId: action.id }} label="Approve" busy="Running" describe={ACTION_LABEL[action.type]} />}
                <ActionForm action={rejectAction} fields={{ incidentId: incident.id, actionId: action.id }} label="Reject" busy="Rejecting" variant="quiet" buttonClassName={waiting > 1 ? "" : "!px-0"} describe={ACTION_LABEL[action.type]} />
              </div>
            )}
            {active && retriable.length > 1 && retriable.includes(action) && (
              <ActionForm action={retryAction} fields={{ incidentId: incident.id, actionId: action.id }} label="Retry" busy="Retrying" describe={ACTION_LABEL[action.type]} className="mt-2" />
            )}
          </li>
        ))}
      </ul>

    </section>
  );
}

/** The other role's turn, with the demo switch right where the reader is looking. */
function Handover({ to, text, secondary = false }: { to: Role; text: string; secondary?: boolean }) {
  return (
    <>
      <p className="text-muted">{text}</p>
      <ActionForm action={switchRole} fields={{ role: to }} label={`Continue as ${ROLE_LABEL[to]}`} busy="Switching" variant={secondary ? "plain" : "primary"} buttonClassName="w-full" />
    </>
  );
}

const MARK: Record<ActionStatus, string> = {
  recommended: "M6 10H14",
  pending_approval: "M10 5V10L13.5 12",
  executing: "M6.5 5L14 10L6.5 15Z",
  succeeded: "M5 10.5L8.5 14L15 6.5",
  failed: "M6 6L14 14M14 6L6 14",
};
const TONE: Record<ActionStatus, string> = {
  recommended: "stroke-muted",
  pending_approval: "stroke-high",
  executing: "stroke-bone",
  succeeded: "stroke-ok",
  failed: "stroke-bone",
};

function StatusText({ status }: { status: ActionStatus }) {
  return (
    <span className="text-[0.9375rem] whitespace-nowrap text-muted">
      <svg key={status} width="18" height="18" viewBox="0 0 20 20" fill="none" strokeWidth="2.5" className={`pop mr-1.5 inline align-[-0.2em] ${TONE[status]}`} aria-hidden>
        <path d={MARK[status]} />
        {status === "pending_approval" && <circle cx="10" cy="10" r="8" strokeWidth="2" />}
      </svg>
      {ACTION_STATUS_LABEL[status]}
    </span>
  );
}
