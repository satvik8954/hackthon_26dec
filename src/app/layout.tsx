import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource-variable/arimo/wght.css";
import "./globals.css";
import { Nav, RoleSwitcher } from "@/components/nav";
import { NoticeProvider } from "@/components/notice";
import { getActor } from "@/lib/session";

export const metadata: Metadata = {
  title: { default: "LeakGuard", template: "%s | LeakGuard" },
  description: "Early warning for exposed credentials. Matches leaked records to your people and services, ranks the risk and guides containment.",
};
export const viewport: Viewport = { themeColor: "#fdf8ec" };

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
          <header className="z-20 px-4 pt-3 lg:sticky lg:top-0">
            <div className="bar mx-auto flex max-w-[68rem] items-center justify-between gap-x-3 rounded-full py-1 pr-1 pl-4 lg:gap-x-6 lg:pl-5">
              <Link href="/" className="flex items-center gap-2 text-[1.0625rem] font-bold tracking-tight">
                <svg width="20" height="20" viewBox="0 0 26 26" aria-hidden>
                  <path d="M3 23A20 20 0 0 1 23 3" fill="none" stroke="var(--color-bone)" strokeWidth="3" />
                  <path d="M23 23L15.5 6.5" stroke="var(--color-critical)" strokeWidth="3" />
                </svg>
                LeakGuard
              </Link>
              <Nav />
              <div className="ml-auto"><RoleSwitcher role={actor.role} /></div>
            </div>
          </header>
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[70rem] flex-1 px-4 pt-12 pb-20 outline-none sm:pt-16">
            {missing.length > 0 ? <Setup missing={missing} /> : children}
          </main>
          <footer className="mx-auto w-full max-w-[70rem] px-6 pb-28 text-center text-[0.8125rem] text-muted lg:pb-10">
            All breach data is synthetic. Containment connectors are simulated and contact no real system. Role switching is demo authentication.
          </footer>
        </NoticeProvider>
      </body>
    </html>
  );
}

function Setup({ missing }: { missing: string[] }) {
  return (
    <div className="max-w-xl py-10">
      <h1 className="">Finish setting up this deployment</h1>
      <p className="mt-3 text-muted">Add these environment variables to the project, then redeploy:</p>
      <ul className="mt-4 list-disc pl-5 font-mono">{missing.map((name) => <li key={name}>{name}</li>)}</ul>
    </div>
  );
}
