"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { tournamentApi, matchApi, announcementApi, formatErrorMessage } from "@/lib/apiClient";
import {
  Tournament,
  MatchFixture,
  Announcement,
  TournamentStandings,
  Registration,
  TournamentStats,
} from "@/types";
import {
  Trophy,
  Gamepad2,
  Calendar,
  Users,
  Megaphone,
  Layers,
  ArrowLeft,
  RotateCw,
  Edit3,
  Save,
  CheckCircle2,
  AlertCircle,
  Shield,
  Radio,
  Flame,
  Sparkles,
  Eye,
  FileText,
  BarChart3,
  Gavel,
  Settings,
  GitBranch,
  BookOpen,
  Download,
  ExternalLink,
  ScrollText,
} from "lucide-react";
import TournamentRegistrationModal from "@/components/TournamentRegistrationModal";
import RosterDocumentModal from "@/components/RosterDocumentModal";
import AuctionAdminModal from "@/components/AuctionAdminModal";
import KnockoutBracket from "@/components/KnockoutBracket";
import MatchDetails from "@/components/MatchDetails";
import LoadingSpinner from "@/components/LoadingSpinner";
import StandingsTable from "@/components/StandingsTable";
import TournamentStatistics from "@/components/TournamentStatistics";

interface TournamentDetailsClientProps {
  tournamentId: number;
  initialTournament?: Tournament | null;
}

export const TournamentDetailsClient: React.FC<TournamentDetailsClientProps> = ({
  tournamentId,
  initialTournament,
}) => {
  const router = useRouter();
  const { user, isAdmin, isAuthenticated } = useAuth();

  // Tab state
  const [activeTab, setActiveTab] = useState<"standings" | "overview" | "fixtures" | "bracket" | "statistics" | "announcements" | "roster">("standings");
  const [selectedMatchDetailsId, setSelectedMatchDetailsId] = useState<number | null>(null);

  // Data states
  const [tournament, setTournament] = useState<Tournament | null>(initialTournament || null);
  const [standings, setStandings] = useState<TournamentStandings | null>(null);
  const [fixtures, setFixtures] = useState<MatchFixture[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [myReg, setMyReg] = useState<Registration | null>(null);
  const [stats, setStats] = useState<TournamentStats | null>(null);

  // Modal states
  const [isRegModalOpen, setIsRegModalOpen] = useState(false);
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [isAuctionModalOpen, setIsAuctionModalOpen] = useState(false);

  // Loading states
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  // Notifications
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Admin inline score edit
  const [editingFixtureId, setEditingFixtureId] = useState<number | null>(null);
  const [editScore1, setEditScore1] = useState<number>(0);
  const [editScore2, setEditScore2] = useState<number>(0);

  // Admin inline announcement post
  const [adminNotice, setAdminNotice] = useState<string>("");

  // Fixture stage filter
  const [selectedStage, setSelectedStage] = useState<string>("all");

  const clearMessages = () => {
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  // Fetch full tournament dataset
  const fetchAllData = useCallback(async () => {
    setLoading(true);
    try {
      const [tData, standData, fixData, annData, regData, statsData, myRegsData] = await Promise.all([
        tournamentApi.getById(tournamentId),
        matchApi.getStandings(tournamentId).catch(() => null),
        matchApi.getFixtures(tournamentId).catch(() => []),
        announcementApi.getAll(tournamentId).catch(() => []),
        tournamentApi.getRegistrations(tournamentId).catch(() => []),
        matchApi.getStats(tournamentId).catch(() => null),
        isAuthenticated ? tournamentApi.getMyRegistrations().catch(() => []) : Promise.resolve([]),
      ]);

      setTournament(tData);
      setStandings(standData);
      setFixtures(fixData);
      setAnnouncements(annData);
      setRegistrations(regData);
      setStats(statsData);
      setMyReg(myRegsData.find((r) => r.tournament_id === tournamentId) || null);
    } catch {
      setErrorMsg("Failed to load tournament data. Please verify connection.");
    } finally {
      setLoading(false);
    }
  }, [tournamentId, isAuthenticated]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // Admin: Save updated match score
  const handleSaveScore = async (fixtureId: number) => {
    clearMessages();
    setActionLoading(true);
    try {
      await matchApi.updateScore(fixtureId, {
        player1_score: Number(editScore1),
        player2_score: Number(editScore2),
        is_completed: true,
      });

      setSuccessMsg(`Live score updated: ${editScore1} - ${editScore2}. Standings refreshed!`);
      setEditingFixtureId(null);
      // Refresh fixtures and live standings immediately
      const [updatedFixtures, updatedStandings] = await Promise.all([
        matchApi.getFixtures(tournamentId),
        matchApi.getStandings(tournamentId),
      ]);
      setFixtures(updatedFixtures);
      setStandings(updatedStandings);
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to update match score."));
    } finally {
      setActionLoading(false);
    }
  };

  // Admin: Auto-generate fixtures
  const handleGenerateFixtures = async () => {
    clearMessages();
    setActionLoading(true);
    try {
      const gen = await matchApi.generateFixtures(tournamentId);
      setSuccessMsg(`Generated ${gen.length} match fixtures based on ${tournament?.format_type || "format"}!`);
      fetchAllData();
    } catch (err: unknown) {
      setErrorMsg(
        formatErrorMessage(
          err,
          "Failed to generate fixtures. Ensure at least 2 players are registered."
        )
      );
    } finally {
      setActionLoading(false);
    }
  };

  // Admin: Post announcement to this tournament
  const handlePostNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    if (!adminNotice.trim()) return;

    setActionLoading(true);
    try {
      await announcementApi.create({
        message: adminNotice.trim(),
        tournament_id: tournamentId,
      });
      setSuccessMsg("Tournament announcement transmitted to all spectators!");
      setAdminNotice("");
      const updated = await announcementApi.getAll(tournamentId);
      setAnnouncements(updated);
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to broadcast notice."));
    } finally {
      setActionLoading(false);
    }
  };

  // Unique list of stages in fixtures
  const stages = Array.from(new Set(fixtures.map((f) => f.stage))).filter(Boolean);

  const filteredFixtures =
    selectedStage === "all" ? fixtures : fixtures.filter((f) => f.stage === selectedStage);

  const isUserRegistered =
    registrations.some((r) => r.user_id === user?.id) ||
    Boolean(myReg && ["free", "completed", "paid"].includes((myReg.payment_status || "").toLowerCase()));
  const isPaymentPending = Boolean(myReg && (myReg.payment_status || "").toLowerCase() === "pending");
  const isPaymentRejected = Boolean(myReg && (myReg.payment_status || "").toLowerCase() === "failed");
  const normalizedStatus = (tournament?.status || "UPCOMING").toUpperCase();

  if (loading && !tournament) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner
          size="lg"
          variant="football"
          label="LOADING TOURNAMENT ARENA..."
        />
      </div>
    );
  }

  if (!tournament || (!isAdmin && (tournament.is_deleted || normalizedStatus === "ARCHIVED" || normalizedStatus === "DRAFT"))) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center text-center p-6">
        <h1 className="text-3xl font-display font-bold text-red-500">TOURNAMENT UNAVAILABLE</h1>
        <p className="text-neutral-400 mt-2 text-sm">This competition is currently archived, in draft mode, or unavailable to the public.</p>
        <Link href="/tournaments" className="mt-4 px-4 py-2 bg-[#ff5500] text-white text-xs font-bold rounded-lg font-display uppercase tracking-wider">
          Back to Tournaments
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-fade-in pb-16">
      {/* Navigation Breadcrumb */}
      <div className="flex items-center justify-between">
        <Link
          href="/tournaments"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Tournaments
        </Link>

        <div className="flex items-center gap-2">
          {/* Spectator badge indicator */}
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#181820] border border-[#2b2b36] text-[11px] font-semibold text-cyan-400">
            <Eye className="w-3.5 h-3.5 text-cyan-400" />
            <span>Spectator Broadcast Mode</span>
          </span>

          {isAdmin && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-950/60 border border-red-500/40 text-[11px] font-bold text-red-400 uppercase tracking-wider">
              <Shield className="w-3.5 h-3.5 text-red-400" />
              <span>Admin Editor Active</span>
            </span>
          )}
        </div>
      </div>

      {/* Admin Action Bar (Only visible to Administrators) */}
      {isAdmin && (
        <div className="p-4 rounded-xl border border-red-500/30 bg-red-950/20 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-red-500/20 text-red-400">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold font-display text-white uppercase tracking-wider">
                ADMINISTRATION CONTROLS
              </p>
              <p className="text-[11px] text-neutral-400">
                You can auto-generate bracket pairings and update live scores inline.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {tournament?.is_auction && (
              <>
                <Link
                  href={`/tournaments/${tournament.id}/live-auction`}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-md shadow-amber-500/20"
                >
                  <Gavel className="w-3.5 h-3.5" />
                  <span>Enter Live Auction</span>
                </Link>
                <button
                  onClick={() => setIsAuctionModalOpen(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 hover:bg-amber-500/25 text-amber-400 font-display text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-md"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Auction Console</span>
                </button>
              </>
            )}
            <button
              onClick={handleGenerateFixtures}
              disabled={actionLoading}
              className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] text-white font-display text-xs font-bold uppercase tracking-wider shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {actionLoading ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{actionLoading ? "Generating Draws..." : "Generate Bracket Draws"}</span>
            </button>
            <button
              onClick={fetchAllData}
              className="p-1.5 rounded-lg bg-[#181820] border border-[#2d2d38] text-neutral-300 hover:text-white"
              title="Refresh"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Notifications */}
      {successMsg && (
        <div className="p-4 rounded-xl bg-green-950/40 border border-green-500/50 flex items-center justify-between text-green-300 text-sm">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-400" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-xs text-green-400 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-950/40 border border-red-500/50 flex items-center justify-between text-red-300 text-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-xs text-red-400 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Tournament Header Showcase */}
      <div className="relative overflow-hidden rounded-2xl border border-[#2b2b36] bg-[#121216] p-6 sm:p-8 shadow-[0_0_50px_rgba(0,0,0,0.8)]">
        <div className="pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full bg-[#ff5500]/15 blur-3xl" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="px-3 py-1 bg-[#ff5500]/15 border border-[#ff5500]/30 rounded-full text-xs text-[#ff7722] font-bold font-display tracking-widest uppercase">
                {tournament.game_type}
              </span>
              <span className="px-3 py-1 bg-cyan-950/40 border border-cyan-500/30 rounded-full text-xs text-cyan-400 font-bold font-display tracking-widest uppercase">
                {tournament.format_type || "Knockout"}
              </span>
              {tournament.is_auction && (
                <span className="px-3 py-1 bg-amber-500/15 border border-amber-500/30 rounded-full text-xs text-amber-400 font-bold font-display tracking-widest uppercase flex items-center gap-1 shadow-sm">
                  <Gavel className="w-3.5 h-3.5" />
                  <span>IPL AUCTION</span>
                </span>
              )}
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold tracking-widest uppercase font-display flex items-center gap-1.5 ${
                  normalizedStatus === "UPCOMING"
                    ? "bg-blue-900/40 text-blue-400 border border-blue-500/40"
                    : normalizedStatus === "ONGOING"
                    ? "bg-red-950/60 text-red-400 border border-red-500/40 shadow-[0_0_12px_rgba(239,68,68,0.3)]"
                    : normalizedStatus === "COMPLETED"
                    ? "bg-emerald-900/40 text-emerald-400 border border-emerald-500/40"
                    : normalizedStatus === "DRAFT"
                    ? "bg-purple-950 text-purple-300 border border-purple-500/40"
                    : "bg-red-950 text-red-400 border border-red-500/40"
                }`}
              >
                {normalizedStatus === "ONGOING" && (
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />
                )}
                {tournament.status}
              </span>
            </div>

            <h1 className="text-3xl md:text-5xl font-display font-black text-transparent bg-clip-text bg-gradient-to-r from-white via-orange-100 to-[#ff5500] tracking-wide">
              {tournament.title}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-400 pt-1">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#ff5500]" />
                Scheduled: {new Date(tournament.start_date).toLocaleDateString()}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-cyan-400" />
                Competitors: <strong className="text-white">{tournament.registered_players_count || registrations.length}</strong>
              </span>
              {tournament.rulebook_pdf_url && (
                <>
                  <span>•</span>
                  <a
                    href={tournamentApi.getRulebookPdfHref(tournament.id, tournament.rulebook_pdf_url) || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-cyan-400 hover:text-cyan-300 font-semibold transition-colors"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Rulebook PDF</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
            </div>

            {tournament.description && (
              <div className="pt-1.5 max-w-2xl">
                <p className="text-xs sm:text-sm text-neutral-300 line-clamp-2 leading-relaxed">
                  {tournament.description}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("overview")}
                  className="mt-1 text-[11px] font-bold text-[#ff7722] hover:text-[#ff5500] uppercase tracking-wider cursor-pointer"
                >
                  Read Full Overview & Rules →
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="flex items-center gap-4 bg-[#0c0c0e] p-4 rounded-xl border border-[#222228]">
              <div>
                <p className="text-[10px] uppercase font-bold text-neutral-500 tracking-wider">Prize Pool</p>
                <p className="text-2xl font-black font-display text-emerald-400">₹{tournament.prize_pool.toLocaleString('en-IN')}</p>
              </div>
              <div className="border-l border-[#222228] pl-4">
                <p className="text-[10px] uppercase font-bold text-neutral-500 tracking-wider">Entry Fee</p>
                <p className="text-2xl font-black font-display text-white">
                  {tournament.entry_fee === 0 ? "FREE" : `₹${tournament.entry_fee.toLocaleString('en-IN')}`}
                </p>
              </div>
            </div>

            {/* Registration Action or Status */}
            {tournament.is_auction && (
              <Link
                href={`/tournaments/${tournament.id}/live-auction`}
                className="px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 hover:brightness-110 text-black text-xs font-black font-display uppercase tracking-wider shadow-lg shadow-amber-500/25 flex items-center gap-2 cursor-pointer transition-all"
              >
                <Gavel className="w-4 h-4 text-black" />
                <span>Enter Live Auction</span>
              </Link>
            )}
            {isUserRegistered ? (
              <div className="px-4 py-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 flex items-center gap-2 text-emerald-400 text-xs font-bold font-display uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>You are Registered</span>
              </div>
            ) : isPaymentPending ? (
              <div className="px-4 py-3 rounded-xl bg-amber-950/40 border border-amber-500/40 flex items-center gap-2 text-amber-300 text-xs font-bold font-display uppercase tracking-wider">
                <AlertCircle className="w-4 h-4 text-amber-400" />
                <span>Payment Pending Admin Verification</span>
              </div>
            ) : isPaymentRejected ? (
              <div className="px-4 py-3 rounded-xl bg-red-950/40 border border-red-500/40 flex items-center gap-2 text-red-300 text-xs font-bold font-display uppercase tracking-wider">
                <AlertCircle className="w-4 h-4 text-red-400" />
                <span>Payment Rejected — Contact Admin</span>
              </div>
            ) : normalizedStatus === "UPCOMING" ? (
              <button
                id="register-tournament-btn"
                onClick={() => {
                  if (!isAuthenticated || !user) {
                    router.push("/signup");
                    return;
                  }
                  setIsRegModalOpen(true);
                }}
                className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] text-white text-xs font-bold font-display uppercase tracking-wider shadow-lg shadow-orange-950/50 flex items-center gap-2 cursor-pointer transition-all"
              >
                <Shield className="w-4 h-4" />
                <span>Register Now</span>
              </button>
            ) : normalizedStatus === "ONGOING" ? (
              <button
                onClick={() => setActiveTab("fixtures")}
                className="px-5 py-3 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-red-600 hover:brightness-110 text-white text-xs font-bold font-display uppercase tracking-wider shadow-lg shadow-red-950/60 flex items-center gap-2 cursor-pointer transition-all"
              >
                <span className="relative flex h-2.5 w-2.5 mr-0.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
                </span>
                <span>Watch Live Draws</span>
              </button>
            ) : (
              <button
                onClick={() => setActiveTab("standings")}
                className="px-5 py-3 rounded-xl bg-neutral-900 border border-neutral-700 hover:bg-neutral-800 text-neutral-300 hover:text-white text-xs font-bold font-display uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-all"
              >
                <span>View Results</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mt-8 flex flex-wrap gap-2 pt-6 border-t border-[#1e1e24]">
          <button
            onClick={() => setActiveTab("standings")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "standings"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Live Points Table</span>
          </button>

          <button
            onClick={() => setActiveTab("overview")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "overview"
                ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-[0_0_15px_rgba(6,182,212,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Overview & Rules</span>
            {tournament.rulebook_pdf_url && (
              <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[9px] font-bold">
                PDF
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("fixtures")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "fixtures"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Group Draws & Matches ({fixtures.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("bracket")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "bracket"
                ? "bg-gradient-to-r from-amber-500 to-orange-500 text-black font-black shadow-[0_0_15px_rgba(245,158,11,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>Knockout Bracket</span>
          </button>

          <button
            onClick={() => setActiveTab("statistics")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "statistics"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Statistics & Scorers</span>
          </button>

          <button
            onClick={() => setActiveTab("announcements")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "announcements"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Announcements ({announcements.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("roster")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "roster"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Competitor Roster ({registrations.length})</span>
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: LIVE POINTS TABLE (STANDINGS)                                */}
      {/* =================================================================== */}
      {activeTab === "standings" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold font-display text-white">Live Points Table & Standings</h2>
              <p className="text-xs text-neutral-400">
                Calculated in real-time from official referee match outcomes
              </p>
            </div>
            <span className="text-xs font-semibold text-[#ff5500]">
              Format: {tournament.format_type || "Knockout"}
            </span>
          </div>

          <StandingsTable
            standings={standings}
            formatType={tournament.format_type}
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB: OVERVIEW, RULES & PDF RULEBOOK                                 */}
      {/* =================================================================== */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Description & Rules */}
            <div className="lg:col-span-2 space-y-6">
              <div className="rounded-2xl border border-[#252530] bg-[#121218] p-6 space-y-3">
                <div className="flex items-center gap-2 text-sm font-display font-bold uppercase tracking-wider text-white">
                  <BookOpen className="w-4 h-4 text-cyan-400" />
                  <h2>Tournament Description</h2>
                </div>
                {tournament.description ? (
                  <p className="text-sm text-neutral-300 leading-relaxed whitespace-pre-line">
                    {tournament.description}
                  </p>
                ) : (
                  <p className="text-sm text-neutral-500 italic">
                    No additional description has been provided for this tournament yet.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[#252530] bg-[#121218] p-6 space-y-3">
                <div className="flex items-center gap-2 text-sm font-display font-bold uppercase tracking-wider text-white">
                  <ScrollText className="w-4 h-4 text-[#ff5500]" />
                  <h2>Rules & Match Regulations</h2>
                </div>
                {tournament.rules ? (
                  <div className="text-sm text-neutral-300 leading-relaxed whitespace-pre-line bg-[#0d0d12] p-4 rounded-xl border border-[#1f1f29]">
                    {tournament.rules}
                  </div>
                ) : (
                  <p className="text-sm text-neutral-500 italic">
                    Standard Phoenix Legends competition rules apply. Check the{" "}
                    <Link href="/rules" className="text-cyan-400 hover:underline">
                      Global Arena Rules
                    </Link>{" "}
                    for details.
                  </p>
                )}
              </div>
            </div>

            {/* Sidebar: Format Summary & Rulebook PDF */}
            <div className="space-y-6">
              <div className="rounded-2xl border border-[#252530] bg-[#121218] p-6 space-y-4">
                <div className="flex items-center gap-2 text-sm font-display font-bold uppercase tracking-wider text-white">
                  <FileText className="w-4 h-4 text-emerald-400" />
                  <h2>Official Rulebook PDF</h2>
                </div>

                {tournament.rulebook_pdf_url ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/30 space-y-1">
                      <p className="text-xs font-bold text-emerald-300 truncate">
                        {tournament.rulebook_pdf_filename || "Official_Tournament_Rulebook.pdf"}
                      </p>
                      <p className="text-[11px] text-neutral-400">
                        Download or view the complete rulebook document prepared by the organizers.
                      </p>
                    </div>

                    <div className="flex flex-col gap-2">
                      <a
                        href={tournamentApi.getRulebookPdfHref(tournament.id, tournament.rulebook_pdf_url) || "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-white text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>View Rulebook PDF</span>
                      </a>

                      <a
                        href={tournamentApi.getRulebookPdfHref(tournament.id, tournament.rulebook_pdf_url, true) || "#"}
                        download={tournament.rulebook_pdf_filename || `tournament_${tournament.id}_rulebook.pdf`}
                        className="w-full py-2.5 px-4 rounded-xl bg-[#1a1a24] hover:bg-[#232330] border border-[#2e2e3d] text-neutral-200 text-xs font-display font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all"
                      >
                        <Download className="w-4 h-4 text-emerald-400" />
                        <span>Download PDF</span>
                      </a>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500 italic">
                    No PDF rulebook attached for this tournament.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[#252530] bg-[#121218] p-6 space-y-3 text-xs">
                <h3 className="text-xs font-display font-bold uppercase tracking-wider text-neutral-400">
                  Quick Format Summary
                </h3>
                <div className="space-y-2 text-neutral-300">
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Game</span>
                    <span className="font-semibold text-white">{tournament.game_type}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Bracket Format</span>
                    <span className="font-semibold text-white">{tournament.format_type || "Knockout"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-500">Match Mode</span>
                    <span className="font-semibold text-white uppercase">
                      {tournament.match_format === "coop"
                        ? `${tournament.team_size || 2}v${tournament.team_size || 2} Co-op`
                        : tournament.is_auction || tournament.match_format === "auction"
                        ? "Live Auction"
                        : "1v1 Individual"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: GROUP STAGE DRAWS & FIXTURES                                 */}
      {/* =================================================================== */}
      {activeTab === "fixtures" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold font-display text-white">Group Stage Draws & Match Schedule</h2>
              <p className="text-xs text-neutral-400">
                Spectator view of official fixtures. {isAdmin && "Admins can edit live scores below."}
              </p>
            </div>

            {/* Stage filter */}
            {stages.length > 0 && (
              <div className="flex items-center gap-1.5 bg-[#121216] p-1 rounded-lg border border-[#222228]">
                <button
                  onClick={() => setSelectedStage("all")}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                    selectedStage === "all" ? "bg-[#ff5500] text-white" : "text-neutral-400 hover:text-white"
                  }`}
                >
                  All
                </button>
                {stages.map((st) => (
                  <button
                    key={st}
                    onClick={() => setSelectedStage(st)}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                      selectedStage === st ? "bg-[#ff5500] text-white" : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredFixtures.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-[#262630] text-center text-neutral-400">
              No fixtures scheduled for this selection.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredFixtures.map((f) => {
                const isEditing = editingFixtureId === f.id;

                return (
                  <div
                    key={f.id}
                    className={`rounded-xl border p-5 transition-all ${
                      f.is_completed
                        ? "bg-[#111115] border-[#222228]"
                        : "bg-[#14141a] border-[#2a2a35] hover:border-[#ff5500]/50"
                    }`}
                  >
                    {/* Fixture header */}
                    <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#1e1e24] text-xs">
                      <span className="font-display font-semibold text-[#ff5500] uppercase text-[11px]">
                        {f.stage} • Match #{f.id}
                      </span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            f.is_completed
                              ? "bg-emerald-950/70 text-emerald-400 border border-emerald-500/30"
                              : "bg-amber-950/70 text-amber-400 border border-amber-500/30"
                          }`}
                        >
                          {f.is_completed ? "Finished" : "Live / Scheduled"}
                        </span>

                        {/* Admin Inline Edit Button */}
                        {isAdmin && !isEditing && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingFixtureId(f.id);
                              setEditScore1(f.player1_score || 0);
                              setEditScore2(f.player2_score || 0);
                            }}
                            className="px-2 py-0.5 rounded bg-[#181820] hover:bg-[#252530] text-[#ff5500] border border-[#ff5500]/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit Score</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Match Scoreboard */}
                    <div className="flex items-center justify-between gap-4 py-2">
                      {/* Player 1 */}
                      <div className="flex-1 text-right">
                        <p className="font-bold text-white text-sm line-clamp-1">
                          {f.player1_display_name || f.player1?.name || f.player1?.username || `Player #${f.player1_id}`}
                        </p>
                        <p className="text-[10px] text-neutral-500">
                          {f.player1_team_name && f.player1_display_name !== f.player1_team_name
                            ? `${f.player1_team_name} • `
                            : ""}
                          {f.player1?.game_id || "PSN: Competitor"}
                        </p>
                      </div>

                      {/* Score Box */}
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0a0a0d] border border-[#23232c]">
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min="0"
                              value={editScore1}
                              onChange={(e) => setEditScore1(Number(e.target.value))}
                              className="w-12 text-center bg-[#181820] text-white py-1 rounded border border-[#ff5500] font-mono font-bold text-lg"
                            />
                            <span className="text-neutral-500 font-bold">-</span>
                            <input
                              type="number"
                              min="0"
                              value={editScore2}
                              onChange={(e) => setEditScore2(Number(e.target.value))}
                              className="w-12 text-center bg-[#181820] text-white py-1 rounded border border-[#ff5500] font-mono font-bold text-lg"
                            />
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleSaveScore(f.id)}
                              className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer ml-1"
                              title="Commit Live Score"
                            >
                              <Save className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-xl text-white">{f.player1_score}</span>
                            <span className="text-neutral-500 font-bold">:</span>
                            <span className="font-mono font-black text-xl text-white">{f.player2_score}</span>
                          </div>
                        )}
                      </div>

                      {/* Player 2 */}
                      <div className="flex-1 text-left">
                        <p className="font-bold text-white text-sm line-clamp-1">
                          {f.player2_display_name || f.player2?.name || f.player2?.username || `Player #${f.player2_id}`}
                        </p>
                        <p className="text-[10px] text-neutral-500">
                          {f.player2_team_name && f.player2_display_name !== f.player2_team_name
                            ? `${f.player2_team_name} • `
                            : ""}
                          {f.player2?.game_id || "PSN: Competitor"}
                        </p>
                      </div>
                    </div>

                    {/* Winner and Match Details Trigger */}
                    <div className="mt-3 pt-2.5 border-t border-[#1e1e24] flex items-center justify-between text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSelectedMatchDetailsId(f.id)}
                        className="inline-flex items-center gap-1.5 text-amber-400 hover:text-amber-300 font-semibold cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Match Sheet & AI Recap</span>
                      </button>
                      {f.verified_winner && (
                        <span className="font-semibold text-emerald-400">
                          Winner: {f.verified_winner.username}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB: PRO-ESPORTS KNOCKOUT BRACKET                                   */}
      {/* =================================================================== */}
      {activeTab === "bracket" && (
        <KnockoutBracket
          tournamentId={tournament.id}
          fixtures={fixtures}
          isAdmin={isAdmin}
          onRefresh={fetchAllData}
        />
      )}

      {/* =================================================================== */}
      {/* TAB: PLAYER & SQUAD STATISTICS                                      */}
      {/* =================================================================== */}
      {activeTab === "statistics" && (
        <TournamentStatistics standings={standings} />
      )}

      {/* =================================================================== */}
      {/* TAB 3: ANNOUNCEMENTS FEED                                           */}
      {/* =================================================================== */}
      {activeTab === "announcements" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold font-display text-white">Broadcast Announcements Feed</h2>
              <p className="text-xs text-neutral-400">Official tournament updates & coordinator dispatches</p>
            </div>
          </div>

          {/* Admin Notice Poster (Only visible to Admin) */}
          {isAdmin && (
            <div className="rounded-2xl border border-[#ff5500]/40 bg-[#14141a] p-5 shadow-lg">
              <h3 className="text-xs font-bold font-display text-white uppercase tracking-wider mb-2 flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#ff5500]" />
                <span>Transmit Official Update for this Tournament</span>
              </h3>
              <form onSubmit={handlePostNotice} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  value={adminNotice}
                  onChange={(e) => setAdminNotice(e.target.value)}
                  placeholder="e.g. Group A matches starting now on pitch 1. Captains check in."
                  className="flex-1 bg-[#181820] text-white px-3.5 py-2.5 rounded-lg border border-[#2d2d38] text-xs focus:outline-none focus:border-[#ff5500]"
                />
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] text-white font-display text-xs font-bold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                >
                  Post Update
                </button>
              </form>
            </div>
          )}

          {/* Public announcements list */}
          {announcements.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-[#262630] text-center text-neutral-400">
              No official announcements posted for this tournament yet.
            </div>
          ) : (
            <div className="space-y-3">
              {announcements.map((a) => (
                <div key={a.id} className="p-4 rounded-xl border border-[#25252f] bg-[#121216] space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#ff7722] font-display uppercase tracking-wide">
                      {a.tournament_id ? `Tournament Notice` : "Global Federation Notice"}
                    </span>
                    <span className="text-neutral-500 text-[11px]">
                      {new Date(a.timestamp || a.created_at || "").toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm text-neutral-200 leading-relaxed">{a.message}</p>
                  <p className="text-[11px] text-neutral-500">
                    Coordinator: {a.admin?.username || `Admin #${a.admin_id}`}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: COMPETITOR ROSTER                                            */}
      {/* =================================================================== */}
      {/* =================================================================== */}
      {/* TAB 4: COMPETITOR ROSTER                                            */}
      {/* =================================================================== */}
      {activeTab === "roster" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold font-display text-white">Registered Competitor Roster</h2>
              <p className="text-xs text-neutral-400">
                Official competitors entered in this {tournament.game_type} competition
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-neutral-300">
                {registrations.length} Players Confirmed
              </span>
              {isAdmin && (
                <button
                  onClick={() => setIsDocModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a1a24] hover:bg-[#252533] text-xs font-bold font-display uppercase tracking-wider text-white border border-[#2e2e3e] shadow-md transition-all cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#ff5500]" />
                  <span>Official Dossier</span>
                </button>
              )}
            </div>
          </div>

          {registrations.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-[#262630] text-center text-neutral-400">
              No competitors registered yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {registrations.map((r, i) => (
                <div key={r.id} className="p-3.5 rounded-xl border border-[#222228] bg-[#121216] flex items-center gap-3 hover:border-[#ff5500]/30 transition-all">
                  <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#ff5500]/20 to-[#ff2200]/10 border border-[#ff5500]/30 flex items-center justify-center font-display font-bold text-xs text-[#ff5500]">
                    #{i + 1}
                  </div>
                  <div className="space-y-0.5 overflow-hidden">
                    <p className="text-xs font-bold text-white truncate">
                      {r.player_name || r.user?.name || r.user?.username || `Player #${r.user_id}`}
                    </p>
                    <p className="text-[11px] font-semibold text-yellow-400 truncate">
                      IGN: {r.game_name || r.user?.username || "N/A"}
                    </p>
                    <p className="text-[10px] text-cyan-400 font-mono truncate">
                      ID: {r.game_id || r.user?.game_id || "Unlinked"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tournament Registration Modal */}
      <TournamentRegistrationModal
        isOpen={isRegModalOpen}
        tournament={tournament}
        onClose={() => setIsRegModalOpen(false)}
        onSuccess={() => {
          setSuccessMsg("Successfully registered for the tournament!");
          fetchAllData();
        }}
      />

      {/* Official Roster Document Modal (Admin & Boss Admin only) */}
      {isAdmin && (
        <RosterDocumentModal
          isOpen={isDocModalOpen}
          tournamentId={tournament.id}
          onClose={() => setIsDocModalOpen(false)}
        />
      )}

      {/* Auction Admin Console Modal */}
      <AuctionAdminModal
        isOpen={isAuctionModalOpen}
        tournament={tournament}
        onClose={() => setIsAuctionModalOpen(false)}
        onSuccess={() => fetchAllData()}
      />

      {/* Official Match Details & AI Recap Modal */}
      <MatchDetails
        matchId={selectedMatchDetailsId}
        isOpen={selectedMatchDetailsId !== null}
        onClose={() => setSelectedMatchDetailsId(null)}
        isAdmin={isAdmin}
      />
    </div>
  );
};

export default TournamentDetailsClient;
