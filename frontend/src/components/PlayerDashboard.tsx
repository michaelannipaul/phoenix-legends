"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { tournamentApi, matchApi, auctionApi, formatErrorMessage } from "@/lib/apiClient";
import {
  Tournament,
  Registration,
  MatchFixture,
  CaptainAssignment,
} from "@/types";
import TournamentRegistrationModal from "@/components/TournamentRegistrationModal";
import PlayerProfileCard from "@/components/PlayerProfileCard";
import {
  User,
  Gamepad2,
  Trophy,
  Calendar,
  Clock,
  ArrowRight,
  Shield,
  ShieldCheck,
  RotateCcw,
  Flame,
  CheckCircle2,
  AlertCircle,
  Phone,
  Sparkles,
  Zap,
  Gavel,
  Coins,
  Crown,
} from "lucide-react";

export const PlayerDashboard: React.FC = () => {
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading, updateUser } = useAuth();

  // Strict Authentication Guard
  useEffect(() => {
    if (!authLoading && (!isAuthenticated || !user)) {
      router.replace("/login");
    }
  }, [authLoading, isAuthenticated, user, router]);

  // Data states
  const [upcomingTournaments, setUpcomingTournaments] = useState<Tournament[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [myMatches, setMyMatches] = useState<MatchFixture[]>([]);
  const [captainAssignments, setCaptainAssignments] = useState<CaptainAssignment[]>([]);

  // Loading states
  const [isLoadingRegs, setIsLoadingRegs] = useState<boolean>(true);
  const [isLoadingTourneys, setIsLoadingTourneys] = useState<boolean>(true);
  const [registeringTourneyId, setRegisteringTourneyId] = useState<number | null>(null);

  // 1-Click modal state
  const [modalTourney, setModalTourney] = useState<Tournament | null>(null);
  const [customGameId, setCustomGameId] = useState<string>("");
  const [customWhatsapp, setCustomWhatsapp] = useState<string>("");

  // Feedback states
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  // Editable profile state
  const [editName, setEditName] = useState(user?.name || "");

  useEffect(() => {
    if (user?.name) {
      setEditName(user.name);
    }
  }, [user?.name]);

  const handleNameUpdate = async () => {
    try {
      const res = await fetch("https://phoenix-legends.onrender.com/api/users/update-name", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target_email: user?.email, new_name: editName })
      });
      if (res.ok) {
        // Update local session storage (localStorage) so reloaded components read the fresh name
        try {
          const storedUser = localStorage.getItem("phoenix_user");
          if (storedUser) {
            const parsed = JSON.parse(storedUser);
            parsed.name = editName;
            localStorage.setItem("phoenix_user", JSON.stringify(parsed));
          } else if (user) {
            localStorage.setItem("phoenix_user", JSON.stringify({ ...user, name: editName }));
          }
        } catch (storageErr) {
          console.error("Failed to update user in localStorage", storageErr);
        }

        // Update in-memory AuthContext user state immediately
        updateUser({ name: editName });

        alert("Name updated successfully!");
        window.location.reload(); // Forces the UI to fetch the fresh name
      }
    } catch (err) {
      alert("Failed to update name.");
    }
  };

  // Fetch registrations & player's matches & captain assignments
  const fetchPlayerData = useCallback(async () => {
    setIsLoadingRegs(true);
    try {
      const [regs, matches, assignments] = await Promise.all([
        tournamentApi.getMyRegistrations(),
        matchApi.getMyMatches(user?.id),
        auctionApi.getMyCaptainAssignments().catch(() => [] as CaptainAssignment[]),
      ]);
      setRegistrations(regs);
      setMyMatches(matches);
      setCaptainAssignments(assignments || []);
    } catch {
      // Fallback
    } finally {
      setIsLoadingRegs(false);
    }
  }, [user?.id]);

  // Fetch upcoming tournaments for 1-click registration
  const fetchUpcomingTournaments = useCallback(async () => {
    setIsLoadingTourneys(true);
    try {
      const data = await tournamentApi.getAll();
      setUpcomingTournaments(
        data.filter(
          (t) => !t.is_deleted && (t.status || "").toUpperCase() === "UPCOMING"
        )
      );
    } catch {
      // Fallback
    } finally {
      setIsLoadingTourneys(false);
    }
  }, []);

  useEffect(() => {
    fetchPlayerData();
    fetchUpcomingTournaments();
  }, [fetchPlayerData, fetchUpcomingTournaments]);

  // Pre-fill user profile info when opening 1-click registration modal
  const openOneClickModal = (tourney: Tournament) => {
    setModalTourney(tourney);
    setCustomGameId(user?.game_id || "PSN: Competitor");
    setCustomWhatsapp(user?.whatsapp_number || user?.whatsapp || "");
    setFeedbackError(null);
  };

  // Perform 1-Click Registration
  const handleConfirmRegistration = async (tourneyId: number) => {
    setRegisteringTourneyId(tourneyId);
    setFeedbackError(null);
    setFeedbackSuccess(null);

    try {
      await tournamentApi.register(tourneyId, {
        game_id: customGameId.trim() || user?.game_id || undefined,
        whatsapp: customWhatsapp.trim() || user?.whatsapp_number || undefined,
      });

      setFeedbackSuccess(
        `Successfully enrolled into "${modalTourney?.title || "Tournament"}"! Your slot is confirmed.`
      );
      setModalTourney(null);
      await Promise.all([fetchPlayerData(), fetchUpcomingTournaments()]);
    } catch (err: unknown) {
      setFeedbackError(
        formatErrorMessage(err, "Registration failed. Please check your network.")
      );
    } finally {
      setRegisteringTourneyId(null);
    }
  };

  const registeredTournamentIds = new Set(registrations.map((r) => r.tournament_id));

  return (
    <div className="w-full space-y-8 animate-fade-in">
      {/* 1. Player Profile Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#26262e] bg-black/40 backdrop-blur-md p-6 sm:p-8 shadow-[0_10px_40px_rgba(0,0,0,0.8)]">
        <div className="pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full bg-[#ff5500]/20 blur-3xl" />

        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff3300] to-[#ff7700] text-2xl font-black text-white shadow-[0_0_25px_rgba(255,85,0,0.5)] font-display">
              {(user?.name || user?.username || "PL").slice(0, 2).toUpperCase()}
              <div className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black border border-emerald-500">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-white font-display">
                  {user?.name || user?.username || "Competitor"}
                </h1>
                <span className="rounded-md bg-[#ff5500]/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#ff7722] border border-[#ff5500]/40 font-display">
                  {user?.role}
                </span>
                {user?.is_verified && (
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/40">
                    Verified Competitor
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-neutral-400">
                <span className="flex items-center gap-1 text-white font-semibold">
                  <Gamepad2 className="h-3.5 w-3.5 text-[#00e5ff]" />
                  {user?.game_id || "PSN: Not Linked"}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5 text-emerald-400" />
                  {user?.whatsapp_number || user?.whatsapp || "WhatsApp Linked"}
                </span>
                <span>•</span>
                <span>{user?.email}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                fetchPlayerData();
                fetchUpcomingTournaments();
              }}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 backdrop-blur-sm px-3.5 py-2 text-xs font-semibold text-neutral-300 transition-colors hover:border-[#ff5500]/50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Sync Passport</span>
            </button>
            <Link
              href="/tournaments"
              className="flex items-center gap-1.5 rounded-lg bg-[#ff5500] px-4 py-2 text-xs font-bold text-white shadow-[0_0_15px_rgba(255,85,0,0.35)] hover:bg-[#ff6611] transition-all font-display"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Explore All</span>
            </Link>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="mt-6 grid grid-cols-2 gap-3 pt-6 border-t border-[#1e1e24] sm:grid-cols-4">
          <div className="rounded-xl bg-black/30 backdrop-blur-sm p-3 border border-[#222228]">
            <div className="text-[11px] font-semibold text-neutral-400 uppercase">
              Enrolled Brackets
            </div>
            <div className="mt-0.5 text-xl font-black text-white font-display">
              {registrations.length}
            </div>
          </div>

          <div className="rounded-xl bg-black/30 backdrop-blur-sm p-3 border border-[#222228]">
            <div className="text-[11px] font-semibold text-neutral-400 uppercase">
              Scheduled Matches
            </div>
            <div className="mt-0.5 text-xl font-black text-emerald-400 font-display">
              {myMatches.length}
            </div>
          </div>

          <div className="rounded-xl bg-black/30 backdrop-blur-sm p-3 border border-[#222228]">
            <div className="text-[11px] font-semibold text-neutral-400 uppercase">
              Upcoming Events
            </div>
            <div className="mt-0.5 text-xl font-black text-[#ffaa00] font-display">
              {upcomingTournaments.length}
            </div>
          </div>

          <div className="rounded-xl bg-black/30 backdrop-blur-sm p-3 border border-[#222228]">
            <div className="text-[11px] font-semibold text-neutral-400 uppercase">
              Fair-Play Standing
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-xl font-black text-cyan-400 font-display">
              <Shield className="h-4 w-4" />
              Tier 1
            </div>
          </div>
        </div>
      </div>

      {/* Player Community Profile Card & Multi-Game Credentials */}
      {user && (
        <PlayerProfileCard
          user={user}
          onUserUpdated={(updated) => updateUser(updated)}
        />
      )}

      {/* Franchise Captain Assignment High-Visibility Banner */}
      {captainAssignments.length > 0 && (
        <div className="space-y-3">
          {captainAssignments.map((ca) => (
            <div
              key={ca.franchise_id}
              className="relative overflow-hidden rounded-2xl border-2 border-amber-500/70 bg-gradient-to-r from-amber-950/70 via-black to-neutral-950 p-5 sm:p-6 shadow-[0_0_35px_rgba(245,158,11,0.25)] animate-fade-in"
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-black shadow-lg shadow-amber-500/30">
                    <Crown className="h-7 w-7 text-black stroke-[2.5]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-amber-500/20 border border-amber-500/50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
                        OFFICIAL FRANCHISE CAPTAIN
                      </span>
                      <span className="text-xs font-mono font-bold text-neutral-400">
                        {ca.short_code}
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-black text-white font-display mt-0.5">
                      {ca.team_name}
                    </h2>
                    <p className="text-xs text-neutral-300 mt-1 flex flex-wrap items-center gap-2">
                      <span>Tournament: <strong className="text-white">{ca.tournament_name}</strong></span>
                      <span>•</span>
                      <span className="flex items-center gap-1 text-emerald-400 font-bold font-mono">
                        <Coins className="h-3.5 w-3.5" />
                        Purse: ₹{Number(ca.purse_balance).toFixed(2)} Cr
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <Link
                    href={`/tournaments/${ca.tournament_id}/live-auction`}
                    className="flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 px-5 py-3 font-display text-xs font-black uppercase tracking-wider text-black shadow-lg shadow-orange-500/30 transition-all hover:brightness-110 active:scale-[0.98]"
                  >
                    <Gavel className="h-4 w-4" />
                    <span>Open Live Auction Floor</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Global Alerts */}
      {feedbackSuccess && (
        <div
          role="status"
          className="p-4 rounded-xl bg-green-950/40 border border-green-500/50 flex items-center justify-between text-green-300 text-sm animate-fade-in"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-green-400" />
            <span>{feedbackSuccess}</span>
          </div>
          <button onClick={() => setFeedbackSuccess(null)} className="text-xs text-green-400 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {feedbackError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-950/40 border border-red-500/50 flex items-center justify-between text-red-300 text-sm animate-shake"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
            <span>{feedbackError}</span>
          </div>
          <button onClick={() => setFeedbackError(null)} className="text-xs text-red-400 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* 2. ONE-CLICK TOURNAMENT REGISTRATION SECTION                        */}
      {/* =================================================================== */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-[#ff5500]" />
            <h2 className="text-xl font-bold text-white font-display">
              One-Click Tournament Enrollment
            </h2>
          </div>
          <span className="text-xs text-neutral-400">
            Auto-fills your linked Game ID and WhatsApp number
          </span>
        </div>

        {isLoadingTourneys ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-40 rounded-xl bg-black/40 backdrop-blur-md border border-[#222228] animate-pulse" />
            ))}
          </div>
        ) : upcomingTournaments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#262630] bg-black/30 backdrop-blur-sm p-6 text-center text-neutral-400">
            No upcoming tournaments currently scheduled. Check back soon!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {upcomingTournaments.map((t) => {
              const isEnrolled = registeredTournamentIds.has(t.id);

              return (
                <div
                  key={t.id}
                  className="rounded-2xl border border-[#25252f] bg-black/40 backdrop-blur-md p-5 flex flex-col justify-between hover:border-[#ff5500]/50 transition-all shadow-lg"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded px-2 py-0.5 text-[10px] font-bold text-[#ff7722] bg-[#ff5500]/15 border border-[#ff5500]/30 font-display">
                        {t.game_type}
                      </span>
                      <span className="rounded px-2 py-0.5 text-[10px] font-bold text-cyan-400 bg-cyan-950/40 border border-cyan-500/30 font-display">
                        {t.format_type || "Knockout"}
                      </span>
                    </div>

                    <h3 className="mt-3 text-base font-bold font-display text-white line-clamp-1">{t.title}</h3>

                    <div className="mt-3 flex items-center justify-between text-xs text-neutral-400 pt-2 border-t border-[#1e1e24]">
                      <span>
                        Prize: <strong className="text-emerald-400 font-display">₹{t.prize_pool.toLocaleString('en-IN')}</strong>
                      </span>
                      <span>
                        Entry: <strong className="text-white">{t.entry_fee === 0 ? "FREE" : `₹${t.entry_fee.toLocaleString('en-IN')}`}</strong>
                      </span>
                      <span>
                        Players: <strong className="text-[#ff5500]">{t.registered_players_count || 0}</strong>
                      </span>
                    </div>

                    <div className="mt-2 text-[11px] text-neutral-500 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Starts {new Date(t.start_date).toLocaleDateString()}</span>
                    </div>
                  </div>

                  {t.is_auction && (
                    <Link
                      href={`/tournaments/${t.id}/live-auction`}
                      className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-500/20 py-2 text-xs font-black uppercase text-amber-300 transition-all hover:bg-amber-500 hover:text-black shadow-lg shadow-amber-500/15"
                    >
                      <Gavel className="h-3.5 w-3.5" />
                      <span>Enter Live Auction</span>
                    </Link>
                  )}

                  <div className="mt-4 pt-3 border-t border-[#1e1e24] flex items-center justify-between gap-2">
                    {isEnrolled ? (
                      <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        Slot Confirmed
                      </span>
                    ) : (
                      <button
                        type="button"
                        id={`player-reg-btn-${t.id}`}
                        onClick={() => setModalTourney(t)}
                        className="w-full py-2 px-3 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] text-white font-display font-semibold text-xs tracking-wider uppercase transition-all shadow-md shadow-orange-950/40 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Register Entry</span>
                      </button>
                    )}

                    <Link
                      href={`/tournaments/${t.id}`}
                      className="text-xs font-semibold text-neutral-400 hover:text-white flex items-center gap-0.5 whitespace-nowrap"
                    >
                      <span>Draws</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* 3. ACTIVE REGISTERED TOURNAMENTS SECTION                            */}
      {/* =================================================================== */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[#ffaa00]" />
            <h2 className="text-xl font-bold text-white font-display">
              My Active Tournament Slots ({registrations.length})
            </h2>
          </div>
        </div>

        {isLoadingRegs ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-32 rounded-xl bg-black/40 backdrop-blur-md border border-[#222228] animate-pulse" />
            ))}
          </div>
        ) : registrations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#262630] bg-black/30 backdrop-blur-sm p-8 text-center">
            <Trophy className="mx-auto h-10 w-10 text-neutral-600 mb-2" />
            <h3 className="text-base font-bold text-white font-display">No Registered Slots Yet</h3>
            <p className="mt-1 text-xs text-neutral-400">
              Use the 1-Click Enrollment section above to claim your competition slot!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {registrations.map((reg) => {
              const tourney = reg.tournament;
              const formattedDate = reg.registration_date
                ? new Date(reg.registration_date).toLocaleDateString()
                : "Confirmed";

              return (
                <div
                  key={reg.id}
                  className="rounded-xl border border-[#26262f] bg-black/40 backdrop-blur-md p-5 flex flex-col justify-between hover:border-[#ff5500]/50 transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded px-2 py-0.5 text-[10px] font-bold text-[#ff7722] bg-[#ff5500]/15 border border-[#ff5500]/30 font-display">
                        {tourney?.game_type || "EA FC / PES"}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${reg.payment_status === "free"
                          ? "bg-emerald-950/70 text-emerald-400 border border-emerald-500/30"
                          : "bg-amber-950/70 text-amber-400 border border-amber-500/30"
                          }`}
                      >
                        Payment: {reg.payment_status}
                      </span>
                    </div>

                    <h3 className="mt-3 text-base font-bold text-white font-display">
                      {tourney?.title || `Tournament #${reg.tournament_id}`}
                    </h3>

                    <div className="mt-2 flex items-center gap-4 text-xs text-neutral-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-neutral-500" />
                        Registered: {formattedDate}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-neutral-500" />
                        Status: {tourney?.status || "Upcoming"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#1e1e24] flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Passport Registered
                    </span>
                    <Link
                      href={`/tournaments/${reg.tournament_id}`}
                      className="text-xs font-bold text-[#ff7722] hover:underline flex items-center gap-1"
                    >
                      <span>View Live Draws</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* 4. MY MATCHES & SCHEDULED DRAWS SECTION                             */}
      {/* =================================================================== */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-5 w-5 text-[#00e5ff]" />
            <h2 className="text-xl font-bold text-white font-display">
              My Scheduled Matches & Draws ({myMatches.length})
            </h2>
          </div>
          <span className="text-xs text-neutral-400">
            Head-to-head fixtures from tournament referees
          </span>
        </div>

        {myMatches.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#262630] bg-black/30 backdrop-blur-sm p-6 text-center text-neutral-400">
            No scheduled match fixtures assigned yet. Once tournament brackets are generated, your matches will appear here.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myMatches.map((m) => {
              const isP1 = m.player1_id === user?.id;
              const opponent = isP1 ? m.player2 : m.player1;
              const myScore = isP1 ? m.player1_score : m.player2_score;
              const opScore = isP1 ? m.player2_score : m.player1_score;

              return (
                <div key={m.id} className="p-4 rounded-xl border border-[#25252f] bg-black/40 backdrop-blur-md space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-display font-bold text-[#ff5500] uppercase text-[11px]">
                      {m.stage} • Match #{m.id}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${m.is_completed
                        ? "bg-emerald-950/70 text-emerald-400 border border-emerald-500/30"
                        : "bg-amber-950/70 text-amber-400 border border-amber-500/30"
                        }`}
                    >
                      {m.is_completed ? "Finished" : "Scheduled"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-4 py-2 border-y border-[#1e1e24]">
                    <div>
                      <p className="text-xs text-neutral-400">You</p>
                      <p className="font-bold text-white text-sm">
                        {(isP1 ? m.player1_display_name : m.player2_display_name) || user?.name || user?.username || "You"}
                      </p>
                    </div>

                    <div className="px-3 py-1 bg-black/50 rounded-lg border border-[#222228] font-mono font-bold text-lg text-white">
                      {myScore} : {opScore}
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-neutral-400">Opponent</p>
                      <p className="font-bold text-white text-sm">
                        {(isP1 ? m.player2_display_name : m.player1_display_name) || opponent?.name || opponent?.username || `Player #${isP1 ? m.player2_id : m.player1_id}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-[11px] text-neutral-500">
                      Opponent ID: {opponent?.game_id || "Gamer ID: N/A"}
                    </span>
                    <Link
                      href={`/tournaments/${m.tournament_id}`}
                      className="text-[#ff7722] hover:underline font-semibold"
                    >
                      Standings Table →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* TOURNAMENT REGISTRATION MODAL                                       */}
      {/* =================================================================== */}
      <TournamentRegistrationModal
        isOpen={!!modalTourney}
        tournament={modalTourney}
        onClose={() => setModalTourney(null)}
        onSuccess={async () => {
          setFeedbackSuccess(
            `Successfully registered into "${modalTourney?.title || "Tournament"}"! Your slot is confirmed.`
          );
          setModalTourney(null);
          await Promise.all([fetchPlayerData(), fetchUpcomingTournaments()]);
        }}
      />

      {/* Profile Management Section */}
      <div className="flex flex-col gap-4 mt-6 max-w-md">
        <div>
          <label className="text-gray-400 text-sm">Display Name</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="p-2 bg-gray-800 text-white rounded w-full"
            />
            <button
              onClick={handleNameUpdate}
              className="bg-blue-600 px-4 rounded font-bold hover:bg-blue-500"
            >
              Save
            </button>
          </div>
        </div>
        <div>
          <label className="text-gray-400 text-sm">Email (Locked)</label>
          <input
            type="text"
            value={user?.email || ""}
            disabled
            className="p-2 bg-gray-900 text-gray-600 rounded w-full cursor-not-allowed"
          />
        </div>
        <div>
          <label className="text-gray-400 text-sm">Phone (Locked)</label>
          <input
            type="text"
            value={user?.phone || user?.whatsapp_number || ""}
            disabled
            className="p-2 bg-gray-900 text-gray-600 rounded w-full cursor-not-allowed"
          />
        </div>
      </div>
    </div>
  );
};

export default PlayerDashboard;
