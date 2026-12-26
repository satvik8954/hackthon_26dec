import "server-only";
import { cookies } from "next/headers";
import { ROLES, type Actor, type Role } from "./domain/types";

/**
 * DEMO AUTHENTICATION. The role comes from a cookie that anyone can switch, so
 * this shows how permissions behave, not who someone is. A real deployment
 * would replace getActor with a verified session; nothing else would change.
 */
const COOKIE = "leakguard-demo-role";

export async function getActor(): Promise<Actor> {
  const value = (await cookies()).get(COOKIE)?.value;
  const role: Role = ROLES.find((candidate) => candidate === value) ?? "analyst";
  return { id: `demo-${role}`, role };
}

export async function setRole(role: Role): Promise<void> {
  (await cookies()).set(COOKIE, role, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.VERCEL === "1",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}
