import Link from "next/link";
import { reset, simulate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { EventGroups } from "@/components/event-groups";
import { clockReading, Dial } from "@/components/dial";
import { RecordField } from "@/components/record-field";
import { SeverityGlyph, SeverityShape } from "@/components/severity";
import { getDb } from "@/lib/db/client";
import { leakHeadline, stillWorks } from "@/lib/domain/explain";
import type { Severity } from "@/lib/domain/types";
import { formatNumber, SEVERITY_LABEL } from "@/lib/format";
import { getDashboard } from "@/lib/services/queries";

export default async function DashboardPage() {
  const data = await getDashboard(await getDb());
  const top = data.activeIncidents[0];
  const empty = data.rawTotal === 0;

  return (
    <>
      <section className="relative -mt-6 grid lg:mx-[calc(50%-50vw)] lg:min-h-[min(47.5rem,50vw)] lg:px-[max(2rem,calc(50vw-38rem))]">
        <div className="relative z-10 pt-8 lg:w-[46%] lg:self-center lg:py-10">
          {data.lastLockedDown && (
            <p className="mb-6 flex max-w-[44ch] gap-3 text-lg">
              <svg width="26" height="26" viewBox="0 0 26 26" fill="none" strokeWidth="4" className="mt-0.5 shrink-0 stroke-ok" aria-hidden><path d="M4 14l6 6L22 6" /></svg>
              <span>
                <Link href={`/incidents/${data.lastLockedDown.id}`} className="textlink font-semibold">{data.lastLockedDown.identifier}</Link> is locked down
                {top && data.lastLockedDown.score > top.score && clockReading(data.lastLockedDown.score) !== clockReading(top.score)
                  ? `, and the clock moved back from ${clockReading(data.lastLockedDown.score).replace("Midnight", "midnight").replace(" to midnight", "")}. Next worst leak:`
                  : "."}
              </span>
            </p>
          )}
          {top ? (
            <>
              <h1 className="font-extrabold tracking-tight">
                <span className="block text-[clamp(3.25rem,6.6vw,6rem)] leading-[0.95] tracking-[-0.03em]">{clockReading(top.score)}</span>
                <span className="mt-3 block text-3xl sm:text-4xl">{leakHeadline(top.privilege, top.credentialType)}</span>
              </h1>
              <p className="mt-4 max-w-[44ch] text-lg text-muted">
                <Link href={`/incidents/${top.id}`} className="textlink inline-block font-semibold text-bone">{top.identifier}</Link>
                {top.serviceName && ` opens ${top.serviceName}`}{stillWorks(top.scoreBreakdown) ? `${top.serviceName ? "," : ""} and the stolen copy may still work.` : "."} Closer to midnight means more dangerous, not less time.
              </p>
            </>
          ) : (
            <>
              <h1 className="max-w-[13ch] text-[clamp(2.75rem,5.2vw,5.5rem)] leading-[0.98] font-extrabold tracking-[-0.03em]">
                {empty ? "Know when your company’s passwords leak" : "All clear"}
              </h1>
              <p className="mt-6 max-w-[46ch] text-lg text-muted">
                {empty
                  ? "Stolen logins are traded on the dark web long before the company finds out. LeakGuard searches those leaks for your accounts, ranks the dangerous ones and helps your security team lock them."
                  : "Every leak has been locked down or dismissed, so the hand is as far from midnight as it goes."}
              </p>
            </>
          )}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {top && <Link href={`/incidents/${top.id}`} className="btn btn-primary !min-h-13 !px-6 text-lg">Fix the worst leak</Link>}
            <ActionForm action={simulate} label="Simulate breach" busy="Checking 500 records" variant={empty ? "primary" : "plain"} buttonClassName="!min-h-13 !px-6 text-lg" />
            {!empty && <ActionForm action={reset} label="Reset demo" busy="Resetting" variant="quiet" confirm="Reset the demo? This clears every record, incident and audit entry for everyone using this site." />}
          </div>
          {empty && <p className="mt-4 max-w-[46ch] text-muted">Try it on Acme, a made-up company. This sends in 500 fake leaked records.</p>}
          {data.waiting > 0 && (
            <p className="mt-5 text-lg">
              <Link href="/incidents?status=waiting" className="textlink font-semibold">{data.waiting} {data.waiting === 1 ? "leak needs" : "leaks need"} an approver&apos;s yes</Link>
            </p>
          )}
        </div>
        <Dial incidents={data.activeIncidents} className="mt-8 -mr-5 w-[calc(100%+1.25rem)] lg:absolute lg:right-0 lg:bottom-0 lg:m-0 lg:w-[min(52rem,54vw)]" />
      </section>

      {empty && <HowItWorks />}

      {!empty && (
        <>
          <section aria-labelledby="noise" className="mt-20">
            <h2 id="noise" className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              {formatNumber(data.rawTotal)} leaked records, {formatNumber(data.incidentTotal)} that matter
            </h2>
            <p className="mt-3 mb-8 max-w-[62ch] text-lg text-muted">
              That is {data.noiseReduction?.toFixed(1)}% noise reduction. Each mark is one leaked record, in the order it arrived{data.stream.length < data.rawTotal && ` (first ${formatNumber(data.stream.length)} shown)`}. The large shapes are the leaks your team should see, and you can open them.
            </p>
            <RecordField marks={data.stream} />
            <ul className="mt-6 flex flex-wrap gap-x-10 gap-y-3 text-muted">
              <Key count={data.incidentTotal} text="real leaks of our accounts"><g transform="translate(10 10)"><SeverityShape severity="critical" r={7.5} /></g></Key>
              <Key count={data.matched - data.incidentTotal} text="repeats of the same leak, merged"><path d="M10 4v12" className="stroke-muted" strokeWidth="4" /></Key>
              <Key count={data.valid - data.matched} text="other companies’ accounts, ignored"><path d="M10 10h0" className="stroke-edge" strokeWidth="7" strokeLinecap="round" /></Key>
              <Key count={data.rawTotal - data.valid} text="unreadable, skipped"><path d="M5 5l10 10m0 -10l-10 10" className="stroke-edge" strokeWidth="3" /></Key>
            </ul>
          </section>

          <div className="mt-24 grid gap-x-20 gap-y-16 lg:grid-cols-[1fr_1.15fr]">
            <section aria-labelledby="severity">
              <h2 id="severity" className="text-3xl font-extrabold tracking-tight">
                {data.openCriticals === 0 ? "No open criticals" : `${data.openCriticals} open ${data.openCriticals === 1 ? "critical" : "criticals"}`}
              </h2>
              <p className="mt-2 text-muted">Every incident by severity. Hollow shapes are dealt with.</p>
              <ul className="mt-6">
                {data.severities.map((row) => <SeverityRow key={row.severity} {...row} />)}
              </ul>
            </section>

            <section aria-labelledby="activity">
              <h2 id="activity" className="text-3xl font-extrabold tracking-tight">Recent activity</h2>
              <p className="mt-2 text-muted">The newest events. <Link href="/audit" className="textlink text-bone">Read the full audit log</Link></p>
              <EventGroups entries={data.activity} limit={4} />
            </section>
          </div>
        </>
      )}
    </>
  );
}

const STEPS = [
  { title: "Leaks come in", text: "Records from paste sites, forums and stolen password lists. Most belong to someone else." },
  { title: "LeakGuard finds yours", text: "It keeps the accounts you watch, merges repeats and scores each leak from 0 to 100." },
  { title: "Your team locks it down", text: "An analyst asks to replace the password and sign everyone out. A second person approves before anything changes." },
];

function HowItWorks() {
  return (
    <section aria-labelledby="how" className="mt-20">
      <h2 id="how" className="text-3xl font-extrabold tracking-tight">How it works</h2>
      <ol className="mt-6 grid gap-x-14 gap-y-8 md:grid-cols-3">
        {STEPS.map(({ title, text }, index) => (
          <li key={title} className="border-t-4 border-bone pt-4">
            <h3 className="text-xl font-bold">{index + 1}. {title}</h3>
            <p className="mt-2 text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </section>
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
      <Link href={`/incidents?severity=${severity}`} className="group grid min-h-14 grid-cols-[4.75rem_1fr_auto] items-center gap-3 sm:gap-4">
        <span className="text-lg font-bold underline decoration-transparent underline-offset-4 group-hover:decoration-current">{SEVERITY_LABEL[severity]}</span>
        <span aria-hidden className="flex flex-wrap items-center gap-1.5">
          {Array.from({ length: Math.min(total, SHAPE_LIMIT) }, (_, index) => <SeverityGlyph key={index} severity={severity} size={24} hollow={index >= active} />)}
          {total > SHAPE_LIMIT && <span className="text-sm text-muted">and {total - SHAPE_LIMIT} more</span>}
        </span>
        <span className="text-muted">{active} of {total} open</span>
      </Link>
    </li>
  );
}
