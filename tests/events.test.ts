import { describe, expect, it } from "vitest";
import { groupEvents, type AuditEvent } from "@/lib/domain/events";

const event = (id: number, action: string, incidentId: number | null, minute = 0): AuditEvent => ({
  id, action, incidentId, actor: "a", target: "t", detail: null, at: new Date(Date.UTC(2026, 11, 26, 10, minute, id)),
});

describe("groupEvents", () => {
  it("tells one incident's response as one story, oldest step first", () => {
    const [group, ...rest] = groupEvents([
      event(5, "incident.contained", 1), event(4, "containment.succeeded", 1), event(3, "containment.succeeded", 1), event(2, "containment.requested", 1),
    ]);
    expect(rest).toHaveLength(0);
    expect(group.steps).toEqual([
      { action: "containment.requested", count: 1 }, { action: "containment.succeeded", count: 2 }, { action: "incident.contained", count: 1 },
    ]);
  });

  it("merges a batch of new incidents, but not into their later responses", () => {
    const groups = groupEvents([event(4, "containment.requested", 2), event(3, "incident.created", 2), event(2, "incident.created", 1), event(1, "feed.ingested", null)]);
    expect(groups.map((group) => group.entries.length)).toEqual([1, 2, 1]);
  });

  it("keeps separate incidents and separate visits apart, and loses nothing", () => {
    const entries = [event(4, "containment.approved", 1, 30), event(3, "containment.requested", 1, 2), event(2, "containment.requested", 2, 1)];
    const groups = groupEvents(entries);
    expect(groups).toHaveLength(3);
    expect(groups.flatMap((group) => group.entries)).toEqual(entries);
  });
});
