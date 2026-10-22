"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

export const CodedSplashScreen: React.FC = () => {
  const [isVisible, setIsVisible] = useState<boolean>(true);
  const [isMounted, setIsMounted] = useState<boolean>(false);

  useEffect(() => {
    setIsMounted(true);

    // Phase 3 trigger: At exactly 6.0s, trigger upward slide-up exit over 0.5s (6.5s total)
    const timer = setTimeout(() => {
      setIsVisible(false);
    }, 6000);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsVisible(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleSkip = useCallback(() => {
    setIsVisible(false);
  }, []);

  if (!isMounted) return null;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="coded-cinematic-splash-v3"
          initial={{ y: 0, opacity: 1 }}
          exit={{
            y: "-100%",
            transition: { duration: 0.5, ease: "easeOut" },
          }}
          className="fixed inset-0 z-[9999] bg-[#050505] flex flex-col items-center justify-center overflow-hidden select-none"
        >
          {/* =========================================================================
              PHASE 1: MAIN TACTICAL ANIMATION (0.0s - 4.0s)
              - Sleek glowing orange outline of a football pitch
              - Football dropping and scaling up toward the screen
              - Takes full 4.0 seconds to breathe and complete
             ========================================================================= */}
          <motion.div
            initial={{ opacity: 1 }}
            animate={{
              opacity: [1, 1, 1, 0],
            }}
            transition={{
              duration: 4.0,
              times: [0, 0.75, 0.92, 1],
              ease: "easeInOut",
            }}
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
          >
            <div className="relative w-full max-w-[85vw] sm:max-w-[720px] aspect-[4/3] max-h-[72vh] flex items-center justify-center">
              <svg
                viewBox="0 0 800 600"
                className="w-full h-full overflow-visible"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  {/* Subtle, Crisp Glow Filter for Pitch Lines */}
                  <filter id="pitch-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="4" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  {/* Ball Realistic Shading */}
                  <radialGradient id="ball-body" cx="35%" cy="35%" r="65%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="55%" stopColor="#f3f4f6" />
                    <stop offset="85%" stopColor="#d1d5db" />
                    <stop offset="100%" stopColor="#9ca3af" />
                  </radialGradient>

                  {/* Ball Glow Flare */}
                  <radialGradient id="ball-energy-glow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
                    <stop offset="35%" stopColor="#ff7700" stopOpacity="0.75" />
                    <stop offset="70%" stopColor="#ff3300" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#ff0000" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* --- SLEEK GLOWING ORANGE OUTLINE OF A FOOTBALL PITCH --- */}
                <g filter="url(#pitch-glow)">
                  {/* Outer Pitch Boundary */}
                  <motion.rect
                    x="90"
                    y="70"
                    width="620"
                    height="460"
                    rx="12"
                    fill="none"
                    stroke="#ff5500"
                    strokeWidth="2.5"
                    strokeOpacity="0.6"
                    strokeDasharray="2160"
                    initial={{ strokeDashoffset: 2160 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 1.8, ease: "easeInOut" }}
                  />

                  {/* Halfway Line */}
                  <motion.line
                    x1="90"
                    y1="300"
                    x2="710"
                    y2="300"
                    stroke="#ff5500"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray="620"
                    initial={{ strokeDashoffset: 620 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 1.4, delay: 0.3, ease: "easeInOut" }}
                  />

                  {/* Center Circle (r=105, circumference ~ 660) */}
                  <motion.circle
                    cx="400"
                    cy="300"
                    r="105"
                    fill="none"
                    stroke="#ff7700"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray="660"
                    initial={{ strokeDashoffset: 660 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 1.6, delay: 0.5, ease: "easeInOut" }}
                  />

                  {/* Center Spot */}
                  <motion.circle
                    cx="400"
                    cy="300"
                    r="5"
                    fill="#ff9900"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: [0, 1.8, 1], opacity: [0, 1, 1] }}
                    transition={{ duration: 0.5, delay: 1.2, ease: "backOut" }}
                  />

                  {/* Left Penalty Box */}
                  <motion.path
                    d="M 90 190 L 210 190 L 210 410 L 90 410"
                    fill="none"
                    stroke="#ff5500"
                    strokeWidth="2"
                    strokeOpacity="0.4"
                    strokeDasharray="560"
                    initial={{ strokeDashoffset: 560 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 1.2, delay: 0.7, ease: "easeInOut" }}
                  />

                  {/* Right Penalty Box */}
                  <motion.path
                    d="M 710 190 L 590 190 L 590 410 L 710 410"
                    fill="none"
                    stroke="#ff5500"
                    strokeWidth="2"
                    strokeOpacity="0.4"
                    strokeDasharray="560"
                    initial={{ strokeDashoffset: 560 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 1.2, delay: 0.7, ease: "easeInOut" }}
                  />
                </g>

                {/* --- FOOTBALL: DROPPING AND SCALING UP TOWARD THE SCREEN --- */}
                {/* 1. Dropping onto center (1.4s - 2.5s) */}
                {/* 2. Scaling up toward screen (2.6s - 3.9s) */}
                <motion.g
                  initial={{
                    y: -220,
                    scale: 0.25,
                    opacity: 0,
                    rotate: -120,
                  }}
                  animate={{
                    // Drops down with realistic gravity bounce, then scales up toward screen
                    y: [-220, 0, -35, 0, 0, -40],
                    scale: [0.25, 1, 0.95, 1, 1.2, 4.2],
                    opacity: [0, 1, 1, 1, 1, 0],
                    rotate: [-120, 0, 45, 90, 180, 420],
                  }}
                  transition={{
                    duration: 2.5,
                    delay: 1.4,
                    times: [0, 0.38, 0.5, 0.62, 0.78, 1],
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  style={{ originX: "400px", originY: "300px" }}
                >
                  {/* Glowing Energy Aura */}
                  <circle
                    cx="400"
                    cy="300"
                    r="72"
                    fill="url(#ball-energy-glow)"
                    opacity="0.85"
                  />

                  {/* Ground Contact Shadow (Visible when dropping) */}
                  <motion.ellipse
                    cx="400"
                    cy="338"
                    rx="40"
                    ry="10"
                    fill="#000000"
                    initial={{ opacity: 0, scale: 0.3 }}
                    animate={{
                      opacity: [0, 0.6, 0.2, 0.6, 0.3, 0],
                      scale: [0.3, 1, 0.6, 1, 1.2, 0],
                    }}
                    transition={{
                      duration: 2.5,
                      delay: 1.4,
                      times: [0, 0.38, 0.5, 0.62, 0.78, 1],
                      ease: "easeOut",
                    }}
                  />

                  {/* Ball Base Sphere */}
                  <circle
                    cx="400"
                    cy="300"
                    r="46"
                    fill="url(#ball-body)"
                    stroke="#ff5500"
                    strokeWidth="2.5"
                    style={{
                      filter: "drop-shadow(0 0 14px rgba(255, 85, 0, 0.8))",
                    }}
                  />

                  {/* Soccer Hexagon / Pentagon Pattern */}
                  <g stroke="#0f172a" strokeWidth="2.2" strokeLinejoin="round">
                    {/* Central Pentagon */}
                    <polygon
                      points="400,283 416,295 410,314 390,314 384,295"
                      fill="#090d16"
                      stroke="#ff6600"
                      strokeWidth="1.6"
                    />

                    {/* Seams Radiating from Center Pentagon */}
                    <line x1="400" y1="283" x2="400" y2="260" stroke="#ff5500" strokeWidth="2" />
                    <line x1="416" y1="295" x2="436" y2="288" stroke="#ff5500" strokeWidth="2" />
                    <line x1="410" y1="314" x2="425" y2="333" stroke="#ff5500" strokeWidth="2" />
                    <line x1="390" y1="314" x2="375" y2="333" stroke="#ff5500" strokeWidth="2" />
                    <line x1="384" y1="295" x2="364" y2="288" stroke="#ff5500" strokeWidth="2" />

                    {/* Outer Geometric Hexagon Patches */}
                    <polygon
                      points="400,260 387,267 387,276 400,283 413,276 413,267"
                      fill="#090d16"
                      opacity="0.9"
                    />
                    <polygon
                      points="436,288 436,274 421,267 413,276 416,295 431,300"
                      fill="#0f172a"
                      opacity="0.85"
                    />
                    <polygon
                      points="425,333 438,323 431,300 416,295 410,314 418,330"
                      fill="#090d16"
                      opacity="0.9"
                    />
                    <polygon
                      points="375,333 382,330 390,314 384,295 369,300 362,323"
                      fill="#090d16"
                      opacity="0.9"
                    />
                    <polygon
                      points="364,288 369,300 384,295 387,276 379,267 364,274"
                      fill="#0f172a"
                      opacity="0.85"
                    />
                  </g>

                  {/* Spherical Specular Reflection */}
                  <ellipse
                    cx="387"
                    cy="283"
                    rx="16"
                    ry="8"
                    transform="rotate(-28 387 283)"
                    fill="#ffffff"
                    opacity="0.75"
                  />
                </motion.g>
              </svg>
            </div>
          </motion.div>

          {/* Screen Transition Flash at 3.8s */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.85, 0] }}
            transition={{
              delay: 3.75,
              duration: 0.35,
              times: [0, 0.4, 1],
              ease: "easeOut",
            }}
            className="absolute inset-0 pointer-events-none z-30 bg-gradient-to-r from-white via-orange-400 to-white mix-blend-screen"
          />

          {/* =========================================================================
              PHASE 2: PROFESSIONAL BRANDING REVEAL (4.0s - 6.0s)
              - At exactly 4.0s, fade in the studio branding centrally
              - Clean, highly readable, crisp typography (no hazy blur)
              - "PHOENIX": pure, crisp white (text-white font-bold)
              - "LEGENDS": fiery gradient (bg-gradient-to-r from-orange-500 to-red-500 bg-clip-text text-transparent font-bold)
              - "Presents": sleek minimal sans-serif (text-gray-400 font-light)
              - Held on screen for 2 full seconds (4.0s to 6.0s)
             ========================================================================= */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
            }}
            transition={{
              delay: 4.0,
              duration: 0.45,
              ease: "easeOut",
            }}
            className="relative z-20 flex flex-col items-center justify-center text-center px-4"
          >
            {/* Main Headline */}
            <h1 className="text-5xl sm:text-7xl md:text-8xl tracking-wider select-none font-display">
              <span className="text-white font-bold tracking-tight">PHOENIX </span>
              <span className="bg-gradient-to-r from-orange-500 to-red-500 bg-clip-text text-transparent font-bold tracking-tight">
                LEGENDS
              </span>
            </h1>

            {/* Subtext: Presents */}
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 4.15, duration: 0.4, ease: "easeOut" }}
              className="mt-3 sm:mt-4 text-base sm:text-lg md:text-xl font-light tracking-[0.45em] sm:tracking-[0.55em] text-gray-400 font-sans uppercase"
            >
              Presents
            </motion.p>
          </motion.div>

          {/* =========================================================================
              ACCESSIBLE SKIP BUTTON
             ========================================================================= */}
          <button
            type="button"
            onClick={handleSkip}
            className="absolute top-6 right-6 z-40 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[11px] font-medium text-gray-400 hover:text-white hover:border-orange-500/50 transition-all backdrop-blur-md cursor-pointer font-sans uppercase tracking-wider"
            title="Press ESC to skip"
          >
            Skip Intro [ESC] →
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CodedSplashScreen;
