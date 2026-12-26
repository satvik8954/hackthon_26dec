import Link from "next/link";
import { actorName, EVENT_LABEL, formatDateTime } from "@/lib/format";

interface Entry {
  id: number;
  actor: string;
  action: string;
  target: string;
  detail: string | null;
  incidentId: number | null;
  at: Date;
}

export function AuditList({ entries, linkIncidents = true }: { entries: Entry[]; linkIncidents?: boolean }) {
  return (
    <ol className="divide-y divide-line">
      {entries.map((entry) => (
        <li key={entry.id} className="grid gap-x-6 py-3 sm:grid-cols-[11.5rem_1fr]">
          <div className="text-sm text-muted">
            <time dateTime={entry.at.toISOString()}>{formatDateTime(entry.at)}</time>
            <p>{actorName(entry.actor)}</p>
          </div>
          <div className="min-w-0">
            <p className="font-semibold">{EVENT_LABEL[entry.action] ?? entry.action}</p>
            <p className="break-words text-muted">
              {linkIncidents && entry.incidentId ? (
                <Link href={`/incidents/${entry.incidentId}`} className="textlink text-bone">{entry.target}</Link>
              ) : (
                <span className="text-bone">{entry.target}</span>
              )}
              {entry.detail && <span>. {entry.detail}</span>}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
