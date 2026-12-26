import Link from "next/link";
import { groupEvents, type AuditEvent, type EventGroup } from "@/lib/domain/events";
import { actorName, EVENT_LABEL, formatDate, formatTime } from "@/lib/format";

interface Props {
  entries: AuditEvent[];
  limit?: number;
  /** On an incident's own page the account name is already the title. */
  hideTitle?: boolean;
  /** Lets the reader open a group to see each stored entry. */
  expandable?: boolean;
}

export function EventGroups({ entries, limit, hideTitle = false, expandable = false }: Props) {
  const groups = groupEvents(entries).slice(0, limit);
  return (
    <ol className="mt-6 space-y-7">
      {groups.map((group, index) => {
        const newest = group.entries[0];
        const day = formatDate(newest.at);
        const newDay = index === 0 || formatDate(groups[index - 1].entries[0].at) !== day;
        return (
          <li key={newest.id}>
            {newDay && <p className="mb-4 font-semibold text-muted">{day}, times in UTC</p>}
            <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-4">
              <time dateTime={newest.at.toISOString()} className="pt-0.5 text-muted">{formatTime(newest.at)}</time>
              <div className="min-w-0">
                {!hideTitle && <Title group={group} />}
                <Steps group={group} />
                {expandable && group.entries.length > 1 && <Entries entries={group.entries} />}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Title({ group }: { group: EventGroup }) {
  const [newest] = group.entries;
  if (newest.action === "incident.created" && group.entries.length > 1) {
    return <p className="text-lg font-bold">{group.entries.length} new incidents</p>;
  }
  if (newest.incidentId === null) return <p className="text-lg font-bold break-words">{newest.target}</p>;
  // Containment targets read "Rotate credential for account", so take the account off the end.
  const account = newest.target.split(" for ").pop();
  return <p className="text-lg font-bold break-words"><Link href={`/incidents/${newest.incidentId}`} className="textlink">{account}</Link></p>;
}

const STEP_TEXT: Record<string, (count: number) => string> = {
  "incident.created": (n) => (n === 1 ? "Created" : "Found in the leaked records"),
  "containment.requested": (n) => `${n} requested`,
  "containment.approved": (n) => `${n} approved`,
  "containment.rejected": (n) => `${n} rejected`,
  "containment.retried": (n) => `${n} retried`,
  "containment.succeeded": (n) => `${n} succeeded`,
  "containment.failed": (n) => `${n} failed`,
  "incident.contained": () => "Locked down",
};

function Steps({ group }: { group: EventGroup }) {
  const [newest] = group.entries;
  if (group.entries.length === 1) {
    return (
      <p className="break-words text-muted">
        <span className="font-semibold text-bone">{EVENT_LABEL[newest.action] ?? newest.action}</span> by {actorName(newest.actor)}
        {newest.detail && `. ${newest.detail}`}
      </p>
    );
  }
  return (
    <p className="flex flex-wrap gap-x-5 gap-y-1 text-muted">
      {group.steps.map(({ action, count }) => {
        const bad = action === "containment.failed" || action === "containment.rejected";
        return (
          <span key={action} className={`inline-flex items-center gap-1.5 ${bad ? "font-bold text-bone" : ""}`}>
            {bad && <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M2 2l8 8m0-8l-8 8" className="stroke-critical" strokeWidth="3" /></svg>}
            {STEP_TEXT[action]?.(count) ?? EVENT_LABEL[action] ?? action}
          </span>
        );
      })}
    </p>
  );
}

function Entries({ entries }: { entries: AuditEvent[] }) {
  return (
    <details className="mt-1">
      <summary className="inline-flex min-h-11 items-center text-muted underline underline-offset-4 hover:text-bone">All {entries.length} entries</summary>
      <ol className="mt-1 space-y-3 border-l-2 border-edge pl-4">
        {entries.map((entry) => (
          <li key={entry.id} className="break-words">
            <span className="font-semibold">{EVENT_LABEL[entry.action] ?? entry.action}</span>{" "}
            {entry.incidentId ? <Link href={`/incidents/${entry.incidentId}`} className="textlink">{entry.target}</Link> : entry.target}
            <span className="block text-sm text-muted">{formatTime(entry.at, true)} by {actorName(entry.actor)}{entry.detail && `. ${entry.detail}`}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
