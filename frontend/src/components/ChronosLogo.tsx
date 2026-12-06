import React from "react";
import { cn } from "@/lib/utils";

interface ChronosLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  lightText?: boolean;
  className?: string;
}

export function ChronosLogo({
  size = "md",
  showText = true,
  lightText = false,
  className,
}: ChronosLogoProps) {
  const iconDims =
    size === "sm" ? "h-8 w-8" : size === "lg" ? "h-11 w-11" : "h-9 w-9";

  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconDims, "shrink-0 drop-shadow-sm")}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="chronosLogoBg" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="55%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#A855F7" />
          </linearGradient>
          <linearGradient id="chronosRing" x1="12" y1="12" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E0E7FF" />
          </linearGradient>
        </defs>
        {/* Rounded Squircle Badge */}
        <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#chronosLogoBg)" />
        {/* Outer Temporal Orbit Arc */}
        <path
          d="M34.5 17.5A12.5 12.5 0 1 0 36.5 24"
          stroke="url(#chronosRing)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* AI Spark / Orbital Node */}
        <circle cx="35.5" cy="14.5" r="2.6" fill="#38BDF8" />
        {/* Precision Chronos Hands */}
        <path
          d="M24 15.5V24L29.5 27.5"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="24" r="2.2" fill="#FFFFFF" />
      </svg>

      {showText && (
        <span
          className={cn(
            "font-bold tracking-tight",
            size === "lg" ? "text-xl" : "text-lg",
            lightText ? "text-white" : "text-slate-900"
          )}
        >
          Chronos<span className={lightText ? "text-sky-300" : "text-violet-600"}>AI</span>
        </span>
      )}
    </div>
  );
}
