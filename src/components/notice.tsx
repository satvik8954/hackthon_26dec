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
          <div key={notice.key} className="notice pointer-events-auto flex max-w-xl items-center gap-3 rounded-full bg-bone/92 py-1 pr-1.5 pl-6 text-[0.9375rem] text-tile shadow-[0_12px_40px_-8px_rgb(0_0_0/0.4)] backdrop-blur-xl max-sm:rounded-3xl">
            <p>
              {!notice.ok && <span className="font-bold">Not done. </span>}
              {notice.message}
            </p>
            <button type="button" onClick={() => setNotice(null)} className="min-h-11 rounded-full px-3 text-[#9db5ff]">
              Close
            </button>
          </div>
        )}
      </div>
    </NoticeContext.Provider>
  );
}
