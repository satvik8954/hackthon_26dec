import Link from "next/link";
import { reset, simulate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { clockReading, Dial } from "@/components/dial";
import { RecordField } from "@/components/record-field";
import { SeverityGlyph, SeverityShape } from "@/components/severity";
import { getDb } from "@/lib/db/client";
import type { Severity } from "@/lib/domain/types";
import { actorName, EVENT_LABEL, formatDateTime, formatNumber, SEVERITY_LABEL } from "@/lib/format";
import { getDashboard, type ActivityGroup } from "@/lib/services/queries";

export default async function DashboardPage() {
  const data = await getDashboard(await getDb());
  const top = data.activeIncidents[0];
  const empty = data.rawTotal === 0;

  return (
    <>
      <section className="relative -mt-6 grid lg:mx-[calc(50%-50vw)] lg:min-h-[min(41rem,52vw)] lg:px-[max(2rem,calc(50vw-38rem))]">
        <div className="relative z-10 pt-8 lg:w-[46%] lg:self-center lg:py-10">
          <h1 className="text-[clamp(3.5rem,8.4vw,8rem)] leading-[0.92] font-extrabold tracking-[-0.03em]">
            {empty ? "Nothing leaked yet" : top ? clockReading(top.score) : "All clear"}
          </h1>
          <p className="mt-6 max-w-[40ch] text-lg text-muted">
            {empty && "Simulate a breach to send 500 synthetic records through the pipeline and see which ones matter."}
            {!empty && !top && "Every incident is contained or dismissed. The hand is back at nine o'clock."}
            {top && (
              <>
                The hand rests on the worst open leak: <Link href={`/incidents/${top.id}`} className="textlink font-semibold text-bone">{top.identifier}</Link>
                {top.serviceName && ` on ${top.serviceName}`}, scored {top.score} of 100. Contain it and the hand moves back.
              </>
            )}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <ActionForm action={simulate} label="Simulate breach" busy="Ingesting records" variant={empty ? "primary" : "plain"} buttonClassName="!min-h-13 !px-6 text-lg" />
            {top && <Link href={`/incidents/${top.id}`} className="btn btn-primary !min-h-13 !px-6 text-lg">Open the worst leak</Link>}
            <ActionForm action={reset} label="Reset demo" busy="Resetting" variant="quiet" confirm="Reset the demo? This clears every record, incident and audit entry for everyone using this site." />
          </div>
        </div>
        <Dial incidents={data.activeIncidents} className="mt-8 -mr-5 w-[calc(100%+1.25rem)] lg:absolute lg:right-0 lg:bottom-0 lg:m-0 lg:w-[min(45rem,54vw)]" />
      </section>

      {!empty && (
        <>
          <section aria-labelledby="noise" className="mt-20">
            <h2 id="noise" className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              {data.noiseReduction?.toFixed(1)}% noise reduction
            </h2>
            <p className="mt-3 mb-8 max-w-[62ch] text-lg text-muted">
              {formatNumber(data.rawTotal)} raw records came in and {formatNumber(data.incidentTotal)} unique incidents came out. Each mark below is one record, in the order it arrived{data.stream.length < data.rawTotal && ` (first ${formatNumber(data.stream.length)} shown)`}.
            </p>
            <RecordField marks={data.stream} />
            <ul className="mt-6 flex flex-wrap gap-x-10 gap-y-3 text-muted">
              <Key count={data.incidentTotal} text="first sightings of an incident"><g transform="translate(10 10)"><SeverityShape severity="critical" r={7.5} /></g></Key>
              <Key count={data.matched - data.incidentTotal} text="repeats, merged"><path d="M10 4v12" className="stroke-muted" strokeWidth="4" /></Key>
              <Key count={data.valid - data.matched} text="not our accounts"><path d="M10 10h0" className="stroke-edge" strokeWidth="7" strokeLinecap="round" /></Key>
              <Key count={data.rawTotal - data.valid} text="malformed, rejected"><path d="M5 5l10 10m0 -10l-10 10" className="stroke-edge" strokeWidth="3" /></Key>
            </ul>
          </section>

          <div className="mt-24 grid gap-x-20 gap-y-16 lg:grid-cols-[1fr_1.15fr]">
            <section aria-labelledby="severity">
              <h2 id="severity" className="text-3xl font-extrabold tracking-tight">
                {data.openCriticals === 0 ? "No open criticals" : `${data.openCriticals} open ${data.openCriticals === 1 ? "critical" : "criticals"}`}
              </h2>
              <p className="mt-2 text-muted">Every incident by severity. Hollow ones are contained or dismissed.</p>
              <ul className="mt-6">
                {data.severities.map((row) => <SeverityRow key={row.severity} {...row} />)}
              </ul>
            </section>

            <section aria-labelledby="activity">
              <h2 id="activity" className="text-3xl font-extrabold tracking-tight">Lately</h2>
              <p className="mt-2 text-muted">The newest events. <Link href="/audit" className="textlink text-bone">Read the full audit log</Link></p>
              <ol className="mt-6 space-y-4">{data.activity.map((entry) => <Activity key={entry.id} entry={entry} />)}</ol>
            </section>
          </div>
        </>
      )}
    </>
  );
}

function Key({ count, text, children }: { count: number; text: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2.5">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>{children}</svg>
      <span><span className="font-bold text-bone">{formatNumber(count)}</span> {text}</span>
    </li>
  );
}

const SHAPE_LIMIT = 20;

function SeverityRow({ severity, active, closed }: { severity: Severity; active: number; closed: number }) {
  const total = active + closed;
  return (
    <li>
      <Link href={`/incidents?severity=${severity}`} className="group grid min-h-14 grid-cols-[5.5rem_1fr_auto] items-center gap-4">
        <span className="text-lg font-bold underline decoration-transparent underline-offset-4 group-hover:decoration-current">{SEVERITY_LABEL[severity]}</span>
        <span aria-hidden className="flex flex-wrap items-center gap-1.5">
          {Array.from({ length: Math.min(total, SHAPE_LIMIT) }, (_, index) => <SeverityGlyph key={index} severity={severity} size={26} hollow={index >= active} />)}
          {total > SHAPE_LIMIT && <span className="text-sm text-muted">and {total - SHAPE_LIMIT} more</span>}
        </span>
        <span className="text-muted">{active} of {total} open</span>
      </Link>
    </li>
  );
}

function Activity({ entry }: { entry: ActivityGroup }) {
  return (
    <li>
      <p className="font-semibold">
        {EVENT_LABEL[entry.action] ?? entry.action}
        {entry.count > 1 ? `, ${entry.count} times` : `: ${entry.target}`}
      </p>
      <p className="text-sm text-muted">{actorName(entry.actor)}, <time dateTime={entry.at.toISOString()}>{formatDateTime(entry.at)}</time></p>
    </li>
  );
}
