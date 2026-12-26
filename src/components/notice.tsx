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
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 max-sm:top-3 sm:bottom-4 z-20 flex justify-center">
        {notice && (
          <div key={notice.key} className="pointer-events-auto flex max-w-xl items-center gap-4 rounded-xl bg-bone py-2 pr-2 pl-5 text-ground shadow-[0_8px_30px_rgb(0_0_0/0.45)]">
            <p className="font-semibold">
              {!notice.ok && <span className="font-extrabold">Not done. </span>}
              {notice.message}
            </p>
            <button type="button" onClick={() => setNotice(null)} className="min-h-11 rounded-lg px-3 font-bold underline underline-offset-4">
              Close
            </button>
          </div>
        )}
      </div>
    </NoticeContext.Provider>
  );
}
