import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { RiskLevel } from "../types";

interface RiskBadgeProps {
  level: RiskLevel;
  compact?: boolean;
}

const STYLES: Record<
  RiskLevel,
  { bg: string; text: string; border: string; label: string; Icon: typeof AlertOctagon }
> = {
  CRITICAL: {
    bg: "bg-rose-950/90",
    text: "text-rose-200",
    border: "border-rose-500/60",
    label: "CRITICAL",
    Icon: AlertOctagon,
  },
  HIGH: {
    bg: "bg-amber-950/90",
    text: "text-amber-200",
    border: "border-amber-500/60",
    label: "HIGH RISK",
    Icon: AlertTriangle,
  },
  MEDIUM: {
    bg: "bg-sky-950/90",
    text: "text-sky-200",
    border: "border-sky-500/60",
    label: "MONITOR",
    Icon: Info,
  },
  SAFE: {
    bg: "bg-emerald-950/90",
    text: "text-emerald-200",
    border: "border-emerald-500/60",
    label: "SAFE",
    Icon: CheckCircle2,
  },
};

export function RiskBadge({ level, compact = false }: RiskBadgeProps) {
  const cfg = STYLES[level];
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-wide ${
        cfg.bg
      } ${cfg.text} ${cfg.border} ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      }`}
    >
      <Icon className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
