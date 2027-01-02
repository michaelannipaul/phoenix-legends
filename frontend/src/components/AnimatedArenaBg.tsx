"use client";

import React from "react";

interface AnimatedArenaBgProps {
  children?: React.ReactNode;
  className?: string;
  showOverlayPattern?: boolean;
}

export const AnimatedArenaBg: React.FC<AnimatedArenaBgProps> = ({
  children,
  className = "",
  showOverlayPattern = true,
}) => {
  return (
    <div
      className={`relative min-h-full w-full overflow-hidden bg-[#07070b] text-white ${className}`}
    >
      {/* =========================================================================
          STADIUM FLOODLIGHTS MESH GRADIENT
          Slow-sweeping deep purples, glowing neon oranges, and dark obsidian
         ========================================================================= */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        {/* Base Obsidian Foundation */}
        <div className="absolute inset-0 bg-[#07070b]" />

        {/* Lightweight static gradient for mobile phones (prevents GPU compositor black-screen crashes) */}
        <div
          className="absolute inset-0 md:hidden"
          style={{
            background:
              "radial-gradient(circle at 15% 10%, rgba(255, 85, 0, 0.22) 0%, transparent 50%), radial-gradient(circle at 85% 35%, rgba(147, 51, 234, 0.18) 0%, transparent 55%), radial-gradient(circle at 50% 90%, rgba(255, 120, 0, 0.14) 0%, transparent 50%)",
          }}
        />

        {/* Desktop Floodlights (hidden on mobile to prevent GPU lag/black flash) */}
        <div
          className="hidden md:block absolute -top-[20%] -left-[10%] h-[750px] w-[750px] rounded-full blur-[140px] opacity-40 mix-blend-screen animate-arena-floodlight-1"
          style={{
            background:
              "radial-gradient(circle, rgba(255, 85, 0, 0.55) 0%, rgba(255, 34, 0, 0.25) 45%, transparent 70%)",
          }}
        />

        <div
          className="hidden md:block absolute top-[25%] -right-[15%] h-[800px] w-[800px] rounded-full blur-[160px] opacity-35 mix-blend-screen animate-arena-floodlight-2"
          style={{
            background:
              "radial-gradient(circle, rgba(147, 51, 234, 0.5) 0%, rgba(79, 70, 229, 0.25) 45%, transparent 70%)",
          }}
        />

        <div
          className="hidden md:block absolute -bottom-[20%] left-[20%] h-[700px] w-[700px] rounded-full blur-[150px] opacity-30 mix-blend-screen animate-arena-floodlight-3"
          style={{
            background:
              "radial-gradient(circle, rgba(255, 120, 0, 0.45) 0%, rgba(180, 20, 50, 0.2) 50%, transparent 70%)",
          }}
        />

        <div
          className="hidden md:block absolute top-[5%] right-[25%] h-[500px] w-[500px] rounded-full blur-[140px] opacity-20 mix-blend-screen animate-arena-floodlight-4"
          style={{
            background:
              "radial-gradient(circle, rgba(0, 229, 255, 0.35) 0%, rgba(59, 130, 246, 0.15) 50%, transparent 70%)",
          }}
        />
      </div>

      {/* =========================================================================
          SUBTLE SLOW-PANNING TACTICAL PITCH BLUEPRINT & HEX NET PATTERN OVERLAY (Desktop)
         ========================================================================= */}
      {showOverlayPattern && (
        <div className="hidden md:block pointer-events-none absolute inset-0 z-0 opacity-25 mix-blend-screen overflow-hidden">
          {/* Tactical Pitch Blueprint SVG (Slow Pan) */}
          <div className="absolute -inset-[50px] w-[calc(100%+100px)] h-[calc(100%+100px)] animate-arena-pitch-pan">
            <svg
              className="w-full h-full"
              xmlns="http://www.w3.org/2000/svg"
              width="100%"
              height="100%"
            >
              <defs>
                {/* Hexagonal Goal Net Texture Pattern */}
                <pattern
                  id="hex-net-pattern"
                  width="40"
                  height="69.282"
                  patternUnits="userSpaceOnUse"
                  patternTransform="scale(1)"
                >
                  <path
                    d="M 40 0 L 20 11.547 L 0 0 L 0 23.094 L 20 34.641 L 40 23.094 Z M 0 34.641 L 20 46.188 L 0 57.735 L 0 80.829 L 20 92.376 L 40 80.829 L 40 57.735 L 20 46.188 Z"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="0.75"
                    strokeOpacity="0.07"
                  />
                  <circle
                    cx="20"
                    cy="34.641"
                    r="1.5"
                    fill="#ff5500"
                    fillOpacity="0.2"
                  />
                </pattern>

                {/* Tactical Pitch Geometry Pattern */}
                <pattern
                  id="tactical-pitch-pattern"
                  width="400"
                  height="260"
                  patternUnits="userSpaceOnUse"
                >
                  {/* Pitch Boundary Lines */}
                  <rect
                    x="20"
                    y="20"
                    width="360"
                    height="220"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="1.2"
                    strokeOpacity="0.18"
                    strokeDasharray="6 4"
                  />
                  {/* Halfway Line */}
                  <line
                    x1="200"
                    y1="20"
                    x2="200"
                    y2="240"
                    stroke="#ff7700"
                    strokeWidth="1.2"
                    strokeOpacity="0.18"
                  />
                  {/* Center Circle */}
                  <circle
                    cx="200"
                    cy="130"
                    r="48"
                    fill="none"
                    stroke="#ff5500"
                    strokeWidth="1.2"
                    strokeOpacity="0.22"
                  />
                  {/* Center Spot */}
                  <circle
                    cx="200"
                    cy="130"
                    r="3.5"
                    fill="#ff7700"
                    fillOpacity="0.4"
                  />

                  {/* Left Penalty Box */}
                  <rect
                    x="20"
                    y="65"
                    width="65"
                    height="130"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="1"
                    strokeOpacity="0.15"
                  />
                  <rect
                    x="20"
                    y="92"
                    width="26"
                    height="76"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="0.8"
                    strokeOpacity="0.12"
                  />
                  <circle
                    cx="60"
                    cy="130"
                    r="2"
                    fill="#ff7700"
                    fillOpacity="0.3"
                  />
                  {/* Left Penalty Arc */}
                  <path
                    d="M 85 110 A 30 30 0 0 1 85 150"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="0.8"
                    strokeOpacity="0.12"
                  />

                  {/* Right Penalty Box */}
                  <rect
                    x="315"
                    y="65"
                    width="65"
                    height="130"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="1"
                    strokeOpacity="0.15"
                  />
                  <rect
                    x="354"
                    y="92"
                    width="26"
                    height="76"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="0.8"
                    strokeOpacity="0.12"
                  />
                  <circle
                    cx="340"
                    cy="130"
                    r="2"
                    fill="#ff7700"
                    fillOpacity="0.3"
                  />
                  {/* Right Penalty Arc */}
                  <path
                    d="M 315 110 A 30 30 0 0 0 315 150"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="0.8"
                    strokeOpacity="0.12"
                  />

                  {/* Corner Arcs */}
                  <path
                    d="M 20 32 A 12 12 0 0 0 32 20"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="0.8"
                    strokeOpacity="0.15"
                  />
                  <path
                    d="M 368 20 A 12 12 0 0 0 380 32"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="0.8"
                    strokeOpacity="0.15"
                  />
                  <path
                    d="M 20 228 A 12 12 0 0 1 32 240"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="0.8"
                    strokeOpacity="0.15"
                  />
                  <path
                    d="M 368 240 A 12 12 0 0 1 380 228"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="0.8"
                    strokeOpacity="0.15"
                  />
                </pattern>
              </defs>

              {/* Hexagonal Net Layer */}
              <rect width="100%" height="100%" fill="url(#hex-net-pattern)" />
              {/* Tactical Pitch Lines Layer */}
              <rect width="100%" height="100%" fill="url(#tactical-pitch-pattern)" />
            </svg>
          </div>
        </div>
      )}

      {/* Cinematic Vignette */}
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            "radial-gradient(circle at center, transparent 30%, rgba(7, 7, 11, 0.75) 80%, rgba(7, 7, 11, 0.95) 100%)",
        }}
      />

      {/* Content Layer */}
      <div className="relative z-10 w-full">{children}</div>
    </div>
  );
};

export default AnimatedArenaBg;
