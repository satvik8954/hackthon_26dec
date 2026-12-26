"use client";

import Form from "next/form";
import Link from "next/link";
import { useRef, useState } from "react";
import { INCIDENT_STATUSES, SEVERITIES } from "@/lib/domain/types";
import { SEVERITY_LABEL, STATUS_LABEL } from "@/lib/format";

interface Props {
  values: { q: string; severity: string; status: string; service: string };
  services: { id: number; name: string }[];
}

/** A plain GET form, so filters live in the URL and can be shared or bookmarked. */
export function IncidentFilters({ values, services }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const apply = () => form.current?.requestSubmit();
  const [open, setOpen] = useState(false);
  const narrowed = [values.severity, values.status, values.service].filter(Boolean).length;
  const filtered = Object.values(values).some(Boolean);
  return (
    <Form ref={form} action="/incidents" replace scroll={false} role="search" className={`grid items-end gap-4 sm:grid-cols-2 ${filtered ? "lg:grid-cols-[2fr_1fr_1fr_1.3fr_auto]" : "lg:grid-cols-[2fr_1fr_1fr_1.3fr]"}`}>
      <div className="flex items-end gap-2">
        <label className="block flex-1">
          <span className="mb-1.5 block text-[0.9375rem] text-muted">Search</span>
          <input type="search" name="q" defaultValue={values.q} maxLength={100} placeholder="Account, role or service" className="field !bg-tile" />
        </label>
        <button type="submit" className="btn btn-plain">Search</button>
      </div>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="more-filters" className="btn btn-quiet justify-self-start !px-0 sm:hidden">
        {open ? "Hide filters" : narrowed > 0 ? `Filters, ${narrowed} on` : "Filters"}
      </button>
      <div id="more-filters" className={open ? "contents" : "contents max-sm:hidden"}>
      <Select label="Severity" name="severity" value={values.severity} onChange={apply} options={SEVERITIES.map((s) => [s, SEVERITY_LABEL[s]])} />
      <Select label="Status" name="status" value={values.status} onChange={apply} options={[["waiting", "Needs approval"], ["active", "Open or investigating"], ...INCIDENT_STATUSES.map((s): [string, string] => [s, STATUS_LABEL[s]])]} />
      <Select label="Service" name="service" value={values.service} onChange={apply} options={services.map((s) => [String(s.id), s.name])} />
      </div>
      {filtered && <Link href="/incidents" className="btn btn-quiet justify-self-start !px-0">Clear</Link>}
    </Form>
  );
}

function Select({ label, name, value, options, onChange }: { label: string; name: string; value: string; options: [string, string][]; onChange: () => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[0.9375rem] text-muted">{label}</span>
      <select name={name} defaultValue={value} onChange={onChange} className="field !bg-tile">
        <option value="">All</option>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  );
}
