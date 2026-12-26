"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOptimistic, useTransition } from "react";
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
    <nav aria-label="Main" className="flex gap-x-6 max-lg:order-last max-lg:w-full max-lg:justify-between max-lg:border-t max-lg:border-line sm:gap-x-8 sm:max-lg:justify-start">
      {LINKS.map(({ href, label }) => {
        const current = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={`flex min-h-12 items-center border-b-2 text-[1rem] whitespace-nowrap lg:min-h-16 ${current ? "border-bone font-semibold" : "border-transparent hover:border-line"}`}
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
  // Shown on the click, and put back if the server refuses.
  const [shown, show] = useOptimistic(role);
  const notify = useNotice();
  return (
    <fieldset disabled={pending} className="flex items-center gap-2 sm:gap-3">
      <legend className="sr-only">Demo sign-in: choose a role</legend>
      <span aria-hidden className="text-[0.875rem] whitespace-nowrap text-muted max-sm:hidden">You are</span>
      <div className="flex gap-4">
        {ROLES.map((option) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center border-b-2 border-transparent text-[1rem] text-muted has-checked:border-bone has-checked:font-semibold has-checked:text-bone has-focus-visible:outline-3 has-focus-visible:outline-offset-1 has-focus-visible:outline-bone"
          >
            <input
              type="radio"
              name="role"
              value={option}
              checked={option === shown}
              onChange={() =>
                start(async () => {
                  show(option);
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
