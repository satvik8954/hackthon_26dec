import type { Severity } from "@/lib/domain/types";
import { SeverityShape } from "./severity";

/**
 * One drawing: many scattered records narrow to a single verified fix. Each mark
 * has a place along the flow (0 to 1) and across it (-1 to 1), so the same
 * drawing can run left to right on a wide screen and top to bottom on a phone.
 */
interface Mark { along: number; across: number; severity?: Severity }

const NARROW = 0.62;
/** How wide the flow is at a point: open at first, then closing like a funnel. */
const reach = (along: number) => (along >= NARROW ? 0 : 1 - (along / NARROW) ** 2.2);

/** A small seeded generator, so the server and the browser draw the same picture. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
const next = seeded(2612);
const NOISE: Mark[] = Array.from({ length: 520 }, () => {
  const along = next() ** 1.35 * (NARROW - 0.03);
  return { along, across: (next() * 2 - 1) * reach(along) };
});
const HIDDEN: Mark[] = [
  { along: 0.07, across: 0.52, severity: "critical" },
  { along: 0.15, across: -0.6, severity: "medium" },
  { along: 0.24, across: 0.2, severity: "low" },
  { along: 0.33, across: -0.34, severity: "high" },
];
const FOUND: Mark[] = [
  { along: 0.66, across: 0, severity: "low" },
  { along: 0.715, across: 0, severity: "medium" },
  { along: 0.775, across: 0, severity: "high" },
  { along: 0.845, across: 0, severity: "critical" },
];
const SIZE: Record<Severity, number> = { low: 8, medium: 11, high: 15, critical: 21 };
const n = (value: number) => Math.round(value * 10) / 10;

function Drawing({ length, width, upright, className }: { length: number; width: number; upright: boolean; className: string }) {
  const half = width / 2;
  const at = ({ along, across }: Mark): [number, number] => {
    const a = n(12 + along * (length - 24));
    const b = n(half + across * (half - 10));
    return upright ? [b, a] : [a, b];
  };
  const point = (along: number) => at({ along, across: 0 }).join(" ");
  const [fx, fy] = at({ along: 0.955, across: 0 });
  return (
    <svg viewBox={upright ? `0 0 ${width} ${length}` : `0 0 ${length} ${width}`} className={className} aria-hidden>
      <path d={NOISE.map((mark) => `M${at(mark).join(" ")}h0`).join("")} fill="none" className="stroke-edge" strokeWidth={4} strokeLinecap="round" />
      <path d={`M${point(0.63)}L${point(0.93)}`} className="stroke-line" strokeWidth={1.5} />
      {[...HIDDEN, ...FOUND].map((mark, index) => (
        <g key={index} transform={`translate(${at(mark).join(" ")})`}>
          <SeverityShape severity={mark.severity!} r={index < HIDDEN.length ? 7 : SIZE[mark.severity!]} className="stroke-ground" strokeWidth={8} style={{ paintOrder: "stroke" }} />
        </g>
      ))}
      <circle cx={fx} cy={fy} r={34} className="fill-bone" />
      <path d={`M${fx - 14} ${fy + 1}l9 10l19 -21`} fill="none" className="stroke-tile" strokeWidth={5} />
    </svg>
  );
}

const PARTS = [
  { title: "Leaked logins pour in", text: "From paste sites, forums and stolen password lists. Most belong to someone else.", span: "md:col-span-5" },
  { title: "LeakGuard keeps yours", text: "It merges repeats and scores each leak, so the worst comes first.", span: "md:col-span-4" },
  { title: "Two people lock it down", text: "An analyst asks, an approver says yes, and the fix is checked.", span: "md:col-span-3" },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how" className="pt-20 sm:pt-28">
      <h2 id="how" className="max-w-[18ch] !text-[clamp(2rem,3.8vw,3.75rem)] !leading-none">Hundreds of records in. One verified fix out.</h2>
      <Drawing length={1344} width={400} upright={false} className="draw-x mt-12 w-full max-md:hidden" />
      <div className="mt-10 max-md:grid max-md:grid-cols-[7.5rem_1fr] max-md:gap-x-6 md:mt-8">
        <Drawing length={640} width={150} upright className="draw-y w-full md:hidden" />
        <ol className="grid gap-x-10 max-md:content-between md:grid-cols-12">
          {PARTS.map(({ title, text, span }) => (
            <li key={title} className={`md:border-t md:border-line md:pt-4 ${span}`}>
              <h3>{title}</h3>
              <p className="mt-1.5 max-w-[34ch] text-[1rem] text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
