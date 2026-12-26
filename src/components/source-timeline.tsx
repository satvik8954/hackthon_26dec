import { formatDate } from "@/lib/format";

interface Sighting {
  id: number;
  source: string;
  leakedAt: Date | null;
}

/** One row per source, one dot per sighting, on a shared time axis. */
export function SourceTimeline({ evidence }: { evidence: Sighting[] }) {
  const dated = evidence.filter((item): item is Sighting & { leakedAt: Date } => item.leakedAt !== null);
  if (dated.length === 0) return null;
  const start = dated[0].leakedAt.getTime();
  const end = dated[dated.length - 1].leakedAt.getTime();
  const position = (value: Date) => (end === start ? 50 : ((value.getTime() - start) / (end - start)) * 100);

  const rows = new Map<string, (Sighting & { leakedAt: Date })[]>();
  for (const item of dated) rows.set(item.source, [...(rows.get(item.source) ?? []), item]);

  return (
    <div className="mt-5">
      <ul>
        {[...rows].map(([source, items]) => (
          <li key={source} className="grid min-h-11 grid-cols-[8.5rem_1fr] items-center gap-4 sm:grid-cols-[11rem_1fr]">
            <span className="leading-tight">
              <span className="font-semibold">{source}</span>
              <span className="block text-sm text-muted">{items.length === 1 ? "1 sighting" : `${items.length} sightings`}</span>
            </span>
            <span className="relative mx-2 block h-6">
              <span className="absolute inset-x-0 top-1/2 h-px bg-edge" />
              {items.map((item) => (
                <span key={item.id} title={`${source}, ${formatDate(item.leakedAt)}`} className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-ground bg-bone hover:bg-critical" style={{ left: `${position(item.leakedAt)}%` }}>
                  <span className="sr-only">{formatDate(item.leakedAt)}. </span>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-1 ml-[9.5rem] flex justify-between text-sm text-muted sm:ml-48">
        <span>{formatDate(dated[0].leakedAt)}</span>
        {end !== start && <span>{formatDate(dated[dated.length - 1].leakedAt)}</span>}
      </div>
    </div>
  );
}
