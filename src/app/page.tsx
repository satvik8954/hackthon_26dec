import Link from "next/link";
import { reset, simulate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { EventGroups } from "@/components/event-groups";
import { Clock, clockReading } from "@/components/clock";
import { LandingStory } from "@/components/landing-story";
import { RecordField } from "@/components/record-field";
import { SeverityGlyph } from "@/components/severity";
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
      <section className="text-center">
        {data.lastLockedDown && (
          <p className="mx-auto mb-5 max-w-[52ch] text-muted">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" className="mr-1.5 inline align-[-0.15em] stroke-ok" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 9.5l4 4L15 5" /></svg>
            <Link href={`/incidents/${data.lastLockedDown.id}`} className="textlink">{data.lastLockedDown.identifier}</Link> is locked down
            {top && data.lastLockedDown.score > top.score && clockReading(data.lastLockedDown.score) !== clockReading(top.score)
              ? `, and the clock moved back from ${clockReading(data.lastLockedDown.score).replace("Midnight", "midnight").replace(" to midnight", "")}. Next worst leak:`
              : "."}
          </p>
        )}
        <h1 id="headline" tabIndex={-1} className="mx-auto max-w-[19ch] scroll-mt-28 outline-none">
          {top ? (
            <span key={top.id} className="settle block">
              Danger level: {clockReading(top.score).replace("Midnight", "midnight").replace(" ", "\u00a0")}. <span className="block text-muted">{leakHeadline(top.privilege, top.credentialType)}.</span>
            </span>
          ) : empty ? "Know when your company’s passwords leak." : "All clear."}
        </h1>
        <p className="mx-auto mt-5 max-w-[50ch] text-[1.1875rem] text-muted sm:text-[1.3125rem]">
          {top ? (
            <>
              {top.identifier}{top.serviceName && ` opens ${top.serviceName}`}{!top.replaced && stillWorks(top.scoreBreakdown) ? `${top.serviceName ? "," : ""} and the stolen copy may still work.` : "."}
            </>
          ) : empty ? (
            "Stolen logins are traded long before a company finds out. LeakGuard finds yours, ranks the dangerous ones and helps your team lock them."
          ) : (
            "Every leak has been locked down or dismissed."
          )}
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
          {top && <Link href={`/incidents/${top.id}`} className="btn btn-primary">Fix the worst leak</Link>}
          <ActionForm action={simulate} label="Simulate breach" busy="Checking 500 records" variant={empty ? "primary" : "plain"} focusOnSuccess="headline" />
          {!empty && <ActionForm action={reset} label="Reset demo" busy="Resetting" variant="quiet" confirm="Reset the demo? This clears every record, incident and audit entry for everyone using this site." />}
        </div>
        {empty && <p className="mt-4 text-[0.9375rem] text-muted">Try it on Acme, a made-up company, with 500 fake leaked records.</p>}
        {data.waiting > 0 && (
          <p className="mt-5"><Link href="/incidents?status=waiting" className="textlink">{data.waiting} {data.waiting === 1 ? "leak needs" : "leaks need"} an approver&apos;s yes</Link></p>
        )}
        <Clock score={top?.score ?? 0} from={Math.max(top?.score ?? 0, data.lastLockedDown?.score ?? 0)} className="mx-auto mt-10 w-64 sm:w-80" />
        <p className="mt-5 text-[0.9375rem] text-muted">Closer to midnight means more dangerous, not less time.</p>
      </section>

      {empty && <LandingStory action={<ActionForm action={simulate} label="Simulate breach" busy="Checking 500 records" variant="primary" focusOnSuccess="headline" />} />}

      {!empty && (
        <div className="mt-16 grid gap-5 lg:grid-cols-2">
          <section aria-labelledby="noise" className="tile tile-dark lg:col-span-2">
            <h2 id="noise" className="text-center !text-[clamp(2rem,4.4vw,3.5rem)] !tracking-[-0.035em]">
              {formatNumber(data.rawTotal)} leaked records. <span className="text-signal">{formatNumber(data.incidentTotal)} that matter.</span>
            </h2>
            <p className="mx-auto mt-4 mb-10 max-w-[54ch] text-center text-muted">
              {data.noiseReduction?.toFixed(1)}% noise reduction. Each mark is one record, in the order it arrived{data.stream.length < data.rawTotal && ` (first ${formatNumber(data.stream.length)} shown)`}. The shapes are leaks of your own accounts. Choose one to open it. Hollow ones are dealt with.
            </p>
            <RecordField marks={data.stream} />
            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
              <Fact count={data.incidentTotal} text="leaks of your accounts" />
              <Fact count={data.matched - data.incidentTotal} mark="M7 2v10" text="repeats, merged" />
              <Fact count={data.valid - data.matched} mark="M7 7h0" text="other companies, ignored" />
              <Fact count={data.rawTotal - data.valid} mark="M3 3l8 8m0 -8l-8 8" text="unreadable, skipped" />
            </dl>
          </section>

          <section aria-labelledby="severity" className="tile">
            <h2 id="severity">
              {openLeaks === 0 ? "No open leaks" : `${openLeaks} open ${openLeaks === 1 ? "leak" : "leaks"}, ${data.openCriticals || "none"} critical`}
            </h2>
            <p className="mt-1.5 text-muted">Hollow shapes are dealt with.</p>
            <ul className="mt-5 divide-y divide-line">
              {data.severities.map((row) => <SeverityRow key={row.severity} {...row} />)}
            </ul>
          </section>

          <section aria-labelledby="activity" className="tile">
            <h2 id="activity">Recent activity</h2>
            <p className="mt-1.5"><Link href="/audit" className="textlink">See the full audit log</Link></p>
            <EventGroups entries={data.activity} limit={3} />
          </section>
        </div>
      )}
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
      <dd className="text-3xl font-bold tracking-tight">{formatNumber(count)}</dd>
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
