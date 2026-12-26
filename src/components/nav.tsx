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
    <nav aria-label="Main" className="glass-nav isolate flex max-lg:fixed max-lg:inset-x-4 max-lg:bottom-4 max-lg:mx-auto max-lg:max-w-sm max-lg:justify-between max-lg:rounded-full max-lg:p-1 max-[380px]:text-sm lg:flex-1">
      {LINKS.map(({ href, label }) => {
        const current = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className={`flex min-h-10 items-center rounded-full px-3 text-[0.875rem] whitespace-nowrap max-[380px]:px-2 max-[380px]:text-[0.8125rem] lg:text-[0.9375rem] lg:px-3.5 ${current ? "font-bold" : "hover:underline underline-offset-4"}`}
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
  // The thumb slides on the click and slides back if the server refuses.
  const [shown, show] = useOptimistic(role);
  const notify = useNotice();
  return (
    <fieldset disabled={pending} className="flex items-center gap-2 sm:gap-3">
      <legend className="sr-only">Demo sign-in: choose a role</legend>
      <span aria-hidden className="text-[0.8125rem] whitespace-nowrap max-sm:hidden"><span className="max-lg:hidden">Demo sign-in. </span>You are</span>
      <div className="relative grid grid-cols-2 rounded-full bg-bone/8 p-0.5">
        <span aria-hidden className="thumb absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-full bg-tile shadow-[0_1px_4px_rgb(0_0_0/0.18)]" style={{ translate: `${ROLES.indexOf(shown) * 100}% 0` }} />
        {ROLES.map((option) => (
          <label
            key={option}
            className="relative flex min-h-9 cursor-pointer items-center justify-center rounded-full px-3 text-[0.9375rem] has-focus-visible:outline-3 has-focus-visible:outline-offset-1 has-focus-visible:outline-link sm:px-4"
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
