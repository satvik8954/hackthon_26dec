import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { EventGroups } from "@/components/event-groups";
import { getDb } from "@/lib/db/client";
import { listAudit } from "@/lib/services/queries";

export const metadata: Metadata = { title: "Audit log" };

const beforeSchema = z.coerce.number().int().positive().max(2_147_483_647).optional().catch(undefined);

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  const before = beforeSchema.parse((await searchParams).before);
  const { rows, nextBefore } = await listAudit(await getDb(), before);
  return (
    <div className="max-w-4xl">
      <h1 className="text-5xl font-extrabold tracking-tight sm:text-7xl">Audit log</h1>
      <p className="mt-3 mb-8 text-lg max-w-[65ch] text-muted">Who did what, and when. Newest first. Entries can’t be edited or deleted, even by an approver. Only a demo reset clears them.</p>
      {rows.length > 0 ? <EventGroups entries={rows} expandable /> : <p>No entries {before ? "this far back" : "yet. Simulate a breach from the dashboard and they will appear here"}.</p>}
      <div className="mt-6 flex gap-3">
        {before && <Link href="/audit" className="btn btn-plain">Newest entries</Link>}
        {nextBefore && <Link href={`/audit?before=${nextBefore}`} className="btn btn-plain">Older entries</Link>}
      </div>
    </div>
  );
}
