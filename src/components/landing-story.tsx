import type { ReactNode } from "react";
import { CRITICALITY_POINTS, freshnessPoints, PRIVILEGE_POINTS, USABLE_POINTS } from "@/lib/domain/score";
import type { Role } from "@/lib/domain/types";
import { ROLE_LABEL } from "@/lib/format";
import { HowItWorks } from "./how-it-works";

// The weights come from the scoring code, so this page can't drift from what the app does.
const WEIGHTS = [
  { points: PRIVILEGE_POINTS.admin, title: "Who owns it", text: "An admin account counts four times as much as a standard one.", fill: "#13181b", ink: "#f4f6f5" },
  { points: CRITICALITY_POINTS.critical, title: "What it opens", text: "Cloud production and customer data outrank the team wiki.", fill: "#4c565a", ink: "#f4f6f5" },
  { points: freshnessPoints(0), title: "How new it is", text: "This week’s leak scores higher than last year’s.", fill: "#94a09f", ink: "#13181b" },
  { points: USABLE_POINTS, title: "Whether it still works", text: "An unchanged password, or no second sign-in step.", fill: "#b9c1c0", ink: "#13181b" },
];

const OUTER = 600;
const INNER = 390;
function at(points: number, radius: number): [number, number] {
  const angle = ((270 + points * 0.9) * Math.PI) / 180;
  return [Math.round(radius * Math.sin(angle) * 10) / 10, Math.round(-radius * Math.cos(angle) * 10) / 10];
}

/** The danger dial's own quarter, split by how much each question can add. */
function ScoreDial() {
  const arcs = WEIGHTS.map((weight, index) => {
    const from = WEIGHTS.slice(0, index).reduce((sum, { points }) => sum + points, 0);
    return { ...weight, from, to: from + weight.points };
  });
  return (
    <svg viewBox="-606 -640 640 660" className="draw-dial block w-full" aria-hidden>
      {arcs.map(({ from, to, points, fill, ink }) => {
        const [x, y] = at((from + to) / 2, (OUTER + INNER) / 2);
        return (
          <g key={from}>
            <path d={`M${at(from, OUTER)}A${OUTER} ${OUTER} 0 0 1 ${at(to, OUTER)}L${at(to, INNER)}A${INNER} ${INNER} 0 0 0 ${at(from, INNER)}Z`} fill={fill} className="stroke-ground" strokeWidth={5} />
            <text x={x} y={y} dy="0.36em" textAnchor="middle" fill={ink} fontSize={points > 30 ? 104 : points > 18 ? 80 : 64} style={{ fontWeight: 550, fontStretch: "115%", letterSpacing: "-0.03em" }}>{points}</text>
          </g>
        );
      })}
      <path d={`M-${INNER - 24} 0H0V-${INNER - 24}`} fill="none" className="stroke-line" strokeWidth={2} />
      <circle r={13} className="fill-bone" />
      <text x={-150} y={-120} textAnchor="middle" className="fill-bone" fontSize={104} style={{ fontWeight: 550, fontStretch: "115%", letterSpacing: "-0.03em" }}>100</text>
    </svg>
  );
}

const PEOPLE: { role: Role; who: string; does: string }[] = [
  { role: "analyst", who: "Watches for leaks every day.", does: "Checks the evidence and asks for the lockdown. Can’t approve it." },
  { role: "approver", who: "The senior person, such as the head of security.", does: "Reads the request, then says yes or no. Nothing critical runs without that yes." },
];

/** Who the two names in the header are, before anyone has to pick one. */
function TwoPeople() {
  return (
    <section aria-labelledby="people" className="mt-24 border-t border-line pt-10 sm:mt-32">
      <h2 id="people" className="!text-[clamp(2rem,3.8vw,3.75rem)] !leading-none">It takes two people.<br />Here, you play both.</h2>
      <dl className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
        {PEOPLE.map(({ role, who, does }) => (
          <div key={role} className="border-t-2 border-bone pt-4">
            <dt className="text-2xl font-semibold" style={{ fontStretch: "115%" }}>{ROLE_LABEL[role]}</dt>
            <dd className="mt-2 max-w-[44ch]">{who} <span className="text-muted">{does}</span></dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 max-w-[60ch] text-muted">Why two? So one mistake, or one stolen login, can’t lock out your staff. Switch between them at the top of any page.</p>
    </section>
  );
}

/** The rest of the landing page, shown until the first breach is simulated. */
export function LandingStory({ action }: { action: ReactNode }) {
  return (
    <>
      <HowItWorks />
      <TwoPeople />

      <section aria-labelledby="scoring" className="mt-24 grid items-end gap-x-10 gap-y-10 border-t border-line pt-10 sm:mt-32 lg:grid-cols-12">
        <div className="lg:col-span-7 lg:pr-10"><ScoreDial /></div>
        <div className="max-lg:order-first lg:col-span-5">
          <h2 id="scoring" className="!text-[clamp(2rem,3.8vw,3.75rem)] !leading-none">Every score explains itself.</h2>
          <p className="mt-5 max-w-[44ch]">Four questions decide how far the hand moves. Together they fill the dial, and every incident shows its own sums.</p>
          <ol className="mt-8 border-b border-line">
            {WEIGHTS.map(({ points, title, text, fill }) => (
              <li key={title} className="grid grid-cols-[1rem_1fr_auto] items-baseline gap-x-4 border-t border-line py-3.5">
                <span className="size-3.5 self-start translate-y-1.5" style={{ background: fill }} aria-hidden />
                <span><span className="font-semibold">{title}</span><span className="block text-[1rem] text-muted">{text}</span></span>
                <span className="font-semibold tabular-nums">{points}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="try" className="mt-24 flex flex-wrap items-center justify-between gap-x-12 gap-y-7 border-t border-line pt-10 sm:mt-32">
        <h2 id="try" className="!text-[clamp(2rem,3.8vw,3.75rem)] !leading-none">See it catch one.</h2>
        {action}
      </section>
    </>
  );
}
