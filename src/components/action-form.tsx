"use client";

import { useRef, useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";
import { useNotice } from "./notice";

interface Props {
  action: (form: FormData) => Promise<ActionResult>;
  fields?: Record<string, string | number>;
  label: string;
  /** Replaces the label while the server works. */
  busy: string;
  variant?: "primary" | "plain" | "quiet";
  /** Extra context for screen readers when several buttons share a label. */
  describe?: string;
  confirm?: string;
  /** Id of the element to move focus to on success, when the page changes around the button. */
  focusOnSuccess?: string;
  /** Also shows a failure right under the field. */
  errorInline?: boolean;
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
  children?: React.ReactNode;
}

/** A form that runs a server action, shows progress on its button, and announces the outcome. */
export function ActionForm({ action, fields, label, busy, variant = "plain", describe, confirm, focusOnSuccess, errorInline, disabled, className, buttonClassName = "", children }: Props) {
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const notify = useNotice();
  const [error, setError] = useState("");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (confirm && !window.confirm(confirm))) return;
    const data = new FormData(event.currentTarget);
    start(async () => {
      try {
        const result = await action(data);
        notify(result);
        setError(result.ok ? "" : result.message);
        if (result.ok) {
          form.current?.reset();
          if (focusOnSuccess) document.getElementById(focusOnSuccess)?.focus();
        }
      } catch {
        notify({ ok: false, message: "The server could not be reached. Check your connection and try again." });
      }
    });
  }

  return (
    <form ref={form} onSubmit={submit} className={className}>
      {Object.entries(fields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <button type="submit" disabled={disabled || pending} aria-busy={pending} className={`btn btn-${variant} ${buttonClassName}`}>
        {pending ? busy : label}
        {describe && <span className="sr-only"> {describe}</span>}
      </button>
      {/* The notice already announces this, so it isn't a live region too. */}
      {errorInline && error && <p className="col-span-full"><span className="font-semibold">Not done.</span> {error}</p>}
    </form>
  );
}
