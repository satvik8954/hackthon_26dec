import Link from "next/link";
import { SEVERITY_FLOOR } from "@/lib/domain/score";
import { SEVERITIES, type Severity } from "@/lib/domain/types";
import { SEVERITY_LABEL } from "@/lib/format";
import { SEVERITY_FILL, SeverityShape } from "./severity";

/**
 * The last quarter hour of a clock face, cropped by the page edge. Score 0
 * sits at a quarter to and 100 at midnight. Every active incident is a mark at
 * its own score, and the hand rests on the highest.
 */
const VIEW = { width: 700, height: 640 };
const C = { x: 622, y: 604 };
const FACE = 600;
const BAND = 574;
const MARKS = 372;

const angle = (score: number) => 180 - score * 0.9;
/** Rounded so server and browser print identical markup. */
const round = (n: number) => Math.round(n * 100) / 100;
function at(score: number, radius: number) {
  const a = (angle(score) * Math.PI) / 180;
  return { x: round(C.x + radius * Math.cos(a)), y: round(C.y - radius * Math.sin(a)) };
}
function arc(from: number, to: number, radius: number) {
  const a = at(from, radius);
  const b = at(to, radius);
  return `M${a.x} ${a.y}A${radius} ${radius} 0 0 1 ${b.x} ${b.y}`;
}

export interface DialIncident {
  id: number;
  identifier: string;
  score: number;
  severity: Severity;
  serviceName: string | null;
}

/** Nudges marks with near-identical scores inward so none hides another. */
function stack(incidents: DialIncident[]) {
  const placed: { score: number; lane: number }[] = [];
  return incidents.map((incident) => {
    let lane = 0;
    while (placed.some((other) => other.lane === lane && Math.abs(other.score - incident.score) < 5)) lane++;
    placed.push({ score: incident.score, lane });
    return { ...incident, lane };
  });
}

/** Minutes left to midnight, so the face agrees with the headline. */
const HOURS = [
  { score: 0, numeral: "15" },
  { score: 100 / 3, numeral: "10" },
  { score: 200 / 3, numeral: "5" },
  { score: 100, numeral: "12" },
];

export function Dial({ incidents, className = "" }: { incidents: DialIncident[]; className?: string }) {
  const top = incidents[0]?.score ?? 0;
  const bands = [...SEVERITIES].reverse().map((severity, index, all) => ({
    severity,
    from: SEVERITY_FLOOR[severity],
    to: index === all.length - 1 ? 100 : SEVERITY_FLOOR[all[index + 1]],
  }));

  return (
    <svg viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} className={className} role="group" aria-label={`Open incidents by score. Highest score: ${top} of 100.`}>
      <circle cx={C.x} cy={C.y} r={FACE - 4} className="fill-face stroke-bone" strokeWidth={8} aria-hidden />
      {/* From the critical threshold on, the whole face turns red, past midnight to the page edge. */}
      <path d={`M${C.x} ${C.y}L${at(SEVERITY_FLOOR.critical, BAND).x} ${at(SEVERITY_FLOOR.critical, BAND).y}A${BAND} ${BAND} 0 0 1 ${at(200, BAND).x} ${at(200, BAND).y}Z`} className="fill-critical" aria-hidden />
      <rect x={C.x} y={C.y - 1} width={VIEW.width - C.x} height={VIEW.height - C.y + 1} className="fill-critical" aria-hidden />

      {bands.map(({ severity, from, to }) => {
        const label = at((from + to) / 2, BAND);
        return (
          <g key={severity} aria-hidden>
            <path d={arc(from + (from === 0 ? -10 : 0.2), to === 100 ? 130 : to - 0.2, BAND)} fill="none" stroke={SEVERITY_FILL[severity]} strokeWidth={30} />
            <text x={label.x} y={label.y + 1} transform={`rotate(${round(90 - angle((from + to) / 2))} ${label.x} ${label.y})`} textAnchor="middle" dominantBaseline="middle" className="fill-ground text-[18px] font-bold">
              {SEVERITY_LABEL[severity]}
            </text>
          </g>
        );
      })}

      {Array.from({ length: 16 }, (_, minute) => {
        const score = (minute * 100) / 15;
        // This tick would sit on the edge of the red wedge.
        if (score === SEVERITY_FLOOR.critical) return null;
        const major = minute % 5 === 0;
        const a = at(score, BAND - 26);
        const b = at(score, BAND - (major ? 50 : 40));
        return <line key={minute} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={score >= SEVERITY_FLOOR.critical ? "stroke-ground" : "stroke-bone"} strokeWidth={major ? 9 : 3} aria-hidden />;
      })}
      {HOURS.map(({ score, numeral }) => {
        // Two-digit numerals on the slope need more room to clear their tick.
        const p = at(score, BAND - (numeral === "15" ? 132 : numeral === "10" ? 112 : 84));
        return (
          <text key={numeral} x={p.x} y={p.y + 3} textAnchor="middle" dominantBaseline="middle" className={`text-[52px] font-extrabold ${score >= SEVERITY_FLOOR.critical ? "fill-ground" : "fill-bone"}`} aria-hidden>
            {numeral}{score < 100 && <tspan className="text-[22px]"> min</tspan>}
          </text>
        );
      })}

      <g className="dial-hand" style={{ transform: `rotate(${round(top * 0.9)}deg)`, transformOrigin: `${C.x}px ${C.y}px` }} aria-hidden>
        <path d={`M${C.x + 70} ${C.y - 15}L${C.x - 325} ${C.y - 5}V${C.y + 5}L${C.x + 70} ${C.y + 15}Z`} className="fill-bone stroke-face" strokeWidth={9} style={{ paintOrder: "stroke" }} />
      </g>
      <circle cx={C.x} cy={C.y} r={25} className="fill-bone stroke-face" strokeWidth={4} aria-hidden />

      {stack(incidents).map((incident) => {
        const p = at(incident.score, MARKS - incident.lane * 38);
        const name = `${incident.identifier}, score ${incident.score}, ${SEVERITY_LABEL[incident.severity]}${incident.serviceName ? `, ${incident.serviceName}` : ""}`;
        return (
          <Link key={incident.id} href={`/incidents/${incident.id}`} aria-label={name} className="group">
            <g transform={`translate(${p.x} ${p.y})`}>
              <title>{name}</title>
              <circle r={20} fill="transparent" />
              <SeverityShape severity={incident.severity} r={incident.severity === "critical" ? 17 : 13} strokeWidth={incident.severity === "critical" ? 4 : 5} style={{ paintOrder: "stroke" }} className={incident.severity === "critical" ? "fill-signal stroke-ink group-hover:stroke-face" : "stroke-face group-hover:stroke-bone"} />
            </g>
          </Link>
        );
      })}
    </svg>
  );
}

/** Puts the highest open score into words, on the clock's fifteen-minute scale. */
export function clockReading(top: number): string {
  if (top >= 100) return "Midnight";
  const minutes = Math.max(1, Math.round((100 - top) * 0.15));
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"} to midnight`;
}
