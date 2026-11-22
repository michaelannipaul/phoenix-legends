"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { tournamentApi } from "@/lib/apiClient";
import { Tournament, GameType, TournamentStatus } from "@/types";
import { useAuth } from "@/context/AuthContext";
import TournamentCard from "@/components/TournamentCard";
import TournamentRegistrationModal from "@/components/TournamentRegistrationModal";
import {
  Trophy,
  Filter,
  Search,
  RotateCcw,
  Flame,
  CheckCircle2,
  SlidersHorizontal,
  AlertTriangle,
} from "lucide-react";

export default function TournamentsPage() {
  const router = useRouter();
  const { isAuthenticated, openAuthModal } = useAuth();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registeredIds, setRegisteredIds] = useState<number[]>([]);
  const [registeringId, setRegisteringId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [regToast, setRegToast] = useState<string | null>(null);

  // Filter states
  const [selectedGame, setSelectedGame] = useState<"ALL" | GameType>("ALL");
  const [selectedFee, setSelectedFee] = useState<"ALL" | "FREE" | "PAID">("ALL");
  const [selectedStatus, setSelectedStatus] = useState<"ALL" | TournamentStatus>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"DATE" | "PRIZE">("DATE");

  // Helper to ensure only database-driven active public tournaments are shown
  const isPublicTournament = (t: Tournament) => {
    if (t.is_deleted) return false;
    const s = (t.status || "").toUpperCase();
    return s !== "ARCHIVED" && s !== "DRAFT";
  };

  // Load tournaments from backend API
  const fetchTournaments = async () => {
    setIsLoading(true);
    setApiError(null);
    try {
      const data = await tournamentApi.getAll();
      if (data && data.length > 0) {
        setTournaments(data.filter(isPublicTournament));
      } else {
        setTournaments([]);
      }
    } catch (err: any) {
      console.warn("Could not reach backend API:", err);
      setApiError(err?.message || "Failed to load tournament fixtures from server. Please try refreshing.");
      setTournaments([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTournaments();
  }, []);

  // Fetch player's current registrations if authenticated
  useEffect(() => {
    async function loadRegistrations() {
      if (!isAuthenticated) {
        setRegisteredIds([]);
        return;
      }
      try {
        const myRegs = await tournamentApi.getMyRegistrations();
        if (myRegs) {
          setRegisteredIds(myRegs.map((r) => r.tournament_id));
        }
      } catch {
        // Fallback
      }
    }
    loadRegistrations();
  }, [isAuthenticated]);

  const [selectedTourneyForModal, setSelectedTourneyForModal] = useState<Tournament | null>(null);
  const [isRegModalOpen, setIsRegModalOpen] = useState(false);

  // Handle player registration
  const handleRegister = (tournamentId: number) => {
    if (!isAuthenticated) {
      router.push("/signup");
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
    // Update local registration counter
    setTournaments((prev) =>
      prev.map((t) =>
        t.id === tournamentId
          ? { ...t, registered_players_count: t.registered_players_count + 1 }
          : t
      )
    );
    setRegToast("Successfully registered! Check your Dashboard for match timings.");
    setTimeout(() => setRegToast(null), 5000);
  };

  // Client-side filtering & sorting
  const filteredTournaments = useMemo(() => {
    return tournaments
      .filter((t) => {
        // 1. Game filter (FC vs PES)
        if (selectedGame !== "ALL" && t.game_type !== selectedGame) {
          return false;
        }

        // 2. Fee filter (Free vs Paid)
        if (selectedFee === "FREE" && t.entry_fee > 0) {
          return false;
        }
        if (selectedFee === "PAID" && t.entry_fee === 0) {
          return false;
        }

        // 3. Status filter
        if (selectedStatus !== "ALL" && (t.status || "").toUpperCase() !== (selectedStatus || "").toUpperCase()) {
          return false;
        }

        // 4. Search query
        if (searchQuery.trim() !== "") {
          const query = searchQuery.toLowerCase();
          const matchTitle = t.title.toLowerCase().includes(query);
          const matchFormat = t.format?.toLowerCase().includes(query) ?? false;
          if (!matchTitle && !matchFormat) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "PRIZE") {
          return b.prize_pool - a.prize_pool;
        }
        return (
          new Date(a.start_date).getTime() - new Date(b.start_date).getTime()
        );
      });
  }, [
    tournaments,
    selectedGame,
    selectedFee,
    selectedStatus,
    searchQuery,
    sortBy,
  ]);

  const resetFilters = () => {
    setSelectedGame("ALL");
    setSelectedFee("ALL");
    setSelectedStatus("ALL");
    setSearchQuery("");
    setSortBy("DATE");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header Banner */}
      <div className="relative mb-10 overflow-hidden rounded-2xl border border-[#26262e] bg-black/40 backdrop-blur-md p-8 sm:p-10 shadow-[0_10px_40px_rgba(0,0,0,0.8)]">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#ff5500]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-[#00e5ff]/10 blur-3xl" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md bg-[#ff5500]/15 px-3 py-1 text-xs font-bold text-[#ff7722] border border-[#ff5500]/30 font-display">
              <Flame className="h-3.5 w-3.5" />
              OFFICIAL BRACKETS & SCHEDULES
            </div>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-5xl font-display uppercase">
              TOURNAMENTS <span className="text-[#ff5500]">ARENA</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-neutral-400">
              Select your competition title, filter by free entry or high-stakes prize
              pools, and enroll your player passport to claim victory.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="rounded-xl border border-[#23232a] bg-black/40 backdrop-blur-md px-4 py-3 text-center">
              <div className="text-xs text-neutral-400 uppercase font-semibold">
                Available Brackets
              </div>
              <div className="text-2xl font-black text-white font-display">
                {tournaments.length}
              </div>
            </div>
            <div className="rounded-xl border border-[#23232a] bg-black/40 backdrop-blur-md px-4 py-3 text-center">
              <div className="text-xs text-neutral-400 uppercase font-semibold">
                Total Cash Pool
              </div>
              <div className="text-2xl font-black text-[#ffaa00] font-display">
                ₹
                {tournaments
                  .reduce((acc, curr) => acc + curr.prize_pool, 0)
                  .toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Registration Toast Feedback */}
      {regToast && (
        <div className="mb-6 flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/70 p-4 text-sm font-bold text-emerald-300 shadow-[0_0_25px_rgba(16,185,129,0.3)]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            <span>{regToast}</span>
          </div>
          <button
            onClick={() => setRegToast(null)}
            className="text-xs text-emerald-400 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Dynamic Filter Controls Bar */}
      <div className="mb-8 rounded-xl border border-[#222228] bg-black/40 backdrop-blur-md p-4 shadow-[0_4px_25px_rgba(0,0,0,0.5)]">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
          {/* Search Box */}
          <div className="lg:col-span-4 relative">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tournament title or format..."
              className="w-full rounded-lg border border-[#272730] bg-black/50 py-2.5 pr-4 pl-9 text-sm text-white placeholder-neutral-500 focus:border-[#ff5500] focus:outline-none focus:ring-1 focus:ring-[#ff5500]"
            />
          </div>

          {/* Game Type Filter (FC vs PES) */}
          <div className="lg:col-span-3 flex items-center gap-1 rounded-lg bg-black/50 p-1 border border-[#24242c]">
            <button
              onClick={() => setSelectedGame("ALL")}
              className={`flex-1 rounded-md py-1.5 text-xs font-bold transition-all ${
                selectedGame === "ALL"
                  ? "bg-neutral-800 text-white"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              All Titles
            </button>
            <button
              onClick={() => setSelectedGame("FC")}
              className={`flex-1 rounded-md py-1.5 text-xs font-bold transition-all ${
                selectedGame === "FC"
                  ? "bg-[#ff5500] text-white shadow-[0_0_12px_rgba(255,85,0,0.5)]"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              EA FC
            </button>
            <button
              onClick={() => setSelectedGame("PES")}
              className={`flex-1 rounded-md py-1.5 text-xs font-bold transition-all ${
                selectedGame === "PES"
                  ? "bg-[#00e5ff] text-black shadow-[0_0_12px_rgba(0,229,255,0.5)]"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              eFootball
            </button>
          </div>

          {/* Fee Filter (Free vs Paid) */}
          <div className="lg:col-span-3 flex items-center gap-1 rounded-lg bg-black/50 p-1 border border-[#24242c]">
            <button
              onClick={() => setSelectedFee("ALL")}
              className={`flex-1 rounded-md py-1.5 text-xs font-bold transition-all ${
                selectedFee === "ALL"
                  ? "bg-neutral-800 text-white"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              All Fees
            </button>
            <button
              onClick={() => setSelectedFee("FREE")}
              className={`flex-1 rounded-md py-1.5 text-xs font-bold transition-all ${
                selectedFee === "FREE"
                  ? "bg-emerald-600 text-white shadow-[0_0_12px_rgba(16,185,129,0.5)]"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Free Entry
            </button>
            <button
              onClick={() => setSelectedFee("PAID")}
              className={`flex-1 rounded-md py-1.5 text-xs font-bold transition-all ${
                selectedFee === "PAID"
                  ? "bg-[#ff7722] text-white shadow-[0_0_12px_rgba(255,119,34,0.5)]"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Paid Entry
            </button>
          </div>

          {/* Sort By */}
          <div className="lg:col-span-2 flex items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "DATE" | "PRIZE")}
              className="w-full rounded-lg border border-[#272730] bg-black/50 py-2 px-3 text-xs font-semibold text-neutral-300 focus:border-[#ff5500] focus:outline-none"
            >
              <option value="DATE">Sort: Upcoming Date</option>
              <option value="PRIZE">Sort: Highest Prize</option>
            </select>
          </div>
        </div>

        {/* Secondary Filter Row: Status Pills & Active Reset */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#1e1e24] text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-neutral-400 flex items-center gap-1">
              <Filter className="h-3.5 w-3.5" /> Status:
            </span>
            {(["ALL", "upcoming", "ongoing", "completed"] as const).map(
              (status) => (
                <button
                  key={status}
                  onClick={() => setSelectedStatus(status)}
                  className={`rounded-full px-3 py-1 font-semibold uppercase tracking-wider text-[11px] transition-colors ${
                    selectedStatus === status
                      ? "bg-[#ff5500]/20 text-[#ff7722] border border-[#ff5500]/40"
                      : "bg-[#18181f] text-neutral-400 hover:text-white"
                  }`}
                >
                  {status === "ALL" ? "All" : status}
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-4">
            <span className="text-neutral-400">
              Found{" "}
              <strong className="text-white">
                {filteredTournaments.length}
              </strong>{" "}
              competitions
            </span>
            {(selectedGame !== "ALL" ||
              selectedFee !== "ALL" ||
              selectedStatus !== "ALL" ||
              searchQuery !== "") && (
              <button
                onClick={resetFilters}
                className="flex items-center gap-1 text-neutral-400 hover:text-[#ff5500] transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Visible API Connection Error Banner */}
      {apiError && (
        <div className="mb-6 rounded-2xl border border-red-500/50 bg-red-950/80 p-4 text-center text-red-200 flex items-center justify-between shadow-xl">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
            <div className="text-left">
              <p className="font-bold text-sm">Failed to connect to tournament service</p>
              <p className="text-xs text-red-300">{apiError}</p>
            </div>
          </div>
          <button
            onClick={fetchTournaments}
            className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 transition-all shrink-0 cursor-pointer shadow"
          >
            Retry Connection
          </button>
        </div>
      )}

      {/* Tournament Cards Grid */}
      {isLoading ? (
        // Loading Skeletons
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-80 rounded-xl border border-[#222228] bg-[#121215] p-5 animate-pulse flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between">
                  <div className="h-5 w-24 bg-neutral-800 rounded" />
                  <div className="h-5 w-20 bg-neutral-800 rounded" />
                </div>
                <div className="mt-4 h-6 w-3/4 bg-neutral-800 rounded" />
                <div className="mt-2 h-4 w-1/2 bg-neutral-800 rounded" />
                <div className="mt-6 h-16 w-full bg-neutral-900 rounded" />
              </div>
              <div className="h-10 w-full bg-neutral-800 rounded" />
            </div>
          ))}
        </div>
      ) : tournaments.length === 0 ? (
        // Empty State when API fails or returns empty
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#222228] bg-black/40 backdrop-blur-md p-12 text-center shadow-[0_4px_25px_rgba(0,0,0,0.5)]">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-neutral-900 text-[#ff5500] border border-[#2a2a35]">
            <Trophy className="h-8 w-8" />
          </div>
          <h3 className="mt-4 text-xl font-bold text-white font-display uppercase tracking-wide">
            No active tournaments found at this time
          </h3>
          <p className="mt-2 max-w-md text-sm text-neutral-400">
            There are currently no active tournaments available. New competitions and brackets are scheduled regularly, so please check back soon!
          </p>
          <button
            onClick={fetchTournaments}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#ff5500] px-5 py-2.5 text-xs font-bold text-white shadow-[0_0_15px_rgba(255,85,0,0.4)] transition-all hover:bg-[#ff6611]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Refresh Tournaments
          </button>
        </div>
      ) : filteredTournaments.length === 0 ? (
        // Empty Search Results State
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-800 bg-[#111116] p-12 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-neutral-900 text-neutral-500">
            <SlidersHorizontal className="h-8 w-8" />
          </div>
          <h3 className="mt-4 text-xl font-bold text-white font-display">
            No Tournaments Found
          </h3>
          <p className="mt-2 max-w-sm text-xs text-neutral-400">
            We couldn't find any tournaments matching your active filters. Try
            adjusting the title search or selecting All Games / All Fees.
          </p>
          <button
            onClick={resetFilters}
            className="mt-6 rounded-lg bg-[#ff5500] px-5 py-2.5 text-xs font-bold text-white shadow-[0_0_15px_rgba(255,85,0,0.4)] transition-all hover:bg-[#ff6611]"
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        // Dynamic Grid
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredTournaments.map((tournament) => (
            <TournamentCard
              key={tournament.id}
              tournament={tournament}
              onRegister={handleRegister}
              isRegistered={registeredIds.includes(tournament.id)}
              isRegistering={registeringId === tournament.id}
            />
          ))}
        </div>
      )}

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
