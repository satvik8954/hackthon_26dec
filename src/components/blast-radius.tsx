import { CRITICALITIES, type Criticality } from "@/lib/domain/types";
import { Identifier } from "./identifier";
import { SeverityGlyph } from "./severity";

const ROW = 68;

interface Props {
  identifier: string;
  leakedServiceId: number | null;
  services: { id: number; name: string; host: string; criticality: Criticality }[];
}

/** Lines run from the account to every service it can reach. The solid line is where the leak happened. */
export function BlastRadius({ identifier, leakedServiceId, services }: Props) {
  const sorted = [...services].sort((a, b) => CRITICALITIES.indexOf(a.criticality) - CRITICALITIES.indexOf(b.criticality));
  const height = sorted.length * ROW;
  const middle = height / 2;
  return (
    <div className="mt-6 grid grid-cols-[clamp(2.5rem,12vw,7rem)_minmax(0,1fr)] items-center sm:grid-cols-[minmax(0,1fr)_7rem_minmax(0,1.4fr)]">
      <p className="leading-tight font-semibold break-words max-sm:col-span-2 max-sm:mb-2 sm:pr-3 sm:text-right"><Identifier value={identifier} /></p>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" style={{ height }} className="w-full" aria-hidden>
        {sorted.map((service, index) => {
          const y = index * ROW + ROW / 2;
          const leaked = service.id === leakedServiceId;
          return (
            <path key={service.id} d={`M0 ${middle}C55 ${middle} 45 ${y} 100 ${y}`} fill="none" vectorEffect="non-scaling-stroke"
              className={leaked ? "stroke-bone" : "stroke-edge"} strokeWidth={leaked ? 2 : 1.5} strokeDasharray={leaked ? undefined : "2 5"} />
          );
        })}
      </svg>
      <ul>
        {sorted.map((service) => (
          <li key={service.id} style={{ height: ROW }} className="flex items-center gap-3 pl-3">
            <SeverityGlyph severity={service.criticality} size={16} />
            <span className="min-w-0 leading-tight">
              <span>{service.name}</span>
              <span className="block text-[0.875rem] text-muted">
                Rated {service.criticality}{service.id === leakedServiceId && ", leaked here"}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
