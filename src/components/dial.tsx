"use client";

import { useEffectEvent, useId, useLayoutEffect, useRef } from "react";
import { SEVERITY_FLOOR } from "@/lib/domain/score";

/**
 * The danger dial. A score of 0 points at nine o'clock and 100 at midnight, so
 * one point is 0.9 degrees and every fine tick is exactly one point. The wedge
 * is the slice between nine o'clock and the hand.
 */
const CRITICAL = SEVERITY_FLOOR.critical;
const RIM = 480;
const angleOf = (score: number) => 270 + score * 0.9;

const round = (n: number) => Math.round(n * 100) / 100;
/** A point at an angle, clockwise from twelve o'clock. */
function at(degrees: number, radius: number): string {
  const a = (degrees * Math.PI) / 180;
  return `${round(radius * Math.sin(a))} ${round(-radius * Math.cos(a))}`;
}
const ticks = (every: number, skip: number, inner: number) =>
  Array.from({ length: 400 / every }, (_, i) => i * every)
    .filter((point) => skip === 0 || point % skip !== 0)
    .map((point) => `M${at(point * 0.9, RIM)}L${at(point * 0.9, inner)}`)
    .join("");
const MINOR = ticks(1, 5, 466);
const MIDDLE = ticks(5, 10, 458);
const MAJOR = ticks(10, 0, 442);
const DANGER_ARC = `M${at(angleOf(CRITICAL), 489)}A489 489 0 0 1 ${at(360, 489)}`;

const wedgePath = (score: number) =>
  score <= 0 ? "M0 0" : `M0 0L${at(270, RIM)}A${RIM} ${RIM} 0 0 1 ${at(angleOf(score), RIM)}Z`;
const isCritical = (score: number) => score >= CRITICAL;

const SWEEP_MS = 1500;
/** Runs slightly past the mark, then settles back onto it, like a geared hand. */
function sweep(t: number): number {
  const PAST = 1.018;
  if (t < 0.78) {
    const u = t / 0.78;
    return PAST * (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
  }
  const u = (t - 0.78) / 0.22;
  return 1 + (PAST - 1) * Math.cos((u * Math.PI) / 2) ** 2;
}

/** The reading the visitor last saw, so coming back after a lockdown shows the hand retreat. */
let lastShown: number | null = null;

interface Props {
  score: number;
  className?: string;
  /** Shows only the nine-to-twelve quarter. Used for a single incident. */
  still?: boolean;
}

export function Dial({ score, className = "", still = false }: Props) {
  const id = useId();
  const root = useRef<SVGSVGElement>(null);
  const hand = useRef<SVGGElement>(null);
  const wedge = useRef<SVGPathElement>(null);
  const clip = useRef<SVGPathElement>(null);

  const draw = useEffectEvent((value: number) => {
    hand.current?.setAttribute("transform", `rotate(${round(angleOf(value))})`);
    const path = wedgePath(value);
    wedge.current?.setAttribute("d", path);
    clip.current?.setAttribute("d", path);
    root.current?.setAttribute("data-critical", String(isCritical(value)));
    if (!still) lastShown = value;
  });

  useLayoutEffect(() => {
    // The dashboard dial moves on from what it last showed. An incident's own dial always starts at rest.
    const from = still ? 0 : (lastShown ?? score);
    const stage = root.current?.closest("[data-stage]");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (from === score || reduced) {
      draw(score);
      return;
    }
    // The page hides the new verdict until the hand has arrived.
    stage?.setAttribute("data-sweeping", "");
    draw(from);
    let frame = 0;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / SWEEP_MS);
      draw(t === 1 ? score : from + (score - from) * sweep(t));
      if (t < 1) frame = requestAnimationFrame(step);
      else stage?.removeAttribute("data-sweeping");
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      stage?.removeAttribute("data-sweeping");
    };
  }, [score, still]);

  return (
    <svg ref={root} viewBox={still ? "-500 -500 640 560" : "-500 -500 1000 1000"} className={`dial ${className}`} data-critical={isCritical(score)} role="img" aria-label={still ? `This leak on the danger dial: ${score} of 100, where 100 is midnight.` : score > 0 ? `Danger dial. The worst open leak scores ${score} of 100, where 100 is midnight.` : "Danger dial, at rest. There are no open leaks."}>
      <defs>
        <clipPath id={id}><path ref={clip} d={wedgePath(score)} /></clipPath>
      </defs>
      <circle r={499} className="dial-face" />
      <path ref={wedge} d={wedgePath(score)} className="dial-wedge" />
      <path d={DANGER_ARC} className="dial-arc" />
      <Ticks className="dial-ticks" />
      <g clipPath={`url(#${id})`}><Ticks className="dial-ticks dial-ticks-on-wedge" /></g>
      <g ref={hand} transform={`rotate(${round(angleOf(score))})`} className="dial-hand">
        <path d="M-7 78L-2 -436L0 -440L2 -436L7 78Z" />
      </g>
      <circle r={15} className="dial-hand" />
      <circle r={3.5} className="dial-face" />
    </svg>
  );
}

function Ticks({ className }: { className: string }) {
  return (
    <g className={className} fill="none">
      <path d={MINOR} strokeWidth={1} />
      <path d={MIDDLE} strokeWidth={1.5} />
      <path d={MAJOR} strokeWidth={3} />
    </g>
  );
}
