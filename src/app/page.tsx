import Link from "next/link";
import { reset, simulate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { EventGroups } from "@/components/event-groups";
import { Dial } from "@/components/dial";
import { LandingStory } from "@/components/landing-story";
import { RecordField } from "@/components/record-field";
import { SeverityGlyph } from "@/components/severity";
import { WhatsReal } from "@/components/whats-real";
import { getDb } from "@/lib/db/client";
import { leakHeadline, stillWorks } from "@/lib/domain/explain";
import type { Severity } from "@/lib/domain/types";
import { formatNumber, SEVERITY_LABEL } from "@/lib/format";
import { getDashboard } from "@/lib/services/queries";

export default async function DashboardPage() {
  const data = await getDashboard(await getDb());
  const top = data.activeIncidents[0];
  const openLeaks = data.severities.reduce((sum, row) => sum + row.active, 0);
  const empty = data.rawTotal === 0;

  return (
    <>
      <section data-stage className="hero -mt-10 sm:-mt-14">
        <div className="hero-text">
          <h1 id="headline" tabIndex={-1} className="verdict scroll-mt-40 outline-none">
            {top ? `${leakHeadline(top.privilege, top.credentialType)}.` : empty ? "Know when your company’s passwords leak." : "Nothing is open."}
          </h1>
          <p className="verdict mt-6 max-w-[42ch] text-[1.1875rem]">
            {top
              ? `${top.identifier}${top.serviceName ? ` opens ${top.serviceName}` : ""}${!top.replaced && stillWorks(top.scoreBreakdown) ? `${top.serviceName ? "," : ""} and the stolen copy may still work` : ""}. It scores ${top.score}\u00a0of\u00a0100.`
              : empty
                ? "LeakGuard finds your accounts in leaked data, ranks the dangerous ones and helps two people lock them down."
                : "Every leak has been locked down or dismissed, so the hand is back at rest."}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-2">
            {top && <Link href={`/incidents/${top.id}`} className="btn btn-primary">Fix the worst leak</Link>}
            <ActionForm action={simulate} label="Simulate breach" busy="Checking 500 records" variant={empty ? "primary" : "quiet"} focusOnSuccess="headline" />
            {!empty && <ActionForm action={reset} label="Reset demo" busy="Resetting" variant="quiet" confirm="Reset the demo? This clears every record, incident and audit entry for everyone using this site." />}
          </div>
          {(data.lastLockedDown || data.waiting > 0) && (
            <div className="verdict mt-6 max-w-[44ch] space-y-1 text-[1rem] text-muted">
              {data.lastLockedDown && <p><Link href={`/incidents/${data.lastLockedDown.id}`} className="textlink">{data.lastLockedDown.identifier}</Link> is locked down.</p>}
              {data.waiting > 0 && <p><Link href="/incidents?status=waiting" className="textlink">{data.waiting} {data.waiting === 1 ? "leak needs" : "leaks need"} an approver&apos;s yes</Link></p>}
            </div>
          )}
        </div>
        <div className="hero-dial">
          <Dial score={top?.score ?? 0} />
          {top?.score === 100 && <p className="hero-midnight verdict">Danger: midnight</p>}
        </div>
      </section>

      {empty && <LandingStory action={<ActionForm action={simulate} label="Simulate breach" busy="Checking 500 records" variant="primary" focusOnSuccess="headline" />} />}

      {!empty && (
        <>
          <section aria-labelledby="records" className="pt-16 sm:pt-20">
            <h2 id="records" className="!text-[clamp(2rem,3.8vw,3.75rem)] !leading-none">{formatNumber(data.rawTotal)} leaked records. {formatNumber(data.incidentTotal)} that matter.</h2>
            <p className="mt-5 mb-10 max-w-[60ch] text-muted">
              {data.noiseReduction?.toFixed(1)}% noise reduction. Each mark is one record, in the order it arrived{data.stream.length < data.rawTotal && ` (first ${formatNumber(data.stream.length)} shown)`}. The shapes are leaks of your own accounts. Choose one to open it. Hollow ones are dealt with.
            </p>
            <RecordField marks={data.stream} />
            <dl className="mt-10 grid grid-cols-2 gap-x-10 gap-y-6 lg:grid-cols-4">
              <Fact count={data.incidentTotal} text="leaks of your accounts" />
              <Fact count={data.matched - data.incidentTotal} mark="M7 2v10" text="repeats, merged" />
              <Fact count={data.valid - data.matched} mark="M7 7h0" text="other companies, ignored" />
              <Fact count={data.rawTotal - data.valid} mark="M3 3l8 8m0 -8l-8 8" text="unreadable, skipped" />
            </dl>
          </section>

          <div className="mt-20 grid gap-x-10 gap-y-10 lg:grid-cols-12">
            <section aria-labelledby="severity" className="tile lg:col-span-6">
              <h2 id="severity">
                {openLeaks === 0 ? "No open leaks" : `${openLeaks} open ${openLeaks === 1 ? "leak" : "leaks"}, ${data.openCriticals || "none"} critical`}
              </h2>
              <p className="mt-1.5 text-muted">Hollow shapes are dealt with.</p>
              <ul className="mt-5 divide-y divide-line border-y border-line">
                {data.severities.map((row) => <SeverityRow key={row.severity} {...row} />)}
              </ul>
            </section>

            <section aria-labelledby="activity" className="tile lg:col-span-6">
              <h2 id="activity">Recent activity</h2>
              <p className="mt-1.5"><Link href="/audit" className="textlink">See the full audit log</Link></p>
              <EventGroups entries={data.activity} limit={3} />
            </section>
          </div>
        </>
      )}
      <WhatsReal />
    </>
  );
}

/** "mark" is the small sign this kind of record has in the field above. */
function Fact({ count, text, mark }: { count: number; text: string; mark?: string }) {
  return (
    <div className="flex flex-col-reverse justify-end border-t border-line pt-4">
      <dt className="text-[0.9375rem] text-muted">
        {mark && <svg width="14" height="14" viewBox="0 0 14 14" className="mr-1.5 inline align-[-0.1em] stroke-muted" strokeWidth={mark.endsWith("h0") ? 5 : 2} strokeLinecap="round" fill="none" aria-hidden><path d={mark} /></svg>}
        {text}
      </dt>
      <dd className="text-3xl font-semibold tracking-tight">{formatNumber(count)}</dd>
    </div>
  );
}

const SHAPE_LIMIT = 20;

function SeverityRow({ severity, active, closed }: { severity: Severity; active: number; closed: number }) {
  const total = active + closed;
  return (
    <li>
      <Link href={`/incidents?severity=${severity}`} className="group grid min-h-13 grid-cols-[4.5rem_1fr_auto] items-center gap-3">
        <span className="group-hover:underline underline-offset-3">{SEVERITY_LABEL[severity]}</span>
        <span aria-hidden className="flex flex-wrap items-center gap-1.5">
          {Array.from({ length: Math.min(total, SHAPE_LIMIT) }, (_, index) => <SeverityGlyph key={index} severity={severity} size={20} hollow={index >= active} />)}
          {total > SHAPE_LIMIT && <span className="text-sm text-muted">and {total - SHAPE_LIMIT} more</span>}
        </span>
        <span className="text-muted">{active} of {total} open</span>
      </Link>
    </li>
  );
}
