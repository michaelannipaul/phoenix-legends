"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { tournamentApi, matchApi, announcementApi, settingsApi, chatApi, formatErrorMessage, deleteTournamentAdmin, getBossTournaments, updateTournamentStatusAdmin } from "@/lib/apiClient";
import {
  Tournament,
  GameType,
  TournamentFormat,
  MatchFixture,
  Announcement,
  Registration,
  PlatformStats,
  KnockoutFormat,
  MatchSheet,
  MatchEventInput,
  MatchEventType,
  MatchFormat,
  RegistrationCustomField,
  TournamentRegistrationConfig,
} from "@/types";
import {
  ShieldAlert,
  ShieldCheck,
  Plus,
  Trophy,
  Gamepad2,
  Calendar,
  IndianRupee,
  DollarSign,
  Users,
  RotateCw,
  Flame,
  Radio,
  CheckCircle2,
  AlertCircle,
  Megaphone,
  Trash2,
  Edit3,
  Save,
  Layers,
  Sparkles,
  FileText,
  Download,
  Search,
  ExternalLink,
  BarChart3,
  Clock,
  TrendingUp,
  Gavel,
  Archive,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  UserCheck,
  Sliders,
  CheckSquare,
  Upload,
  BookOpen,
  MessageSquare,
} from "lucide-react";
import { RosterDocumentModal } from "@/components/RosterDocumentModal";
import AuctionAdminModal from "@/components/AuctionAdminModal";
import LoadingSpinner from "@/components/LoadingSpinner";
import AdminPaymentQrManager from "@/components/AdminPaymentQrManager";
import PaymentScreenshotReviewModal from "@/components/PaymentScreenshotReviewModal";

export const AdminDashboard: React.FC = () => {
  const router = useRouter();
  const { user, isAdmin, isAuthenticated, isLoading: authLoading } = useAuth();
  const isPrivilegedAdmin = Boolean(
    isAdmin || user?.role === "admin" || user?.email === "aniruddhap626@gmail.com"
  );

  // Strict Authentication Guard
  useEffect(() => {
    if (!authLoading && (!isAuthenticated || !user)) {
      router.replace("/login");
    }
  }, [authLoading, isAuthenticated, user, router]);

  // Active sub-tab in Admin Command
  const [activeTab, setActiveTab] = useState<"tournaments" | "fixtures" | "announcements" | "registrations" | "stats" | "tickets">("tournaments");

  // Support Tickets (AI Escalations) state
  const [supportTickets, setSupportTickets] = useState<any[]>([]);
  const [loadingTickets, setLoadingTickets] = useState<boolean>(false);
  const [ticketReplyDrafts, setTicketReplyDrafts] = useState<Record<number, string>>({});
  const [resolvingTicketId, setResolvingTicketId] = useState<number | null>(null);
  const [ticketFilter, setTicketFilter] = useState<"ALL" | "PENDING" | "RESOLVED">("ALL");

  // Platform Statistics management state
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loadingStats, setLoadingStats] = useState<boolean>(false);
  const [savingStats, setSavingStats] = useState<boolean>(false);
  const [prizeMoneyInput, setPrizeMoneyInput] = useState<number | string>(25000);
  const [competitorsInput, setCompetitorsInput] = useState<number | string>(12400);
  const [tournamentsInput, setTournamentsInput] = useState<number | string>(180);

  // Data states
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState<number | null>(null);
  const [fixtures, setFixtures] = useState<MatchFixture[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);

  // Registration Dossiers & Master Roster states
  const [allRegistrations, setAllRegistrations] = useState<Registration[]>([]);
  const [loadingAllRegistrations, setLoadingAllRegistrations] = useState<boolean>(false);
  const [regTournamentFilter, setRegTournamentFilter] = useState<string>("all");
  const [regSearchQuery, setRegSearchQuery] = useState<string>("");
  const [isDocModalOpen, setIsDocModalOpen] = useState<boolean>(false);
  const [selectedDocTournamentId, setSelectedDocTournamentId] = useState<number | null>(null);
  const [dismissingUserId, setDismissingUserId] = useState<number | null>(null);

  // Super Admin Delete Tournament State
  const [tournamentToDelete, setTournamentToDelete] = useState<Tournament | null>(null);
  const [confirmDeleteInput, setConfirmDeleteInput] = useState<string>("");
  const [isDeletingTourney, setIsDeletingTourney] = useState<boolean>(false);
  const [updatingTourneyStatusId, setUpdatingTourneyStatusId] = useState<number | null>(null);

  const handleStatusChangeAdmin = async (tournamentId: number, newStatus: string) => {
    setUpdatingTourneyStatusId(tournamentId);
    try {
      const res = await updateTournamentStatusAdmin(tournamentId, newStatus);
      setSuccessMsg(res.message || `Tournament status updated to ${newStatus}.`);
      setTournaments((prev) =>
        prev.map((t) =>
          t.id === tournamentId
            ? {
                ...t,
                status: newStatus as any,
                is_deleted: newStatus === "ARCHIVED",
              }
            : t
        )
      );
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to update tournament status.");
    } finally {
      setUpdatingTourneyStatusId(null);
    }
  };


  // Loading states
  const [loadingTournaments, setLoadingTournaments] = useState(false);
  const [loadingFixtures, setLoadingFixtures] = useState(false);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // Status feedback banners
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form: Create & Edit Tournament (Dynamic Format & Registration Builder)
  const [editingTourneyId, setEditingTourneyId] = useState<number | null>(null);
  const [tourneyTitle, setTourneyTitle] = useState("");
  const [tourneyGameType, setTourneyGameType] = useState<GameType>("FC");
  const [tourneyFormatType, setTourneyFormatType] = useState<TournamentFormat>("Group Stage");
  const [tourneyRequiresSquad, setTourneyRequiresSquad] = useState<boolean>(false);
  const [tourneyKnockoutFormat, setTourneyKnockoutFormat] = useState<KnockoutFormat>("SINGLE_MATCH");
  const [tourneyEntryFee, setTourneyEntryFee] = useState<number>(0);
  const [tourneyPrizePool, setTourneyPrizePool] = useState<number>(100);
  const [tourneyStartDate, setTourneyStartDate] = useState("");
  const [tourneyIsAuction, setTourneyIsAuction] = useState<boolean>(false);
  const [tourneyDefaultPurse, setTourneyDefaultPurse] = useState<number>(100.0);
  const [tourneyMatchFormat, setTourneyMatchFormat] = useState<MatchFormat>("individual");
  const [tourneyTeamSize, setTourneyTeamSize] = useState<number>(1);
  const [tourneyClubListText, setTourneyClubListText] = useState<string>("");
  const [clubInputDraft, setClubInputDraft] = useState<string>("");
  const [tourneyAuctionBannerNote, setTourneyAuctionBannerNote] = useState<string>("");
  const [tourneyDescription, setTourneyDescription] = useState<string>("");
  const [tourneyRules, setTourneyRules] = useState<string>("");
  const [tourneyRulebookPdfUrl, setTourneyRulebookPdfUrl] = useState<string>("");
  const [tourneyRulebookPdfFilename, setTourneyRulebookPdfFilename] = useState<string>("");
  const [tourneyRulebookFile, setTourneyRulebookFile] = useState<File | null>(null);
  const [tourneyCustomFields, setTourneyCustomFields] = useState<RegistrationCustomField[]>([]);
  const [showFormPreview, setShowFormPreview] = useState<boolean>(false);
  const [selectedAuctionTourney, setSelectedAuctionTourney] = useState<Tournament | null>(null);
  const [reviewingPaymentReg, setReviewingPaymentReg] = useState<Registration | null>(null);

  // Phase 3: Official Match Result & Events Modal
  const [isOfficialModalOpen, setIsOfficialModalOpen] = useState<boolean>(false);
  const [officialFixture, setOfficialFixture] = useState<MatchFixture | null>(null);
  const [officialSheet, setOfficialSheet] = useState<MatchSheet | null>(null);
  const [loadingOfficialSheet, setLoadingOfficialSheet] = useState<boolean>(false);
  const [submittingOfficialResult, setSubmittingOfficialResult] = useState<boolean>(false);
  const [officialScore1, setOfficialScore1] = useState<number>(0);
  const [officialScore2, setOfficialScore2] = useState<number>(0);
  const [officialEvents, setOfficialEvents] = useState<MatchEventInput[]>([]);
  const [eventPlayerId, setEventPlayerId] = useState<string>("");
  const [eventType, setEventType] = useState<MatchEventType>("GOAL");
  const [eventMinute, setEventMinute] = useState<number | string>("");

  // Form: Announcement
  const [announcementText, setAnnouncementText] = useState("");
  const [announcementTourneyId, setAnnouncementTourneyId] = useState<string>("global");

  // Editing scores
  const [editingScoreId, setEditingScoreId] = useState<number | null>(null);
  const [score1, setScore1] = useState<number>(0);
  const [score2, setScore2] = useState<number>(0);
  const [deletingFixtureId, setDeletingFixtureId] = useState<number | null>(null);
  const [isBulkDeletingFixtures, setIsBulkDeletingFixtures] = useState<boolean>(false);
  const [isGeneratingFixtures, setIsGeneratingFixtures] = useState<boolean>(false);

  // Manual Fixture Creation
  const [manualP1, setManualP1] = useState<string>("");
  const [manualP2, setManualP2] = useState<string>("");
  const [manualStage, setManualStage] = useState<string>("Group A");

  const clearMessages = () => {
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  // 1. Fetch Tournaments
  const fetchTournaments = useCallback(async () => {
    setLoadingTournaments(true);
    try {
      let data: Tournament[];
      if (user?.email === "aniruddhap626@gmail.com") {
        try {
          data = await getBossTournaments();
        } catch {
          data = await tournamentApi.getAll();
        }
      } else {
        data = await tournamentApi.getAll();
      }
      setTournaments(data);
      if (data.length > 0 && !selectedTournamentId) {
        setSelectedTournamentId(data[0].id);
      }
    } catch {
      setErrorMsg("Failed to load tournaments list.");
    } finally {
      setLoadingTournaments(false);
    }
  }, [selectedTournamentId, user?.email]);

  // 2. Fetch Fixtures for Selected Tournament
  const fetchFixtures = useCallback(async (tourneyId: number) => {
    setLoadingFixtures(true);
    try {
      const [fixtureData, regData] = await Promise.all([
        matchApi.getFixtures(tourneyId).catch(() => [] as MatchFixture[]),
        tournamentApi
          .getAllRegistrationsAdmin({ tournament_id: tourneyId })
          .catch(() => tournamentApi.getRegistrations(tourneyId).catch(() => [] as Registration[])),
      ]);
      const safeFixtures = Array.isArray(fixtureData) ? fixtureData : [];
      setFixtures(safeFixtures);
      setRegistrations(Array.isArray(regData) ? regData : []);

      // If matches loaded successfully or return empty array, clear any fixture error message
      setErrorMsg((prev) =>
        prev === "Failed to load match fixtures for this tournament." ? null : prev
      );
    } catch {
      // Gracefully show empty state UI without triggering error banner
      setFixtures([]);
    } finally {
      setLoadingFixtures(false);
    }
  }, []);

  // 3. Fetch Announcements
  const fetchAnnouncements = useCallback(async () => {
    setLoadingAnnouncements(true);
    try {
      const data = await announcementApi.getAll();
      setAnnouncements(data);
    } catch {
      setErrorMsg("Failed to load announcements.");
    } finally {
      setLoadingAnnouncements(false);
    }
  }, []);

  // 4. Fetch All Competitor Registrations (Master Dossier)
  const fetchAllRegistrations = useCallback(async (tourneyId?: number, search?: string) => {
    setLoadingAllRegistrations(true);
    try {
      const data = await tournamentApi.getAllRegistrationsAdmin({
        tournament_id: tourneyId,
        search: search ? search.trim() : undefined,
      });
      setAllRegistrations(data);
    } catch {
      setErrorMsg("Failed to load competitor registrations.");
    } finally {
      setLoadingAllRegistrations(false);
    }
  }, []);

  // Export Master Competitor Roster as CSV Document
  const handleExportMasterCsv = () => {
    if (allRegistrations.length === 0) {
      setErrorMsg("No registration entries available to export.");
      return;
    }

    const csvRows: string[] = [
      [
        "Registration ID",
        "Tournament ID",
        "Tournament Title",
        "Esports Title",
        "Player Full Name",
        "In-Game ID (Gamer Tag)",
        "Game Name (IGN)",
        "WhatsApp / Contact",
        "Availability Confirmed",
        "Payment Status",
        "Registration Date (UTC)",
      ].join(","),
    ];

    allRegistrations.forEach((r) => {
      const tourney = tournaments.find((t) => t.id === r.tournament_id);
      const tourneyTitle = tourney?.title || r.tournament?.title || `Tournament #${r.tournament_id}`;
      const gameType = tourney?.game_type || r.tournament?.game_type || "ESPORTS";

      csvRows.push(
        [
          r.id,
          r.tournament_id,
          `"${tourneyTitle.replace(/"/g, '""')}"`,
          `"${gameType.replace(/"/g, '""')}"`,
          `"${(r.player_name || r.display_player_name || "").replace(/"/g, '""')}"`,
          `"${(r.game_id || r.display_game_id || "").replace(/"/g, '""')}"`,
          `"${(r.game_name || r.display_game_name || "").replace(/"/g, '""')}"`,
          `"${(r.contact_number || r.display_contact_number || "N/A").replace(/"/g, '""')}"`,
          r.is_confirmed ? "CONFIRMED_READY" : "UNCONFIRMED",
          r.payment_status ? r.payment_status.toUpperCase() : "FREE",
          r.registration_date ? new Date(r.registration_date).toISOString() : "N/A",
        ].join(",")
      );
    });

    const csvContent = "\ufeff" + csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `phoenix_legends_master_registrations_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setSuccessMsg("Master competitor CSV document exported successfully.");
  };

  // Handle Dismiss Competitor Registration
  const handleDismissRegistration = async (
    tournamentId: number,
    userId: number,
    playerName: string
  ) => {
    const confirmed = window.confirm(
      `Are you sure you want to dismiss competitor "${playerName}" (User #${userId}) from this tournament? This will revoke their slot and remove them from the official roster.`
    );
    if (!confirmed) return;

    setDismissingUserId(userId);
    clearMessages();

    try {
      const res = await tournamentApi.dismissRegistration(tournamentId, userId);
      setSuccessMsg(
        res.message || `Competitor "${playerName}" registration successfully dismissed and revoked.`
      );
      // Automatically refresh the master roster
      const tourneyFilterId =
        regTournamentFilter !== "all" ? Number(regTournamentFilter) : undefined;
      fetchAllRegistrations(tourneyFilterId, regSearchQuery);
      if (selectedTournamentId) {
        fetchFixtures(selectedTournamentId);
      }
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to dismiss competitor registration."));
    } finally {
      setDismissingUserId(null);
    }
  };

  // Super Admin: Delete Tournament (Soft Delete)
  const handleConfirmDeleteTournament = async () => {
    if (!tournamentToDelete) return;
    if (confirmDeleteInput.trim().toUpperCase() !== 'DELETE' && confirmDeleteInput.trim() !== tournamentToDelete.title) {
      alert("Confirmation keyword mismatch. Please type DELETE or the exact tournament title to confirm.");
      return;
    }

    setIsDeletingTourney(true);
    try {
      const res = await deleteTournamentAdmin(tournamentToDelete.id);
      setSuccessMsg(res.message || `Tournament '${tournamentToDelete.title}' has been archived and hidden from public pages.`);
      setTournamentToDelete(null);
      await fetchTournaments();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to delete tournament.");
    } finally {
      setIsDeletingTourney(false);
    }
  };

  // 5. Fetch Platform Statistics
  const fetchStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const data = await settingsApi.getStats();
      setStats(data);
      setPrizeMoneyInput(data.total_prize_money);
      setCompetitorsInput(data.active_competitors);
      setTournamentsInput(data.tournaments_hosted);
    } catch {
      setErrorMsg("Failed to load platform statistics from backend.");
    } finally {
      setLoadingStats(false);
    }
  }, []);

  // Handle Save Platform Statistics
  const handleSaveStats = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    const prizeNum = Number(prizeMoneyInput);
    const compNum = Number(competitorsInput);
    const tourneyNum = Number(tournamentsInput);

    if (isNaN(prizeNum) || prizeNum < 0) {
      setErrorMsg("Total Prize Money must be a valid non-negative number.");
      return;
    }
    if (isNaN(compNum) || compNum < 0) {
      setErrorMsg("Active Competitors must be a valid non-negative number.");
      return;
    }
    if (isNaN(tourneyNum) || tourneyNum < 0) {
      setErrorMsg("Tournaments Hosted must be a valid non-negative number.");
      return;
    }

    setSavingStats(true);
    try {
      const updated = await settingsApi.updateStats({
        total_prize_money: prizeNum,
        active_competitors: Math.floor(compNum),
        tournaments_hosted: Math.floor(tourneyNum),
      });
      setStats(updated);
      setPrizeMoneyInput(updated.total_prize_money);
      setCompetitorsInput(updated.active_competitors);
      setTournamentsInput(updated.tournaments_hosted);
      setSuccessMsg("Platform statistics updated successfully! Live homepage is now synchronized.");
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to update platform statistics."));
    } finally {
      setSavingStats(false);
    }
  };

  const handleResetStats = () => {
    if (stats) {
      setPrizeMoneyInput(stats.total_prize_money);
      setCompetitorsInput(stats.active_competitors);
      setTournamentsInput(stats.tournaments_hosted);
      setSuccessMsg("Reset form to current database values.");
    }
  };

  const fetchSupportTickets = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const data = await chatApi.getAdminTickets();
      setSupportTickets(Array.isArray(data) ? data : []);
    } catch {
      // ignore silently on initial load
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    fetchTournaments();
    fetchAnnouncements();
    fetchAllRegistrations();
    fetchStats();
    fetchSupportTickets();
  }, [fetchTournaments, fetchAnnouncements, fetchAllRegistrations, fetchStats, fetchSupportTickets]);

  const handleResolveSupportTicket = async (ticketId: number) => {
    const replyText = (ticketReplyDrafts[ticketId] || "").trim();
    setResolvingTicketId(ticketId);
    try {
      const updated = await chatApi.updateAdminTicket(ticketId, {
        status: "RESOLVED",
        admin_response: replyText || "Reviewed and resolved by Admin.",
      });
      setSupportTickets((prev) => prev.map((t) => (t.id === ticketId ? updated : t)));
      setSuccessMsg(`Support ticket #${ticketId} marked as RESOLVED.`);
    } catch (err) {
      setErrorMsg(formatErrorMessage(err, "Failed to resolve support ticket."));
    } finally {
      setResolvingTicketId(null);
    }
  };

  useEffect(() => {
    if (activeTab === "stats") {
      fetchStats();
    }
  }, [activeTab, fetchStats]);

  useEffect(() => {
    if (activeTab === "registrations") {
      const tourneyId = regTournamentFilter === "all" ? undefined : Number(regTournamentFilter);
      fetchAllRegistrations(tourneyId, regSearchQuery);
    }
  }, [activeTab, regTournamentFilter, regSearchQuery, fetchAllRegistrations]);

  useEffect(() => {
    if (selectedTournamentId) {
      fetchFixtures(selectedTournamentId);
    }
  }, [selectedTournamentId, fetchFixtures]);


  // Custom Field Builder Handlers
  const handleAddCustomField = () => {
    const newField: RegistrationCustomField = {
      id: `field_${Date.now()}`,
      label: "Custom Stat / Info",
      field_type: "text",
      placeholder: "",
      required: false,
      show_on_auction_card: tourneyMatchFormat === "auction",
    };
    setTourneyCustomFields((prev) => [...prev, newField]);
  };

  const handleUpdateCustomField = (index: number, updates: Partial<RegistrationCustomField>) => {
    setTourneyCustomFields((prev) =>
      prev.map((f, i) => (i === index ? { ...f, ...updates } : f))
    );
  };

  const handleRemoveCustomField = (index: number) => {
    setTourneyCustomFields((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMoveCustomField = (index: number, direction: "up" | "down") => {
    setTourneyCustomFields((prev) => {
      const next = [...prev];
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= next.length) return prev;
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  // Quick Preset Handlers
  const applyPreset = (presetKey: string) => {
    if (presetKey === "pes_individual") {
      setTourneyGameType("PES");
      setTourneyMatchFormat("individual");
      setTourneyTeamSize(1);
      setTourneyIsAuction(false);
      setTourneyFormatType("Group Stage");
      setTourneyCustomFields([
        { id: "efootball_user_id", label: "eFootball User ID", field_type: "text", placeholder: "e.g. 1029384756", required: true },
        { id: "collective_strength", label: "Collective Strength", field_type: "number", placeholder: "e.g. 3150", required: true },
        { id: "current_division", label: "Current Division", field_type: "select", options: ["Division 1", "Division 2", "Division 3", "Division 4", "Division 5+"], required: true },
      ]);
      setSuccessMsg("Loaded 'eFootball PES 1v1 Individual' preset!");
    } else if (presetKey === "pes_coop") {
      setTourneyGameType("PES");
      setTourneyMatchFormat("coop");
      setTourneyTeamSize(2);
      setTourneyIsAuction(false);
      setTourneyFormatType("Knockout");
      setTourneyCustomFields([
        { id: "efootball_user_id", label: "Leader eFootball User ID", field_type: "text", placeholder: "e.g. 1029384756", required: true },
        { id: "collective_strength", label: "Combined Collective Strength", field_type: "number", placeholder: "e.g. 3180", required: true },
        { id: "playstyle", label: "Team Playstyle", field_type: "select", options: ["Possession Game", "Quick Counter", "Long Ball Counter", "Out Wide"], required: true },
      ]);
      setSuccessMsg("Loaded 'eFootball PES 2v2 Co-op' preset!");
    } else if (presetKey === "pes_auction") {
      setTourneyGameType("PES");
      setTourneyMatchFormat("auction");
      setTourneyTeamSize(1);
      setTourneyIsAuction(true);
      setTourneyDefaultPurse(100.0);
      setTourneyAuctionBannerNote("Register your player profile for the Phoenix eFootball IPL-Style Auction Draft. Franchise Captains will bid for your contract live!");
      setTourneyCustomFields([
        { id: "efootball_user_id", label: "eFootball User ID", field_type: "text", placeholder: "e.g. 1029384756", required: true, show_on_auction_card: true },
        { id: "primary_position", label: "Primary Position", field_type: "select", options: ["CF", "SS", "LWF", "RWF", "AMF", "CMF", "DMF", "CB", "LB", "RB", "GK"], required: true, show_on_auction_card: true },
        { id: "collective_strength", label: "Collective Strength", field_type: "number", placeholder: "e.g. 3150", required: true, show_on_auction_card: true },
        { id: "highest_division", label: "Highest Division", field_type: "select", options: ["Division 1", "Division 2", "Division 3", "Division 4+"], required: true, show_on_auction_card: true },
      ]);
      setSuccessMsg("Loaded 'eFootball PES Live Auction' preset!");
    } else if (presetKey === "fc_individual") {
      setTourneyGameType("FC");
      setTourneyMatchFormat("individual");
      setTourneyTeamSize(1);
      setTourneyIsAuction(false);
      setTourneyFormatType("Group Stage");
      setTourneyCustomFields([
        { id: "ea_account_id", label: "EA ID / Gamertag", field_type: "text", placeholder: "e.g. Phoenix_Pro99", required: true },
        { id: "squad_overall", label: "Squad Overall (OVR)", field_type: "number", placeholder: "e.g. 91", required: true },
        { id: "preferred_formation", label: "Preferred Formation", field_type: "select", options: ["4-3-2-1", "4-2-3-1", "4-4-2", "4-1-2-1-2", "5-2-1-2"], required: true },
      ]);
      setSuccessMsg("Loaded 'EA Sports FC 1v1 Individual' preset!");
    } else if (presetKey === "fc_coop") {
      setTourneyGameType("FC");
      setTourneyMatchFormat("coop");
      setTourneyTeamSize(2);
      setTourneyIsAuction(false);
      setTourneyFormatType("Knockout");
      setTourneyCustomFields([
        { id: "ea_account_id", label: "Captain EA ID", field_type: "text", placeholder: "e.g. Striker_FC", required: true },
        { id: "team_overall", label: "Combined Team OVR", field_type: "number", placeholder: "e.g. 92", required: true },
      ]);
      setSuccessMsg("Loaded 'EA Sports FC 2v2 Co-op' preset!");
    } else if (presetKey === "fc_auction") {
      setTourneyGameType("FC");
      setTourneyMatchFormat("auction");
      setTourneyTeamSize(1);
      setTourneyIsAuction(true);
      setTourneyDefaultPurse(100.0);
      setTourneyAuctionBannerNote("Register your Ultimate Team player profile for the Live EA FC Auction. Franchises will draft your talents real-time!");
      setTourneyCustomFields([
        { id: "ea_account_id", label: "EA ID / Gamertag", field_type: "text", placeholder: "e.g. Phoenix_Sniper", required: true, show_on_auction_card: true },
        { id: "primary_position", label: "Primary Position", field_type: "select", options: ["ST", "CF", "LW", "RW", "CAM", "CM", "CDM", "CB", "LB", "RB", "GK"], required: true, show_on_auction_card: true },
        { id: "squad_ovr", label: "Squad OVR Rating", field_type: "number", placeholder: "e.g. 93", required: true, show_on_auction_card: true },
        { id: "rivals_division", label: "Rivals Division", field_type: "select", options: ["Elite Division", "Division 1", "Division 2", "Division 3", "Division 4+"], required: true, show_on_auction_card: true },
      ]);
      setSuccessMsg("Loaded 'EA Sports FC Live Auction' preset!");
    }
  };

  // Start Editing Existing Tournament
  const handleEditTournament = (tourney: Tournament) => {
    setEditingTourneyId(tourney.id);
    setTourneyTitle(tourney.title);
    setTourneyGameType(tourney.game_type);
    setTourneyFormatType(tourney.format_type || "Knockout");
    setTourneyRequiresSquad(tourney.requires_squad_registration || false);
    setTourneyKnockoutFormat((tourney as any).knockout_format || "SINGLE_MATCH");
    setTourneyEntryFee(tourney.entry_fee || 0);
    setTourneyPrizePool(tourney.prize_pool || 0);
    if (tourney.start_date) {
      const dt = new Date(tourney.start_date);
      const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
      const localIso = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
      setTourneyStartDate(localIso);
    }
    const isAuction = tourney.match_format === "auction" || Boolean(tourney.is_auction);
    const mFormat: MatchFormat = tourney.match_format || (isAuction ? "auction" : "individual");
    setTourneyMatchFormat(mFormat);
    setTourneyIsAuction(isAuction);
    setTourneyTeamSize(tourney.team_size || (mFormat === "coop" ? 2 : 1));
    setTourneyDefaultPurse(tourney.default_purse || 100.0);
    setTourneyDescription(tourney.description || "");
    setTourneyRules(tourney.rules || "");
    setTourneyRulebookPdfUrl(tourney.rulebook_pdf_url || "");
    setTourneyRulebookPdfFilename(tourney.rulebook_pdf_filename || "");
    setTourneyRulebookFile(null);

    const cfg = tourney.registration_config;
    if (cfg) {
      setTourneyClubListText((cfg.club_list || []).join(", "));
      setTourneyAuctionBannerNote(cfg.auction_banner_note || "");
      setTourneyCustomFields(cfg.custom_fields || []);
    } else {
      setTourneyClubListText("");
      setTourneyAuctionBannerNote("");
      setTourneyCustomFields([]);
    }

    const formElem = document.getElementById("admin-tourney-builder-card");
    if (formElem) {
      formElem.scrollIntoView({ behavior: "smooth" });
    }
    setSuccessMsg(`Editing Tournament #${tourney.id}: "${tourney.title}". Make modifications and click Save Changes.`);
  };

  const handleCancelEdit = () => {
    setEditingTourneyId(null);
    setTourneyTitle("");
    setTourneyStartDate("");
    setTourneyRequiresSquad(false);
    setTourneyKnockoutFormat("SINGLE_MATCH");
    setTourneyMatchFormat("individual");
    setTourneyIsAuction(false);
    setTourneyTeamSize(1);
    setTourneyDefaultPurse(100.0);
    setTourneyAuctionBannerNote("");
    setTourneyDescription("");
    setTourneyRules("");
    setTourneyRulebookPdfUrl("");
    setTourneyRulebookPdfFilename("");
    setTourneyRulebookFile(null);
    setTourneyCustomFields([]);
    setSuccessMsg("Cancelled edit mode.");
  };

  // Handle Create or Update Tournament
  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    if (!tourneyTitle.trim()) {
      setErrorMsg("Tournament title is required.");
      return;
    }
    if (!tourneyStartDate) {
      setErrorMsg("Please select a scheduled start date.");
      return;
    }

    const isAuction = tourneyMatchFormat === "auction" || tourneyIsAuction;
    const finalTeamSize = tourneyMatchFormat === "coop" ? Math.max(2, tourneyTeamSize) : 1;

    const parsedClubList = Array.from(
      new Set(
        tourneyClubListText
          .split(/[,\n]+/)
          .map((c) => c.trim())
          .filter(Boolean)
      )
    );

    const regConfig: TournamentRegistrationConfig = {
      allow_team_registration: tourneyMatchFormat === "coop",
      team_size: finalTeamSize,
      require_team_name: parsedClubList.length > 0 || tourneyMatchFormat === "coop",
      club_list: parsedClubList,
      teammate_fields: ["player_name", "game_id", "game_name", "contact_number"],
      custom_fields: tourneyCustomFields,
      auction_banner_note: isAuction ? tourneyAuctionBannerNote : undefined,
    };

    const payload = {
      title: tourneyTitle.trim(),
      game_type: tourneyGameType,
      format_type: tourneyFormatType,
      match_format: tourneyMatchFormat,
      team_size: finalTeamSize,
      requires_squad_registration: tourneyRequiresSquad,
      knockout_format: tourneyKnockoutFormat,
      is_auction: isAuction,
      default_purse: Number(tourneyDefaultPurse) || 100.0,
      description: tourneyDescription.trim() || null,
      rules: tourneyRules.trim() || null,
      ...(tourneyRulebookFile
        ? {}
        : { rulebook_pdf_url: tourneyRulebookPdfUrl.trim() || null }),
      entry_fee: Number(tourneyEntryFee) || 0,
      prize_pool: Number(tourneyPrizePool) || 0,
      start_date: new Date(tourneyStartDate).toISOString(),
      registration_config: regConfig,
    };

    setActionLoading(true);
    try {
      let targetTourneyId: number;
      if (editingTourneyId) {
        const updated = await tournamentApi.update(editingTourneyId, payload);
        targetTourneyId = updated.id;
        if (tourneyRulebookFile) {
          await tournamentApi.uploadRulebookPdf(targetTourneyId, tourneyRulebookFile);
        }
        setSuccessMsg(`Tournament "${updated.title}" successfully updated!`);
        handleCancelEdit();
      } else {
        const created = await tournamentApi.create(payload);
        targetTourneyId = created.id;
        if (tourneyRulebookFile) {
          await tournamentApi.uploadRulebookPdf(targetTourneyId, tourneyRulebookFile);
        }
        setSuccessMsg(`Tournament "${created.title}" successfully launched with ${created.format_type} (${created.match_format?.toUpperCase() || "INDIVIDUAL"}) format!`);
        setTourneyTitle("");
        setTourneyStartDate("");
        setTourneyRequiresSquad(false);
        setTourneyKnockoutFormat("SINGLE_MATCH");
        setTourneyMatchFormat("individual");
        setTourneyIsAuction(false);
        setTourneyTeamSize(1);
        setTourneyDefaultPurse(100.0);
        setTourneyAuctionBannerNote("");
        setTourneyDescription("");
        setTourneyRules("");
        setTourneyRulebookPdfUrl("");
        setTourneyRulebookPdfFilename("");
        setTourneyRulebookFile(null);
        setTourneyCustomFields([]);
      }
      fetchTournaments();
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, editingTourneyId ? "Failed to update tournament." : "Failed to create tournament."));
    } finally {
      setActionLoading(false);
    }
  };


  // Phase 3: Official Result Modal Handlers
  const handleOpenOfficialResultModal = async (fixture: MatchFixture) => {
    setOfficialFixture(fixture);
    setOfficialScore1(fixture.player1_score || 0);
    setOfficialScore2(fixture.player2_score || 0);
    setOfficialEvents([]);
    setEventPlayerId("");
    setEventType("GOAL");
    setEventMinute("");
    setIsOfficialModalOpen(true);
    setLoadingOfficialSheet(true);

    try {
      const sheet = await matchApi.getMatchSheet(fixture.id);
      setOfficialSheet(sheet);
      if (sheet.events && sheet.events.length > 0) {
        setOfficialEvents(
          sheet.events.map((e) => ({
            squad_player_id: e.squad_player_id ?? null,
            event_type: e.event_type,
            minute: e.minute ?? null,
          }))
        );
      }
    } catch {
      setErrorMsg("Failed to load official match sheet squads.");
    } finally {
      setLoadingOfficialSheet(false);
    }
  };

  const handleAddOfficialEvent = () => {
    const min = eventMinute !== "" ? Number(eventMinute) : null;
    const pId = eventPlayerId ? Number(eventPlayerId) : null;
    setOfficialEvents((prev) => [
      ...prev,
      {
        squad_player_id: pId,
        event_type: eventType,
        minute: min,
      },
    ]);
    setEventPlayerId("");
    setEventMinute("");
  };

  const handleRemoveOfficialEvent = (index: number) => {
    setOfficialEvents((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitOfficialResult = async () => {
    if (!officialFixture) return;
    setSubmittingOfficialResult(true);
    clearMessages();

    try {
      await matchApi.submitOfficialResult(officialFixture.id, {
        player1_score: Number(officialScore1),
        player2_score: Number(officialScore2),
        events: officialEvents,
      });

      setSuccessMsg(
        `Official Match Result recorded: ${officialFixture.player1?.username || "P1"} (${officialScore1}) - (${officialScore2}) ${officialFixture.player2?.username || "P2"} with ${officialEvents.length} events logged!`
      );
      setIsOfficialModalOpen(false);
      setOfficialFixture(null);
      if (selectedTournamentId) {
        fetchFixtures(selectedTournamentId);
      }
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to submit official match result."));
    } finally {
      setSubmittingOfficialResult(false);
    }
  };

  // Handle Auto-Generate Fixtures
  const handleGenerateFixtures = async () => {
    if (!selectedTournamentId) return;
    clearMessages();
    setIsGeneratingFixtures(true);

    try {
      const gen = await matchApi.generateFixtures(selectedTournamentId);
      setSuccessMsg(`Successfully generated ${gen.length} match fixtures based on tournament format!`);
      fetchFixtures(selectedTournamentId);
    } catch (err: unknown) {
      setErrorMsg(
        formatErrorMessage(
          err,
          "Failed to generate fixtures. Ensure at least 2 players are registered."
        )
      );
    } finally {
      setIsGeneratingFixtures(false);
    }
  };


  // Handle Manual Fixture Creation
  const handleCreateManualFixture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTournamentId) return;
    clearMessages();

    const p1Id = Number(manualP1);
    const p2Id = Number(manualP2);

    if (!p1Id || !p2Id || p1Id === p2Id) {
      setErrorMsg("Please select two distinct registered competitors.");
      return;
    }

    setActionLoading(true);
    try {
      await matchApi.createFixture(selectedTournamentId, {
        player1_id: p1Id,
        player2_id: p2Id,
        stage: manualStage.trim() || "Group Stage",
      });
      setSuccessMsg("Fixture successfully added!");
      setManualP1("");
      setManualP2("");
      fetchFixtures(selectedTournamentId);
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to create fixture."));
    } finally {
      setActionLoading(false);
    }
  };


  // Handle Update Live Score
  const handleSaveScore = async (fixtureId: number) => {
    clearMessages();
    setActionLoading(true);
    try {
      await matchApi.updateScore(fixtureId, {
        player1_score: Number(score1),
        player2_score: Number(score2),
        is_completed: true,
      });
      setSuccessMsg(`Live score updated: ${score1} - ${score2}!`);
      setEditingScoreId(null);
      if (selectedTournamentId) {
        fetchFixtures(selectedTournamentId);
      }
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to update match score."));
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Delete Match Fixture (Admin or Super Admin only)
  const handleDeleteFixture = async (fixtureId: number) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete match fixture #${fixtureId}? This action is irreversible.`
    );
    if (!confirmed) return;

    setDeletingFixtureId(fixtureId);
    clearMessages();
    try {
      const res = await matchApi.deleteFixture(fixtureId);
      setSuccessMsg(res.message || `Match fixture #${fixtureId} deleted successfully.`);
      setTimeout(() => setSuccessMsg(null), 3500);

      // Instantly remove from local fixtures list
      setFixtures((prev) => prev.filter((fix) => fix.id !== fixtureId));

      // Refresh fixtures from backend
      if (selectedTournamentId) {
        fetchFixtures(selectedTournamentId);
      }
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to delete match fixture."));
    } finally {
      setDeletingFixtureId(null);
    }
  };

  // Handle Bulk Delete All Match Fixtures for Selected Tournament (Admin or Super Admin only)
  const handleBulkDeleteFixtures = async () => {
    if (!selectedTournamentId) {
      setErrorMsg("Please select a tournament first.");
      return;
    }

    const confirmed = window.confirm(
      "WARNING: Are you absolutely sure you want to delete ALL matches for this tournament? This cannot be undone."
    );
    if (!confirmed) return;

    setIsBulkDeletingFixtures(true);
    clearMessages();

    try {
      const res = await matchApi.bulkDeleteFixtures(selectedTournamentId);
      setSuccessMsg(
        res.message || `All matches for tournament #${selectedTournamentId} have been deleted.`
      );
      setTimeout(() => setSuccessMsg(null), 4000);

      // Immediately empty local fixtures list
      setFixtures([]);

      // Refresh fixtures from backend to verify empty state
      fetchFixtures(selectedTournamentId);
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to bulk delete matches."));
    } finally {
      setIsBulkDeletingFixtures(false);
    }
  };


  // Handle Create Announcement
  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();

    if (!announcementText.trim()) {
      setErrorMsg("Announcement message text cannot be empty.");
      return;
    }

    setActionLoading(true);
    try {
      const targetId = announcementTourneyId === "global" ? null : Number(announcementTourneyId);
      await announcementApi.create({
        message: announcementText.trim(),
        tournament_id: targetId,
      });
      setSuccessMsg("Global announcement broadcasted successfully!");
      setAnnouncementText("");
      fetchAnnouncements();
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to post announcement."));
    } finally {
      setActionLoading(false);
    }
  };


  // Handle Delete Announcement
  const handleDeleteAnnouncement = async (id: number) => {
    if (!confirm("Are you sure you want to remove this announcement?")) return;
    clearMessages();
    try {
      await announcementApi.delete(id);
      setSuccessMsg("Announcement deleted.");
      fetchAnnouncements();
    } catch {
      setErrorMsg("Failed to delete announcement.");
    }
  };

  // Enforce require_admin protection
  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-red-500/40 bg-red-950/20 p-8 sm:p-12 shadow-2xl backdrop-blur-md">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 border border-red-500/30 text-red-500 mb-4">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold font-display text-white">403 FORBIDDEN — ADMIN ACCESS ONLY</h1>
          <p className="mt-2 text-sm text-neutral-400">
            You are logged in as <span className="text-white font-semibold">{user?.name || user?.username || user?.email}</span> with role{" "}
            <span className="text-[#ff5500] font-semibold">{user?.role}</span>. Administrative privileges are required
            to access the Federation Command Dashboard.
          </p>
        </div>
      </div>
    );
  }

  const selectedTourney = tournaments.find((t) => t.id === selectedTournamentId);

  return (
    <div className="w-full space-y-8 animate-fade-in">
      {/* Admin Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#ff5500]/40 bg-black/40 backdrop-blur-md p-6 sm:p-8 shadow-[0_0_50px_rgba(255,85,0,0.15)]">
        <div className="pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full bg-[#ff5500]/20 blur-3xl" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_20px_rgba(255,85,0,0.5)]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-display font-black text-white tracking-wide">
                  FEDERATION COMMAND <span className="text-[#ff5500]">HQ</span>
                </h1>
                <span className="rounded-md bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-400 border border-red-500/40 uppercase tracking-widest">
                  require_admin
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                Tournament Orchestration, Bracket Generation, Real-Time Scoring & Broadcasting
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-neutral-300">
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181f] border border-[#2b2b36]">
              <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
              <span>Admin: {user?.name || user?.username || user?.email}</span>
            </span>
          </div>
        </div>

        {/* Admin Navigation Tabs */}
        <div className="mt-6 flex flex-wrap gap-2 pt-6 border-t border-[#1e1e24]">
          <button
            id="admin-tab-tournaments"
            onClick={() => {
              clearMessages();
              setActiveTab("tournaments");
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "tournaments"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Tournaments ({tournaments.length})</span>
          </button>

          <button
            id="admin-tab-fixtures"
            onClick={() => {
              clearMessages();
              setActiveTab("fixtures");
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "fixtures"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Draws & Live Scores</span>
          </button>

          <button
            id="admin-tab-announcements"
            onClick={() => {
              clearMessages();
              setActiveTab("announcements");
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "announcements"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Global Broadcasts ({announcements.length})</span>
          </button>

          <button
            id="admin-tab-registrations"
            onClick={() => {
              clearMessages();
              setActiveTab("registrations");
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "registrations"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Dossiers & Rosters ({allRegistrations.length})</span>
          </button>

          <button
            id="admin-tab-stats"
            onClick={() => {
              clearMessages();
              setActiveTab("stats");
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "stats"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Platform Statistics</span>
          </button>

          <button
            id="admin-tab-tickets"
            onClick={() => {
              clearMessages();
              setActiveTab("tickets");
              fetchSupportTickets();
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
              activeTab === "tickets"
                ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.35)]"
                : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>
              Escalated Queries ({supportTickets.filter((t) => t.status === "PENDING").length})
            </span>
          </button>
        </div>
      </div>


      {/* Global Alerts */}
      {successMsg && (
        <div
          role="status"
          className="p-4 rounded-xl bg-green-950/40 border border-green-500/50 flex items-center justify-between text-green-300 text-sm animate-fade-in"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-green-400" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="text-xs text-green-400 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-950/40 border border-red-500/50 flex items-center justify-between text-red-300 text-sm animate-shake"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="text-xs text-red-400 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: TOURNAMENTS MANAGER & CREATION FORM                          */}
      {/* =================================================================== */}
      {activeTab === "tournaments" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Create & Edit Tournament Form (Dynamic Format & Custom Field Builder) */}
          <div
            id="admin-tourney-builder-card"
            className="lg:col-span-1 rounded-2xl border border-[#262630] bg-black/40 backdrop-blur-md p-6 shadow-xl h-fit space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#22222d]">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-[#ff5500]" />
                <h2 className="text-base font-bold font-display text-white">
                  {editingTourneyId ? `Edit Tournament #${editingTourneyId}` : "Tournament Format & Form Builder"}
                </h2>
              </div>
              {editingTourneyId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="px-2.5 py-1 rounded bg-[#1e1e28] hover:bg-[#282836] text-[11px] font-bold text-neutral-300 border border-[#333345] transition-colors cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            {/* Quick Presets Carousel / Bar */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-amber-400" />
                <span>One-Click Format Presets</span>
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPreset("pes_individual")}
                  className="px-2 py-1.5 rounded-lg bg-[#14141d] hover:bg-[#1c1c28] border border-[#272738] text-[10px] font-bold text-cyan-300 hover:text-white transition-all text-left"
                >
                  PES 1v1 Solo
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("pes_coop")}
                  className="px-2 py-1.5 rounded-lg bg-[#14141d] hover:bg-[#1c1c28] border border-[#272738] text-[10px] font-bold text-indigo-300 hover:text-white transition-all text-left"
                >
                  PES 2v2 Co-op
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("pes_auction")}
                  className="px-2 py-1.5 rounded-lg bg-[#14141d] hover:bg-[#1c1c28] border border-[#272738] text-[10px] font-bold text-amber-300 hover:text-white transition-all text-left"
                >
                  PES Auction
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("fc_individual")}
                  className="px-2 py-1.5 rounded-lg bg-[#14141d] hover:bg-[#1c1c28] border border-[#272738] text-[10px] font-bold text-orange-300 hover:text-white transition-all text-left"
                >
                  EA FC 1v1
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("fc_coop")}
                  className="px-2 py-1.5 rounded-lg bg-[#14141d] hover:bg-[#1c1c28] border border-[#272738] text-[10px] font-bold text-purple-300 hover:text-white transition-all text-left"
                >
                  EA FC 2v2 Co-op
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("fc_auction")}
                  className="px-2 py-1.5 rounded-lg bg-[#14141d] hover:bg-[#1c1c28] border border-[#272738] text-[10px] font-bold text-yellow-300 hover:text-white transition-all text-left"
                >
                  EA FC Auction
                </button>
              </div>
            </div>

            <form onSubmit={handleCreateTournament} className="space-y-4">
              {/* Format Selector Pills */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                  Competition Mode *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTourneyMatchFormat("individual");
                      setTourneyTeamSize(1);
                      setTourneyIsAuction(false);
                    }}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      tourneyMatchFormat === "individual"
                        ? "border-cyan-500 bg-cyan-950/40 text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.2)]"
                        : "border-[#272733] bg-[#121218] text-neutral-400 hover:border-neutral-600"
                    }`}
                  >
                    <div className="text-xs font-bold font-display uppercase tracking-wider">Individual</div>
                    <div className="text-[10px] text-neutral-500 mt-0.5">1v1 Solo Play</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTourneyMatchFormat("coop");
                      setTourneyTeamSize(2);
                      setTourneyIsAuction(false);
                    }}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      tourneyMatchFormat === "coop"
                        ? "border-indigo-500 bg-indigo-950/40 text-indigo-300 shadow-[0_0_15px_rgba(99,102,241,0.2)]"
                        : "border-[#272733] bg-[#121218] text-neutral-400 hover:border-neutral-600"
                    }`}
                  >
                    <div className="text-xs font-bold font-display uppercase tracking-wider">Co-op / Team</div>
                    <div className="text-[10px] text-neutral-500 mt-0.5">2v2, 3v3+ Squads</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTourneyMatchFormat("auction");
                      setTourneyTeamSize(1);
                      setTourneyIsAuction(true);
                    }}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      tourneyMatchFormat === "auction"
                        ? "border-amber-500 bg-amber-950/40 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.2)]"
                        : "border-[#272733] bg-[#121218] text-neutral-400 hover:border-neutral-600"
                    }`}
                  >
                    <div className="text-xs font-bold font-display uppercase tracking-wider">Live Auction</div>
                    <div className="text-[10px] text-neutral-500 mt-0.5">Draft Floor</div>
                  </button>
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                  Tournament Title *
                </label>
                <input
                  id="admin-tourney-title"
                  type="text"
                  required
                  value={tourneyTitle}
                  onChange={(e) => setTourneyTitle(e.target.value)}
                  placeholder="e.g. Phoenix Apex Champions Season 1"
                  className="w-full bg-[#18181f] text-white px-3.5 py-2.5 rounded-lg border border-[#2d2d38] text-sm focus:outline-none focus:border-[#ff5500]"
                />
              </div>

              {/* Game Title & Format */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                    Esports Game *
                  </label>
                  <select
                    id="admin-tourney-game-type"
                    value={tourneyGameType}
                    onChange={(e) => setTourneyGameType(e.target.value as GameType)}
                    className="w-full bg-[#18181f] text-white px-3 py-2.5 rounded-lg border border-[#2d2d38] text-sm focus:outline-none focus:border-[#ff5500]"
                  >
                    <option value="FC">EA Sports FC (FC)</option>
                    <option value="PES">eFootball PES (PES)</option>
                  </select>
                </div>

                {/* Format Type */}
                <div>
                  <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                    Bracket Format *
                  </label>
                  <select
                    id="admin-tourney-format-type"
                    value={tourneyFormatType}
                    onChange={(e) => setTourneyFormatType(e.target.value as TournamentFormat)}
                    className="w-full bg-[#18181f] text-white px-3 py-2.5 rounded-lg border border-[#2d2d38] text-sm focus:outline-none focus:border-[#ff5500]"
                  >
                    <option value="Group Stage">Group Stage</option>
                    <option value="Round Robin">Round Robin</option>
                    <option value="Knockout">Knockout</option>
                  </select>
                </div>
              </div>

              {/* Co-op / Team Mode Specifics */}
              {tourneyMatchFormat === "coop" && (
                <div className="p-3.5 rounded-xl bg-indigo-950/20 border border-indigo-500/30 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-300 uppercase tracking-wider font-display">
                    <Users className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Co-op / Team Registration Configuration</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                      Team Size (Players)
                    </label>
                    <input
                      type="number"
                      min="2"
                      max="11"
                      value={tourneyTeamSize}
                      onChange={(e) => setTourneyTeamSize(Math.max(2, parseInt(e.target.value) || 2))}
                      className="w-full bg-[#1b1b26] text-white px-3 py-2 rounded-lg border border-[#2f2f42] text-xs font-semibold focus:outline-none focus:border-indigo-500"
                    />
                    <span className="text-[10px] text-neutral-500">e.g. 2 for 2v2, 3 for 3v3</span>
                  </div>
                </div>
              )}

              {/* Unified Club / Team Shortlist (FCFS Chip Builder) */}
              {(() => {
                const currentClubs = Array.from(
                  new Set(
                    tourneyClubListText
                      .split(/[,\n]+/)
                      .map((c) => c.trim())
                      .filter(Boolean)
                  )
                );
                const addClubsFromText = (raw: string) => {
                  const incoming = raw
                    .split(/[,\n]+/)
                    .map((c) => c.trim())
                    .filter(Boolean);
                  if (incoming.length === 0) return;
                  const merged = Array.from(new Set([...currentClubs, ...incoming]));
                  setTourneyClubListText(merged.join(", "));
                  setClubInputDraft("");
                };
                const removeClub = (target: string) => {
                  const next = currentClubs.filter((c) => c !== target);
                  setTourneyClubListText(next.join(", "));
                };
                return (
                  <div className="p-3.5 rounded-xl bg-[#14141d] border border-[#262635] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block text-[11px] font-bold text-cyan-300 uppercase tracking-wider">
                        Club / Team Shortlist ({currentClubs.length} added)
                      </label>
                      <div className="flex items-center gap-3">
                        {currentClubs.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setTourneyClubListText("")}
                            className="text-[10px] font-bold text-red-400 hover:text-red-300 underline cursor-pointer"
                          >
                            Clear All
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            addClubsFromText(
                              "Real Madrid, FC Barcelona, Manchester City, Arsenal, Bayern Munich, Liverpool, PSG, Inter Milan, AC Milan, Juventus, Atletico Madrid, Chelsea"
                            )
                          }
                          className="text-[10px] font-bold text-[#ff7722] hover:text-[#ff9944] underline cursor-pointer"
                        >
                          + Load Top 12 Clubs
                        </button>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={clubInputDraft}
                        onChange={(e) => setClubInputDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addClubsFromText(clubInputDraft);
                          }
                        }}
                        onPaste={(e) => {
                          const pasted = e.clipboardData.getData("text");
                          if (pasted.includes(",") || pasted.includes("\n")) {
                            e.preventDefault();
                            addClubsFromText(pasted);
                          }
                        }}
                        placeholder="Type a club name (e.g. Real Madrid) & press Add"
                        className="flex-1 bg-[#1a1a24] text-white px-3 py-2 rounded-lg border border-[#2c2c3c] text-xs focus:outline-none focus:border-[#ff5500]"
                      />
                      <button
                        type="button"
                        onClick={() => addClubsFromText(clubInputDraft)}
                        disabled={!clubInputDraft.trim()}
                        className="px-3.5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6611] disabled:opacity-40 text-white text-xs font-bold cursor-pointer shrink-0"
                      >
                        + Add
                      </button>
                    </div>

                    {currentClubs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 max-h-36 overflow-y-auto">
                        {currentClubs.map((club) => (
                          <span
                            key={club}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c1c28] border border-cyan-500/30 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            <span>{club}</span>
                            <button
                              type="button"
                              onClick={() => removeClub(club)}
                              className="text-neutral-400 hover:text-red-400 font-bold cursor-pointer"
                              aria-label={`Remove ${club}`}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="text-[10px] text-neutral-400 leading-relaxed">
                      Add clubs one by one (or paste a list). Players pick on a <strong>first-come, first-served</strong> basis. Leave empty if players can type any custom/esports name.
                    </p>
                  </div>
                );
              })()}

              {/* Live Auction Format Specifics */}
              {tourneyMatchFormat === "auction" && (
                <div className="p-3.5 rounded-xl bg-amber-950/20 border border-amber-500/30 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 uppercase tracking-wider font-display">
                    <Gavel className="w-3.5 h-3.5 text-amber-400" />
                    <span>Live Auction Draft Stage Settings</span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                      Default Franchise Purse (₹ Cr)
                    </label>
                    <input
                      type="number"
                      step="5.0"
                      min="10.0"
                      value={tourneyDefaultPurse}
                      onChange={(e) => setTourneyDefaultPurse(parseFloat(e.target.value) || 100.0)}
                      className="w-full bg-[#1b1b26] text-white px-3 py-2 rounded-lg border border-[#2f2f42] text-xs font-semibold focus:outline-none focus:border-amber-500"
                    />
                    <span className="text-[10px] text-neutral-500">
                      Standard auction purse assigned to each franchise (e.g. ₹100.00 Cr).
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                      Auction Draft Registration Note
                    </label>
                    <textarea
                      rows={2}
                      value={tourneyAuctionBannerNote}
                      onChange={(e) => setTourneyAuctionBannerNote(e.target.value)}
                      placeholder="e.g. Register your player persona for the Live Draft! Franchise executives will bid real-time purse allocations for your rights."
                      className="w-full bg-[#1b1b26] text-white px-3 py-2 rounded-lg border border-[#2f2f42] text-xs focus:outline-none focus:border-amber-500 placeholder:text-neutral-500"
                    />
                  </div>
                </div>
              )}

              {/* Standard Tournament Options (Squad & Knockout) */}
              {tourneyMatchFormat !== "auction" && (
                <div className="p-3 rounded-xl bg-[#16161f] border border-[#2b2b38] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label
                        htmlFor="admin-tourney-squad-toggle"
                        className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5 cursor-pointer font-display"
                      >
                        <Users className="w-3.5 h-3.5 text-[#ff5500]" />
                        <span>Require 25-Man Squad</span>
                      </label>
                      <p className="text-[10px] text-neutral-400 mt-0.5">
                        Players must submit up to 25 squad players upon entry for deep stats.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      id="admin-tourney-squad-toggle"
                      checked={tourneyRequiresSquad}
                      onChange={(e) => setTourneyRequiresSquad(e.target.checked)}
                      className="w-4 h-4 accent-[#ff5500] rounded cursor-pointer"
                    />
                  </div>

                  <div className="pt-2 border-t border-[#23232f]">
                    <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                      Knockout Tie Format
                    </label>
                    <select
                      id="admin-tourney-knockout-format"
                      value={tourneyKnockoutFormat}
                      onChange={(e) => setTourneyKnockoutFormat(e.target.value as KnockoutFormat)}
                      className="w-full bg-[#1b1b24] text-white px-3 py-2 rounded-lg border border-[#2d2d38] text-xs font-semibold focus:outline-none focus:border-[#ff5500]"
                    >
                      <option value="SINGLE_MATCH">Single Match (1-Leg Elimination)</option>
                      <option value="HOME_AWAY">Home & Away (2-Leg Aggregate)</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Entry Fee & Prize Pool */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                    Entry Fee (₹)
                  </label>
                  <input
                    id="admin-tourney-entry-fee"
                    type="number"
                    min="0"
                    value={tourneyEntryFee}
                    onChange={(e) => setTourneyEntryFee(Number(e.target.value))}
                    className="w-full bg-[#18181f] text-white px-3 py-2 rounded-lg border border-[#2d2d38] text-sm focus:outline-none focus:border-[#ff5500]"
                  />
                  <span className="text-[10px] text-neutral-500">0 = Free Registration</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                    Prize Pool (₹)
                  </label>
                  <input
                    id="admin-tourney-prize-pool"
                    type="number"
                    min="0"
                    value={tourneyPrizePool}
                    onChange={(e) => setTourneyPrizePool(Number(e.target.value))}
                    className="w-full bg-[#18181f] text-white px-3 py-2 rounded-lg border border-[#2d2d38] text-sm focus:outline-none focus:border-[#ff5500]"
                  />
                </div>
              </div>

              {/* Start Date */}
              <div>
                <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                  Start Date & Time *
                </label>
                <input
                  id="admin-tourney-start-date"
                  type="datetime-local"
                  required
                  value={tourneyStartDate}
                  onChange={(e) => setTourneyStartDate(e.target.value)}
                  className="w-full bg-[#18181f] text-white px-3.5 py-2.5 rounded-lg border border-[#2d2d38] text-sm focus:outline-none focus:border-[#ff5500]"
                />
              </div>

              {/* =================================================================== */}
              {/* DESCRIPTION, RULES & OPTIONAL PDF RULEBOOK                          */}
              {/* =================================================================== */}
              <div className="p-3.5 rounded-xl bg-[#13131c] border border-[#282838] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white uppercase tracking-wider font-display flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Tournament Info, Rules & Rulebook PDF</span>
                    </span>
                    <p className="text-[10px] text-neutral-400 mt-0.5">
                      Optional details shown to players on the tournament page & registration flow.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                    Tournament Description
                  </label>
                  <textarea
                    id="admin-tourney-description"
                    rows={3}
                    value={tourneyDescription}
                    onChange={(e) => setTourneyDescription(e.target.value)}
                    placeholder="Explain the tournament format, schedule highlights, prize breakdown, and what players should expect..."
                    className="w-full bg-[#18181f] text-white px-3 py-2 rounded-lg border border-[#2d2d38] text-xs focus:outline-none focus:border-cyan-500 placeholder:text-neutral-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                    Tournament Rules & Match Regulations
                  </label>
                  <textarea
                    id="admin-tourney-rules"
                    rows={4}
                    value={tourneyRules}
                    onChange={(e) => setTourneyRules(e.target.value)}
                    placeholder={"e.g.\n• Match Duration: 6 Minutes | Difficulty: Superstar\n• Extra Time & Penalties: ON for Knockouts\n• Screenshot proof required within 15 mins of full-time"}
                    className="w-full bg-[#18181f] text-white px-3 py-2 rounded-lg border border-[#2d2d38] text-xs focus:outline-none focus:border-cyan-500 placeholder:text-neutral-500"
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <label className="block text-[11px] font-semibold text-neutral-300 uppercase tracking-wider">
                    Official Rulebook PDF (Optional, Max 10 MB)
                  </label>

                  {/* Existing uploaded PDF preview / remove */}
                  {tourneyRulebookPdfUrl && !tourneyRulebookFile && (
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-500/30 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                        <span className="text-emerald-200 truncate font-medium">
                          {tourneyRulebookPdfFilename || "Attached Rulebook PDF"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {editingTourneyId && (
                          <a
                            href={tournamentApi.getRulebookPdfHref(editingTourneyId, tourneyRulebookPdfUrl) || "#"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-bold text-cyan-400 hover:underline flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            View
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (editingTourneyId) {
                              try {
                                await tournamentApi.deleteRulebookPdf(editingTourneyId);
                                setSuccessMsg("Removed PDF rulebook from tournament.");
                              } catch (err) {
                                setErrorMsg(formatErrorMessage(err, "Failed to remove PDF."));
                                return;
                              }
                            }
                            setTourneyRulebookPdfUrl("");
                            setTourneyRulebookPdfFilename("");
                          }}
                          className="text-[11px] font-bold text-red-400 hover:text-red-300 cursor-pointer flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Newly selected file pill */}
                  {tourneyRulebookFile && (
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-cyan-950/30 border border-cyan-500/40 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                        <span className="text-cyan-200 truncate font-medium">
                          Ready to upload: {tourneyRulebookFile.name} ({(tourneyRulebookFile.size / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTourneyRulebookFile(null)}
                        className="text-[11px] font-bold text-red-400 hover:text-red-300 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#181824] hover:bg-[#1e1e2e] border border-dashed border-[#343448] text-xs font-semibold text-neutral-300 cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{tourneyRulebookFile ? "Change PDF File" : "Upload PDF File"}</span>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          if (f.size > 10 * 1024 * 1024) {
                            setErrorMsg("PDF file must be 10 MB or smaller.");
                            return;
                          }
                          setTourneyRulebookFile(f);
                          e.target.value = "";
                        }}
                      />
                    </label>

                    <input
                      type="url"
                      value={tourneyRulebookFile ? "" : (tourneyRulebookPdfUrl.startsWith("/api/") ? "" : tourneyRulebookPdfUrl)}
                      disabled={Boolean(tourneyRulebookFile)}
                      onChange={(e) => setTourneyRulebookPdfUrl(e.target.value)}
                      placeholder="Or paste external PDF link (https://...)"
                      className="w-full bg-[#18181f] text-white px-3 py-2 rounded-lg border border-[#2d2d38] text-xs focus:outline-none focus:border-cyan-500 placeholder:text-neutral-500 disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>

              {/* =================================================================== */}
              {/* DYNAMIC REGISTRATION CUSTOM FIELD BUILDER                           */}
              {/* =================================================================== */}
              <div className="p-3.5 rounded-xl bg-[#13131c] border border-[#282838] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white uppercase tracking-wider font-display flex items-center gap-1.5">
                      <CheckSquare className="w-3.5 h-3.5 text-[#ff5500]" />
                      <span>Registration Questions & Custom Stats</span>
                    </span>
                    <p className="text-[10px] text-neutral-400 mt-0.5">
                      Prompt entrants for stats (OVR, Position, ID, Division) or questionnaire fields.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCustomField}
                    className="px-2.5 py-1 rounded-lg bg-[#ff5500]/20 hover:bg-[#ff5500] text-[#ff5500] hover:text-white border border-[#ff5500]/40 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Field</span>
                  </button>
                </div>

                {tourneyCustomFields.length === 0 ? (
                  <div className="p-3 rounded-lg border border-dashed border-[#292939] text-center text-neutral-500 text-xs">
                    No custom fields added. Entrants will only submit basic gamer tags & contact info.
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    {tourneyCustomFields.map((field, idx) => (
                      <div
                        key={field.id || idx}
                        className="p-3 rounded-lg bg-[#181824] border border-[#2d2d3e] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-[#ff7722] font-mono">
                            #{idx + 1} Field
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMoveCustomField(idx, "up")}
                              disabled={idx === 0}
                              className="p-1 text-neutral-400 hover:text-white disabled:opacity-30 cursor-pointer"
                              title="Move Up"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveCustomField(idx, "down")}
                              disabled={idx === tourneyCustomFields.length - 1}
                              className="p-1 text-neutral-400 hover:text-white disabled:opacity-30 cursor-pointer"
                              title="Move Down"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomField(idx)}
                              className="p-1 text-red-400 hover:text-red-300 cursor-pointer ml-1"
                              title="Remove Field"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-0.5">
                              Field Label *
                            </label>
                            <input
                              type="text"
                              required
                              value={field.label}
                              onChange={(e) => {
                                const newLabel = e.target.value;
                                const autoKey = newLabel.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 30);
                                handleUpdateCustomField(idx, {
                                  label: newLabel,
                                  id: field.id.startsWith("field_") ? autoKey || field.id : field.id,
                                });
                              }}
                              placeholder="e.g. Squad OVR or Preferred Position"
                              className="w-full bg-[#12121a] text-white px-2.5 py-1.5 rounded border border-[#2c2c3d] text-xs focus:outline-none focus:border-[#ff5500]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-0.5">
                              Field Type
                            </label>
                            <select
                              value={field.field_type}
                              onChange={(e) =>
                                handleUpdateCustomField(idx, {
                                  field_type: e.target.value as any,
                                })
                              }
                              className="w-full bg-[#12121a] text-white px-2 py-1.5 rounded border border-[#2c2c3d] text-xs focus:outline-none focus:border-[#ff5500]"
                            >
                              <option value="text">Text (Short String)</option>
                              <option value="number">Number (e.g. 91, 3150)</option>
                              <option value="select">Select Dropdown (Choice)</option>
                              <option value="textarea">Textarea (Paragraph)</option>
                            </select>
                          </div>
                        </div>

                        {field.field_type === "select" && (
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-0.5">
                              Dropdown Choices (Comma Separated) *
                            </label>
                            <input
                              type="text"
                              value={(field.options || []).join(", ")}
                              onChange={(e) =>
                                handleUpdateCustomField(idx, {
                                  options: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                                })
                              }
                              placeholder="e.g. CF, SS, LWF, RWF, AMF, CB, GK"
                              className="w-full bg-[#12121a] text-white px-2.5 py-1.5 rounded border border-[#2c2c3d] text-xs focus:outline-none focus:border-[#ff5500]"
                            />
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-0.5">
                              Placeholder / Hint
                            </label>
                            <input
                              type="text"
                              value={field.placeholder || ""}
                              onChange={(e) =>
                                handleUpdateCustomField(idx, { placeholder: e.target.value })
                              }
                              placeholder="e.g. Enter collective rating"
                              className="w-full bg-[#12121a] text-white px-2.5 py-1 rounded border border-[#2c2c3d] text-[11px] focus:outline-none focus:border-[#ff5500]"
                            />
                          </div>

                          <div className="flex items-center gap-3 pt-4">
                            <label className="flex items-center gap-1.5 text-xs text-neutral-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={field.required ?? false}
                                onChange={(e) =>
                                  handleUpdateCustomField(idx, { required: e.target.checked })
                                }
                                className="w-3.5 h-3.5 accent-[#ff5500] rounded cursor-pointer"
                              />
                              <span>Required</span>
                            </label>

                            <label
                              className="flex items-center gap-1.5 text-xs text-amber-300 cursor-pointer"
                              title="Display this stat prominently on Live Auction player card"
                            >
                              <input
                                type="checkbox"
                                checked={field.show_on_auction_card ?? false}
                                onChange={(e) =>
                                  handleUpdateCustomField(idx, {
                                    show_on_auction_card: e.target.checked,
                                  })
                                }
                                className="w-3.5 h-3.5 accent-amber-500 rounded cursor-pointer"
                              />
                              <span>Auction Card</span>
                            </label>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Form Live Preview Accordion */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowFormPreview(!showFormPreview)}
                  className="w-full py-2 px-3 rounded-lg bg-[#14141d] hover:bg-[#1a1a26] border border-[#29293a] text-neutral-300 text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {showFormPreview ? <EyeOff className="w-3.5 h-3.5 text-cyan-400" /> : <Eye className="w-3.5 h-3.5 text-cyan-400" />}
                    <span>Preview Entrant Registration Form</span>
                  </span>
                  <span className="text-[10px] text-neutral-500 uppercase tracking-wider font-mono">
                    {showFormPreview ? "Hide Preview" : "Show Preview"}
                  </span>
                </button>

                {showFormPreview && (
                  <div className="mt-2 p-3.5 rounded-xl border border-cyan-500/30 bg-cyan-950/20 space-y-3 animate-fade-in text-xs">
                    <div className="flex items-center justify-between border-b border-cyan-500/20 pb-2">
                      <span className="font-bold text-cyan-300 font-display">
                        ENTRANT FORM PREVIEW: {tourneyTitle || "Untitled Tournament"}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                        {tourneyMatchFormat.toUpperCase()}
                      </span>
                    </div>

                    {tourneyMatchFormat === "auction" && (
                      <div className="p-2.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] flex items-center gap-2">
                        <Gavel className="w-4 h-4 flex-shrink-0" />
                        <span>
                          {tourneyAuctionBannerNote || "Register your player persona for the Live Draft! Franchise executives will bid real-time purse allocations."}
                        </span>
                      </div>
                    )}

                    {tourneyClubListText.trim() ? (
                      <div className="p-2.5 rounded bg-cyan-500/10 border border-cyan-500/30 space-y-1.5">
                        <div className="font-bold text-cyan-300 text-[11px]">
                          Club Selection (First-Come, First-Served)
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {tourneyClubListText
                            .split(/[,\n]+/)
                            .map((c) => c.trim())
                            .filter(Boolean)
                            .slice(0, 8)
                            .map((c, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded bg-[#12121a] border border-cyan-500/20 text-[10px] text-neutral-300"
                              >
                                {c}
                              </span>
                            ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-neutral-300">
                        <span className="text-neutral-500 block text-[10px]">
                          Club / Team Name (Custom / Esports Name)
                        </span>
                        <div className="p-1.5 bg-[#12121a] rounded border border-[#2a2a38] text-neutral-400">
                          e.g. Phoenix Titans
                        </div>
                      </div>
                    )}

                    {tourneyMatchFormat === "coop" && (
                      <div className="p-2.5 rounded bg-indigo-500/10 border border-indigo-500/30 space-y-2">
                        <div className="font-bold text-indigo-300">
                          Team Squad ({tourneyTeamSize} Players Required)
                        </div>
                        <div className="text-[10px] text-indigo-300 font-semibold">
                          Includes {tourneyTeamSize - 1} Co-op Partner Slots (Gamer Tag, In-Game Name, Contact).
                        </div>
                      </div>
                    )}

                    {tourneyCustomFields.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="font-semibold text-neutral-300 text-[11px]">
                          Custom Questions / Stats:
                        </span>
                        {tourneyCustomFields.map((f, i) => (
                          <div key={i} className="p-2 bg-[#101018] rounded border border-[#2b2b3a]">
                            <div className="text-white font-semibold flex items-center justify-between">
                              <span>{f.label} {f.required && <span className="text-[#ff5500]">*</span>}</span>
                              {f.show_on_auction_card && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                                  Card Chip
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-neutral-500">
                              Type: {f.field_type} {f.field_type === "select" ? `(${f.options?.join(", ")})` : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Submit */}
              <button
                type="submit"
                id="admin-create-tourney-btn"
                disabled={actionLoading}
                className="w-full py-3 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] text-white font-display font-semibold text-xs tracking-wider uppercase transition-all shadow-lg shadow-orange-950/40 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? <RotateCw className="w-4 h-4 animate-spin" /> : <Flame className="w-4 h-4" />}
                <span>{editingTourneyId ? "Save Tournament Changes" : "Launch Tournament"}</span>
              </button>
            </form>
          </div>

          {/* Existing Tournaments List */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold font-display text-white">Active & Upcoming Competitions</h2>
              <button
                onClick={fetchTournaments}
                className="text-xs text-neutral-400 hover:text-white flex items-center gap-1"
              >
                <RotateCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            {loadingTournaments ? (
              <div className="p-8 text-center text-neutral-400">Loading tournaments...</div>
            ) : tournaments.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-[#2b2b35] text-center text-neutral-500">
                No tournaments found. Create your first competition above.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tournaments.map((t) => (
                  <div
                    key={t.id}
                    className={`rounded-xl border p-5 transition-all cursor-pointer ${
                      selectedTournamentId === t.id
                        ? "border-[#ff5500] bg-black/50 backdrop-blur-md shadow-[0_0_20px_rgba(255,85,0,0.15)]"
                        : "border-[#25252f] bg-black/40 backdrop-blur-md hover:border-neutral-700"
                    }`}
                    onClick={() => setSelectedTournamentId(t.id)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="rounded px-2 py-0.5 text-[10px] font-bold text-[#ff7722] bg-[#ff5500]/15 border border-[#ff5500]/30 font-display">
                          {t.game_type}
                        </span>
                        {t.is_deleted ? (
                          <span className="rounded px-2 py-0.5 text-[10px] font-bold text-red-400 bg-red-950/80 border border-red-500/40 uppercase tracking-wider font-display flex items-center gap-1 shadow-sm">
                            <Archive className="w-3 h-3" />
                            Archived
                          </span>
                        ) : (
                          <span className="rounded px-2 py-0.5 text-[10px] font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-500/30 uppercase tracking-wider font-display">
                            Active
                          </span>
                        )}
                        {(t.match_format === "auction" || t.is_auction) ? (
                          <span className="rounded px-2 py-0.5 text-[10px] font-bold text-amber-400 bg-amber-500/15 border border-amber-500/30 font-display flex items-center gap-1">
                            <Gavel className="w-3 h-3" />
                            AUCTION
                          </span>
                        ) : t.match_format === "coop" ? (
                          <span className="rounded px-2 py-0.5 text-[10px] font-bold text-indigo-400 bg-indigo-500/15 border border-indigo-500/30 font-display flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {`${t.team_size || 2}v${t.team_size || 2} CO-OP`}
                          </span>
                        ) : (
                          <span className="rounded px-2 py-0.5 text-[10px] font-bold text-cyan-400 bg-cyan-500/15 border border-cyan-500/30 font-display">
                            1v1 SOLO
                          </span>
                        )}
                      </div>
                      <span className="rounded px-2 py-0.5 text-[10px] font-bold text-cyan-400 bg-cyan-950/40 border border-cyan-500/30 font-display">
                        {t.format_type || "Knockout"}
                      </span>
                    </div>

                    <h3 className="mt-2 text-base font-bold font-display text-white line-clamp-1">{t.title}</h3>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] pt-3 border-t border-[#1e1e24] text-neutral-400">
                      <div>
                        <span className="block text-neutral-500">Prize Pool</span>
                        <span className="font-bold text-emerald-400">₹{t.prize_pool.toLocaleString('en-IN')}</span>
                      </div>
                      <div>
                        <span className="block text-neutral-500">Entry Fee</span>
                        <span className="font-bold text-white">{t.entry_fee === 0 ? "FREE" : `₹${t.entry_fee.toLocaleString('en-IN')}`}</span>
                      </div>
                      <div>
                        <span className="block text-neutral-500">Players</span>
                        <span className="font-bold text-[#ff5500]">{t.registered_players_count || 0}</span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs pt-2">
                      <span className="text-neutral-500 text-[11px]">
                        {new Date(t.start_date).toLocaleDateString()}
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDocTournamentId(t.id);
                            setIsDocModalOpen(true);
                          }}
                          className="text-cyan-400 font-semibold hover:underline text-xs flex items-center gap-1 cursor-pointer"
                          title="View Official Tournament Dossier"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Dossier</span>
                        </button>
                        {t.is_auction && (
                          <>
                            <Link
                              href={`/tournaments/${t.id}/live-auction`}
                              onClick={(e) => e.stopPropagation()}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/50 text-amber-300 hover:bg-amber-500 hover:text-black font-display font-bold text-xs uppercase flex items-center gap-1 transition-all shadow-sm cursor-pointer"
                              title="Enter Live Auction Floor"
                            >
                              <Gavel className="w-3.5 h-3.5" />
                              <span>Enter Live Auction</span>
                            </Link>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedAuctionTourney(t);
                              }}
                              className="text-amber-400 font-semibold hover:underline text-xs flex items-center gap-1 cursor-pointer"
                              title="Open Auction Console & Player Tiers"
                            >
                              <span>Console</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditTournament(t);
                          }}
                          className="text-amber-300 hover:text-amber-200 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                          title="Edit Tournament Format & Questions"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTournamentId(t.id);
                            setActiveTab("fixtures");
                          }}
                          className="text-[#ff5500] font-semibold hover:underline text-xs cursor-pointer"
                        >
                          Manage Draws →
                        </button>
                        {user?.email === "aniruddhap626@gmail.com" && (
                          t.is_deleted ? (
                            <span
                              className="px-2 py-0.5 rounded bg-red-950/40 border border-red-900/40 text-red-400 text-xs font-semibold cursor-not-allowed flex items-center gap-1"
                              title="Tournament Archived (Audit Trail Preserved)"
                            >
                              <Archive className="w-3 h-3" />
                              <span>Archived</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTournamentToDelete(t);
                                setConfirmDeleteInput("");
                              }}
                              className="px-2 py-0.5 rounded bg-red-950/60 hover:bg-red-600 border border-red-800/60 text-red-300 hover:text-white text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                              title="Super Admin: Soft-Delete Tournament"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {/* Dynamic Status Dropdown for Super Admin */}
                    {user?.email === "aniruddhap626@gmail.com" && (
                      <div
                        className="mt-3 pt-2.5 border-t border-[#1e1e24] flex items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase font-bold text-neutral-400 font-display tracking-wider">
                            Set Status:
                          </span>
                          <select
                            value={(t.status || "UPCOMING").toUpperCase()}
                            onChange={(e) => handleStatusChangeAdmin(t.id, e.target.value)}
                            disabled={updatingTourneyStatusId === t.id}
                            className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded border focus:outline-none transition-all cursor-pointer ${
                              (t.status || "").toUpperCase() === "UPCOMING"
                                ? "bg-blue-950/80 text-blue-300 border-blue-600/50"
                                : (t.status || "").toUpperCase() === "ONGOING"
                                ? "bg-amber-950/80 text-amber-300 border-amber-600/50"
                                : (t.status || "").toUpperCase() === "COMPLETED"
                                ? "bg-emerald-950/80 text-emerald-300 border-emerald-600/50"
                                : (t.status || "").toUpperCase() === "DRAFT"
                                ? "bg-purple-950/80 text-purple-300 border-purple-600/50"
                                : "bg-red-950/80 text-red-400 border-red-600/50"
                            }`}
                          >
                            <option value="DRAFT" className="bg-neutral-900 text-neutral-200">DRAFT (Hidden)</option>
                            <option value="UPCOMING" className="bg-neutral-900 text-neutral-200">UPCOMING (Open)</option>
                            <option value="ONGOING" className="bg-neutral-900 text-neutral-200">ONGOING (Live)</option>
                            <option value="COMPLETED" className="bg-neutral-900 text-neutral-200">COMPLETED</option>
                            <option value="ARCHIVED" className="bg-neutral-900 text-neutral-200">ARCHIVED (Audit)</option>
                          </select>
                          {updatingTourneyStatusId === t.id && (
                            <RotateCw className="w-3 h-3 text-orange-400 animate-spin" />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: FIXTURE GENERATION & LIVE SCORE UPDATING                     */}
      {/* =================================================================== */}
      {activeTab === "fixtures" && (
        <div className="space-y-6">
          {/* Tournament Selection Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-[#2b2b36] bg-black/40 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-neutral-300 uppercase tracking-wider font-display">
                Selected Tournament:
              </label>
              <select
                id="admin-fixture-tourney-select"
                value={selectedTournamentId || ""}
                onChange={(e) => setSelectedTournamentId(Number(e.target.value))}
                className="bg-[#181820] text-white px-3 py-1.5 rounded-lg border border-[#2f2f3d] text-xs font-semibold focus:outline-none focus:border-[#ff5500]"
              >
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.format_type}) — {t.registered_players_count} Players
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3">
              <button
                id="admin-generate-fixtures-btn"
                onClick={handleGenerateFixtures}
                disabled={isGeneratingFixtures || !selectedTournamentId}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] text-white font-display font-semibold text-xs tracking-wider uppercase transition-all shadow-md shadow-orange-950/40 flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isGeneratingFixtures ? <RotateCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>
                  {isGeneratingFixtures
                    ? "Generating Draws..."
                    : `Auto-Generate Draws (${selectedTourney?.format_type || "Format"})`}
                </span>
              </button>

              {isPrivilegedAdmin && (
                <button
                  id="admin-bulk-delete-matches-btn"
                  onClick={handleBulkDeleteFixtures}
                  disabled={isBulkDeletingFixtures || !selectedTournamentId || fixtures.length === 0}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-red-700 to-red-900 hover:from-red-600 hover:to-red-800 text-white font-display font-semibold text-xs tracking-wider uppercase transition-all shadow-md shadow-red-950/40 border border-red-500/30 flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Erase all scheduled match fixtures for this tournament"
                >
                  {isBulkDeletingFixtures ? (
                    <RotateCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isBulkDeletingFixtures ? "Erasing..." : "Erase All Fixtures"}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Fixtures List with Live Score Editing */}
            <div className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <h3 className="text-base font-bold font-display text-white">
                    Match Schedule & Live Scores ({fixtures.length})
                  </h3>
                  {isPrivilegedAdmin && fixtures.length > 0 && (
                    <button
                      onClick={handleBulkDeleteFixtures}
                      disabled={isBulkDeletingFixtures}
                      className="px-2.5 py-1 rounded bg-red-950/60 hover:bg-red-900/80 text-red-400 hover:text-red-200 border border-red-500/30 hover:border-red-500/60 font-display font-bold text-[10px] uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      title="Erase all scheduled match fixtures for this tournament"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{isBulkDeletingFixtures ? "Erasing..." : "Erase All Fixtures"}</span>
                    </button>
                  )}
                </div>
                <span className="text-xs text-neutral-400">
                  Format: <span className="text-[#ff5500] font-semibold">{selectedTourney?.format_type}</span>
                </span>
              </div>

              {loadingFixtures ? (
                <div className="p-8 text-center text-neutral-400">Loading match fixtures...</div>
              ) : fixtures.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-[#262630] text-center space-y-3">
                  <p className="text-sm text-neutral-400">
                    No fixtures found for this tournament. Click &ldquo;Auto-Generate Draws&rdquo; above to pair registered
                    competitors, or add a fixture manually below.
                  </p>
                  <p className="text-xs text-neutral-500">
                    Registered players in this tournament: {registrations.length}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {fixtures.map((f) => {
                    const isEditing = editingScoreId === f.id;

                    return (
                      <div
                        key={f.id}
                        className={`rounded-xl border p-4 transition-all ${
                          f.is_completed
                            ? "bg-[#111115] border-[#222228]"
                            : "bg-[#14141a] border-[#2a2a35] hover:border-[#ff5500]/50"
                        }`}
                      >
                        <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#1e1e24] text-xs">
                          <span className="font-display font-semibold text-[#ff5500] uppercase tracking-wider text-[11px]">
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
                            {isPrivilegedAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteFixture(f.id)}
                                disabled={deletingFixtureId === f.id}
                                className="p-1 rounded bg-red-950/40 hover:bg-red-900/70 text-red-400 hover:text-red-200 border border-red-500/30 hover:border-red-500/60 transition-all cursor-pointer disabled:opacity-50"
                                title="Delete this match fixture"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Players and Scores Row */}
                        <div className="flex items-center justify-between gap-4">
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

                          {/* Score Display / Inputs */}
                          <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-[#0a0a0d] border border-[#23232c]">
                            {isEditing ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="0"
                                  value={score1}
                                  onChange={(e) => setScore1(Number(e.target.value))}
                                  className="w-12 text-center bg-[#181820] text-white py-1 rounded border border-[#ff5500] font-mono font-bold text-lg"
                                />
                                <span className="text-neutral-500 font-bold">-</span>
                                <input
                                  type="number"
                                  min="0"
                                  value={score2}
                                  onChange={(e) => setScore2(Number(e.target.value))}
                                  className="w-12 text-center bg-[#181820] text-white py-1 rounded border border-[#ff5500] font-mono font-bold text-lg"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveScore(f.id)}
                                  className="p-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer ml-1"
                                  title="Save Score"
                                >
                                  <Save className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <div
                                onClick={() => {
                                  setEditingScoreId(f.id);
                                  setScore1(f.player1_score || 0);
                                  setScore2(f.player2_score || 0);
                                }}
                                className="cursor-pointer group flex items-center gap-2 px-2 py-1"
                                title="Click to edit score"
                              >
                                <span className="font-mono font-black text-xl text-white group-hover:text-[#ff5500] transition-colors">
                                  {f.player1_score}
                                </span>
                                <span className="text-neutral-500 font-bold">:</span>
                                <span className="font-mono font-black text-xl text-white group-hover:text-[#ff5500] transition-colors">
                                  {f.player2_score}
                                </span>
                                <Edit3 className="w-3.5 h-3.5 text-neutral-500 group-hover:text-white transition-colors ml-1" />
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

                        {/* Winner confirmation */}
                        {f.verified_winner && (
                          <p className="text-center text-[11px] text-emerald-400 mt-2 font-semibold">
                            Winner: {f.verified_winner.username}
                          </p>
                        )}

                        {/* Phase 3: Official Result & Events Action */}
                        <div className="mt-3 pt-2.5 border-t border-[#1e1e28] flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenOfficialResultModal(f)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181824] hover:bg-[#ff5500]/20 text-neutral-200 hover:text-white border border-[#2b2b3a] hover:border-[#ff5500]/50 font-display text-[11px] font-bold transition-all cursor-pointer"
                            >
                              <Trophy className="w-3.5 h-3.5 text-[#ff5500]" />
                              <span>Official Result & Events</span>
                            </button>

                            {isPrivilegedAdmin && (
                              <button
                                type="button"
                                onClick={() => handleDeleteFixture(f.id)}
                                disabled={deletingFixtureId === f.id}
                                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-950/40 hover:bg-red-900/70 text-red-400 hover:text-red-200 border border-red-500/30 hover:border-red-500/60 font-display text-[11px] font-bold transition-all cursor-pointer disabled:opacity-50"
                                title="Delete match fixture (Admin/Super Admin only)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{deletingFixtureId === f.id ? "Deleting..." : "Delete"}</span>
                              </button>
                            )}
                          </div>

                          {f.is_completed ? (
                            <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Official Result Recorded
                            </span>
                          ) : (
                            <span className="text-[10px] text-neutral-500">
                              Official result pending
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Manual Fixture Addition & Registered Competitor Roster */}
            <div className="space-y-6">
              {/* Manual Fixture Form */}
              <div className="rounded-2xl border border-[#262630] bg-black/40 backdrop-blur-md p-5">
                <h4 className="text-sm font-bold font-display text-white uppercase tracking-wider mb-3">
                  Manual Fixture Draw
                </h4>
                <form onSubmit={handleCreateManualFixture} className="space-y-3">
                  <div>
                    <label className="block text-xs text-neutral-400 mb-1">Player 1</label>
                    <select
                      value={manualP1}
                      onChange={(e) => setManualP1(e.target.value)}
                      className="w-full bg-[#181820] text-white px-3 py-2 rounded-lg border border-[#2d2d38] text-xs focus:outline-none focus:border-[#ff5500]"
                    >
                      <option value="">Select Competitor 1</option>
                      {registrations.map((r) => (
                        <option key={r.user_id} value={r.user_id}>
                          {r.team_name ? `${r.team_name} — ` : ""}
                          {r.player_name || r.user?.name || r.user?.username || `User #${r.user_id}`} ({r.game_id || r.user?.game_id || "No ID"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-neutral-400 mb-1">Player 2</label>
                    <select
                      value={manualP2}
                      onChange={(e) => setManualP2(e.target.value)}
                      className="w-full bg-[#181820] text-white px-3 py-2 rounded-lg border border-[#2d2d38] text-xs focus:outline-none focus:border-[#ff5500]"
                    >
                      <option value="">Select Competitor 2</option>
                      {registrations.map((r) => (
                        <option key={r.user_id} value={r.user_id}>
                          {r.team_name ? `${r.team_name} — ` : ""}
                          {r.player_name || r.user?.name || r.user?.username || `User #${r.user_id}`} ({r.game_id || r.user?.game_id || "No ID"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-neutral-400 mb-1">Stage / Bracket Name</label>
                    <input
                      type="text"
                      value={manualStage}
                      onChange={(e) => setManualStage(e.target.value)}
                      placeholder="e.g. Group A, Semi-Final"
                      className="w-full bg-[#181820] text-white px-3 py-2 rounded-lg border border-[#2d2d38] text-xs focus:outline-none focus:border-[#ff5500]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={actionLoading || registrations.length < 2}
                    className="w-full py-2.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6611] text-white text-xs font-bold font-display uppercase tracking-wider transition-colors disabled:opacity-50"
                  >
                    Add Custom Match
                  </button>
                </form>
              </div>

              {/* Roster of Registered Players */}
              <div className="rounded-2xl border border-[#262630] bg-black/40 backdrop-blur-md p-5">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-bold font-display text-white uppercase tracking-wider">
                    Enrolled Roster ({registrations.length})
                  </h4>
                </div>

                {registrations.length === 0 ? (
                  <p className="text-xs text-neutral-500">No players registered yet for this tournament.</p>
                ) : (
                  <div className="divide-y divide-[#1e1e24] max-h-60 overflow-y-auto">
                    {registrations.map((r) => (
                      <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold text-neutral-200 block truncate">
                            {r.team_name
                              ? `${r.team_name} (${r.player_name || r.user?.name || r.user?.username || `#${r.user_id}`})`
                              : r.player_name || r.user?.name || r.user?.username || `Competitor #${r.user_id}`}
                          </span>
                        </div>
                        <span className="text-[10px] text-neutral-500 shrink-0">
                          {r.game_id || r.user?.game_id || "Gamer ID: N/A"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: GLOBAL ANNOUNCEMENTS MANAGER                                 */}
      {/* =================================================================== */}
      {activeTab === "announcements" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Create Announcement Form */}
          <div className="lg:col-span-1 rounded-2xl border border-[#262630] bg-black/40 backdrop-blur-md p-6 shadow-xl h-fit">
            <div className="flex items-center gap-2 mb-4">
              <Megaphone className="w-5 h-5 text-[#ff5500]" />
              <h2 className="text-lg font-bold font-display text-white">Post Announcement</h2>
            </div>

            <form onSubmit={handlePostAnnouncement} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                  Target Scope *
                </label>
                <select
                  id="admin-announcement-scope"
                  value={announcementTourneyId}
                  onChange={(e) => setAnnouncementTourneyId(e.target.value)}
                  className="w-full bg-[#18181f] text-white px-3 py-2.5 rounded-lg border border-[#2d2d38] text-sm focus:outline-none focus:border-[#ff5500]"
                >
                  <option value="global">Global Platform (All Players & Spectators)</option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      Tournament: {t.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1">
                  Broadcast Message *
                </label>
                <textarea
                  id="admin-announcement-text"
                  required
                  rows={4}
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder="e.g. Registration closes in 1 hour. All captains must check in on WhatsApp group."
                  className="w-full bg-[#18181f] text-white px-3.5 py-2.5 rounded-lg border border-[#2d2d38] text-sm focus:outline-none focus:border-[#ff5500]"
                />
              </div>

              <button
                type="submit"
                id="admin-post-announcement-btn"
                disabled={actionLoading}
                className="w-full py-3 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] text-white font-display font-semibold text-xs tracking-wider uppercase transition-all shadow-lg shadow-orange-950/40 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? <RotateCw className="w-4 h-4 animate-spin" /> : <Megaphone className="w-4 h-4" />}
                <span>Transmit Broadcast</span>
              </button>
            </form>
          </div>

          {/* Announcements Feed */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold font-display text-white">Broadcast History</h2>
              <button
                onClick={fetchAnnouncements}
                className="text-xs text-neutral-400 hover:text-white flex items-center gap-1"
              >
                <RotateCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            {loadingAnnouncements ? (
              <div className="p-8 text-center text-neutral-400">Loading broadcasts...</div>
            ) : announcements.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-[#2b2b35] text-center text-neutral-500">
                No announcements broadcasted yet. Post your first notice above.
              </div>
            ) : (
              <div className="space-y-3">
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    className="p-4 rounded-xl border border-[#262630] bg-black/40 backdrop-blur-md flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-orange-500/20 px-2 py-0.5 text-[10px] font-bold text-[#ff7722] border border-orange-500/40 uppercase">
                          {a.tournament_id ? `Tournament #${a.tournament_id}` : "Global Notice"}
                        </span>
                        <span className="text-neutral-500 text-xs">
                          {new Date(a.timestamp || a.created_at || "").toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-neutral-200 leading-relaxed pt-1">{a.message}</p>
                      <p className="text-[11px] text-neutral-500">
                        Author: {a.admin?.username || `Admin #${a.admin_id}`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteAnnouncement(a.id)}
                      className="text-neutral-500 hover:text-red-400 p-1.5 transition-colors cursor-pointer"
                      title="Delete Announcement"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: OFFICIAL REGISTRATION DOSSIERS & MASTER ROSTERS              */}
      {/* =================================================================== */}
      {activeTab === "registrations" && (
        <div className="space-y-6 animate-fade-in">
          {/* Header & Control Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-6 rounded-2xl border border-[#2b2b36] bg-black/40 backdrop-blur-md">
            <div>
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#ff5500]" />
                <h2 className="text-xl font-bold font-display text-white">
                  COMPETITOR REGISTRATION DOSSIERS
                </h2>
                <span className="rounded bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-[#ff7722] border border-orange-500/30 uppercase tracking-wider">
                  Official Records
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-1">
                Verified player credentials, in-game IDs, availability declarations, and printable tournament rosters.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportMasterCsv}
                className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-display font-semibold transition-all shadow-md cursor-pointer"
                title="Download full CSV roster"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Master CSV</span>
              </button>

              {regTournamentFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDocTournamentId(Number(regTournamentFilter));
                    setIsDocModalOpen(true);
                  }}
                  className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 text-white text-xs font-display font-semibold transition-all shadow-md cursor-pointer"
                  title="View formatted printable document"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>View Tournament Dossier</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const tourneyId = regTournamentFilter === "all" ? undefined : Number(regTournamentFilter);
                  fetchAllRegistrations(tourneyId, regSearchQuery);
                }}
                disabled={loadingAllRegistrations}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#181820] hover:bg-[#20202c] text-neutral-300 text-xs font-semibold border border-[#2e2e3c] transition-all cursor-pointer disabled:opacity-50"
              >
                <RotateCw className={`w-3.5 h-3.5 ${loadingAllRegistrations ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Quick Metrics KPI Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-[#262630] bg-black/40 backdrop-blur-md">
              <div className="flex items-center justify-between text-neutral-400 text-xs">
                <span>Total Enrolled</span>
                <Users className="w-4 h-4 text-[#ff5500]" />
              </div>
              <div className="mt-2 text-2xl font-black font-display text-white">
                {allRegistrations.length}
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">Verified player entries</div>
            </div>

            <div className="p-4 rounded-xl border border-[#262630] bg-black/40 backdrop-blur-md">
              <div className="flex items-center justify-between text-neutral-400 text-xs">
                <span>Confirmed Ready</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="mt-2 text-2xl font-black font-display text-emerald-400">
                {allRegistrations.filter((r) => r.is_confirmed).length}
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">Availability checked</div>
            </div>

            <div className="p-4 rounded-xl border border-[#262630] bg-black/40 backdrop-blur-md">
              <div className="flex items-center justify-between text-neutral-400 text-xs">
                <span>Free Entries</span>
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="mt-2 text-2xl font-black font-display text-cyan-400">
                {allRegistrations.filter((r) => r.payment_status === "free" || !r.payment_status).length}
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">Zero entry fee</div>
            </div>

            <div className="p-4 rounded-xl border border-[#262630] bg-black/40 backdrop-blur-md">
              <div className="flex items-center justify-between text-neutral-400 text-xs">
                <span>Paid / Completed</span>
                <DollarSign className="w-4 h-4 text-amber-400" />
              </div>
              <div className="mt-2 text-2xl font-black font-display text-amber-400">
                {allRegistrations.filter((r) => r.payment_status === "completed").length}
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">Paid prize pool entries</div>
            </div>
          </div>

          {/* Filters & Search Toolbar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-xl border border-[#262630] bg-black/40 backdrop-blur-md">
            {/* Tournament Selector Filter */}
            <div className="flex items-center gap-2.5">
              <label className="text-xs font-bold font-display uppercase tracking-wider text-neutral-400 whitespace-nowrap">
                Tournament:
              </label>
              <select
                id="admin-dossier-tourney-filter"
                value={regTournamentFilter}
                onChange={(e) => setRegTournamentFilter(e.target.value)}
                className="bg-[#181820] text-white px-3 py-1.5 rounded-lg border border-[#2f2f3d] text-xs font-semibold focus:outline-none focus:border-[#ff5500]"
              >
                <option value="all">All Tournaments ({tournaments.length})</option>
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.game_type})
                  </option>
                ))}
              </select>
            </div>

            {/* Competitor Search */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500" />
              <input
                id="admin-dossier-search-input"
                type="text"
                placeholder="Search by player name, Game ID, IGN, WhatsApp, or title..."
                value={regSearchQuery}
                onChange={(e) => setRegSearchQuery(e.target.value)}
                className="w-full bg-[#181820] text-white pl-9 pr-4 py-1.5 rounded-lg border border-[#2f2f3d] text-xs focus:outline-none focus:border-[#ff5500] placeholder:text-neutral-500"
              />
            </div>
          </div>

          {/* Payment QR Configuration Card */}
          <AdminPaymentQrManager />

          {/* Master Table of Competitors */}
          <div className="rounded-2xl border border-[#262630] bg-black/40 backdrop-blur-md overflow-hidden shadow-xl">
            {loadingAllRegistrations ? (
              <div className="p-12 text-center text-neutral-400 flex flex-col items-center justify-center gap-3">
                <LoadingSpinner size="md" variant="football" label="Loading official registration dossiers..." />
              </div>
            ) : allRegistrations.length === 0 ? (
              <div className="p-12 text-center text-neutral-500 space-y-2">
                <FileText className="w-8 h-8 mx-auto text-neutral-600" />
                <p className="text-sm font-semibold text-neutral-400">No competitor registrations found</p>
                <p className="text-xs text-neutral-500">
                  {regSearchQuery || regTournamentFilter !== "all"
                    ? "Try adjusting your search criteria or tournament filter."
                    : "No players have registered for upcoming tournaments yet."}
                </p>
              </div>
            ) : (
              <div className="p-4 sm:p-5 space-y-4">
                {allRegistrations.map((r, idx) => {
                  const tourney = tournaments.find((t) => t.id === r.tournament_id);
                  const tourneyTitle = tourney?.title || r.tournament?.title || `Tournament #${r.tournament_id}`;
                  const gameType = tourney?.game_type || r.tournament?.game_type || "FC";
                  const contactPhone = r.contact_number || r.display_contact_number || "";
                  const waDigits = contactPhone.replace(/\D/g, "");

                  return (
                    <div
                      key={r.id}
                      className="rounded-xl border border-[#252534] bg-[#12121a] p-4 sm:p-5 space-y-4 hover:border-[#ff5500]/40 transition-colors"
                    >
                      {/* Top Header: Player Identity, Club, Tournament, Status & Actions */}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#1f1f2c] pb-3.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-md bg-[#1d1d28] px-1.5 font-mono text-[11px] font-bold text-neutral-400">
                            #{idx + 1}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-black text-white">
                                {r.player_name || r.display_player_name || "Anonymous Player"}
                              </span>
                              {r.user?.username && (
                                <span className="text-xs font-mono text-neutral-400">
                                  @{r.user.username}
                                </span>
                              )}
                              {r.team_name && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 border border-indigo-500/40 px-2.5 py-0.5 text-[11px] font-bold text-indigo-300">
                                  <Trophy className="w-3 h-3 text-amber-400" />
                                  Club / Team: {r.team_name}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
                              <span className="font-semibold text-neutral-200">{tourneyTitle}</span>
                              <span className="rounded px-1.5 py-0.5 text-[9px] font-bold text-[#ff7722] bg-[#ff5500]/15 border border-[#ff5500]/30 font-display">
                                {gameType}
                              </span>
                              <span>•</span>
                              <span>
                                Enrolled: {r.registration_date ? new Date(r.registration_date).toLocaleDateString() : "N/A"}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Status + Actions */}
                        <div className="flex flex-wrap items-center gap-2">
                          {r.is_confirmed ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-950/60 text-emerald-400 border border-emerald-500/40">
                              <CheckCircle2 className="w-3 h-3" />
                              READY
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-950/60 text-amber-400 border border-amber-500/40">
                              <AlertCircle className="w-3 h-3" />
                              PENDING
                            </span>
                          )}

                          {r.payment_status === "free" ? (
                            <span className="rounded-full bg-[#1a1a24] border border-[#2a2a38] px-2.5 py-1 font-mono text-[10px] font-bold text-neutral-400">
                              FREE ENTRY
                            </span>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                                  r.payment_status === "completed" || r.payment_status === "paid"
                                    ? "bg-emerald-950 text-emerald-400 border border-emerald-500/40"
                                    : r.payment_status === "failed"
                                    ? "bg-red-950 text-red-400 border border-red-500/40"
                                    : "bg-amber-950 text-amber-300 border border-amber-500/40"
                                }`}
                              >
                                {r.payment_status}
                              </span>
                              <button
                                type="button"
                                onClick={() => setReviewingPaymentReg(r)}
                                className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-[10px] font-bold uppercase cursor-pointer"
                              >
                                Verify Proof
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDocTournamentId(r.tournament_id);
                              setIsDocModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1a1a24] hover:bg-[#222232] text-cyan-400 hover:text-cyan-300 border border-[#2b2b3a] text-xs font-semibold transition-all cursor-pointer"
                            title="View official printable roster dossier"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Dossier</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleDismissRegistration(
                                r.tournament_id,
                                r.user_id,
                                r.player_name || r.display_player_name || "Competitor"
                              )
                            }
                            disabled={dismissingUserId === r.user_id}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-950/40 hover:bg-red-900/60 text-red-400 hover:text-red-300 border border-red-800/40 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
                            title="Dismiss / Revoke competitor from tournament"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{dismissingUserId === r.user_id ? "..." : "Dismiss"}</span>
                          </button>
                        </div>
                      </div>

                      {/* Core Organiser Follow-Up Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="rounded-lg bg-[#0d0d13] border border-[#20202c] p-2.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                            Esports Game ID
                          </div>
                          <div className="mt-1 font-mono text-xs font-bold text-cyan-300 break-all">
                            {r.game_id || r.display_game_id || "N/A"}
                          </div>
                        </div>

                        <div className="rounded-lg bg-[#0d0d13] border border-[#20202c] p-2.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                            In-Game Name (IGN)
                          </div>
                          <div className="mt-1 font-display text-xs font-bold text-white break-words">
                            {r.game_name || r.display_game_name || "N/A"}
                          </div>
                        </div>

                        <div className="rounded-lg bg-[#0d0d13] border border-[#20202c] p-2.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                            WhatsApp / Follow-up
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-emerald-300">
                              {contactPhone || "—"}
                            </span>
                            {waDigits.length >= 10 && (
                              <a
                                href={`https://wa.me/${waDigits.length === 10 ? `91${waDigits}` : waDigits}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                              >
                                Chat
                              </a>
                            )}
                          </div>
                        </div>

                        <div className="rounded-lg bg-[#0d0d13] border border-[#20202c] p-2.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                            OVR / Rating {r.payment_reference ? "• UTR" : ""}
                          </div>
                          <div className="mt-1 font-mono text-xs font-bold text-amber-300">
                            {r.ovr_rating || "—"}{" "}
                            {r.payment_reference ? (
                              <span className="text-neutral-400 font-normal">
                                • {r.payment_reference}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      {/* Co-op Teammate Roster (if any) */}
                      {Array.isArray(r.teammates) && r.teammates.length > 0 && (
                        <div className="rounded-lg bg-indigo-950/15 border border-indigo-500/25 p-3 space-y-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5" />
                            Co-op Partner Roster
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {r.teammates.map((tm: any, tIdx: number) => (
                              <div
                                key={tIdx}
                                className="rounded-lg bg-[#0d0d14] border border-[#242436] p-2.5 text-xs space-y-1"
                              >
                                <div className="font-bold text-white">
                                  Partner #{tIdx + 2}: {tm.player_name || tm.name || "Partner"}
                                </div>
                                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-neutral-300 font-mono">
                                  <span>ID: <strong className="text-cyan-300">{tm.game_id || "—"}</strong></span>
                                  <span>IGN: <strong className="text-white">{tm.game_name || "—"}</strong></span>
                                  {tm.contact_number && (
                                    <span>Ph: <strong className="text-emerald-300">{tm.contact_number}</strong></span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Custom Form Responses (clean readable labels) */}
                      {r.custom_responses && Object.keys(r.custom_responses).length > 0 && (
                        <div className="rounded-lg bg-amber-950/10 border border-amber-500/25 p-3 space-y-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            Submitted Form Details
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {Object.entries(r.custom_responses).map(([k, v]) => {
                              const matchingField = (
                                tourney?.registration_config?.custom_fields || []
                              ).find((f) => f.id === k || f.key === k);
                              const prettyLabel =
                                matchingField?.label ||
                                k
                                  .replace(/_/g, " ")
                                  .replace(/\b\w/g, (ch) => ch.toUpperCase());
                              return (
                                <div
                                  key={k}
                                  className="rounded-lg bg-[#0d0d13] border border-[#222230] px-2.5 py-2 text-xs"
                                >
                                  <span className="block text-[10px] font-semibold text-neutral-400">
                                    {prettyLabel}
                                  </span>
                                  <span className="font-bold text-white break-words">
                                    {String(v)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. Platform Statistics Management Section */}
      {activeTab === "stats" && (
        <div className="space-y-8 animate-fade-in">
          {/* Section Header Card */}
          <div className="rounded-2xl border border-[#23232b] bg-black/40 backdrop-blur-md p-6 sm:p-8 relative overflow-hidden shadow-2xl">
            <div className="pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full bg-[#ff5500]/10 blur-3xl" />
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff5500]/20 to-[#ff2200]/10 border border-[#ff5500]/40 text-[#ff5500] shadow-[0_0_20px_rgba(255,85,0,0.2)]">
                  <BarChart3 className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl sm:text-2xl font-black font-display text-white tracking-wide uppercase">
                      Platform Statistics Management
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/60 text-emerald-400 border border-emerald-500/40 px-2.5 py-0.5 text-[10px] font-bold font-display uppercase tracking-wider">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                      Live Sync
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-400">
                    Manually manage and publish headline statistics displayed across the public homepage hero banner.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  id="admin-refresh-stats-btn"
                  onClick={fetchStats}
                  disabled={loadingStats || savingStats}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#181820] hover:bg-[#20202c] border border-[#2d2d3c] text-xs font-bold text-neutral-200 hover:text-white transition-all cursor-pointer disabled:opacity-50"
                  title="Reload current database values"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${loadingStats ? "animate-spin text-[#ff5500]" : ""}`} />
                  <span>{loadingStats ? "Fetching..." : "Refresh Live"}</span>
                </button>
              </div>
            </div>

            {/* Live Hero Strip Preview */}
            <div className="mt-8 pt-6 border-t border-[#1e1e26]">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2 text-xs font-bold text-neutral-300 font-display uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-[#ffaa00]" />
                  <span>Real-Time Homepage Hero Strip Preview</span>
                </div>
                {stats?.updated_at && (
                  <div className="flex items-center gap-1.5 text-[11px] text-neutral-400">
                    <Clock className="w-3 h-3 text-neutral-500" />
                    <span>Last updated: {new Date(stats.updated_at).toLocaleString()}</span>
                  </div>
                )}
              </div>

              {/* Strip Preview Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 rounded-2xl border border-[#23232b] bg-black/40 backdrop-blur-md p-4 sm:p-5 shadow-inner">
                {/* 1. Prize Money Card */}
                <div className="flex flex-col items-center p-3 rounded-xl bg-black/30 border border-[#22222c] relative overflow-hidden group">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    <Trophy className="h-3.5 w-3.5 text-[#ffaa00]" />
                    Prize Money Paid
                  </div>
                  <div className="mt-1 text-2xl font-black text-white sm:text-3xl font-display">
                    ₹{Number(prizeMoneyInput || 0).toLocaleString('en-IN')}+
                  </div>
                  <div className="text-[11px] text-[#ff7722] mt-0.5">Instant Crypto/Bank Payouts</div>
                </div>

                {/* 2. Active Competitors Card */}
                <div className="flex flex-col items-center p-3 rounded-xl bg-black/30 border border-[#22222c] relative overflow-hidden group">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    <Users className="h-3.5 w-3.5 text-[#ff5500]" />
                    Active Competitors
                  </div>
                  <div className="mt-1 text-2xl font-black text-white sm:text-3xl font-display">
                    {Number(competitorsInput || 0).toLocaleString()}+
                  </div>
                  <div className="text-[11px] text-neutral-400 mt-0.5">Registered Gamers</div>
                </div>

                {/* 3. Tournaments Hosted Card */}
                <div className="flex flex-col items-center p-3 rounded-xl bg-black/30 border border-[#22222c] relative overflow-hidden group">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    <Gamepad2 className="h-3.5 w-3.5 text-[#00e5ff]" />
                    Tournaments Hosted
                  </div>
                  <div className="mt-1 text-2xl font-black text-white sm:text-3xl font-display">
                    {Number(tournamentsInput || 0).toLocaleString()}+
                  </div>
                  <div className="text-[11px] text-neutral-400 mt-0.5">FC & PES Seasons</div>
                </div>

                {/* 4. Fair Play Rate Card */}
                <div className="flex flex-col items-center p-3 rounded-xl bg-black/30 border border-[#22222c] relative overflow-hidden group">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                    Fair Play Rate
                  </div>
                  <div className="mt-1 text-2xl font-black text-white sm:text-3xl font-display">
                    99.8%
                  </div>
                  <div className="text-[11px] text-emerald-400 mt-0.5">Referee Verified</div>
                </div>
              </div>
            </div>
          </div>

          {/* Edit Form Card */}
          <div className="rounded-2xl border border-[#23232b] bg-black/40 backdrop-blur-md p-6 sm:p-8 shadow-2xl relative">
            <div className="mb-6">
              <h3 className="text-lg font-bold font-display text-white uppercase tracking-wider flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-[#ff5500]" />
                <span>Configure Community Metrics</span>
              </h3>
              <p className="text-xs text-neutral-400 mt-1">
                Enter revised totals below and click &quot;Publish Statistics&quot; to push updates immediately to the public homepage.
              </p>
            </div>

            <form onSubmit={handleSaveStats} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Field 1: Total Prize Money */}
                <div className="space-y-2">
                  <label
                    htmlFor="stat-total-prize-money"
                    className="block text-xs font-bold font-display text-neutral-300 uppercase tracking-wider"
                  >
                    Total Prize Money (₹ INR)
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#ffaa00]">
                      <IndianRupee className="h-4 w-4" />
                    </div>
                    <input
                      id="stat-total-prize-money"
                      name="total_prize_money"
                      type="number"
                      step="any"
                      min="0"
                      required
                      value={prizeMoneyInput}
                      onChange={(e) => setPrizeMoneyInput(e.target.value)}
                      placeholder="e.g. 25000"
                      className="w-full rounded-xl border border-[#2a2a35] bg-[#0e0e12] pl-10 pr-4 py-3 text-sm text-white placeholder-neutral-500 focus:border-[#ff5500] focus:ring-1 focus:ring-[#ff5500] focus:outline-none transition-all"
                    />
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    Current Live: <span className="text-white font-semibold">₹{Number(stats?.total_prize_money || 0).toLocaleString('en-IN')}</span>
                  </p>
                  {/* Preset quick adjustments */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[1000, 5000, 10000].map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        onClick={() => setPrizeMoneyInput((prev) => (Number(prev) || 0) + inc)}
                        className="px-2 py-1 rounded-md bg-[#1a1a24] hover:bg-[#222232] text-neutral-300 text-[10px] font-semibold border border-[#2b2b3a] transition-colors"
                      >
                        +₹{inc.toLocaleString('en-IN')}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Field 2: Active Competitors */}
                <div className="space-y-2">
                  <label
                    htmlFor="stat-active-competitors"
                    className="block text-xs font-bold font-display text-neutral-300 uppercase tracking-wider"
                  >
                    Active Competitors
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#ff5500]">
                      <Users className="h-4 w-4" />
                    </div>
                    <input
                      id="stat-active-competitors"
                      name="active_competitors"
                      type="number"
                      step="1"
                      min="0"
                      required
                      value={competitorsInput}
                      onChange={(e) => setCompetitorsInput(e.target.value)}
                      placeholder="e.g. 12400"
                      className="w-full rounded-xl border border-[#2a2a35] bg-[#0e0e12] pl-10 pr-4 py-3 text-sm text-white placeholder-neutral-500 focus:border-[#ff5500] focus:ring-1 focus:ring-[#ff5500] focus:outline-none transition-all"
                    />
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    Current Live: <span className="text-white font-semibold">{Number(stats?.active_competitors || 0).toLocaleString()}</span>
                  </p>
                  {/* Preset quick adjustments */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[100, 500, 1000].map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        onClick={() => setCompetitorsInput((prev) => (Number(prev) || 0) + inc)}
                        className="px-2 py-1 rounded-md bg-[#1a1a24] hover:bg-[#222232] text-neutral-300 text-[10px] font-semibold border border-[#2b2b3a] transition-colors"
                      >
                        +{inc.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Field 3: Tournaments Hosted */}
                <div className="space-y-2">
                  <label
                    htmlFor="stat-tournaments-hosted"
                    className="block text-xs font-bold font-display text-neutral-300 uppercase tracking-wider"
                  >
                    Tournaments Hosted
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#00e5ff]">
                      <Gamepad2 className="h-4 w-4" />
                    </div>
                    <input
                      id="stat-tournaments-hosted"
                      name="tournaments_hosted"
                      type="number"
                      step="1"
                      min="0"
                      required
                      value={tournamentsInput}
                      onChange={(e) => setTournamentsInput(e.target.value)}
                      placeholder="e.g. 180"
                      className="w-full rounded-xl border border-[#2a2a35] bg-[#0e0e12] pl-10 pr-4 py-3 text-sm text-white placeholder-neutral-500 focus:border-[#ff5500] focus:ring-1 focus:ring-[#ff5500] focus:outline-none transition-all"
                    />
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    Current Live: <span className="text-white font-semibold">{Number(stats?.tournaments_hosted || 0).toLocaleString()}</span>
                  </p>
                  {/* Preset quick adjustments */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[1, 5, 10].map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        onClick={() => setTournamentsInput((prev) => (Number(prev) || 0) + inc)}
                        className="px-2 py-1 rounded-md bg-[#1a1a24] hover:bg-[#222232] text-neutral-300 text-[10px] font-semibold border border-[#2b2b3a] transition-colors"
                      >
                        +{inc}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Form Action Controls */}
              <div className="pt-6 border-t border-[#1e1e26] flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-xs text-neutral-400 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Updates are executed through protected endpoint <code className="text-neutral-300">PUT /api/admin/settings/stats</code></span>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleResetStats}
                    disabled={savingStats || loadingStats}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#16161c] hover:bg-[#1e1e26] border border-[#2a2a35] text-xs font-bold text-neutral-300 hover:text-white transition-all cursor-pointer disabled:opacity-50"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Reset Changes</span>
                  </button>

                  <button
                    type="submit"
                    id="admin-save-stats-btn"
                    disabled={savingStats || loadingStats}
                    aria-busy={savingStats}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#ff3300] to-[#ff6600] hover:from-[#ff4400] hover:to-[#ff7700] text-xs font-bold text-white uppercase tracking-wider font-display shadow-[0_0_20px_rgba(255,85,0,0.4)] transition-all cursor-pointer disabled:opacity-50"
                  >
                    {savingStats ? (
                      <>
                        <LoadingSpinner size="sm" variant="football" />
                        <span>Publishing...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>Publish Statistics</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Payment Screenshot Review Modal */}
      <PaymentScreenshotReviewModal
        registrationId={reviewingPaymentReg?.id || null}
        playerName={reviewingPaymentReg?.player_name || reviewingPaymentReg?.display_player_name || undefined}
        tournamentTitle={reviewingPaymentReg?.tournament?.title}
        paymentReference={reviewingPaymentReg?.payment_reference}
        paymentStatus={reviewingPaymentReg?.payment_status}
        onClose={() => setReviewingPaymentReg(null)}
        onVerified={() => {
          setSuccessMsg("Payment verification updated!");
          const tourneyFilterId =
            regTournamentFilter !== "all" ? Number(regTournamentFilter) : undefined;
          fetchAllRegistrations(tourneyFilterId, regSearchQuery);
        }}
      />

      {/* Official Roster Document Modal (Printable / PDF / CSV) */}
      <RosterDocumentModal
        isOpen={isDocModalOpen}
        tournamentId={selectedDocTournamentId}
        onClose={() => {
          setIsDocModalOpen(false);
          setSelectedDocTournamentId(null);
        }}
        onDismissSuccess={() => {
          const tourneyFilterId =
            regTournamentFilter !== "all" ? Number(regTournamentFilter) : undefined;
          fetchAllRegistrations(tourneyFilterId, regSearchQuery);
          if (selectedTournamentId) {
            fetchFixtures(selectedTournamentId);
          }
        }}
      />

      {/* Phase 3: Official Match Result & Events Entry Modal */}
      {isOfficialModalOpen && officialFixture && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div
            className="relative w-full max-w-2xl rounded-2xl border border-[#ff5500]/50 bg-[#101016] p-6 shadow-[0_0_60px_rgba(255,85,0,0.3)] space-y-5 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between pb-3 border-b border-[#22222d]">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#ff5500] font-display">
                  Official Match Reporting • Match #{officialFixture.id}
                </span>
                <h3 className="text-xl font-display font-black text-white">
                  Enter Official Match Result
                </h3>
                <p className="text-xs text-neutral-400">
                  {officialFixture.stage} • Official referee score & match events (goals, yellow/red cards).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOfficialModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#181822] text-neutral-400 hover:text-white border border-[#2c2c3a] cursor-pointer"
              >
                ✕
              </button>
            </div>

            {loadingOfficialSheet ? (
              <div className="p-12 text-center text-neutral-400 flex flex-col items-center justify-center gap-3">
                <LoadingSpinner size="md" variant="stadium" label="Loading competitor rosters and 25-man squad data..." />
              </div>
            ) : (
              <div className="space-y-5">
                {/* Score Input Banner */}
                <div className="p-4 rounded-xl bg-[#14141e] border border-[#252535] flex items-center justify-around gap-4">
                  {/* Home */}
                  <div className="text-center flex-1">
                    <p className="font-bold text-white text-sm line-clamp-1">
                      {officialFixture.player1?.username || `Player #${officialFixture.player1_id}`}
                    </p>
                    <p className="text-[10px] text-neutral-500 mb-2 font-mono">
                      {officialSheet?.home_squad?.squad_name || "Home Competitor"}
                    </p>
                    <input
                      type="number"
                      min="0"
                      value={officialScore1}
                      onChange={(e) => setOfficialScore1(Number(e.target.value))}
                      className="w-16 h-12 text-center bg-[#0d0d12] text-white rounded-xl border border-[#ff5500] font-mono font-black text-2xl mx-auto block"
                    />
                  </div>

                  <div className="font-display font-black text-neutral-600 text-xl">VS</div>

                  {/* Away */}
                  <div className="text-center flex-1">
                    <p className="font-bold text-white text-sm line-clamp-1">
                      {officialFixture.player2?.username || `Player #${officialFixture.player2_id}`}
                    </p>
                    <p className="text-[10px] text-neutral-500 mb-2 font-mono">
                      {officialSheet?.away_squad?.squad_name || "Away Competitor"}
                    </p>
                    <input
                      type="number"
                      min="0"
                      value={officialScore2}
                      onChange={(e) => setOfficialScore2(Number(e.target.value))}
                      className="w-16 h-12 text-center bg-[#0d0d12] text-white rounded-xl border border-[#ff5500] font-mono font-black text-2xl mx-auto block"
                    />
                  </div>
                </div>

                {/* Match Events Builder */}
                <div className="space-y-3 p-4 rounded-xl bg-[#14141e] border border-[#252535]">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider font-display flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#ff5500]" />
                      Assign Match Events (Goals & Cards)
                    </h4>
                    <span className="text-[10px] text-neutral-400 font-mono">
                      {officialEvents.length} events logged
                    </span>
                  </div>

                  {/* Event input controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    {/* Event Type */}
                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-neutral-400 mb-1">
                        Event Type
                      </label>
                      <select
                        value={eventType}
                        onChange={(e) => setEventType(e.target.value as MatchEventType)}
                        className="w-full bg-[#181822] text-white px-2.5 py-2 rounded-lg border border-[#2b2b3a] text-xs font-semibold focus:outline-none focus:border-[#ff5500]"
                      >
                        <option value="GOAL">⚽ Goal</option>
                        <option value="YELLOW_CARD">🟨 Yellow Card</option>
                        <option value="RED_CARD">🟥 Red Card</option>
                      </select>
                    </div>

                    {/* Squad Player Selection */}
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] uppercase font-semibold text-neutral-400 mb-1">
                        Player (25-Man Squad)
                      </label>
                      <select
                        value={eventPlayerId}
                        onChange={(e) => setEventPlayerId(e.target.value)}
                        className="w-full bg-[#181822] text-white px-2.5 py-2 rounded-lg border border-[#2b2b3a] text-xs focus:outline-none focus:border-[#ff5500]"
                      >
                        <option value="">-- Unassigned / General --</option>
                        {officialSheet?.home_squad && (
                          <optgroup label={`${officialFixture.player1?.username || "Home"} (${officialSheet.home_squad.squad_name || "Squad"})`}>
                            {officialSheet.home_squad.players.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.player_name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {officialSheet?.away_squad && (
                          <optgroup label={`${officialFixture.player2?.username || "Away"} (${officialSheet.away_squad.squad_name || "Squad"})`}>
                            {officialSheet.away_squad.players.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.player_name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>

                    {/* Minute & Add */}
                    <div>
                      <label className="block text-[10px] uppercase font-semibold text-neutral-400 mb-1">
                        Minute & Add
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min="1"
                          max="130"
                          placeholder="Min"
                          value={eventMinute}
                          onChange={(e) => setEventMinute(e.target.value)}
                          className="w-16 bg-[#181822] text-white px-2 py-2 rounded-lg border border-[#2b2b3a] text-xs text-center font-mono focus:outline-none focus:border-[#ff5500]"
                        />
                        <button
                          type="button"
                          onClick={handleAddOfficialEvent}
                          className="flex-1 py-2 bg-[#ff5500] hover:bg-[#ff6611] text-white rounded-lg text-xs font-bold font-display cursor-pointer"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Logged Events Table */}
                  {officialEvents.length > 0 ? (
                    <div className="border border-[#252535] rounded-xl overflow-hidden bg-[#0d0d12]">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#151520] text-neutral-400 uppercase text-[10px] font-semibold border-b border-[#252535]">
                          <tr>
                            <th className="py-2 px-3 w-16 text-center">Min</th>
                            <th className="py-2 px-3 w-28">Type</th>
                            <th className="py-2 px-3">Player</th>
                            <th className="py-2 px-3 w-16 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1e1e2c]">
                          {officialEvents.map((evt, idx) => {
                            let pName = "Unassigned";
                            let teamName = "";
                            const allPlayers = [
                              ...(officialSheet?.home_squad?.players || []),
                              ...(officialSheet?.away_squad?.players || []),
                            ];
                            const found = allPlayers.find((p) => p.id === evt.squad_player_id);
                            if (found) {
                              pName = found.player_name;
                              if (officialSheet?.home_squad?.players.some((p) => p.id === found.id)) {
                                teamName = officialFixture.player1?.username || "Home";
                              } else {
                                teamName = officialFixture.player2?.username || "Away";
                              }
                            }

                            return (
                              <tr key={idx} className="hover:bg-neutral-900/50">
                                <td className="py-2 px-3 text-center font-mono text-neutral-400 font-bold">
                                  {evt.minute ? `${evt.minute}'` : "--"}
                                </td>
                                <td className="py-2 px-3 font-semibold">
                                  {evt.event_type === "GOAL" && (
                                    <span className="text-emerald-400 flex items-center gap-1">⚽ Goal</span>
                                  )}
                                  {evt.event_type === "YELLOW_CARD" && (
                                    <span className="text-yellow-400 flex items-center gap-1">🟨 Yellow</span>
                                  )}
                                  {evt.event_type === "RED_CARD" && (
                                    <span className="text-red-400 flex items-center gap-1">🟥 Red</span>
                                  )}
                                </td>
                                <td className="py-2 px-3 font-bold text-white">
                                  {pName} {teamName && <span className="text-[10px] text-neutral-400 font-normal">({teamName})</span>}
                                </td>
                                <td className="py-2 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveOfficialEvent(idx)}
                                    className="text-neutral-500 hover:text-red-400 text-xs cursor-pointer font-bold"
                                  >
                                    Remove
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-3 text-center rounded-lg border border-dashed border-[#282838] text-[11px] text-neutral-500">
                      No match events added yet. Select event type and player from the 25-man squad above.
                    </div>
                  )}
                </div>

                {/* Footer buttons */}
                <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#22222d]">
                  <button
                    type="button"
                    onClick={() => setIsOfficialModalOpen(false)}
                    disabled={submittingOfficialResult}
                    className="px-4 py-2 rounded-xl bg-[#161622] hover:bg-[#20202e] text-xs font-bold text-neutral-300 font-display transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitOfficialResult}
                    disabled={submittingOfficialResult}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] text-white font-display text-xs font-bold uppercase tracking-wider shadow-lg shadow-orange-950/40 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {submittingOfficialResult ? (
                      <RotateCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>Confirm Official Result</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Auction Admin Console Modal */}
      {selectedAuctionTourney && (
        <AuctionAdminModal
          isOpen={!!selectedAuctionTourney}
          tournament={selectedAuctionTourney}
          onClose={() => setSelectedAuctionTourney(null)}
          onSuccess={() => fetchTournaments()}
        />
      )}

      {/* Strict Red Confirmation Modal for Tournament Deletion (Super Admin) */}
      {tournamentToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-2xl border-2 border-red-600 bg-[#0d090a] p-6 sm:p-8 shadow-[0_0_50px_rgba(239,68,68,0.4)]">
            <div className="flex items-center gap-3 text-red-500 mb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-950 border border-red-500/40">
                <AlertCircle className="h-7 w-7 text-red-500" />
              </div>
              <div>
                <h3 className="text-xl font-black uppercase tracking-tight text-white font-display">
                  SOFT DELETE &amp; ARCHIVE TOURNAMENT
                </h3>
                <span className="text-xs text-red-400 font-semibold uppercase">Financial Audit Trails Preserved</span>
              </div>
            </div>

            <div className="rounded-xl border border-red-800/40 bg-red-950/30 p-4 mb-5 text-xs text-neutral-300 space-y-2">
              <p>
                You are archiving tournament: <strong className="text-white">'{tournamentToDelete.title}'</strong> (ID #{tournamentToDelete.id}).
              </p>
              <p className="text-red-300 font-semibold">
                🛡️ AUDIT PRESERVED: This tournament and associated registrations will be marked as archived (is_deleted = True) and hidden from public player pages. All financial audit trails, player registrations, and Razorpay Order/Payment IDs will remain securely stored in the database for compliance and accounting.
              </p>
            </div>

            <div className="mb-5">
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-300 mb-2">
                Type <span className="text-red-400 font-mono">DELETE</span> to confirm:
              </label>
              <input
                type="text"
                value={confirmDeleteInput}
                onChange={(e) => setConfirmDeleteInput(e.target.value)}
                placeholder="Type DELETE to confirm"
                className="w-full rounded-lg border border-red-800/60 bg-neutral-900 px-4 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500 font-mono"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-neutral-800">
              <button
                type="button"
                onClick={() => setTournamentToDelete(null)}
                disabled={isDeletingTourney}
                className="px-4 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmDeleteTournament}
                disabled={
                  isDeletingTourney ||
                  (confirmDeleteInput.trim().toUpperCase() !== 'DELETE' &&
                    confirmDeleteInput.trim() !== tournamentToDelete.title)
                }
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-extrabold uppercase tracking-wider transition-all shadow-[0_0_20px_rgba(239,68,68,0.5)] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>{isDeletingTourney ? 'Archiving...' : 'Confirm Soft Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 6. Escalated AI Queries / Support Tickets */}
      {activeTab === "tickets" && (
        <div className="space-y-5 animate-fade-in">
          <div className="rounded-2xl border border-[#23232b] bg-black/40 backdrop-blur-md p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="text-lg font-black font-display text-white uppercase tracking-wide flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-[#ff5500]" />
                  Escalated Player Queries (AI Forwarded)
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Questions forwarded by the Phoenix AI Guide when staff review is required.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(["ALL", "PENDING", "RESOLVED"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTicketFilter(f)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                      ticketFilter === f
                        ? "bg-[#ff5500]/20 border-[#ff5500] text-white"
                        : "bg-[#15151c] border-[#262632] text-neutral-400 hover:text-white"
                    }`}
                  >
                    {f}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={fetchSupportTickets}
                  className="px-3 py-1.5 rounded-lg bg-[#16161f] border border-[#2a2a38] text-xs font-bold text-neutral-300 hover:text-white cursor-pointer flex items-center gap-1"
                >
                  <RotateCw className={`h-3.5 w-3.5 ${loadingTickets ? "animate-spin" : ""}`} />
                  Refresh
                </button>
              </div>
            </div>

            {supportTickets.filter((t) => ticketFilter === "ALL" || t.status === ticketFilter).length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#2a2a38] bg-[#0e0e14] p-8 text-center text-xs text-neutral-400">
                No escalated queries found in this view.
              </div>
            ) : (
              <div className="space-y-3">
                {supportTickets
                  .filter((t) => ticketFilter === "ALL" || t.status === ticketFilter)
                  .map((ticket) => (
                    <div
                      key={ticket.id}
                      className="rounded-xl border border-[#252532] bg-[#101017] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-neutral-400">#{ticket.id}</span>
                          <span className="font-bold text-white">
                            {ticket.user_name || "Guest Competitor"}
                          </span>
                          <span className="text-neutral-500">•</span>
                          <span className="text-neutral-400 text-[11px]">
                            {ticket.created_at ? new Date(ticket.created_at).toLocaleString() : ""}
                          </span>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            ticket.status === "PENDING"
                              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                              : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          }`}
                        >
                          {ticket.status}
                        </span>
                      </div>

                      <div className="rounded-lg bg-black/40 border border-[#1f1f2a] p-3 text-sm text-neutral-200">
                        {ticket.question}
                      </div>

                      {ticket.admin_response && (
                        <div className="rounded-lg bg-emerald-950/20 border border-emerald-500/30 p-2.5 text-xs text-emerald-300">
                          <strong>Admin Reply:</strong> {ticket.admin_response}
                        </div>
                      )}

                      {ticket.status === "PENDING" && (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={ticketReplyDrafts[ticket.id] || ""}
                            onChange={(e) =>
                              setTicketReplyDrafts((prev) => ({ ...prev, [ticket.id]: e.target.value }))
                            }
                            placeholder="Write admin response or resolution note..."
                            className="flex-1 rounded-lg border border-[#2a2a38] bg-[#16161f] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={resolvingTicketId === ticket.id}
                            onClick={() => handleResolveSupportTicket(ticket.id)}
                            className="rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                          >
                            {resolvingTicketId === ticket.id ? "Saving..." : "Resolve & Save"}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
