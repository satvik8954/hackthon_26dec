/** Folds a newest-first audit trail into bursts, so one response reads as one story. */

export interface AuditEvent {
  id: number;
  actor: string;
  action: string;
  target: string;
  detail: string | null;
  incidentId: number | null;
  at: Date;
}

export interface EventGroup {
  /** Newest first, as given. Never empty. */
  entries: AuditEvent[];
  /** What happened, oldest first, counting repeats of the same step. */
  steps: { action: string; count: number }[];
}

const BURST_GAP_MS = 5 * 60_000;

function belongsWith(newer: AuditEvent, older: AuditEvent): boolean {
  if (newer.at.getTime() - older.at.getTime() > BURST_GAP_MS) return false;
  if (newer.incidentId === null || older.incidentId === null) return false;
  // A batch of new incidents is one event. Everything else groups by incident.
  const created = "incident.created";
  if (newer.action === created || older.action === created) return newer.action === older.action;
  return newer.incidentId === older.incidentId;
}

export function groupEvents(entries: readonly AuditEvent[]): EventGroup[] {
  const groups: AuditEvent[][] = [];
  for (const entry of entries) {
    const group = groups[groups.length - 1];
    if (group && belongsWith(group[group.length - 1], entry)) group.push(entry);
    else groups.push([entry]);
  }
  return groups.map((group) => {
    const steps = new Map<string, number>();
    for (const entry of [...group].reverse()) steps.set(entry.action, (steps.get(entry.action) ?? 0) + 1);
    return { entries: group, steps: [...steps].map(([action, count]) => ({ action, count })) };
  });
}
