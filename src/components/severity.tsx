import { SEVERITY_LABEL } from "@/lib/format";
import type { Severity } from "@/lib/domain/types";

export const SEVERITY_FILL: Record<Severity, string> = {
  critical: "var(--color-critical)",
  high: "var(--color-high)",
  medium: "var(--color-medium)",
  low: "var(--color-low)",
};

/** Each severity has its own shape, so it reads without colour. Centred on 0,0 and about 2r wide. */
export function SeverityShape({ severity, r, ...rest }: { severity: Severity; r: number } & React.SVGProps<SVGPathElement>) {
  const path = {
    critical: `M0 ${-r * 1.2}L${r * 1.2} 0L0 ${r * 1.2}L${-r * 1.2} 0Z`,
    high: `M0 ${-r}L${r * 1.1} ${r * 0.9}H${-r * 1.1}Z`,
    medium: `M${-r * 0.85} ${-r * 0.85}H${r * 0.85}V${r * 0.85}H${-r * 0.85}Z`,
    low: `M${-r * 0.9} 0A${r * 0.9} ${r * 0.9} 0 1 0 ${r * 0.9} 0A${r * 0.9} ${r * 0.9} 0 1 0 ${-r * 0.9} 0Z`,
  }[severity];
  return <path d={path} fill={SEVERITY_FILL[severity]} {...rest} />;
}

export function SeverityGlyph({ severity, size = 14, hollow = false }: { severity: Severity; size?: number; hollow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden className="shrink-0">
      <SeverityShape severity={severity} r={hollow ? 8 : 9.5} {...(hollow && { fill: "none", stroke: SEVERITY_FILL[severity], strokeWidth: 3 })} />
    </svg>
  );
}

export function SeverityTag({ severity }: { severity: Severity }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold whitespace-nowrap">
      <SeverityGlyph severity={severity} />
      {SEVERITY_LABEL[severity]}
    </span>
  );
}
