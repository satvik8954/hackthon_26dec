"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ActionResult } from "@/app/actions";

const NoticeContext = createContext<(result: ActionResult) => void>(() => {});
export const useNotice = () => useContext(NoticeContext);

/** One message at a time, read out by screen readers, dismissible, and gone after a while if it was good news. */
export function NoticeProvider({ children }: { children: React.ReactNode }) {
  const [notice, setNotice] = useState<(ActionResult & { key: number }) | null>(null);
  const show = useCallback((result: ActionResult) => setNotice({ ...result, key: Date.now() }), []);

  useEffect(() => {
    if (!notice?.ok) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <NoticeContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-20 flex sm:right-auto sm:left-[var(--gutter)] sm:bottom-6">
        {notice && (
          <div key={notice.key} className="notice pointer-events-auto flex max-w-lg items-center gap-4 rounded-[4px] bg-bone py-1.5 pr-2 pl-5 text-[1rem] text-tile">
            <p>
              {!notice.ok && <span className="font-semibold">Not done. </span>}
              {notice.message}
            </p>
            <button type="button" onClick={() => setNotice(null)} className="min-h-11 px-3 underline underline-offset-4 focus-visible:outline-tile">
              Close
            </button>
          </div>
        )}
      </div>
    </NoticeContext.Provider>
  );
}
