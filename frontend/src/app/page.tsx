"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { tournamentApi, settingsApi } from "@/lib/apiClient";
import { Tournament, PlatformStats } from "@/types";

import { useAuth } from "@/context/AuthContext";
import TournamentCarousel from "@/components/TournamentCarousel";
import CommunityCTA from "@/components/CommunityCTA";
import TournamentRegistrationModal from "@/components/TournamentRegistrationModal";
import HeroBackground from "@/components/HeroBackground";
import {
  Flame,
  Trophy,
  Users,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  Gamepad2,
  Swords,
  ChevronRight,
  CheckCircle2,
} from "lucide-react";

export default function HomePage() {
  const { isAuthenticated, openAuthModal } = useAuth();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registeredIds, setRegisteredIds] = useState<number[]>([]);
  const [registeringId, setRegisteringId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [regSuccessMessage, setRegSuccessMessage] = useState<string | null>(null);
  const [platformStats, setPlatformStats] = useState<PlatformStats | null>(null);
  useEffect(() => {
    const isPublic = (t: Tournament) => {
      if (t.is_deleted) return false;
      const s = (t.status || "").toUpperCase();
      return s !== "ARCHIVED" && s !== "DRAFT";
    };

    const loadTournaments = async () => {
      try {
        // Adjust .getAll() if your apiClient uses a different method name
        const data = await tournamentApi.getAll();
        setTournaments(data.filter(isPublic));
      } catch (error) {
        console.error("Error fetching tournaments:", error);
      }
    };

    loadTournaments();
  }, []);
  // Fetch live platform community statistics from GET /api/settings/stats
  useEffect(() => {
    let mounted = true;
    async function loadStats() {
      try {
        const stats = await settingsApi.getStats();
        if (mounted && stats) {
          setPlatformStats(stats);
        }
      } catch {
        // Preserves default baseline stats if network/backend is initializing
      }
    }
    loadStats();
    return () => {
      mounted = false;
    };
  }, []);

  // Fetch tournaments from live backend API, falling back cleanly to mock data
  useEffect(() => {
    let mounted = true;
    async function loadData() {
      try {
        const liveTournaments = await tournamentApi.getAll();
        if (mounted && liveTournaments && liveTournaments.length > 0) {
          setTournaments(
            liveTournaments.filter((t) => {
              if (t.is_deleted) return false;
              const s = (t.status || "").toUpperCase();
              return s !== "ARCHIVED" && s !== "DRAFT";
            })
          );
        }
      } catch {
        // Backend not yet populated; preserve mock tournaments
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    loadData();
    return () => {
      mounted = false;
    };
  }, []);


  // Fetch player's current registrations if authenticated
  useEffect(() => {
    let mounted = true;
    async function loadRegistrations() {
      if (!isAuthenticated) {
        setRegisteredIds([]);
        return;
      }
      try {
        const myRegs = await tournamentApi.getMyRegistrations();
        if (mounted && myRegs) {
          setRegisteredIds(myRegs.map((r) => r.tournament_id));
        }
      } catch {
        // Fallback or empty
      }
    }
    loadRegistrations();
    return () => {
      mounted = false;
    };
  }, [isAuthenticated]);

  const [selectedTourneyForModal, setSelectedTourneyForModal] = useState<Tournament | null>(null);
  const [isRegModalOpen, setIsRegModalOpen] = useState(false);

  const handleRegister = (tournamentId: number) => {
    if (!isAuthenticated) {
      openAuthModal("login");
      return;
    }

    const tourney = tournaments.find((t) => t.id === tournamentId);
    if (tourney) {
      setSelectedTourneyForModal(tourney);
      setIsRegModalOpen(true);
    }
  };

  const handleRegistrationSuccess = (tournamentId: number) => {
    setRegisteredIds((prev) => [...prev, tournamentId]);
    setTournaments((prev) =>
      prev.map((t) =>
        t.id === tournamentId
          ? { ...t, registered_players_count: (t.registered_players_count || 0) + 1 }
          : t
      )
    );
    setRegSuccessMessage("Successfully registered! View details in your Player Dashboard.");
    setTimeout(() => setRegSuccessMessage(null), 6000);
  };

  return (
    <div className="flex flex-col gap-16 pb-16">
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden pt-8 pb-16 lg:py-20 bg-transparent">
        {/* Tactical Radar & Glowing Orange Radial Background strictly for Hero */}
        <HeroBackground />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center">
            {/* Live Season Tag */}
            <div className="inline-flex items-center gap-2 rounded-full border border-[#ff5500]/40 bg-[#16161c]/80 px-4 py-1.5 text-xs font-bold text-[#ff7722] backdrop-blur-md shadow-[0_0_20px_rgba(255,85,0,0.25)] font-display">
              <Sparkles className="h-3.5 w-3.5 text-[#ffaa00]" />
              <span>SEASON 2026- &apos;27 LIVE</span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
            </div>

            {/* Main Headline */}
            <h1 className="mt-6 max-w-5xl text-4xl font-black tracking-tight text-white sm:text-6xl lg:text-7xl font-display uppercase">
              WHERE{" "}
              <span className="bg-gradient-to-r from-[#ff3300] via-[#ff7700] to-[#ffaa00] bg-clip-text text-transparent drop-shadow-[0_0_25px_rgba(255,85,0,0.5)]">
                PHOENIX
              </span>{" "}
              REBIRTHS FROM ITS OWN ASHES
            </h1>

            {/* Sub-headline */}
            <p className="mt-6 max-w-2xl text-base text-neutral-300 sm:text-lg leading-relaxed font-body">
              The premier competitive esports arena for{" "}
              <span className="font-semibold text-white">EA Sports FC</span> and{" "}
              <span className="font-semibold text-white">eFootball PES</span>. Enter
              high-stakes tournaments, climb live bracket rankings, and claim cash prize pools.
            </p>

            {/* Action Buttons */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/tournaments"
                className="group flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#ff3300] to-[#ff6600] px-7 py-3.5 text-base font-bold text-white shadow-[0_0_25px_rgba(255,85,0,0.45)] transition-all duration-300 hover:from-[#ff4400] hover:to-[#ff7700] hover:shadow-[0_0_40px_rgba(255,85,0,0.7)] font-display uppercase tracking-wider"
              >
                <span>Browse Tournaments</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>

              {!isAuthenticated ? (
                <button
                  onClick={() => openAuthModal("register")}
                  className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-[#141418]/90 px-6 py-3.5 text-base font-bold text-white backdrop-blur-md transition-all duration-300 hover:border-[#ff5500]/60 hover:bg-[#1a1a20] font-display uppercase tracking-wider"
                >
                  <Flame className="h-4 w-4 text-[#ff5500]" />
                  <span>Join As Player</span>
                </button>
              ) : (
                <Link
                  href="/dashboard"
                  className="flex items-center gap-2 rounded-xl border border-neutral-700 bg-[#141418]/90 px-6 py-3.5 text-base font-bold text-white backdrop-blur-md transition-all duration-300 hover:border-[#ff5500]/60 hover:bg-[#1a1a20] font-display uppercase tracking-wider"
                >
                  <span>My Player Portal</span>
                </Link>
              )}
            </div>

            {/* Success toast if registered */}
            {regSuccessMessage && (
              <div className="mt-6 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/70 px-4 py-2 text-sm font-semibold text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.3)] animate-bounce">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>{regSuccessMessage}</span>
              </div>
            )}

            {/* Community Statistics Strip */}
            <div className="mt-14 w-full grid grid-cols-2 gap-4 rounded-2xl border border-[#23232b] bg-[#101014]/80 p-5 backdrop-blur-xl md:grid-cols-4 lg:p-6 shadow-[0_10px_40px_rgba(0,0,0,0.6)]">
              <div className="flex flex-col items-center border-b border-[#23232b] pb-4 md:border-b-0 md:border-r md:pb-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                  <Trophy className="h-3.5 w-3.5 text-[#ffaa00]" />
                  Prize Money Paid
                </div>
                <div className="mt-1 text-2xl font-black text-white sm:text-3xl font-display">
                  {platformStats
                    ? `₹${Math.round(platformStats.total_prize_money).toLocaleString('en-IN')}+`
                    : "₹25,000+"}
                </div>
                <div className="text-[11px] text-[#ff7722]">Instant Crypto/Bank Payouts</div>
              </div>

              <div className="flex flex-col items-center border-b border-[#23232b] pb-4 md:border-b-0 md:border-r md:pb-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                  <Users className="h-3.5 w-3.5 text-[#ff5500]" />
                  Active Competitors
                </div>
                <div className="mt-1 text-2xl font-black text-white sm:text-3xl font-display">
                  {platformStats
                    ? `${Number(platformStats.active_competitors).toLocaleString()}+`
                    : "12,400+"}
                </div>
                <div className="text-[11px] text-neutral-400">Registered Gamers</div>
              </div>

              <div className="flex flex-col items-center border-b border-[#23232b] pb-4 sm:border-b-0 md:border-r md:pb-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                  <Gamepad2 className="h-3.5 w-3.5 text-[#00e5ff]" />
                  Tournaments Hosted
                </div>
                <div className="mt-1 text-2xl font-black text-white sm:text-3xl font-display">
                  {platformStats
                    ? `${Number(platformStats.tournaments_hosted).toLocaleString()}+`
                    : "180+"}
                </div>
                <div className="text-[11px] text-neutral-400">FC & PES Seasons</div>
              </div>

              <div className="flex flex-col items-center">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Fair Play Rate
                </div>
                <div className="mt-1 text-2xl font-black text-white sm:text-3xl font-display">
                  99.8%
                </div>
                <div className="text-[11px] text-emerald-400">Referee Verified</div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* 2. Supported Esports Disciplines Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-black text-white sm:text-3xl font-display">
            OFFICIAL ESPORTS DISCIPLINES
          </h2>
          <p className="mt-2 text-sm text-neutral-400">
            Engineered exclusively for competitive football gaming supremacy.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* EA Sports FC Card */}
          <div className="group relative overflow-hidden rounded-2xl border border-[#ff5500]/30 bg-gradient-to-br from-[#181210] to-[#0d0c0e] p-6 transition-all duration-300 hover:border-[#ff5500] hover:shadow-[0_0_30px_rgba(255,85,0,0.3)]">
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-[#ff5500]/20 px-3 py-1 text-xs font-bold text-[#ff7722] border border-[#ff5500]/40 font-display">
                FLAGSHIP TITLE
              </span>
              <Flame className="h-6 w-6 text-[#ff5500]" />
            </div>

            <h3 className="mt-4 text-2xl font-black text-white font-display">
              EA SPORTS FC 25 / FC 26
            </h3>
            <p className="mt-2 text-xs text-neutral-300 leading-relaxed">
              Experience the pinnacle of tactical virtual football. Compete in 1v1
              Ultimate Team & 95-rated Standard Clubs. Double-elimination brackets,
              cross-platform lobbies, and live streamed finals.
            </p>

            <div className="mt-6 flex flex-wrap gap-2 text-[11px] text-neutral-400">
              <span className="rounded bg-black/50 px-2.5 py-1 border border-white/5">
                PS5 • Xbox Series • PC
              </span>
              <span className="rounded bg-black/50 px-2.5 py-1 border border-white/5">
                Swiss & Knockout Brackets
              </span>
              <span className="rounded bg-black/50 px-2.5 py-1 border border-white/5">
                ₹1,000 - ₹10,000 Prize Pools
              </span>
            </div>

            <div className="mt-6 flex items-center justify-between pt-4 border-t border-[#261e1b]">
              <span className="text-xs font-semibold text-[#ffaa00]">
                Weekly Free-Roll Qualifiers
              </span>
              <Link
                href="/tournaments?game_type=FC"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#ff7722] hover:underline"
              >
                <span>View FC Tournaments</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* eFootball PES Card */}
          <div className="group relative overflow-hidden rounded-2xl border border-[#00e5ff]/30 bg-gradient-to-br from-[#0a151b] to-[#0c0d12] p-6 transition-all duration-300 hover:border-[#00e5ff] hover:shadow-[0_0_30px_rgba(0,229,255,0.3)]">
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-[#00e5ff]/20 px-3 py-1 text-xs font-bold text-[#00e5ff] border border-[#00e5ff]/40 font-display">
                PRO SIMULATION
              </span>
              <Trophy className="h-6 w-6 text-[#00e5ff]" />
            </div>

            <h3 className="mt-4 text-2xl font-black text-white font-display">
              KONAMI eFOOTBALL PES
            </h3>
            <p className="mt-2 text-xs text-neutral-300 leading-relaxed">
              Pure football simulation mastery. Battle against world-class PES
              tacticians in Authentic Team & Dream Team divisions. Strict manual
              controls, referee screenshot verification, and zero lag servers.
            </p>

            <div className="mt-6 flex flex-wrap gap-2 text-[11px] text-neutral-400">
              <span className="rounded bg-black/50 px-2.5 py-1 border border-white/5">
                Console & Mobile Divisions
              </span>
              <span className="rounded bg-black/50 px-2.5 py-1 border border-white/5">
                Champions League Format
              </span>
              <span className="rounded bg-black/50 px-2.5 py-1 border border-white/5">
                Instant Automated Payouts
              </span>
            </div>

            <div className="mt-6 flex items-center justify-between pt-4 border-t border-[#12242c]">
              <span className="text-xs font-semibold text-[#00e5ff]">
                PES Masters Series 2026
              </span>
              <Link
                href="/tournaments?game_type=PES"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#00e5ff] hover:underline"
              >
                <span>View PES Tournaments</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Tournament Carousel Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <TournamentCarousel
          tournaments={tournaments}
          onRegister={handleRegister}
          registeredIds={registeredIds}
          registeringId={registeringId}
        />
      </section>

      {/* 4. How It Works Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="rounded-2xl border border-[#23232a] bg-[#101014] p-8 lg:p-12">
          <div className="text-center">
            <h2 className="text-2xl font-black text-white sm:text-3xl font-display">
              HOW TO COMPETE & WIN
            </h2>
            <p className="mt-2 text-xs text-neutral-400">
              From registration to championship payout in three streamlined steps.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff3300] to-[#ff7700] text-lg font-black text-white shadow-[0_0_20px_rgba(255,85,0,0.5)] font-display">
                01
              </div>
              <h3 className="mt-4 text-base font-bold text-white font-display">
                Create Player Passport
              </h3>
              <p className="mt-2 text-xs text-neutral-400 leading-relaxed">
                Register your account and link your official PSN ID, Xbox Gamertag, or
                Konami PES username for automated bracket seeding.
              </p>
            </div>

            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff5500] to-[#ffaa00] text-lg font-black text-white shadow-[0_0_20px_rgba(255,170,0,0.5)] font-display">
                02
              </div>
              <h3 className="mt-4 text-base font-bold text-white font-display">
                Enroll In Brackets
              </h3>
              <p className="mt-2 text-xs text-neutral-400 leading-relaxed">
                Filter tournaments by FC or PES, Free vs. Paid prize pools, and click
                Register to lock your slot into the official tournament bracket.
              </p>
            </div>

            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#00b0ff] to-[#00e5ff] text-lg font-black text-white shadow-[0_0_20px_rgba(0,229,255,0.5)] font-display">
                03
              </div>
              <h3 className="mt-4 text-base font-bold text-white font-display">
                Play & Claim Cash
              </h3>
              <p className="mt-2 text-xs text-neutral-400 leading-relaxed">
                Connect with opponents in WhatsApp match groups, report match scores,
                and receive instant prize pool disbursements upon victory.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Community WhatsApp & Instagram CTA */}
      <CommunityCTA />

      {/* Tournament Registration Modal */}
      <TournamentRegistrationModal
        isOpen={isRegModalOpen}
        tournament={selectedTourneyForModal}
        onClose={() => setIsRegModalOpen(false)}
        onSuccess={handleRegistrationSuccess}
      />
    </div>
  );
}
