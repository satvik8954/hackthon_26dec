import Link from "next/link";
import type { StreamMark } from "@/lib/services/queries";
import { PlayOnView } from "./play-on-view";
import { SEVERITY_FILL, SeverityShape } from "./severity";

const CELL = 24;

/**
 * Every stored record, in the order it arrived, left to right. Noise is a
 * speck. The record that first revealed an incident gets its severity shape.
 */
export function RecordField({ marks }: { marks: StreamMark[] }) {
  // Phones get fewer, larger columns. Only one of the two is ever displayed.
  return (
    <PlayOnView>
      <Field marks={marks} columns={20} className="sm:hidden" />
      <Field marks={marks} columns={50} className="max-sm:hidden" />
    </PlayOnView>
  );
}

function Field({ marks, columns, className }: { marks: StreamMark[]; columns: number; className: string }) {
  const rows = Math.ceil(marks.length / columns);
  const place = (index: number) => ({
    x: (index % columns) * CELL + CELL / 2,
    y: Math.floor(index / columns) * CELL + CELL / 2,
  });
  const order = new Map(marks.flatMap((mark, index) => (mark.kind === "incident" ? [index] : [])).map((index, position) => [index, position]));
  // One path per kind keeps hundreds of specks down to three elements.
  const specks = { unmatched: "", repeat: "", rejected: "" };
  marks.forEach((mark, index) => {
    if (mark.kind === "incident") return;
    const { x, y } = place(index);
    if (mark.kind === "unmatched") specks.unmatched += `M${x} ${y}h0`;
    if (mark.kind === "repeat") specks.repeat += `M${x} ${y - 5}v10`;
    if (mark.kind === "rejected") specks.rejected += `M${x - 4} ${y - 4}l8 8m0 -8l-8 8`;
  });

  return (
    <svg viewBox={`0 0 ${columns * CELL} ${rows * CELL}`} className={`w-full ${className}`} role="group" aria-label={`${marks.length} records in arrival order, with the first sighting of each incident highlighted.`}>
      <g className="records-arrive">
      <path d={specks.unmatched} className="stroke-edge" strokeWidth={4} strokeLinecap="round" fill="none" aria-hidden />
      <path d={specks.repeat} className="stroke-muted" strokeWidth={2} strokeLinecap="round" fill="none" aria-hidden />
      <path d={specks.rejected} className="stroke-edge" strokeWidth={1.75} strokeLinecap="round" fill="none" aria-hidden />
      </g>
      {marks.map((mark, index) => {
        if (mark.kind !== "incident") return null;
        const { x, y } = place(index);
        return (
          <Link key={mark.id} href={`/incidents/${mark.id}`} aria-label={`Record ${index + 1} revealed ${mark.identifier}, ${mark.severity}${mark.closed ? ", dealt with" : ""}`} className="group">
            <g transform={`translate(${x} ${y})`}>
              <title>{`Record ${index + 1}: ${mark.identifier}`}</title>
              <circle r={16} fill="transparent" />
              {/* Shapes come after the records, in the order they were found. */}
              <g className="incident-found" style={{ animationDelay: `${900 + (order.get(index) ?? 0) * 70}ms` }}>
              {mark.closed
                ? <SeverityShape severity={mark.severity} r={8} strokeWidth={3} className="group-hover:stroke-bone" style={{ fill: "none", stroke: SEVERITY_FILL[mark.severity] }} />
                : <SeverityShape severity={mark.severity} r={11} strokeWidth={3} className="stroke-tile group-hover:stroke-bone" />}
              </g>
            </g>
          </Link>
        );
      })}
    </svg>
  );
}
