import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import { Nav, RoleSwitcher } from "@/components/nav";
import { NoticeProvider } from "@/components/notice";
import { getActor } from "@/lib/session";

export const metadata: Metadata = {
  title: { default: "LeakGuard", template: "%s | LeakGuard" },
  description: "Early warning for exposed credentials. Matches leaked records to your people and services, ranks the risk and guides containment.",
};
export const viewport: Viewport = { themeColor: "#e3e7e6" };

// Every page shows live incident data, so nothing is prerendered.
export const dynamic = "force-dynamic";

function missingConfiguration(): string[] {
  if (process.env.NODE_ENV !== "production") return [];
  return ["DATABASE_URL", "LEAKGUARD_HMAC_KEY"].filter((name) => !process.env[name]);
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  const missing = missingConfiguration();
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="btn btn-primary sr-only z-30 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
        <NoticeProvider>
          <p className="bg-raised text-[0.875rem]">
            <span className="grid-edge flex flex-wrap items-center gap-x-2 py-1.5">
              <span>Simulated demo with made-up data.</span> <Link href="/#whats-real" className="textlink">What’s real</Link>
            </span>
          </p>
          <header className="z-20 border-b border-line bg-ground lg:sticky lg:top-0">
            <div className="grid-edge flex flex-wrap items-center gap-x-10 lg:h-16">
              <Link href="/" className="flex min-h-12 items-center gap-2.5 text-[1.1875rem] font-semibold tracking-tight">
                <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
                  <path d="M2 20A18 18 0 0 1 20 2" fill="none" stroke="var(--color-bone)" strokeWidth="2.5" />
                  <path d="M20 20L14.4 2.9" stroke="var(--color-bone)" strokeWidth="2.5" />
                </svg>
                LeakGuard
              </Link>
              <Nav />
              <div className="ml-auto"><RoleSwitcher role={actor.role} /></div>
            </div>
          </header>
          <main id="main" tabIndex={-1} className="grid-edge flex-1 pt-10 pb-24 outline-none sm:pt-14">
            {missing.length > 0 ? <Setup missing={missing} /> : children}
          </main>
        </NoticeProvider>
      </body>
    </html>
  );
}

function Setup({ missing }: { missing: string[] }) {
  return (
    <div className="max-w-xl py-10">
      <h1>Finish setting up this deployment</h1>
      <p className="mt-3 text-muted">Add these environment variables to the project, then redeploy:</p>
      <ul className="mt-4 list-disc pl-5 font-mono">{missing.map((name) => <li key={name}>{name}</li>)}</ul>
    </div>
  );
}
