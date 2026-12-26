import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { simulate } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { IncidentFilters } from "@/components/incident-filters";
import { Identifier } from "@/components/identifier";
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
  status: z.enum(["active", "waiting", ...INCIDENT_STATUSES]).optional().catch(undefined),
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
      <h1>Incidents</h1>
      <p className="mt-3 mb-8 text-[1.1875rem] text-muted">Each row is one leaked password or key. Open ones come first, most dangerous at the top.</p>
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
          <p className="mt-6 text-[0.9375rem] text-muted" role="status">Showing {rows.length} of {total}</p>
          <div className="tile mt-4 !px-0 !py-2">
            <table className="block w-full text-left lg:table">
              <thead className="sr-only lg:not-sr-only lg:table-header-group">
                <tr className="text-[0.8125rem] text-muted">
                  {["Score", "Account", "Severity", "Service", "Credential", "Last seen", "Status"].map((name) => <th key={name} scope="col" className="py-3 pr-5 font-normal first:pl-8 last:pr-8">{name}</th>)}
                </tr>
              </thead>
              <tbody className="block divide-y divide-line lg:table-row-group">
                {rows.map((row) => (
                  <tr key={row.id} className="relative grid grid-cols-[3.75rem_1fr] gap-x-3 px-5 py-4 hover:bg-raised/45 lg:table-row [&>td]:lg:py-4 [&>td]:lg:pr-5 [&>td:first-child]:lg:pl-8 [&>td:last-child]:lg:pr-8">
                    <td className="row-span-3 text-[1.75rem] leading-tight font-bold tracking-tight tabular-nums">{row.score}</td>
                    <td className="min-w-0">
                      <Link href={`/incidents/${row.id}`} className="font-bold break-words after:absolute after:inset-0"><Identifier value={row.identifier} /></Link>
                      <span className="block text-[0.9375rem] text-muted">{row.role ?? "Not in the directory"}</span>
                    </td>
                    <td className="max-lg:mt-2"><SeverityTag severity={row.severity} /></td>
                    <td className="max-lg:hidden">{row.serviceName ?? row.serviceHost ?? "Unknown"}</td>
                    <td className="max-lg:hidden">{CREDENTIAL_LABEL[row.credentialType]}</td>
                    <td className="whitespace-nowrap max-lg:hidden">{formatDate(row.lastSeen)}</td>
                    <td className={`lg:whitespace-nowrap max-lg:text-[0.9375rem] ${["contained", "dismissed"].includes(row.status) ? "text-muted" : ""}`}>
                      <span className="text-muted lg:hidden">{row.serviceName ?? row.serviceHost ?? "Unknown"}, {CREDENTIAL_LABEL[row.credentialType].replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase())}. </span>
                      {row.waiting ? "Needs approval" : STATUS_LABEL[row.status]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

function Empty({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="tile mt-8 text-center">
      <h2>{title}</h2>
      <p className="mt-2 mb-6 text-muted">{text}</p>
      {children}
    </div>
  );
}
