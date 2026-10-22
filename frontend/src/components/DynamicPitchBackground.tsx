"use client";

import React from "react";

export const DynamicPitchBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[-1] pointer-events-none overflow-hidden select-none"
      style={{ zIndex: -1 }}
    >
      {/* =========================================================================
          1. FOUNDATION BASE
         ========================================================================= */}
      <div className="absolute inset-0 bg-[#07070b]" />

      {/* =========================================================================
          2. SLOW-MOVING STADIUM FLOODLIGHTS MESH GRADIENT
          Blending deep purples, glowing neon oranges, and dark obsidian
         ========================================================================= */}
      <div className="absolute inset-0 overflow-hidden mix-blend-screen opacity-70">
        {/* Floodlight Beam 1: Fiery Neon Orange / Amber sweeping top-left to center */}
        <div
          className="absolute -top-[15%] -left-[10%] h-[850px] w-[850px] rounded-full blur-[140px] opacity-55 animate-arena-floodlight-1"
          style={{
            background:
              "radial-gradient(circle, rgba(255, 85, 0, 0.5) 0%, rgba(255, 34, 0, 0.22) 45%, transparent 70%)",
          }}
        />

        {/* Floodlight Beam 2: Deep Electric Purple / Indigo sweeping right to center */}
        <div
          className="absolute top-[20%] -right-[15%] h-[900px] w-[900px] rounded-full blur-[160px] opacity-45 animate-arena-floodlight-2"
          style={{
            background:
              "radial-gradient(circle, rgba(147, 51, 234, 0.45) 0%, rgba(79, 70, 229, 0.22) 45%, transparent 70%)",
          }}
        />

        {/* Floodlight Beam 3: Pitch Kickoff Spotlight (Warm Fiery Glow) */}
        <div
          className="absolute -bottom-[20%] left-[25%] h-[800px] w-[800px] rounded-full blur-[150px] opacity-40 animate-arena-floodlight-3"
          style={{
            background:
              "radial-gradient(circle, rgba(255, 120, 0, 0.4) 0%, rgba(190, 18, 60, 0.18) 50%, transparent 70%)",
          }}
        />

        {/* Floodlight Beam 4: Stadium Floodlight Rim Light (Electric Cyan) */}
        <div
          className="absolute top-[5%] right-[20%] h-[550px] w-[550px] rounded-full blur-[130px] opacity-25 animate-arena-floodlight-4"
          style={{
            background:
              "radial-gradient(circle, rgba(0, 229, 255, 0.35) 0%, rgba(59, 130, 246, 0.15) 50%, transparent 70%)",
          }}
        />
      </div>

      {/* =========================================================================
          3. SUBTLE TRANSLUCENT SVG OVERLAY (HEX NET + TACTICAL PITCH GRID)
         ========================================================================= */}
      <div className="absolute inset-0 opacity-25 mix-blend-screen overflow-hidden">
        <div className="absolute -inset-[60px] w-[calc(100%+120px)] h-[calc(100%+120px)] animate-arena-pitch-pan">
          <svg
            className="w-full h-full"
            xmlns="http://www.w3.org/2000/svg"
            width="100%"
            height="100%"
          >
            <defs>
              {/* Hexagonal Goal Net Pattern */}
              <pattern
                id="global-hex-net-pattern"
                width="40"
                height="69.282"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 40 0 L 20 11.547 L 0 0 L 0 23.094 L 20 34.641 L 40 23.094 Z M 0 34.641 L 20 46.188 L 0 57.735 L 0 80.829 L 20 92.376 L 40 80.829 L 40 57.735 L 20 46.188 Z"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="0.75"
                  strokeOpacity="0.08"
                />
                <circle
                  cx="20"
                  cy="34.641"
                  r="1.5"
                  fill="#ff5500"
                  fillOpacity="0.25"
                />
              </pattern>

              {/* Tactical Pitch Blueprint Geometry */}
              <pattern
                id="global-tactical-pitch-pattern"
                width="480"
                height="320"
                patternUnits="userSpaceOnUse"
              >
                {/* Outer Field Boundary */}
                <rect
                  x="20"
                  y="20"
                  width="440"
                  height="280"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="1.2"
                  strokeOpacity="0.16"
                  strokeDasharray="6 4"
                />
                {/* Halfway Line */}
                <line
                  x1="240"
                  y1="20"
                  x2="240"
                  y2="300"
                  stroke="#ff7700"
                  strokeWidth="1.2"
                  strokeOpacity="0.16"
                />
                {/* Center Circle */}
                <circle
                  cx="240"
                  cy="160"
                  r="58"
                  fill="none"
                  stroke="#ff5500"
                  strokeWidth="1.2"
                  strokeOpacity="0.2"
                />
                {/* Kickoff Spot */}
                <circle
                  cx="240"
                  cy="160"
                  r="3.5"
                  fill="#ff7700"
                  fillOpacity="0.45"
                />

                {/* Left Penalty Box */}
                <rect
                  x="20"
                  y="80"
                  width="80"
                  height="160"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="1"
                  strokeOpacity="0.14"
                />
                <rect
                  x="20"
                  y="115"
                  width="32"
                  height="90"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="0.8"
                  strokeOpacity="0.12"
                />
                <circle
                  cx="70"
                  cy="160"
                  r="2"
                  fill="#ff7700"
                  fillOpacity="0.3"
                />
                <path
                  d="M 100 135 A 36 36 0 0 1 100 185"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="0.8"
                  strokeOpacity="0.12"
                />

                {/* Right Penalty Box */}
                <rect
                  x="380"
                  y="80"
                  width="80"
                  height="160"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="1"
                  strokeOpacity="0.14"
                />
                <rect
                  x="428"
                  y="115"
                  width="32"
                  height="90"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="0.8"
                  strokeOpacity="0.12"
                />
                <circle
                  cx="410"
                  cy="160"
                  r="2"
                  fill="#ff7700"
                  fillOpacity="0.3"
                />
                <path
                  d="M 380 135 A 36 36 0 0 0 380 185"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="0.8"
                  strokeOpacity="0.12"
                />

                {/* Corner Arcs */}
                <path
                  d="M 20 35 A 15 15 0 0 0 35 20"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="0.8"
                  strokeOpacity="0.15"
                />
                <path
                  d="M 445 20 A 15 15 0 0 0 460 35"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="0.8"
                  strokeOpacity="0.15"
                />
                <path
                  d="M 20 285 A 15 15 0 0 1 35 300"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="0.8"
                  strokeOpacity="0.15"
                />
                <path
                  d="M 445 300 A 15 15 0 0 1 460 285"
                  fill="none"
                  stroke="#ff7700"
                  strokeWidth="0.8"
                  strokeOpacity="0.15"
                />
              </pattern>
            </defs>

            {/* Hex Net Layer */}
            <rect width="100%" height="100%" fill="url(#global-hex-net-pattern)" />
            {/* Tactical Pitch Geometry Layer */}
            <rect width="100%" height="100%" fill="url(#global-tactical-pitch-pattern)" />
          </svg>
        </div>
      </div>

      {/* =========================================================================
          4. CINEMATIC VIGNETTE
         ========================================================================= */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 35%, rgba(7, 7, 11, 0.65) 75%, rgba(7, 7, 11, 0.92) 100%)",
        }}
      />
    </div>
  );
};

export default DynamicPitchBackground;
