import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { simulate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { IncidentFilters } from "@/components/incident-filters";
import { Identifier } from "@/components/identifier";
import { SeverityGlyph } from "@/components/severity";
import { getDb } from "@/lib/db/client";
import { SEVERITY_FLOOR } from "@/lib/domain/score";
import { ACTIVE_STATUSES, INCIDENT_STATUSES, SEVERITIES } from "@/lib/domain/types";
import { CREDENTIAL_LABEL, formatDate, SEVERITY_LABEL, STATUS_LABEL } from "@/lib/format";
import { listIncidents } from "@/lib/services/queries";

export const metadata: Metadata = { title: "Incidents" };

// A bad value in the URL falls back to "no filter" instead of an error page.
const filterSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  severity: z.enum(SEVERITIES).optional().catch(undefined),
  status: z.enum(["active", "waiting", ...INCIDENT_STATUSES]).optional().catch(undefined),
  service: z.coerce.number().int().positive().max(2_147_483_647).optional().catch(undefined),
});

export default async function IncidentsPage({ searchParams }: PageProps<"/incidents">) {
  const filters = filterSchema.parse(await searchParams);
  const { rows, total, serviceOptions } = await listIncidents(await getDb(), filters);
  // The worst one still open gets the lit plate.
  const lit = rows.find((row) => ACTIVE_STATUSES.includes(row.status))?.id;
  const values = {
    q: filters.q ?? "",
    severity: filters.severity ?? "",
    status: filters.status ?? "",
    service: filters.service ? String(filters.service) : "",
  };

  return (
    <>
      <h1 className="text-5xl font-extrabold tracking-tight sm:text-7xl">Incidents</h1>
      <p className="mt-3 mb-8 text-lg text-muted">Each row is one leaked password or key. The red row is the most dangerous one still open.</p>
      <IncidentFilters key={JSON.stringify(values)} values={values} services={serviceOptions} />

      {total === 0 ? (
        <Empty title="No incidents yet" text="Simulate a breach to send in 500 fake leaked records.">
          <ActionForm action={simulate} label="Simulate breach" busy="Checking 500 records" variant="primary" />
        </Empty>
      ) : rows.length === 0 ? (
        <Empty title="Nothing matches these filters" text={`${total} incidents are hidden. Loosen a filter or clear them all.`}>
          <Link href="/incidents" className="btn btn-plain">Clear filters</Link>
        </Empty>
      ) : (
        <>
          <p className="mt-6 text-muted" role="status">Showing {rows.length} of {total}</p>
          <table className="mt-3 block w-full text-left lg:table">
            <thead className="sr-only lg:not-sr-only lg:table-header-group">
              <tr className="text-muted">
                <th scope="col" className="py-3 pl-4 font-semibold">Score</th>
                <th scope="col" className="w-[24%] pr-8 font-semibold"><ScaleTicks labels /><span className="sr-only">Severity</span></th>
                {["Account", "Service", "Credential", "Last seen", "Status"].map((name) => <th key={name} scope="col" className="py-3 pr-5 font-semibold">{name}</th>)}
              </tr>
            </thead>
            <tbody className="block lg:table-row-group">
              {rows.map((row) => (
                <tr key={row.id} className={`relative flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-4 lg:table-row lg:p-0 [&>td]:lg:py-3 [&>td]:lg:pr-5 ${row.id === lit ? "lit " : "hover:bg-panel"}`}>
                  <td className="w-16 text-4xl leading-none font-extrabold tracking-tight lg:w-24 lg:pl-4">{row.score}</td>
                  <td className="min-w-0 flex-1 lg:!pr-8">
                    <span className="relative block h-7">
                      <ScaleTicks />
                      <span className="absolute top-1/2 -translate-1/2" style={{ left: `${row.score}%` }}><SeverityGlyph severity={row.severity} size={22} /></span>
                    </span>
                    <span className="block text-sm font-semibold">{SEVERITY_LABEL[row.severity]}</span>
                  </td>
                  <td className="w-full min-w-0 lg:w-auto">
                    <Link href={`/incidents/${row.id}`} className="font-bold break-words after:absolute after:inset-0"><Identifier value={row.identifier} /></Link>
                    <span className="block text-sm text-muted">{row.role ?? "Not in the directory"}</span>
                  </td>
                  <td>{row.serviceName ?? row.serviceHost ?? "Unknown"}</td>
                  <td>{CREDENTIAL_LABEL[row.credentialType]}</td>
                  <td className="whitespace-nowrap">{formatDate(row.lastSeen)}</td>
                  <td className="font-semibold whitespace-nowrap">{row.waiting ? "Needs approval" : STATUS_LABEL[row.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}

function Empty({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="py-16">
      <h2 className="text-2xl font-bold">{title}</h2>
      <p className="mt-2 mb-6 text-muted">{text}</p>
      {children}
    </div>
  );
}

/** The clock's scale laid flat: a line from 0 to 100 with a tick where each severity begins. */
function ScaleTicks({ labels = false }: { labels?: boolean }) {
  return (
    <span aria-hidden className={`block ${labels ? "relative h-5 text-sm" : "absolute inset-0"}`}>
      {!labels && <span className="absolute inset-x-0 top-1/2 h-px bg-edge" />}
      {[...SEVERITIES.map((severity) => SEVERITY_FLOOR[severity]), 100].map((score) => (
        <span key={score} className="absolute -translate-x-1/2" style={{ left: `${score}%`, top: labels ? 0 : "calc(50% - 5px)" }}>
          {labels ? score : <span className="block h-2.5 w-0.5 bg-edge" />}
        </span>
      ))}
    </span>
  );
}
