import type { Severity } from "@/lib/domain/types";
import { SeverityShape } from "./severity";

/**
 * One picture in three parts, drawn with the dashboard's own marks: a noisy
 * field of records, the few that matter, and one leak locked down. Each part is
 * a window onto the same drawing, so they join up side by side and still make
 * sense stacked on a phone.
 */
const HEIGHT = 170;
const MIDDLE = HEIGHT / 2;
const GAP = 17;

const FOUND: { x: number; severity: Severity; r: number }[] = [
  { x: 535, severity: "low", r: 11 },
  { x: 605, severity: "medium", r: 14 },
  { x: 685, severity: "high", r: 18 },
  { x: 780, severity: "critical", r: 25 },
];
/** Where those four sit in the field before anyone has picked them out. */
const HIDDEN: Record<string, Severity> = { "4:-3": "medium", "9:2": "critical", "14:-1": "low", "16:3": "high" };

const FIELD = Array.from({ length: 27 }, (_, column) => {
  const x = 10 + column * GAP;
  // Full height on the left, closing to a point where the filtered part begins.
  const reach = column < 15 ? 4 : Math.max(0, Math.round(4 - (column - 14) / 3));
  return Array.from({ length: reach * 2 + 1 }, (_, index) => ({ x, row: index - reach, column }));
}).flat();

const PARTS = [
  { view: `0 0 480 ${HEIGHT}`, title: "Leaked logins pour in", text: "From paste sites, forums and stolen password lists. Most belong to someone else." },
  { view: `480 0 360 ${HEIGHT}`, title: "LeakGuard keeps yours", text: "It merges repeats and scores each leak from 0 to 100, so the worst comes first." },
  { view: `840 0 240 ${HEIGHT}`, title: "Your team locks it down", text: "An analyst asks for the fix. Critical leaks always need a second person’s approval." },
];

function Drawing() {
  return (
    <>
      <path d={`M481 ${MIDDLE}H878`} className="stroke-raised" strokeWidth={3} />
      {FIELD.map(({ x, row, column }) => {
        const y = MIDDLE + row * GAP;
        const severity = HIDDEN[`${column}:${row}`];
        return severity ? (
          <g key={`${column}:${row}`} transform={`translate(${x} ${y})`}><SeverityShape severity={severity} r={7.5} /></g>
        ) : (
          <circle key={`${column}:${row}`} cx={x} cy={y} r={2.2} className="fill-edge" />
        );
      })}
      {FOUND.map(({ x, severity, r }) => (
        <g key={severity} transform={`translate(${x} ${MIDDLE})`}><SeverityShape severity={severity} r={r} className="stroke-tile" strokeWidth={10} style={{ paintOrder: "stroke" }} /></g>
      ))}
      <path d={`M880 ${MIDDLE}L945 ${MIDDLE - 65}L1010 ${MIDDLE}L945 ${MIDDLE + 65}Z`} fill="none" className="stroke-bone" strokeWidth={4} strokeLinejoin="round" />
      <path d={`M919 ${MIDDLE + 1}L938 ${MIDDLE + 20}L973 ${MIDDLE - 17}`} fill="none" className="stroke-ok" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

export function HowItWorks() {
  return (
    <section aria-labelledby="how" className="tile">
      <h2 id="how">How LeakGuard finds your leaks</h2>
      <ol className="mt-8 grid gap-y-10 md:grid-cols-[480fr_360fr_240fr]">
        {PARTS.map(({ view, title, text }) => (
          <li key={title}>
            <svg viewBox={view} className="block h-[6.6rem] md:h-auto md:w-full" aria-hidden><Drawing /></svg>
            <h3 className="mt-5">{title}</h3>
            <p className="mt-1 max-w-[30ch] md:pr-4 text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
