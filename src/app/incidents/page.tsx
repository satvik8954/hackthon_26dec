import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { simulate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { IncidentFilters } from "@/components/incident-filters";
import { SeverityTag } from "@/components/severity";
import { getDb } from "@/lib/db/client";
import { INCIDENT_STATUSES, SEVERITIES } from "@/lib/domain/types";
import { CREDENTIAL_LABEL, formatDate, STATUS_LABEL } from "@/lib/format";
import { listIncidents } from "@/lib/services/queries";

export const metadata: Metadata = { title: "Incidents" };

// A bad value in the URL falls back to "no filter" instead of an error page.
const filterSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  severity: z.enum(SEVERITIES).optional().catch(undefined),
  status: z.enum(["active", ...INCIDENT_STATUSES]).optional().catch(undefined),
  service: z.coerce.number().int().positive().max(2_147_483_647).optional().catch(undefined),
});

export default async function IncidentsPage({ searchParams }: PageProps<"/incidents">) {
  const filters = filterSchema.parse(await searchParams);
  const { rows, total, serviceOptions } = await listIncidents(await getDb(), filters);
  const values = {
    q: filters.q ?? "",
    severity: filters.severity ?? "",
    status: filters.status ?? "",
    service: filters.service ? String(filters.service) : "",
  };

  return (
    <>
      <h1 className="text-5xl font-extrabold tracking-tight sm:text-7xl">Incidents</h1>
      <p className="mt-3 mb-8 text-lg text-muted">One for each leaked credential, highest score first.</p>
      <IncidentFilters key={JSON.stringify(values)} values={values} services={serviceOptions} />

      {total === 0 ? (
        <Empty title="No incidents yet" text="Simulate a breach to send synthetic records through the pipeline.">
          <ActionForm action={simulate} label="Simulate breach" busy="Ingesting records" variant="primary" />
        </Empty>
      ) : rows.length === 0 ? (
        <Empty title="Nothing matches these filters" text={`${total} incidents are hidden. Loosen a filter or clear them all.`}>
          <Link href="/incidents" className="btn btn-plain">Clear filters</Link>
        </Empty>
      ) : (
        <>
          <p className="mt-6 text-muted" role="status">Showing {rows.length} of {total}</p>
          <table className="mt-2 block w-full text-left lg:table">
            <thead className="sr-only lg:not-sr-only lg:table-header-group">
              <tr className="text-muted">
                {["Score", "Severity", "Account", "Service", "Credential", "Sources", "Last seen", "Status"].map((name) => (
                  <th key={name} scope="col" className="py-3 pr-5 font-semibold">{name}</th>
                ))}
              </tr>
            </thead>
            <tbody className="block divide-y divide-line lg:table-row-group">
              {rows.map((row) => (
                <tr key={row.id} className="relative flex flex-wrap items-baseline gap-x-5 gap-y-1 py-4 hover:bg-panel lg:table-row lg:py-0 [&>td]:lg:py-3.5 [&>td]:lg:pr-5">
                  <td className="text-4xl leading-none font-extrabold tracking-tight">{row.score}</td>
                  <td><SeverityTag severity={row.severity} /></td>
                  <td className="w-full min-w-0 lg:w-auto">
                    <Link href={`/incidents/${row.id}`} className="font-semibold break-all after:absolute after:inset-0">{row.identifier}</Link>
                    <span className="block text-sm text-muted">{row.role ?? "Not in the directory"}</span>
                  </td>
                  <td>{row.serviceName ?? row.serviceHost ?? "Unknown"}</td>
                  <td>{CREDENTIAL_LABEL[row.credentialType]}</td>
                  <td>{row.sourceCount}<span className="lg:sr-only"> sources</span></td>
                  <td className="whitespace-nowrap">{formatDate(row.lastSeen)}</td>
                  <td className="font-semibold">{STATUS_LABEL[row.status]}</td>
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
