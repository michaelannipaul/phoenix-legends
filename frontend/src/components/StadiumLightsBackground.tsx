"use client";

import React from "react";

export const StadiumLightsBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[-10] pointer-events-none overflow-hidden select-none"
      style={{ zIndex: -10 }}
    >
      {/* 1. Dark Obsidian Foundation */}
      <div className="absolute inset-0 bg-[#07070b]" />

      {/* 2. Slow-Moving Sweeping Stadium Floodlights Mesh Gradient */}
      <div className="absolute inset-0 overflow-hidden mix-blend-screen opacity-70">
        {/* Floodlight Beam 1: Sweeping Neon Orange Floodlight */}
        <div
          className="absolute -top-[15%] -left-[10%] h-[900px] w-[900px] rounded-full blur-[140px] opacity-60 animate-arena-floodlight-1"
          style={{
            background:
              "radial-gradient(circle, rgba(255, 85, 0, 0.55) 0%, rgba(255, 34, 0, 0.25) 45%, transparent 70%)",
          }}
        />

        {/* Floodlight Beam 2: Sweeping Deep Electric Purple / Indigo Floodlight */}
        <div
          className="absolute top-[20%] -right-[15%] h-[950px] w-[950px] rounded-full blur-[160px] opacity-50 animate-arena-floodlight-2"
          style={{
            background:
              "radial-gradient(circle, rgba(147, 51, 234, 0.5) 0%, rgba(79, 70, 229, 0.25) 45%, transparent 70%)",
          }}
        />

        {/* Floodlight Beam 3: Pitch Kickoff Spotlight (Warm Fiery Center Glow) */}
        <div
          className="absolute -bottom-[20%] left-[25%] h-[850px] w-[850px] rounded-full blur-[150px] opacity-45 animate-arena-floodlight-3"
          style={{
            background:
              "radial-gradient(circle, rgba(255, 120, 0, 0.42) 0%, rgba(190, 18, 60, 0.2) 50%, transparent 70%)",
          }}
        />

        {/* Floodlight Beam 4: Stadium Rim Light (Electric Cyan) */}
        <div
          className="absolute top-[5%] right-[20%] h-[600px] w-[600px] rounded-full blur-[130px] opacity-30 animate-arena-floodlight-4"
          style={{
            background:
              "radial-gradient(circle, rgba(0, 229, 255, 0.4) 0%, rgba(59, 130, 246, 0.18) 50%, transparent 70%)",
          }}
        />
      </div>

      {/* 3. Subtle Hexagonal Goal Net and Pitch Pattern Overlay */}
      <div className="absolute inset-0 opacity-20 mix-blend-screen overflow-hidden">
        <div className="absolute -inset-[60px] w-[calc(100%+120px)] h-[calc(100%+120px)] animate-arena-pitch-pan">
          <svg
            className="w-full h-full"
            xmlns="http://www.w3.org/2000/svg"
            width="100%"
            height="100%"
          >
            <defs>
              <pattern
                id="stadium-hex-net-pattern"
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
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#stadium-hex-net-pattern)" />
          </svg>
        </div>
      </div>

      {/* 4. Stadium Vignette */}
      <div className="absolute inset-0 bg-radial-at-c from-transparent via-[#07070b]/30 to-[#07070b]/90" />
    </div>
  );
};

export default StadiumLightsBackground;
