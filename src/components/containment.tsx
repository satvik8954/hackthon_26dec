import { approveActions, rejectAction, requestActions, retryAction } from "@/app/actions";
import { can, requiresApproval } from "@/lib/domain/containment";
import { ACTIVE_STATUSES, type ActionStatus, type ActionType, type IncidentStatus, type Role, type Severity } from "@/lib/domain/types";
import { ACTION_LABEL, ACTION_STATUS_LABEL, actorName } from "@/lib/format";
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
}

export function Containment({ incident, actions, role, autoContain }: Props) {
  const active = ACTIVE_STATUSES.includes(incident.status);
  const recommended = actions.filter((action) => action.status === "recommended").length;
  const waiting = actions.filter((action) => action.status === "pending_approval").length;
  const needsApproval = requiresApproval(incident.severity, autoContain);
  const canRequest = can(role, "containment.request");
  const canApprove = can(role, "containment.approve");

  return (
    <section aria-labelledby="containment" className="lit plate order-2 px-7 pt-10 pb-8">
      <h2 id="containment" className="text-2xl font-bold">Containment</h2>
      <p className="mt-1 text-muted">
        Simulated connectors.{" "}
        {incident.severity === "critical"
          ? "Critical incidents always need an approver."
          : needsApproval
            ? "An approver must sign off."
            : "Policy lets this severity run without approval."}
      </p>

      <ul className="mt-4 divide-y divide-line">
        {actions.map((action) => (
          <li key={action.id} className="py-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{ACTION_LABEL[action.type]}</span>
              <StatusText status={action.status} />
            </div>
            {action.result && <p className="mt-1 text-sm text-muted">{action.result}</p>}
            {action.requestedBy && (
              <p className="mt-1 text-sm text-muted">
                Requested by {actorName(action.requestedBy)}
                {action.approvedBy && `, approved by ${actorName(action.approvedBy)}`}
                {action.attempts > 1 && `, ${action.attempts} attempts`}
              </p>
            )}
            {active && canApprove && action.status === "pending_approval" && (
              <div className="mt-2 flex gap-2">
                <ActionForm action={approveActions} fields={{ incidentId: incident.id, actionId: action.id }} label="Approve" busy="Running" describe={ACTION_LABEL[action.type]} />
                <ActionForm action={rejectAction} fields={{ incidentId: incident.id, actionId: action.id }} label="Reject" busy="Rejecting" variant="quiet" describe={ACTION_LABEL[action.type]} />
              </div>
            )}
            {active && canRequest && action.status === "recommended" && recommended > 1 && (
              <ActionForm action={requestActions} fields={{ incidentId: incident.id, actionId: action.id }} label={needsApproval ? "Request only this" : "Run only this"} busy="Sending" variant="quiet" describe={ACTION_LABEL[action.type]} className="-ml-2.5" />
            )}
            {active && (action.status === "failed" || (action.status === "executing" && isStale(action))) && (
              <ActionForm action={retryAction} fields={{ incidentId: incident.id, actionId: action.id }} label="Retry" busy="Retrying" describe={ACTION_LABEL[action.type]} className="mt-2" />
            )}
          </li>
        ))}
      </ul>

      {active && (
        <div className="mt-4 space-y-3">
          {recommended > 0 && canRequest && (
            <ActionForm action={requestActions} fields={{ incidentId: incident.id }} label={needsApproval ? `Request approval for ${recommended === 1 ? "this action" : `all ${recommended}`}` : `Run ${recommended === 1 ? "this action" : `all ${recommended}`}`} busy="Sending" variant="primary" buttonClassName="w-full" />
          )}
          {waiting > 0 && canApprove && (
            <ActionForm action={approveActions} fields={{ incidentId: incident.id }} label={waiting === 1 ? "Approve and run" : `Approve and run all ${waiting}`} busy="Running containment" variant="primary" buttonClassName="w-full" />
          )}
          {waiting > 0 && !canApprove && <p className="text-muted">Waiting for an approver. Switch to Approver at the top of the page to sign off.</p>}
          {recommended > 0 && !canRequest && <p className="text-muted">An analyst has to request {recommended === 1 ? "this action" : "these actions"} first, so nobody approves their own request.</p>}
        </div>
      )}
    </section>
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
  failed: "stroke-critical",
};

function StatusText({ status }: { status: ActionStatus }) {
  return (
    <span className="whitespace-nowrap">
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" strokeWidth="2.5" className={`mr-1.5 inline align-[-0.2em] ${TONE[status]}`} aria-hidden>
        <path d={MARK[status]} />
        {status === "pending_approval" && <circle cx="10" cy="10" r="8" strokeWidth="2" />}
      </svg>
      {ACTION_STATUS_LABEL[status]}
    </span>
  );
}
