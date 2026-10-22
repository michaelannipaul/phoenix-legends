"use client";

import React from "react";

export interface LoadingSpinnerProps {
  size?: "sm" | "md" | "lg" | "xl";
  label?: string;
  variant?: "football" | "stadium";
  className?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = "md",
  label,
  variant = "football",
  className = "",
}) => {
  // Dimension mappings
  const dimensionMap = {
    sm: "w-4 h-4",
    md: "w-8 h-8",
    lg: "w-12 h-12",
    xl: "w-16 h-16",
  };

  const currentDimension = dimensionMap[size] || dimensionMap.md;

  return (
    <div
      className={`inline-flex flex-col items-center justify-center gap-2.5 ${className}`}
      role="status"
      aria-label={label || "Loading"}
    >
      {variant === "football" ? (
        <div className={`relative ${currentDimension} shrink-0`}>
          {/* Neon outer energy aura */}
          <div className="absolute inset-0 rounded-full bg-[#ff5500]/25 blur-md animate-pulse" />

          {/* Glowing spinning football SVG */}
          <svg
            className={`w-full h-full animate-spin text-[#ff5500] drop-shadow-[0_0_8px_rgba(255,85,0,0.8)]`}
            viewBox="0 0 100 100"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={{ animationDuration: "1.2s" }}
          >
            {/* Outer Ball Sphere */}
            <circle
              cx="50"
              cy="50"
              r="46"
              stroke="currentColor"
              strokeWidth="4"
              className="text-[#ff5500]"
            />

            {/* Inner Ball Seams & Classic Football Panels */}
            {/* Center Pentagon */}
            <polygon
              points="50,32 63,42 58,58 42,58 37,42"
              fill="currentColor"
              className="text-[#ff5500]"
            />

            {/* Radiating panel seam lines */}
            <line
              x1="50"
              y1="32"
              x2="50"
              y2="10"
              stroke="currentColor"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <line
              x1="63"
              y1="42"
              x2="85"
              y2="33"
              stroke="currentColor"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <line
              x1="58"
              y1="58"
              x2="73"
              y2="83"
              stroke="currentColor"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <line
              x1="42"
              y1="58"
              x2="27"
              y2="83"
              stroke="currentColor"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <line
              x1="37"
              y1="42"
              x2="15"
              y2="33"
              stroke="currentColor"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Outer Pentagon Patches */}
            <polygon
              points="45,8 55,8 58,18 42,18"
              fill="currentColor"
              className="text-[#ff7700]"
            />
            <polygon
              points="84,28 92,35 88,44 80,36"
              fill="currentColor"
              className="text-[#ff7700]"
            />
            <polygon
              points="74,80 82,85 75,93 67,87"
              fill="currentColor"
              className="text-[#ff7700]"
            />
            <polygon
              points="26,80 18,85 25,93 33,87"
              fill="currentColor"
              className="text-[#ff7700]"
            />
            <polygon
              points="16,28 8,35 12,44 20,36"
              fill="currentColor"
              className="text-[#ff7700]"
            />

            {/* Inner dynamic highlight glow */}
            <circle
              cx="38"
              cy="36"
              r="8"
              fill="white"
              fillOpacity="0.35"
              className="animate-pulse"
            />
          </svg>
        </div>
      ) : (
        /* Pulsing Stadium Center Circle */
        <div className={`relative ${currentDimension} shrink-0`}>
          <div className="absolute inset-0 rounded-full bg-[#ff5500]/20 blur-lg animate-ping" />
          <svg
            className="w-full h-full drop-shadow-[0_0_10px_rgba(255,85,0,0.7)]"
            viewBox="0 0 100 100"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Outer Stadium Pitch Center Ring */}
            <circle
              cx="50"
              cy="50"
              r="44"
              stroke="#ff5500"
              strokeWidth="3.5"
              strokeDasharray="12 6"
              className="animate-spin text-[#ff5500]"
              style={{ animationDuration: "6s" }}
            />
            {/* Halfway pitch slice line */}
            <line
              x1="50"
              y1="4"
              x2="50"
              y2="96"
              stroke="#ff7700"
              strokeWidth="2.5"
              strokeOpacity="0.6"
            />
            {/* Inner Pulsing Circle */}
            <circle
              cx="50"
              cy="50"
              r="24"
              stroke="#ff3300"
              strokeWidth="3"
              className="animate-pulse"
            />
            {/* Center Kickoff Spot */}
            <circle
              cx="50"
              cy="50"
              r="7"
              fill="#ffffff"
              className="animate-ping"
              style={{ animationDuration: "1.5s" }}
            />
            <circle cx="50" cy="50" r="5" fill="#ff5500" />
          </svg>
        </div>
      )}

      {/* Optional Animated Text Label */}
      {label && (
        <span className="text-xs font-bold font-display uppercase tracking-wider text-neutral-300 animate-pulse text-center">
          {label}
        </span>
      )}
    </div>
  );
};

export default LoadingSpinner;
