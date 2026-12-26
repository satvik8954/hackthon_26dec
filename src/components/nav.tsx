"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { switchRole } from "@/app/actions";
import { ROLES, type Role } from "@/lib/domain/types";
import { ROLE_LABEL } from "@/lib/format";
import { useNotice } from "./notice";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/incidents", label: "Incidents" },
  { href: "/assets", label: "Watchlist" },
  { href: "/audit", label: "Audit log" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="-mx-2.5 flex sm:-mx-3 overflow-x-auto">
      {LINKS.map(({ href, label }) => {
        const current = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={`flex min-h-11 items-center px-2.5 font-semibold whitespace-nowrap sm:px-3 ${current ? "text-bone underline decoration-accent decoration-[3px] underline-offset-8" : "text-muted hover:text-bone"}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function RoleSwitcher({ role }: { role: Role }) {
  const [pending, start] = useTransition();
  const notify = useNotice();
  return (
    <fieldset disabled={pending} className="flex items-center gap-2 sm:gap-3">
      <legend className="sr-only">Demo sign-in: choose a role</legend>
      <span aria-hidden className="text-sm text-muted"><span className="max-sm:hidden">Demo sign-in. </span>You are</span>
      <div className="flex rounded-lg bg-raised p-1">
        {ROLES.map((option) => (
          <label
            key={option}
            className="flex min-h-9 cursor-pointer items-center rounded-md px-2.5 sm:px-3 font-semibold text-muted has-checked:bg-bone has-checked:text-ground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
          >
            <input
              type="radio"
              name="role"
              value={option}
              checked={option === role}
              onChange={() =>
                start(async () => {
                  const form = new FormData();
                  form.set("role", option);
                  notify(await switchRole(form));
                })
              }
              className="sr-only"
            />
            {ROLE_LABEL[option]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
