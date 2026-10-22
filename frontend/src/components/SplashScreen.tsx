"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Trophy, Zap } from "lucide-react";

export const SplashScreen: React.FC = () => {
  const [showSplash, setShowSplash] = useState<boolean>(false);
  const [isMounted, setIsMounted] = useState<boolean>(false);
  const [impactTriggered, setImpactTriggered] = useState<boolean>(false);
  const [logoRevealed, setLogoRevealed] = useState<boolean>(false);

  useEffect(() => {
    setIsMounted(true);
    // Only display splash screen once per session
    try {
      const alreadyShown = sessionStorage.getItem("phoenix_splash_seen");
      if (!alreadyShown) {
        setShowSplash(true);
        sessionStorage.setItem("phoenix_splash_seen", "true");
      }
    } catch {
      // Fallback if sessionStorage is disabled
      setShowSplash(false);
    }
  }, []);

  useEffect(() => {
    if (!showSplash) return;

    // Timeline for the dramatic football action sequence
    // 1. Goal impact shockwave at 0.75s
    const impactTimer = setTimeout(() => {
      setImpactTriggered(true);
    }, 750);

    // 2. Logo & Phoenix crest lock at 1.1s
    const logoTimer = setTimeout(() => {
      setLogoRevealed(true);
    }, 1100);

    // 3. Initiate slide-up exit transition at 2.6s
    const exitTimer = setTimeout(() => {
      setShowSplash(false);
    }, 2600);

    return () => {
      clearTimeout(impactTimer);
      clearTimeout(logoTimer);
      clearTimeout(exitTimer);
    };
  }, [showSplash]);

  if (!isMounted) return null;

  return (
    <AnimatePresence>
      {showSplash && (
        <motion.div
          key="phoenix-cinematic-splash"
          initial={{ y: 0, opacity: 1 }}
          exit={{ y: "-100%", opacity: 0.9 }}
          transition={{ duration: 0.75, ease: [0.77, 0, 0.175, 1] }}
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden bg-[#060609] select-none"
        >
          {/* =========================================================================
              1. STADIUM FLOODLIGHTS & AMBIENT ATMOSPHERE
             ========================================================================= */}
          <div className="absolute inset-0 pointer-events-none">
            {/* Deep Obsidian base */}
            <div className="absolute inset-0 bg-gradient-to-b from-[#09090f] via-[#050508] to-[#040406]" />

            {/* Glowing Floodlight Beams */}
            <div className="absolute -top-32 -left-32 w-[600px] h-[600px] rounded-full bg-[#ff5500]/25 blur-[140px] animate-pulse" />
            <div className="absolute -bottom-32 -right-32 w-[650px] h-[650px] rounded-full bg-[#9333ea]/20 blur-[150px]" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] rounded-full bg-[#ff7700]/15 blur-[160px]" />

            {/* Subtle Pitch Grass & Boundary Line Overlay */}
            <svg
              className="absolute inset-0 w-full h-full opacity-10"
              xmlns="http://www.w3.org/2000/svg"
            >
              <line
                x1="0"
                y1="50%"
                x2="100%"
                y2="50%"
                stroke="#ff5500"
                strokeWidth="2"
                strokeDasharray="12 8"
              />
              <circle
                cx="50%"
                cy="50%"
                r="160"
                fill="none"
                stroke="#ff5500"
                strokeWidth="2"
                strokeDasharray="8 6"
              />
              <circle cx="50%" cy="50%" r="6" fill="#ff5500" />
            </svg>
          </div>

          {/* =========================================================================
              2. SCREEN IMPACT FLASH ON GOAL
             ========================================================================= */}
          <AnimatePresence>
            {impactTriggered && (
              <motion.div
                initial={{ opacity: 0.85, scale: 0.95 }}
                animate={{ opacity: 0, scale: 1.3 }}
                transition={{ duration: 0.65, ease: "easeOut" }}
                className="absolute inset-0 pointer-events-none bg-gradient-to-r from-[#ff5500]/40 via-white/50 to-[#ffaa00]/40 mix-blend-screen z-20"
              />
            )}
          </AnimatePresence>

          {/* =========================================================================
              3. CINEMATIC FOOTBALL ACTION SEQUENCE: BICYCLE KICK & GOAL STRIKE
             ========================================================================= */}
          <div className="relative w-full max-w-4xl h-[400px] flex items-center justify-center">
            {/* GOAL NET STRUCTURE (Right Side Target) */}
            <div className="absolute right-4 sm:right-12 top-1/2 -translate-y-1/2 w-48 sm:w-64 h-72 sm:h-80 pointer-events-none">
              <motion.svg
                viewBox="0 0 200 240"
                className="w-full h-full overflow-visible"
                animate={
                  impactTriggered
                    ? {
                        scale: [1, 1.08, 0.97, 1.02, 1],
                        rotate: [0, 2, -1, 0.5, 0],
                        filter: [
                          "drop-shadow(0 0 0px #ff5500)",
                          "drop-shadow(0 0 35px #ff5500)",
                          "drop-shadow(0 0 15px #ff7700)",
                        ],
                      }
                    : {}
                }
                transition={{ duration: 0.5, ease: "easeInOut" }}
              >
                <defs>
                  {/* Hexagonal Net Pattern */}
                  <pattern
                    id="splash-goal-hex-net"
                    width="20"
                    height="34.64"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 20 0 L 10 5.77 L 0 0 L 0 11.55 L 10 17.32 L 20 11.55 Z M 0 17.32 L 10 23.09 L 0 28.87 L 0 40.41 L 10 46.19 L 20 40.41 L 20 28.87 L 10 23.09 Z"
                      fill="none"
                      stroke={impactTriggered ? "#ffaa00" : "#ffffff"}
                      strokeWidth="0.8"
                      strokeOpacity={impactTriggered ? "0.8" : "0.3"}
                    />
                  </pattern>
                </defs>

                {/* Net Surface Fill */}
                <path
                  d="M 20 15 L 190 20 L 195 220 L 25 210 Z"
                  fill="url(#splash-goal-hex-net)"
                  opacity={impactTriggered ? 0.9 : 0.4}
                />

                {/* Sturdy Goalpost Frame (Crossbar & Posts) */}
                <path
                  d="M 15 235 L 15 10 L 195 15"
                  fill="none"
                  stroke={impactTriggered ? "#ff5500" : "#e5e7eb"}
                  strokeWidth="5"
                  strokeLinecap="round"
                  className="transition-colors duration-300"
                />

                {/* Net Tension Lines */}
                <line
                  x1="195"
                  y1="15"
                  x2="195"
                  y2="225"
                  stroke={impactTriggered ? "#ff7700" : "#6b7280"}
                  strokeWidth="2.5"
                  strokeOpacity="0.6"
                />
              </motion.svg>
            </div>

            {/* STRIKER SILHOUETTE (Left Side executing Dynamic Shot) */}
            <motion.div
              initial={{ opacity: 0, x: -60, scale: 0.85 }}
              animate={{ opacity: [0, 1, 0.75], x: [-60, 0, 10], scale: 1 }}
              transition={{ duration: 0.7, ease: "easeOut" }}
              className="absolute left-6 sm:left-16 bottom-10 sm:bottom-12 pointer-events-none"
            >
              <svg
                width="140"
                height="170"
                viewBox="0 0 140 170"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="opacity-70 drop-shadow-[0_0_20px_rgba(255,85,0,0.5)]"
              >
                {/* Athletic Striker In Mid-Air Bicycle Volley */}
                {/* Head with dynamic angle */}
                <circle cx="95" cy="48" r="11" fill="#ff7722" />
                {/* Torso tilted horizontally */}
                <path
                  d="M 88 56 L 65 88 L 48 85 L 68 54 Z"
                  fill="#ff5500"
                />
                {/* Kicking Leg fully extended upwards into shot */}
                <path
                  d="M 65 88 L 88 108 L 122 84"
                  stroke="#ffaa00"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Cleat Strike Point */}
                <path
                  d="M 122 84 L 132 80 L 128 92 Z"
                  fill="#ffffff"
                />
                {/* Support Leg tucked in air */}
                <path
                  d="M 48 85 L 30 110 L 42 124"
                  stroke="#ff5500"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Dynamic Momentum Lines */}
                <path
                  d="M 15 130 Q 55 125 105 135"
                  stroke="#ff5500"
                  strokeWidth="2"
                  strokeOpacity="0.4"
                  strokeDasharray="4 4"
                />
              </svg>
            </motion.div>

            {/* GLOWING TRAJECTORY FLAME BEAM */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
              <motion.path
                d="M 130 260 Q 320 80, 680 180"
                fill="none"
                stroke="url(#splash-ball-trail-grad)"
                strokeWidth="4"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: [0, 1], opacity: [0, 0.9, 0] }}
                transition={{ duration: 0.7, ease: "easeIn" }}
              />
              <defs>
                <linearGradient id="splash-ball-trail-grad" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#ff2200" stopOpacity="0" />
                  <stop offset="40%" stopColor="#ff5500" stopOpacity="0.7" />
                  <stop offset="85%" stopColor="#ffaa00" stopOpacity="1" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="1" />
                </linearGradient>
              </defs>
            </svg>

            {/* FLYING GLOWING FOOTBALL */}
            <motion.div
              initial={{
                x: -240,
                y: 110,
                scale: 0.5,
                rotate: 0,
                opacity: 0,
              }}
              animate={{
                x: [-240, -100, 100, 240],
                y: [110, -30, -50, 0],
                scale: [0.6, 1.1, 1.25, 0.9],
                rotate: [0, 360, 720, 1080],
                opacity: [0, 1, 1, 1],
              }}
              transition={{
                duration: 0.72,
                times: [0, 0.35, 0.7, 1],
                ease: "easeIn",
              }}
              className="absolute z-10"
            >
              <div className="relative w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center">
                {/* Outer Fiery Sphere Halo */}
                <div className="absolute inset-0 rounded-full bg-gradient-to-r from-[#ff3300] to-[#ffaa00] blur-md opacity-85 animate-pulse" />
                
                {/* Realistic Football SVG with Glowing Panels */}
                <svg
                  viewBox="0 0 100 100"
                  className="w-full h-full relative z-10 drop-shadow-[0_0_20px_#ff5500]"
                >
                  <circle cx="50" cy="50" r="46" fill="#f8fafc" stroke="#ff7700" strokeWidth="2.5" />
                  
                  {/* Center Pentagon */}
                  <polygon
                    points="50,30 68,43 61,64 39,64 32,43"
                    fill="#0f172a"
                    stroke="#ff5500"
                    strokeWidth="1.5"
                  />
                  
                  {/* Surrounding Radiating Seams & Outer Hexagons */}
                  <line x1="50" y1="30" x2="50" y2="8" stroke="#1e293b" strokeWidth="2.5" />
                  <line x1="68" y1="43" x2="90" y2="35" stroke="#1e293b" strokeWidth="2.5" />
                  <line x1="61" y1="64" x2="76" y2="86" stroke="#1e293b" strokeWidth="2.5" />
                  <line x1="39" y1="64" x2="24" y2="86" stroke="#1e293b" strokeWidth="2.5" />
                  <line x1="32" y1="43" x2="10" y2="35" stroke="#1e293b" strokeWidth="2.5" />

                  {/* Top Hex Edge */}
                  <polygon points="50,8 34,16 34,22 50,30 66,22 66,16" fill="#0f172a" opacity="0.9" />
                  {/* Bottom Hex Edge */}
                  <polygon points="39,64 50,72 61,64 68,80 50,90 32,80" fill="#0f172a" opacity="0.9" />
                </svg>
              </div>
            </motion.div>

            {/* IMPACT BURST SHOCKWAVE AT GOAL (Position: right 240, y 0) */}
            {impactTriggered && (
              <motion.div
                initial={{ scale: 0, opacity: 1 }}
                animate={{ scale: [0, 2.5], opacity: [1, 0] }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className="absolute right-20 top-1/2 -translate-y-1/2 w-24 h-24 rounded-full border-4 border-[#ffaa00] shadow-[0_0_50px_#ff5500] pointer-events-none z-30"
              />
            )}
          </div>

          {/* =========================================================================
              4. CENTER BRANDING REVEAL: PHOENIX LEGENDS CREST
             ========================================================================= */}
          <div className="relative z-30 flex flex-col items-center text-center px-4 -mt-8 sm:-mt-10">
            {/* GOAL CALLOUT BADGE */}
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={
                impactTriggered
                  ? { scale: [0, 1.25, 1], opacity: 1 }
                  : { scale: 0, opacity: 0 }
              }
              transition={{ duration: 0.45, ease: "backOut" }}
              className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#ff5500] bg-black/80 px-4 py-1.5 shadow-[0_0_25px_rgba(255,85,0,0.6)] backdrop-blur-md"
            >
              <Zap className="h-4 w-4 text-[#ffaa00] fill-[#ffaa00]" />
              <span className="text-xs font-black tracking-widest text-white uppercase font-display">
                GOAL! ARENA UNLOCKED
              </span>
              <Sparkles className="h-4 w-4 text-[#00e5ff]" />
            </motion.div>

            {/* PHOENIX LEGENDS HEADLINE */}
            <motion.div
              initial={{ opacity: 0, y: 25, scale: 0.92 }}
              animate={
                logoRevealed
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0, y: 25, scale: 0.92 }
              }
              transition={{ duration: 0.5, ease: "easeOut" }}
              className="flex flex-col items-center"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff3300] to-[#ff7700] text-white shadow-[0_0_35px_rgba(255,85,0,0.7)]">
                  <Trophy className="h-6 w-6 sm:h-7 sm:w-7 text-white" />
                </div>
                <h1 className="text-3xl sm:text-5xl font-black font-display tracking-tight text-white uppercase">
                  PHOENIX <span className="text-[#ff5500] drop-shadow-[0_0_25px_rgba(255,85,0,0.8)]">LEGENDS</span>
                </h1>
              </div>

              <p className="mt-2 text-xs sm:text-sm font-semibold tracking-wider text-neutral-300 uppercase font-display">
                Competitive EA Sports FC & eFootball PES Arena
              </p>

              {/* Progress Bar Loading Track */}
              <div className="mt-6 w-48 sm:w-64 h-1.5 rounded-full bg-neutral-900 border border-neutral-800 overflow-hidden relative">
                <motion.div
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 2.3, ease: "easeInOut" }}
                  className="h-full bg-gradient-to-r from-[#ff3300] via-[#ff7700] to-[#00e5ff] shadow-[0_0_15px_#ff5500]"
                />
              </div>
            </motion.div>
          </div>

          {/* =========================================================================
              5. SKIP BUTTON IN TOP RIGHT FOR INSTANT ACCESS
             ========================================================================= */}
          <button
            type="button"
            onClick={() => setShowSplash(false)}
            className="absolute top-6 right-6 z-40 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[11px] font-bold text-neutral-400 hover:text-white hover:border-[#ff5500]/50 transition-all backdrop-blur-md cursor-pointer font-display uppercase tracking-wider"
          >
            Skip Intro →
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SplashScreen;
