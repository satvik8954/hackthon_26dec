import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { changeStatus } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Dial } from "@/components/dial";
import { BlastRadius } from "@/components/blast-radius";
import { EventGroups } from "@/components/event-groups";
import { Containment } from "@/components/containment";
import { Identifier } from "@/components/identifier";
import { SeverityTag } from "@/components/severity";
import { ThiefTest } from "@/components/thief-test";
import { SourceTimeline } from "@/components/source-timeline";
import { getDb } from "@/lib/db/client";
import { can } from "@/lib/domain/containment";
import { dangerSummary, leakHeadline, stillWorks } from "@/lib/domain/explain";
import { SEVERITY_FLOOR, severityFor, type ScoreFactor } from "@/lib/domain/score";
import { tryAsThief } from "@/lib/domain/thief";
import { ACTIVE_STATUSES, CRITICALITIES } from "@/lib/domain/types";
import { CREDENTIAL_LABEL, formatDate, SEVERITY_LABEL, STATUS_LABEL } from "@/lib/format";
import { getIncident } from "@/lib/services/queries";
import { isAutoContainOn } from "@/lib/services/shared";
import { getActor } from "@/lib/session";

export const metadata: Metadata = { title: "Incident" };

export default async function IncidentPage({ params }: PageProps<"/incidents/[id]">) {
  const id = z.coerce.number().int().positive().max(2_147_483_647).safeParse((await params).id);
  if (!id.success) notFound();
  const db = await getDb();
  const [detail, actor, autoContain] = await Promise.all([getIncident(db, id.data), getActor(), isAutoContainOn(db)]);
  if (!detail) notFound();
  const { incident, identity, service, evidence, reachable, actions, history } = detail;
  const sample = evidence[0];
  const active = ACTIVE_STATUSES.includes(incident.status);
  const ranked = [...reachable].sort((a, b) => CRITICALITIES.indexOf(a.criticality) - CRITICALITIES.indexOf(b.criticality));
  const canDismiss = incident.severity !== "critical" || can(actor.role, "incident.dismiss_critical");

  return (
    <>
      <Link href="/incidents" className="textlink inline-flex min-h-11 items-center">Incidents</Link>
      {/* On small screens both columns dissolve, so the lockdown follows the summary. */}
      <div className="mt-2 grid items-start gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_23.5rem]">
        <div className="contents lg:block lg:space-y-10">
          <header>
            <h1 className="!text-[clamp(1.875rem,4vw,3.5rem)] break-words"><Identifier value={incident.identifier} /></h1>
            <p className="mt-5 max-w-[54ch] text-[1.1875rem]">
              {active && `${leakHeadline(identity?.privilege ?? null, incident.credentialType)}. `}
              {dangerSummary({ status: incident.status, credentialType: incident.credentialType, factors: incident.scoreBreakdown, replaced: actions.some(({ type, status }) => type === "rotate_credential" && status === "succeeded"), reachable: identity ? ranked.map(({ name }) => name) : null })}
            </p>
            {incident.status === "contained" && <p className="mt-2 text-muted">The score and evidence below show how it looked when it leaked.</p>}
            <p className="mt-2 max-w-[60ch] text-[1rem] text-muted">
              {CREDENTIAL_LABEL[incident.credentialType]} for {service?.name ?? incident.serviceHost ?? "an unknown service"}, found in {evidence.length} {evidence.length === 1 ? "record" : "records"} from {incident.sourceCount} {incident.sourceCount === 1 ? "source" : "sources"}
            </p>
          </header>

          <div className="order-2 grid grid-cols-[auto_minmax(0,1fr)] items-end gap-x-[clamp(1rem,4vw,4rem)] overflow-hidden max-lg:-mb-10 lg:!mb-0">
            <div className="pb-6">
              <p className="-ml-[0.04em] text-[clamp(5rem,13vw,12rem)] leading-[0.8] font-[550] tracking-[-0.05em] [font-stretch:115%] tabular-nums">{incident.score}</p>
              <p className="mt-6 flex flex-wrap items-center gap-x-5 text-[1rem]"><SeverityTag severity={incident.severity} /> <span>{actions.some((action) => action.status === "pending_approval") ? "Needs approval" : STATUS_LABEL[incident.status]}</span></p>
            </div>
            <Dial score={incident.score} still className="block w-full max-w-[24rem] justify-self-end" />
          </div>

          <ThiefTest
            incidentId={incident.id}
            credentialType={incident.credentialType}
            serviceName={service?.name ?? incident.serviceHost ?? "an unknown service"}
            history={history}
            now={tryAsThief({ credentialType: incident.credentialType, stillWorks: stillWorks(incident.scoreBreakdown), actions })}
          />
          <ScoreBreakdown score={incident.score} factors={incident.scoreBreakdown} />

          <section aria-labelledby="blast" className="tile order-3">
            <h2 id="blast">What a thief could reach</h2>
            {identity ? (
              <>
                <p className="mt-2 max-w-[65ch] text-muted">
                  {identity.role}, {identity.privilege} access. MFA is {identity.mfaEnabled ? "on" : "off"}. Credential last changed {formatDate(identity.lastPasswordChange)}. This is the blast radius: {reachable.length} {reachable.length === 1 ? "service" : "services"} this account can open.
                </p>
                <BlastRadius identifier={incident.identifier} leakedServiceId={incident.serviceId} services={reachable} />
              </>
            ) : (
              <p className="mt-2 max-w-[65ch] text-muted">This account is on a monitored domain but isn&apos;t in the identity directory, so its access is unknown. Check whether it belongs to someone who has left.</p>
            )}
          </section>

          <section aria-labelledby="evidence" className="tile order-3">
            <h2 id="evidence">Evidence</h2>
            <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-[auto_1fr]">
              <div>
                <dt className="text-muted">Masked secret</dt>
                <dd className="font-mono text-lg">{sample?.maskedSecret}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted">Fingerprint</dt>
                <dd className="font-mono text-lg break-all">{sample?.fingerprint?.slice(0, 16)}<span aria-hidden>…</span></dd>
              </div>
            </dl>
            <p className="mt-3 max-w-[65ch] text-muted">LeakGuard never stores the full secret. The fingerprint is a one-way code that spots the same leak again without revealing it.</p>
            <h3 className="mt-10">Where and when it was seen</h3>
            <SourceTimeline evidence={evidence} />
          </section>
        <section aria-labelledby="history" className="tile order-4">
          <h2 id="history">History</h2>
          <EventGroups entries={history} hideTitle />
        </section>
        </div>

        <div className="contents lg:sticky lg:top-20 lg:-mx-1.5 lg:block lg:max-h-[calc(100svh-6rem)] lg:overflow-y-auto lg:px-1.5">
        <Containment incident={incident} actions={actions} role={actor.role} autoContain={autoContain} stillWorks={stillWorks(incident.scoreBreakdown)} />

        {incident.status !== "contained" && (
          <section aria-label="Other choices" className="order-1 flex flex-wrap gap-x-7 gap-y-2">
            {incident.status === "open" && <ActionForm action={changeStatus} fields={{ incidentId: incident.id, status: "investigating" }} label="Mark as investigating" busy="Saving" variant="quiet" />}
            {active && canDismiss && (
              <details className="open:w-full">
                <summary className="btn btn-quiet list-none">Dismiss</summary>
                <ActionForm action={changeStatus} fields={{ incidentId: incident.id, status: "dismissed" }} label="Dismiss this leak" busy="Saving" className="tile mt-2 space-y-3">
                  <label className="block">
                    <span className="mb-1.5 block">Why is this safe to ignore?</span>
                    <input name="reason" required minLength={5} maxLength={200} autoComplete="off" className="field" />
                  </label>
                </ActionForm>
              </details>
            )}
            {incident.status === "dismissed" && <ActionForm action={changeStatus} fields={{ incidentId: incident.id, status: "open" }} label="Reopen" busy="Saving" />}
          </section>
        )}

        </div>
      </div>
    </>
  );
}

function ScoreBreakdown({ score, factors }: { score: number; factors: ScoreFactor[] }) {
  const severity = severityFor(score);
  return (
    <section aria-labelledby="score" className="tile order-2">
      <h2 id="score">Why it scored {score}</h2>
      <p className="mt-1.5 text-muted">
        {SEVERITY_LABEL[severity]} {severity === "low" ? `is anything under ${SEVERITY_FLOOR.medium}` : `starts at ${SEVERITY_FLOOR[severity]}`}. Four things add up to the score.
      </p>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {factors.map((factor) => (
          <li key={factor.key} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 py-3.5 sm:grid-cols-[11rem_1fr_auto]">
            <p className="font-semibold">{factor.label}</p>
            <p className="text-[1rem] text-muted max-sm:row-start-2">{factor.reason}</p>
            <p className="text-right tabular-nums"><span className="text-[1.375rem] font-semibold tracking-tight">{factor.points}</span> <span className="text-[0.9375rem] text-muted">of {factor.max}</span></p>
          </li>
        ))}
      </ul>
    </section>
  );
}
