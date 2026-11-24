"use client";

import React, { useId } from "react";
import { AuctionPlayer, AuctionFranchise, AuctionTier } from "@/types";
import { Trophy, Shield, Zap, Sparkles, HelpCircle, Gamepad2 } from "lucide-react";

interface PlayerCardProps {
  player: AuctionPlayer;
  currentBid?: number;
  highestFranchise?: {
    id: number;
    team_name: string;
    team_short_code: string;
    team_logo_url?: string | null;
    owner_id?: number | null;
    purse_balance?: number;
  } | null;
  className?: string;
  isCompact?: boolean;
}

export default function PlayerCard({
  player,
  currentBid,
  highestFranchise,
  className = "",
  isCompact = false,
}: PlayerCardProps) {
  const tier = (player.auction_tier || "COMMON").toUpperCase() as
    | "COMMON"
    | "EPIC"
    | "LEGENDARY"
    | "SURPRISE";

  // Tier Theme Styles (FUT Ultimate Team styling)
  const tierThemes = {
    COMMON: {
      cardBg:
        "bg-gradient-to-b from-stone-600 via-neutral-700 to-stone-900 border-stone-400/40 text-stone-100",
      shieldBorder: "border-stone-400/50 shadow-stone-900/60",
      accentGlow: "shadow-[0_0_25px_rgba(168,162,158,0.2)]",
      badgeBg: "bg-stone-500/30 text-stone-200 border-stone-400/40",
      crownColor: "text-stone-300",
      foilGradient:
        "bg-gradient-to-tr from-stone-400/10 via-white/10 to-stone-400/10",
      pulseClass: "",
      shimmer: "from-stone-300/20 via-transparent to-stone-300/20",
    },
    EPIC: {
      cardBg:
        "bg-gradient-to-b from-purple-950 via-fuchsia-900 to-indigo-950 border-fuchsia-500/50 text-fuchsia-100",
      shieldBorder: "border-pink-500/60 shadow-fuchsia-900/60",
      accentGlow: "shadow-[0_0_35px_rgba(217,70,239,0.35)]",
      badgeBg: "bg-fuchsia-500/30 text-fuchsia-200 border-fuchsia-400/40",
      crownColor: "text-fuchsia-300",
      foilGradient:
        "bg-gradient-to-tr from-fuchsia-500/20 via-pink-400/15 to-purple-600/20",
      pulseClass: "",
      shimmer: "from-pink-400/25 via-transparent to-fuchsia-400/25",
    },
    LEGENDARY: {
      cardBg:
        "bg-gradient-to-b from-amber-700 via-yellow-600 to-yellow-950 border-amber-300/70 text-amber-100",
      shieldBorder: "border-yellow-400 shadow-amber-500/50",
      accentGlow:
        "shadow-[0_0_45px_rgba(251,191,36,0.5)] ring-2 ring-yellow-400/40",
      badgeBg: "bg-amber-400/30 text-yellow-100 border-amber-300/50",
      crownColor: "text-yellow-300",
      foilGradient:
        "bg-gradient-to-tr from-yellow-300/25 via-amber-400/20 to-yellow-500/25",
      pulseClass: "animate-pulse",
      shimmer: "from-yellow-300/30 via-transparent to-amber-300/30",
    },
    SURPRISE: {
      cardBg:
        "bg-gradient-to-b from-zinc-950 via-neutral-900 to-black border-red-600/60 text-red-100",
      shieldBorder: "border-red-500/80 shadow-red-900/70",
      accentGlow:
        "shadow-[0_0_40px_rgba(239,68,68,0.45)] ring-2 ring-red-500/40",
      badgeBg: "bg-red-600/30 text-red-200 border-red-500/50",
      crownColor: "text-red-400",
      foilGradient:
        "bg-gradient-to-tr from-red-600/20 via-transparent to-red-950/40",
      pulseClass: "",
      shimmer: "from-red-500/20 via-transparent to-red-600/20",
    },
  };

  const theme = tierThemes[tier] || tierThemes.COMMON;
  const displayName =
    player.full_name ||
    player.name ||
    player.player_name ||
    player.game_name ||
    "Unknown Player";
  const ovr = player.ovr_rating ?? 75;
  const gameId = player.game_id;

  return (
    <div
      key={`player-card-${player.id}-${player.user_id}`}
      className={`relative mx-auto transition-transform duration-500 hover:scale-[1.02] ${className}`}
      style={{
        animation: "futCardDropIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards",
      }}
    >
      <style jsx>{`
        @keyframes futCardDropIn {
          0% {
            opacity: 0;
            transform: translateY(-40px) scale(0.9) rotateX(15deg);
          }
          70% {
            opacity: 1;
            transform: translateY(6px) scale(1.02) rotateX(-3deg);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1) rotateX(0deg);
          }
        }
      `}</style>

      {/* FUT Shield Card Container */}
      <div
        className={`relative overflow-hidden rounded-3xl border-2 p-5 sm:p-6 backdrop-blur-xl ${theme.cardBg} ${theme.shieldBorder} ${theme.accentGlow} ${
          isCompact ? "max-w-xs" : "max-w-md w-full"
        }`}
      >
        {/* Holographic Shimmer Overlay */}
        <div
          className={`pointer-events-none absolute inset-0 ${theme.foilGradient} opacity-60 mix-blend-overlay`}
        />

        {/* Ambient Subtle Pulse Ring for Legendary */}
        {tier === "LEGENDARY" && (
          <div className="pointer-events-none absolute -inset-1 rounded-3xl bg-yellow-400/15 blur-xl animate-pulse" />
        )}

        {/* Surprise Obsidian Red Glow Accents */}
        {tier === "SURPRISE" && (
          <>
            <div className="pointer-events-none absolute top-3 right-4 font-black text-4xl text-red-500/20 animate-pulse select-none">
              ?
            </div>
            <div className="pointer-events-none absolute bottom-4 left-4 font-black text-4xl text-red-500/20 animate-pulse select-none">
              ?
            </div>
          </>
        )}

        {/* CARD TOP HEADER: TIER & OVR RATING */}
        <div className="relative z-10 flex items-center justify-between border-b border-white/10 pb-3">
          {/* Tier Badge */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-black uppercase tracking-widest border shadow-inner ${theme.badgeBg}`}
          >
            {tier === "LEGENDARY" && (
              <Sparkles className="h-3.5 w-3.5 text-yellow-300 animate-spin" />
            )}
            {tier === "EPIC" && <Zap className="h-3.5 w-3.5 text-pink-300" />}
            {tier === "COMMON" && (
              <Shield className="h-3.5 w-3.5 text-stone-300" />
            )}
            {tier === "SURPRISE" && (
              <HelpCircle className="h-3.5 w-3.5 text-red-400" />
            )}
            <span>{tier} TIER</span>
          </div>

          {/* OVR Rating Badge - Ultimate Team Style */}
          <div className="flex items-baseline gap-1.5 rounded-xl bg-black/40 px-3 py-1 border border-white/15 shadow-inner">
            <span className="font-display text-xl sm:text-2xl font-black text-amber-400 tracking-tight drop-shadow-sm">
              {ovr}
            </span>
            <span className="font-mono text-[10px] font-black uppercase tracking-widest text-white/80">
              OVR
            </span>
          </div>
        </div>

        {/* CARD CENTER: AVATAR, FULL NAME, & GAME ID */}
        <div className="relative z-10 my-5 flex flex-col items-center text-center">
          {/* Avatar Shield Frame */}
          <div className="relative mb-3 flex h-24 w-24 sm:h-28 sm:w-28 items-center justify-center rounded-2xl border-2 border-white/20 bg-black/40 shadow-2xl backdrop-blur-md">
            {tier === "SURPRISE" ? (
              <div className="text-4xl sm:text-5xl font-black text-red-500 animate-pulse">
                ?
              </div>
            ) : (
              <Gamepad2
                className={`h-12 w-12 sm:h-14 sm:w-14 ${theme.crownColor}`}
              />
            )}

            {/* OVR Rating Ribbon */}
            <div className="absolute -bottom-2 rounded-full border border-white/20 bg-neutral-900/90 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-400 font-mono shadow-md">
              {ovr} OVR
            </div>
          </div>

          {/* 1. Full Name (Large Hero Text) */}
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] font-display">
            {displayName}
          </h2>

          {/* 2. Game ID (Only) */}
          <div className="mt-2 flex items-center justify-center">
            <span className="rounded-md bg-black/50 px-3 py-1 font-mono text-xs text-white/90 border border-white/15 tracking-wider font-semibold shadow-inner">
              Game ID: {gameId}
            </span>
          </div>

          {/* 3. Custom Attributes / Stats Chips */}
          {player.custom_responses && Object.keys(player.custom_responses).length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5 max-w-xs">
              {Object.entries(player.custom_responses).map(([k, v]) => (
                <span
                  key={k}
                  className="rounded-full bg-black/60 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 border border-amber-400/30 tracking-tight shadow-sm"
                >
                  {k.replace(/_/g, " ").toUpperCase()}: {String(v)}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* CARD BOTTOM: BASE PRICE & CURRENT BID */}
        <div className="relative z-10 border-t border-white/10 pt-3">
          <div className="grid grid-cols-2 gap-3 text-center">
            {/* Base Price */}
            <div className="rounded-xl border border-white/10 bg-black/40 p-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                Base Price
              </span>
              <div className="font-mono text-base sm:text-lg font-black text-white">
                ₹{player.base_price?.toFixed(2)} Cr
              </div>
            </div>

            {/* Live Bid (If Auction Active) */}
            <div
              className={`rounded-xl border p-2.5 ${
                tier === "LEGENDARY"
                  ? "border-yellow-400/50 bg-yellow-400/10 text-yellow-200"
                  : tier === "EPIC"
                  ? "border-pink-500/50 bg-pink-500/10 text-pink-200"
                  : tier === "SURPRISE"
                  ? "border-red-500/50 bg-red-500/10 text-red-200"
                  : "border-stone-400/40 bg-stone-400/10 text-stone-200"
              }`}
            >
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                {currentBid !== undefined ? "Current Bid" : "Status"}
              </span>
              <div className="font-mono text-base sm:text-lg font-black">
                {currentBid !== undefined
                  ? `₹${currentBid.toFixed(2)} Cr`
                  : player.auction_status}
              </div>
            </div>
          </div>

          {/* Highest Bidder Franchise (If Available) */}
          {highestFranchise && (
            <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/60 px-3 py-1.5 text-xs text-white/90">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              <span>Highest Bidder:</span>
              <span className="font-black text-amber-300">
                {highestFranchise.team_name} ({highestFranchise.team_short_code})
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
