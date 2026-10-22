"use client";

import React from "react";
import Image from "next/image";

export const HeroBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 z-[-1] pointer-events-none overflow-hidden select-none"
      style={{ zIndex: -1 }}
    >
      {/* 1. Underlying stadium atmosphere image with soft dark gradient blend */}
      <div className="absolute inset-0 overflow-hidden opacity-25 mix-blend-luminosity">
        <Image
          src="/images/hero-banner.jpg"
          alt="Phoenix Legends Arena Background"
          fill
          className="object-cover object-center scale-105"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#07070b]/60 to-[#07070b]" />
      </div>

      {/* 2. Concentrated Glowing Orange Radial Gradient Centered Behind Main Text */}
      <div
        className="absolute top-[18%] left-1/2 -translate-x-1/2 -translate-y-1/2 h-[550px] w-[950px] max-w-[95vw] rounded-full blur-[90px] opacity-75"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(255, 85, 0, 0.35) 0%, rgba(255, 34, 0, 0.18) 45%, rgba(160, 11, 0, 0.05) 70%, transparent 80%)",
        }}
      />
      <div
        className="absolute top-[28%] left-1/2 -translate-x-1/2 -translate-y-1/2 h-[380px] w-[600px] max-w-[90vw] rounded-full blur-[65px] opacity-60"
        style={{
          background:
            "radial-gradient(circle at center, rgba(255, 120, 0, 0.45) 0%, rgba(255, 85, 0, 0.2) 50%, transparent 75%)",
        }}
      />

      {/* 3. Subtle Tactical Radar & Grid Line Pattern Overlay */}
      <div className="absolute inset-0 opacity-40 mix-blend-screen">
        <svg
          className="w-full h-full"
          xmlns="http://www.w3.org/2000/svg"
          width="100%"
          height="100%"
        >
          <defs>
            {/* Tactical Grid Pattern */}
            <pattern
              id="hero-tactical-grid-pattern"
              width="50"
              height="50"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 50 0 L 0 0 0 50"
                fill="none"
                stroke="#ff5500"
                strokeWidth="0.75"
                strokeOpacity="0.12"
              />
              <circle
                cx="0"
                cy="0"
                r="1"
                fill="#ffaa00"
                fillOpacity="0.25"
              />
            </pattern>

            {/* Tactical Sub-Grid Pattern */}
            <pattern
              id="hero-fine-grid-pattern"
              width="10"
              height="10"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 10 0 L 0 0 0 10"
                fill="none"
                stroke="#ffffff"
                strokeWidth="0.5"
                strokeOpacity="0.03"
              />
            </pattern>
          </defs>

          {/* Grid Rectangles */}
          <rect
            width="100%"
            height="100%"
            fill="url(#hero-fine-grid-pattern)"
          />
          <rect
            width="100%"
            height="100%"
            fill="url(#hero-tactical-grid-pattern)"
          />

          {/* Concentric Tactical Radar Rings Centered on the Hero Title Area */}
          <g
            transform="translate(50% 32%)"
            style={{
              transform: "translate(50%, 32%)",
            }}
          >
            {/* Radar Range Rings */}
            <circle
              r="130"
              fill="none"
              stroke="#ff5500"
              strokeWidth="1"
              strokeOpacity="0.22"
              strokeDasharray="4 6"
            />
            <circle
              r="240"
              fill="none"
              stroke="#ff7700"
              strokeWidth="1.2"
              strokeOpacity="0.18"
            />
            <circle
              r="380"
              fill="none"
              stroke="#ff5500"
              strokeWidth="0.8"
              strokeOpacity="0.14"
              strokeDasharray="8 6"
            />
            <circle
              r="520"
              fill="none"
              stroke="#ff3300"
              strokeWidth="1"
              strokeOpacity="0.10"
            />

            {/* Tactical Crosshairs & Axes */}
            <line
              x1="-600"
              y1="0"
              x2="600"
              y2="0"
              stroke="#ff7700"
              strokeWidth="0.8"
              strokeOpacity="0.15"
              strokeDasharray="10 5"
            />
            <line
              x1="0"
              y1="-300"
              x2="0"
              y2="400"
              stroke="#ff7700"
              strokeWidth="0.8"
              strokeOpacity="0.15"
              strokeDasharray="10 5"
            />

            {/* Corner Coordinate Tick Markers */}
            <path
              d="M -140 -10 L -140 -30 L -120 -30"
              fill="none"
              stroke="#ffaa00"
              strokeWidth="1.5"
              strokeOpacity="0.35"
            />
            <path
              d="M 140 -10 L 140 -30 L 120 -30"
              fill="none"
              stroke="#ffaa00"
              strokeWidth="1.5"
              strokeOpacity="0.35"
            />
            <path
              d="M -140 10 L -140 30 L -120 30"
              fill="none"
              stroke="#ffaa00"
              strokeWidth="1.5"
              strokeOpacity="0.35"
            />
            <path
              d="M 140 10 L 140 30 L 120 30"
              fill="none"
              stroke="#ffaa00"
              strokeWidth="1.5"
              strokeOpacity="0.35"
            />

            {/* Radar Center Coordinate Tag */}
            <circle
              r="4"
              fill="#ff5500"
              fillOpacity="0.7"
            />
          </g>
        </svg>
      </div>

      {/* 4. Soft Vignette edges to merge naturally into the page */}
      <div className="absolute inset-0 bg-radial-at-c from-transparent via-transparent to-[#07070b]/80" />
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#07070b] to-transparent" />
    </div>
  );
};

export default HeroBackground;
