"use client";

import { useEffect, useRef } from "react";

/**
 * Plays its contents' entrance once, when they scroll into view. The markup is
 * complete from the start, so without JavaScript nothing is hidden.
 */
export function PlayOnView({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    element.dataset.play = "waiting";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        element.dataset.play = "running";
        observer.disconnect();
      },
      { threshold: 0.35 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      delete element.dataset.play;
    };
  }, []);

  return <div ref={box}>{children}</div>;
}
