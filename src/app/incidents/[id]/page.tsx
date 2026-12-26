import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { changeStatus } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { AuditList } from "@/components/audit-list";
import { BlastRadius } from "@/components/blast-radius";
import { Containment } from "@/components/containment";
import { Identifier } from "@/components/identifier";
import { SeverityGlyph, SeverityTag } from "@/components/severity";
import { SourceTimeline } from "@/components/source-timeline";
import { getDb } from "@/lib/db/client";
import { can } from "@/lib/domain/containment";
import { SEVERITY_FLOOR, type ScoreFactor } from "@/lib/domain/score";
import { SEVERITIES } from "@/lib/domain/types";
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
  const canDismiss = incident.severity !== "critical" || can(actor.role, "incident.dismiss_critical");

  return (
    <>
      <Link href="/incidents" className="textlink inline-flex min-h-11 items-center text-muted">Back to incidents</Link>
      <header className="mt-2 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="min-w-0">
          <h1 className="text-4xl font-extrabold tracking-tight break-words sm:text-6xl"><Identifier value={incident.identifier} /></h1>
          <p className="mt-2 text-lg text-muted">
            {CREDENTIAL_LABEL[incident.credentialType]} for {service?.name ?? incident.serviceHost ?? "an unknown service"}, found in {evidence.length} {evidence.length === 1 ? "record" : "records"} from {incident.sourceCount} {incident.sourceCount === 1 ? "source" : "sources"}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <SeverityTag severity={incident.severity} />
            <span className="font-semibold">{STATUS_LABEL[incident.status]}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {incident.status === "open" && <ActionForm action={changeStatus} fields={{ incidentId: incident.id, status: "investigating" }} label="Start investigating" busy="Saving" />}
          {(incident.status === "open" || incident.status === "investigating") && canDismiss && (
            <ActionForm action={changeStatus} fields={{ incidentId: incident.id, status: "dismissed" }} label="Dismiss" busy="Saving" variant="quiet" />
          )}
          {incident.status === "dismissed" && <ActionForm action={changeStatus} fields={{ incidentId: incident.id, status: "open" }} label="Reopen" busy="Saving" />}
        </div>
      </header>

      {/* On small screens both columns dissolve so containment can sit right after the score. */}
      <div className="mt-10 grid items-start gap-x-14 gap-y-14 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="contents space-y-14 lg:block">
          <ScoreBreakdown score={incident.score} factors={incident.scoreBreakdown} />

          <section aria-labelledby="blast" className="order-3">
            <h2 id="blast" className="text-2xl font-bold">Blast radius</h2>
            {identity ? (
              <>
                <p className="mt-2 max-w-[65ch] text-muted">
                  {identity.role}, {identity.privilege} access. MFA is {identity.mfaEnabled ? "on" : "off"}. Credential last changed {formatDate(identity.lastPasswordChange)}. Whoever holds it could reach {reachable.length} {reachable.length === 1 ? "service" : "services"}.
                </p>
                <BlastRadius identifier={incident.identifier} leakedServiceId={incident.serviceId} services={reachable} />
              </>
            ) : (
              <p className="mt-2 max-w-[65ch] text-muted">This account is on a monitored domain but isn&apos;t in the identity directory, so its access is unknown. Check whether it belongs to someone who has left.</p>
            )}
          </section>

          <section aria-labelledby="evidence" className="order-3">
            <h2 id="evidence" className="text-2xl font-bold">Evidence</h2>
            <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-[auto_1fr]">
              <div>
                <dt className="text-muted">Masked secret</dt>
                <dd className="font-mono text-lg">{sample?.maskedSecret}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted">HMAC fingerprint</dt>
                <dd className="font-mono text-lg break-all">{sample?.fingerprint?.slice(0, 16)}<span aria-hidden>…</span></dd>
              </div>
            </dl>
            <p className="mt-3 max-w-[65ch] text-muted">Only this preview and the keyed fingerprint are stored. The full secret is discarded during ingest.</p>
            <h3 className="mt-8 text-lg font-bold">When each source had it</h3>
            <SourceTimeline evidence={evidence} />
          </section>
        </div>

        <div className="contents space-y-12 lg:block">
        <Containment incident={incident} actions={actions} role={actor.role} autoContain={autoContain} />

        <section aria-labelledby="history" className="order-4">
          <h2 id="history" className="text-2xl font-bold">History</h2>
          <div className="[&_li]:sm:grid-cols-1"><AuditList entries={history} linkIncidents={false} /></div>
        </section>
        </div>
      </div>
    </>
  );
}

/** One ruler from 0 to 100: the factors laid end to end, against the severity thresholds they cross. */
function ScoreBreakdown({ score, factors }: { score: number; factors: ScoreFactor[] }) {
  const thresholds = [...SEVERITIES].reverse();
  return (
    <section aria-labelledby="score" className="order-1">
      <h2 id="score" className="text-2xl font-bold">Why it scored {score}</h2>
      <div aria-hidden className="mt-6">
        <div className="flex h-14 bg-panel">
          {factors.filter((factor) => factor.points > 0).map((factor) => (
            <div key={factor.key} style={{ width: `${factor.points}%` }} className="flex items-center justify-center border-r-2 border-ground bg-bone text-xl font-extrabold text-ground">
              {factor.points}
            </div>
          ))}
        </div>
        <div className="relative h-10 text-sm text-muted">
          {thresholds.map((severity) => (
            <span key={severity} style={{ left: `${SEVERITY_FLOOR[severity]}%` }} className="absolute top-0 flex items-center gap-1.5 border-l-2 border-edge pt-2.5 pl-1.5 leading-none">
              <SeverityGlyph severity={severity} size={13} />
              <span className="max-sm:sr-only">{SEVERITY_LABEL[severity]} from</span> {SEVERITY_FLOOR[severity]}
            </span>
          ))}
        </div>
      </div>
      <ul className="mt-4 grid gap-x-10 gap-y-4 sm:grid-cols-2">
        {factors.map((factor) => (
          <li key={factor.key}>
            <p className="font-semibold">{factor.label}, {factor.points} of {factor.max}</p>
            <p className="text-muted">{factor.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
