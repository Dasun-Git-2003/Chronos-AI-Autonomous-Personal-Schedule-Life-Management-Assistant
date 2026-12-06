import * as React from "react";
import { cn } from "@/lib/utils";

type BadgeVariant =
  | "default"
  | "secondary"
  | "outline"
  | "critical"
  | "high"
  | "medium"
  | "low"
  | "success";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: "bg-violet-500/20 text-violet-300 border-violet-500/35",
  secondary: "bg-muted text-muted-foreground border-border",
  outline: "bg-transparent text-foreground border-border",
  critical: "bg-rose-500/20 text-rose-300 border-rose-500/35",
  high: "bg-amber-500/20 text-amber-300 border-amber-500/35",
  medium: "bg-sky-500/20 text-sky-300 border-sky-500/35",
  low: "bg-slate-500/20 text-slate-300 border-slate-500/35",
  success: "bg-emerald-500/20 text-emerald-300 border-emerald-500/35",
};

export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-medium",
        VARIANT_CLASSES[variant],
        className
      )}
      {...props}
    />
  );
}
