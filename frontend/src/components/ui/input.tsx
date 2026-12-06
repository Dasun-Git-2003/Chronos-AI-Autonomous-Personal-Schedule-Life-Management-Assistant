import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "flex h-9 w-full rounded-xl border border-white/15 bg-[#161830]/90 px-3 py-1.5 text-sm text-foreground shadow-xs transition-all placeholder:text-slate-400/75 hover:border-violet-400/35 focus-visible:outline-none focus-visible:border-violet-400/70 focus-visible:ring-2 focus-visible:ring-violet-500/40 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
);
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-[84px] w-full rounded-xl border border-white/15 bg-[#161830]/90 px-3 py-2 text-sm text-foreground shadow-xs transition-all placeholder:text-slate-400/75 hover:border-violet-400/35 focus-visible:outline-none focus-visible:border-violet-400/70 focus-visible:ring-2 focus-visible:ring-violet-500/40 disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        "flex h-9 w-full rounded-xl border border-white/15 bg-[#161830]/90 px-3 py-1 text-sm text-foreground shadow-xs transition-all hover:border-violet-400/35 focus-visible:outline-none focus-visible:border-violet-400/70 focus-visible:ring-2 focus-visible:ring-violet-500/40",
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = "Select";

