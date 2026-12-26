import type { ReactNode } from "react";
import { CRITICALITY_POINTS, freshnessPoints, PRIVILEGE_POINTS, USABLE_POINTS } from "@/lib/domain/score";
import { HowItWorks } from "./how-it-works";

// The weights come from the scoring code, so this page can't drift from what the app does.
const WEIGHTS = [
  { points: PRIVILEGE_POINTS.admin, title: "Who owns it", text: "An admin account counts four times as much as a standard one." },
  { points: CRITICALITY_POINTS.critical, title: "What it opens", text: "Cloud production and customer data outrank the team wiki." },
  { points: freshnessPoints(0), title: "How new it is", text: "This week’s leak scores higher than last year’s." },
  { points: USABLE_POINTS, title: "Whether it still works", text: "An unchanged password, or no second sign-in step." },
];

const STEPS = [
  { title: "Rotate the credential", text: "The leaked copy stops working." },
  { title: "Invalidate sessions", text: "Anyone already signed in is thrown out." },
  { title: "Enforce MFA", text: "A password alone is no longer enough." },
  { title: "Notify the owner", text: "The person affected knows what happened." },
];

const REALITY = [
  { title: "Works for real", text: "Matching, merging repeats, scoring, two-person approval, retries after a failure and the audit log. All of it runs on the server against a database." },
  { title: "Simulated", text: "The leaked records, the company, the sign-in and the systems being locked. No real breach data is used, and no outside system is touched." },
];

/** The rest of the landing page, shown until the first breach is simulated. */
export function LandingStory({ action }: { action: ReactNode }) {
  return (
    <>
      <section aria-labelledby="why" className="mx-auto max-w-[46rem] py-24 text-center sm:py-32">
        <h2 id="why" className="!text-[clamp(1.75rem,4.4vw,3.25rem)] !tracking-[-0.035em]">A stolen password looks like a normal sign-in.</h2>
        <p className="mt-5 text-[1.1875rem] text-muted sm:text-[1.3125rem]">
          Whoever holds it gets in the way an employee would. The warning is often already out there, buried among leaked records that belong to other companies. Checking them by hand is slow, and the one that matters is easy to miss.
        </p>
      </section>

      <HowItWorks />

      <section aria-labelledby="scoring" className="tile mt-5">
        <h2 id="scoring">Every score explains itself.</h2>
        <p className="mt-2 max-w-[56ch] text-muted">Four questions decide how dangerous a leak is. Together they add up to 100, and every incident shows its own sums.</p>
        <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-[40fr_25fr_20fr_15fr] lg:gap-1.5">
          {WEIGHTS.map(({ points, title, text }, index) => (
            <li key={title}>
              <div className={`grow h-3 max-lg:rounded-full ${index === 0 ? "bg-critical lg:rounded-l-full" : "bg-bone"} ${index === 3 ? "lg:rounded-r-full" : ""} max-lg:!w-[var(--share)]`} style={{ "--share": `${points * 2.5}%` } as React.CSSProperties} aria-hidden />
              <p className="mt-5 text-[2.5rem] leading-none font-bold tracking-tight">{points}</p>
              <h3 className="mt-3">{title}</h3>
              <p className="mt-1 max-w-[30ch] text-[0.9375rem] text-muted lg:pr-4">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[7fr_5fr]">
        <section aria-labelledby="lock" className="tile">
          <h2 id="lock">A second person approves every critical lockdown.</h2>
          <p className="mt-2 max-w-[48ch] text-muted">An analyst asks and an approver says yes. Then four steps shut the thief out, and each one is written to the audit log.</p>
          <ol className="mt-6 divide-y divide-line">
            {STEPS.map(({ title, text }) => (
              <li key={title} className="py-3.5 sm:grid sm:grid-cols-[12.5rem_1fr]">
                <h3 className="!text-[1.0625rem]">{title}</h3>
                <p className="text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="secrets" className="tile tile-dark flex flex-col">
          <h2 id="secrets">Your secrets stay secret.</h2>
          <p className="mt-2 text-muted">LeakGuard never saves a full password. It keeps a few characters at most, plus a one-way fingerprint that spots the same leak again.</p>
          <p className="mt-auto pt-12 text-[clamp(2rem,4vw,2.75rem)] leading-none tracking-tight whitespace-nowrap" aria-label="Example of a masked password">9j<span className="text-signal">••••••••</span>yd</p>
          <p className="mt-3 text-[0.9375rem] text-muted">All that anyone here can see.</p>
        </section>
      </div>

      <section aria-labelledby="honest" className="mx-auto max-w-[56rem] pt-24 sm:pt-32">
        <h2 id="honest" className="text-center">What’s real in this demo</h2>
        <dl className="mt-10 grid gap-x-16 gap-y-8 sm:grid-cols-2">
          {REALITY.map(({ title, text }) => (
            <div key={title}>
              <dt className="text-[1.1875rem] font-bold tracking-tight">{title}</dt>
              <dd className="mt-1.5 text-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="try" className="pt-24 pb-8 text-center sm:pt-32">
        <h2 id="try" className="!text-[clamp(2rem,4.4vw,3.25rem)] !tracking-[-0.035em]">See it catch one.</h2>
        <p className="mx-auto mt-4 mb-7 max-w-[44ch] text-[1.1875rem] text-muted">Send in 500 fake records and find the admin key hiding among them.</p>
        <div className="flex justify-center">{action}</div>
      </section>
    </>
  );
}
