import { SEVERITY_FLOOR } from "@/lib/domain/score";

/**
 * A clock whose last quarter hour is the risk scale: a score of 0 is a quarter
 * to midnight and 100 is midnight. Both hands move, so it always shows a real time.
 */
const C = 200;
const round = (n: number) => Math.round(n * 100) / 100;
/** A point at a minute mark, 0 being twelve o'clock. */
function at(minute: number, radius: number) {
  const a = (minute / 60) * 2 * Math.PI;
  return `${round(C + radius * Math.sin(a))} ${round(C - radius * Math.cos(a))}`;
}
const minuteOf = (score: number) => 60 - (100 - score) * 0.15;

export function Clock({ score, from = score, className = "" }: { score: number; /** An earlier score to swing back from. */ from?: number; className?: string }) {
  const turn = (minuteOf(score) - 60) * 6;
  const start = (minuteOf(from) - 60) * 6;
  const hand = (degrees: number, before: number) => ({
    className: from === score ? "clock-hand" : "clock-hand clock-hand-back",
    style: { transform: `rotate(${round(degrees)}deg)`, "--from": `${round(before)}deg` } as React.CSSProperties,
  });
  return (
    <svg viewBox="0 0 400 400" className={className} role="img" aria-label={`${clockReading(score)}. The highest open score is ${score} of 100.`}>
      <circle cx={C} cy={C} r={198} className="fill-tile" />
      <path d={`M${at(45, 184)}A184 184 0 0 1 ${at(60, 184)}`} fill="none" className="stroke-raised" strokeWidth={12} strokeLinecap="round" />
      <path d={`M${at(minuteOf(SEVERITY_FLOOR.critical), 184)}A184 184 0 0 1 ${at(60, 184)}`} fill="none" className="stroke-critical" strokeWidth={12} strokeLinecap="round" />
      {Array.from({ length: 60 }, (_, minute) => {
        const hour = minute % 5 === 0;
        return <path key={minute} d={`M${at(minute, 166)}L${at(minute, hour ? 150 : 159)}`} className={hour ? "stroke-bone" : "stroke-edge"} strokeWidth={hour ? 3.5 : 1.5} strokeLinecap="round" />;
      })}
      <g {...hand(turn / 12, start / 12)}><path d={`M${C} ${C}V112`} className="stroke-bone" strokeWidth={12} strokeLinecap="round" /></g>
      <g {...hand(turn, start)}><path d={`M${C} ${C + 26}V46`} className="stroke-critical" strokeWidth={5} strokeLinecap="round" /></g>
      <circle cx={C} cy={C} r={9} className="fill-critical" />
      <circle cx={C} cy={C} r={3.5} className="fill-tile" />
    </svg>
  );
}

/** Puts the highest open score into words, on the clock's fifteen-minute scale. */
export function clockReading(top: number): string {
  if (top >= 100) return "Midnight";
  const minutes = Math.max(1, Math.round((100 - top) * 0.15));
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"} to midnight`;
}
