"use client";

import { useRef, useTransition } from "react";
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
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
  children?: React.ReactNode;
}

/** A form that runs a server action, shows progress on its button, and announces the outcome. */
export function ActionForm({ action, fields, label, busy, variant = "plain", describe, confirm, disabled, className, buttonClassName = "", children }: Props) {
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const notify = useNotice();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (confirm && !window.confirm(confirm))) return;
    const data = new FormData(event.currentTarget);
    start(async () => {
      try {
        const result = await action(data);
        notify(result);
        if (result.ok) form.current?.reset();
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
    </form>
  );
}
