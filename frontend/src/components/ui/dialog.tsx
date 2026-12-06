import React, { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  steps?: string[];
  activeStep?: number;
  onStepChange?: (index: number) => void;
  illustration?: React.ReactNode;
}

function DefaultModalIllustration() {
  return (
    <div className="relative flex items-center justify-center py-4 select-none" aria-hidden="true">
      {/* Ambient radial glow */}
      <div className="absolute h-40 w-40 rounded-full bg-violet-500/35 blur-3xl" />
      <div className="absolute h-28 w-28 translate-x-6 translate-y-4 rounded-full bg-indigo-500/30 blur-2xl" />

      {/* 3D tilted violet calendar illustration */}
      <svg
        viewBox="0 0 180 180"
        className="relative h-36 w-36 drop-shadow-[0_18px_35px_rgba(124,58,237,0.45)]"
        fill="none"
      >
        <defs>
          <linearGradient id="chronosCalBody" x1="25" y1="35" x2="150" y2="155" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3b2670" />
            <stop offset="55%" stopColor="#1b1538" />
            <stop offset="100%" stopColor="#0f0c24" />
          </linearGradient>
          <linearGradient id="chronosCalTop" x1="30" y1="32" x2="145" y2="75" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#c4b5fd" />
            <stop offset="50%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
          <linearGradient id="chronosCalRing" x1="0" y1="0" x2="0" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#e9d5ff" />
            <stop offset="100%" stopColor="#7c3aed" />
          </linearGradient>
        </defs>

        <g transform="rotate(-11 90 92)">
          {/* Back shadow plate */}
          <rect x="28" y="42" width="124" height="108" rx="22" fill="#090717" opacity="0.65" />
          {/* Main calendar card */}
          <rect
            x="24"
            y="36"
            width="124"
            height="108"
            rx="22"
            fill="url(#chronosCalBody)"
            stroke="rgba(196,181,253,0.45)"
            strokeWidth="2"
          />
          {/* Top bright violet header */}
          <path
            d="M24 58C24 45.85 33.85 36 46 36H126C138.15 36 148 45.85 148 58V68H24V58Z"
            fill="url(#chronosCalTop)"
          />
          {/* Binder rings */}
          <rect x="52" y="21" width="14" height="28" rx="7" fill="url(#chronosCalRing)" stroke="#f3e8ff" strokeWidth="1.2" />
          <rect x="106" y="21" width="14" height="28" rx="7" fill="url(#chronosCalRing)" stroke="#f3e8ff" strokeWidth="1.2" />
          {/* Date grid tiles */}
          <rect x="42" y="84" width="20" height="18" rx="4.5" fill="rgba(196,181,253,0.58)" />
          <rect x="76" y="84" width="20" height="18" rx="4.5" fill="rgba(167,139,250,0.42)" />
          <rect x="110" y="84" width="20" height="18" rx="4.5" fill="rgba(167,139,250,0.42)" />
          <rect x="42" y="112" width="20" height="18" rx="4.5" fill="rgba(167,139,250,0.36)" />
          <rect x="76" y="112" width="20" height="18" rx="4.5" fill="rgba(167,139,250,0.46)" />
          <rect x="110" y="112" width="20" height="18" rx="4.5" fill="rgba(196,181,253,0.65)" />
        </g>
      </svg>
    </div>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  steps,
  activeStep = 0,
  onStepChange,
  illustration,
}: DialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-[24px] border border-white/15 bg-[#090b1a] text-foreground shadow-[0_32px_90px_-12px_rgba(0,0,0,0.85),0_0_60px_-20px_rgba(124,58,237,0.45)]">
        {/* Cosmic flowing wave background */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[24px]" aria-hidden="true">
          <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-violet-600/25 blur-3xl" />
          <div className="absolute right-0 bottom-0 h-80 w-80 rounded-full bg-indigo-600/20 blur-3xl" />
          <svg
            viewBox="0 0 900 540"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full opacity-55"
          >
            <defs>
              <linearGradient id="chronosWave1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.32" />
                <stop offset="60%" stopColor="#8b5cf6" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0.05" />
              </linearGradient>
              <linearGradient id="chronosWaveStroke" x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor="#818cf8" stopOpacity="0.25" />
                <stop offset="50%" stopColor="#c084fc" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0.1" />
              </linearGradient>
            </defs>
            <path
              d="M0 360 C 190 290, 320 455, 540 370 C 710 305, 810 210, 900 245 L 900 540 L 0 540 Z"
              fill="url(#chronosWave1)"
            />
            <path
              d="M0 400 C 210 330, 370 485, 620 390 C 770 335, 845 280, 900 295"
              fill="none"
              stroke="url(#chronosWaveStroke)"
              strokeWidth="1.75"
            />
            <path
              d="M0 155 C 240 240, 420 55, 690 120 C 805 148, 860 190, 900 215"
              fill="none"
              stroke="url(#chronosWaveStroke)"
              strokeWidth="1.25"
              opacity="0.45"
            />
          </svg>
        </div>

        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 z-20 rounded-full border border-white/10 bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* 2-Column Glassmorphic Shell */}
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-5 p-5 sm:p-7 items-stretch">
          {/* Left Hero Column */}
          <div className="md:col-span-5 flex flex-col justify-between gap-5 pr-2">
            <div>
              {/* Brand orb */}
              <div className="inline-flex items-center gap-2.5">
                <span className="relative flex h-7 w-7 items-center justify-center rounded-full">
                  <span className="absolute inset-0 rounded-full bg-gradient-to-tr from-indigo-500 via-violet-500 to-fuchsia-400 blur-[4px] opacity-85" />
                  <span className="relative h-6 w-6 rounded-full border-[2.5px] border-violet-300 bg-[#0c0d21] shadow-[inset_0_0_8px_rgba(167,139,250,0.85)]" />
                </span>
                <span className="text-sm font-semibold tracking-tight text-white/95">Chronos AI</span>
              </div>

              <h2 id="dialog-title" className="mt-6 text-2xl font-bold tracking-tight text-white leading-snug">
                {title}
              </h2>
              {description && (
                <p className="mt-2 text-sm leading-relaxed text-slate-300/85">{description}</p>
              )}
            </div>

            <div className="hidden md:block">
              {illustration ?? <DefaultModalIllustration />}
            </div>
          </div>

          {/* Right Form Glass Panel */}
          <div className="md:col-span-7 relative rounded-2xl border border-white/12 bg-[#111329]/85 backdrop-blur-xl p-5 sm:p-6 shadow-[0_18px_45px_rgba(0,0,0,0.5)]">
            {/* Subtle bottom violet highlight edge */}
            <div
              className="pointer-events-none absolute inset-x-10 bottom-0 h-px bg-gradient-to-r from-transparent via-violet-400/60 to-transparent"
              aria-hidden="true"
            />

            {steps && steps.length > 0 && (
              <div className="mb-5 flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                {steps.map((label, idx) => {
                  const isActive = idx === activeStep;
                  const isCompleted = idx < activeStep;
                  const canClick = Boolean(onStepChange);
                  return (
                    <React.Fragment key={label}>
                      <button
                        type="button"
                        disabled={!canClick}
                        onClick={() => onStepChange?.(idx)}
                        className={cn(
                          "flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium transition",
                          canClick ? "cursor-pointer" : "cursor-default",
                          isActive
                            ? "text-white bg-white/8 border border-violet-400/40 shadow-[0_0_16px_rgba(139,92,246,0.35)]"
                            : isCompleted
                              ? "text-violet-200 hover:text-white"
                              : "text-slate-400 hover:text-slate-200"
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold transition",
                            isActive
                              ? "bg-gradient-to-br from-violet-500 to-indigo-500 text-white shadow-[0_0_10px_rgba(139,92,246,0.75)]"
                              : isCompleted
                                ? "bg-violet-500/35 text-violet-100 border border-violet-400/50"
                                : "bg-white/10 text-slate-300 border border-white/10"
                          )}
                        >
                          {idx + 1}
                        </span>
                        <span className="truncate">{label}</span>
                      </button>
                      {idx < steps.length - 1 && (
                        <div className="flex-1 h-px bg-gradient-to-r from-violet-400/35 via-white/15 to-white/10" />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}

            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

