"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Tournament, TournamentRegistrationPayload, RegistrationCustomField } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { tournamentApi, paymentApi, apiClient, formatErrorMessage } from "@/lib/apiClient";
import QRPaymentSection from "@/components/QRPaymentSection";
import {
  X,
  Trophy,
  User,
  Gamepad2,
  Phone,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ShieldCheck,
  Check,
  Users,
  Gavel,
  Eye,
  BadgeCheck,
  BookOpen,
  FileText,
  ExternalLink,
} from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";

interface TournamentRegistrationModalProps {
  isOpen: boolean;
  tournament: Tournament | null;
  onClose: () => void;
  onSuccess: (tournamentId: number) => void;
}

export const TournamentRegistrationModal: React.FC<TournamentRegistrationModalProps> = ({
  isOpen,
  tournament,
  onClose,
  onSuccess,
}) => {
  const router = useRouter();
  const { user } = useAuth();

  const isAuction = Boolean(tournament?.match_format === "auction" || tournament?.is_auction);
  const isCoop = Boolean(tournament?.match_format === "coop");
  const teamSize = tournament?.team_size || (isCoop ? 2 : 1);
  const regConfig = tournament?.registration_config || {};
  const customFields: RegistrationCustomField[] = regConfig.custom_fields || [];

  // Live FCFS Club Selection state
  const [liveClubList, setLiveClubList] = useState<string[]>([]);
  const [liveTakenClubs, setLiveTakenClubs] = useState<string[]>([]);
  const clubList: string[] = (
    liveClubList.length > 0 ? liveClubList : regConfig.club_list || []
  )
    .map((c) => String(c).trim())
    .filter(Boolean);
  const takenClubSet = new Set(
    (liveTakenClubs.length > 0 ? liveTakenClubs : tournament?.taken_clubs || []).map((c) =>
      c.toLowerCase()
    )
  );

  // Core Solo / Captain Details
  const [name, setName] = useState("");
  const [gameId, setGameId] = useState("");
  const [gameName, setGameName] = useState("");
  const [ovrRating, setOvrRating] = useState<string>("80");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [isAvailableToPlay, setIsAvailableToPlay] = useState(false);

  // Co-op / Team Registration State
  const [teamName, setTeamName] = useState("");
  const [teammates, setTeammates] = useState<
    Array<{ name: string; game_id: string; game_name: string; contact_number?: string }>
  >([]);

  // Dynamic Custom Questionnaire / Stat Responses
  const [customResponses, setCustomResponses] = useState<Record<string, any>>({});

  // QR Payment Screenshot & UTR
  const [paymentScreenshotFile, setPaymentScreenshotFile] = useState<File | null>(null);
  const [paymentReference, setPaymentReference] = useState<string>("");

  // 25-Man Squad Builder state
  const [squadName, setSquadName] = useState("");
  const [squadPlayers, setSquadPlayers] = useState<string[]>([]);
  const [newPlayerInput, setNewPlayerInput] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const initializedKeyRef = useRef<string | null>(null);

  const SAMPLE_SQUAD_PRESET = [
    "L. Messi", "C. Ronaldo", "K. Mbappe", "E. Haaland", "Vinicius Jr.",
    "K. De Bruyne", "L. Modric", "J. Bellingham", "Rodri", "F. Valverde",
    "T. Kroos", "A. Davies", "V. van Dijk", "R. Dias", "A. Hakimi",
    "T. Alexander-Arnold", "Marquinhos", "T. Courtois", "Ederson", "B. Saka",
    "H. Kane", "M. Salah", "Pedri", "Gavi", "A. Bastoni"
  ];

  // Initialize or pre-fill form fields ONCE per modal open + tournament (never wipe user input on background focus sync)
  useEffect(() => {
    if (!isOpen || !tournament) {
      initializedKeyRef.current = null;
      return;
    }
    const initKey = `${tournament.id}:${user?.id || "anon"}`;
    if (initializedKeyRef.current === initKey) {
      return;
    }
    initializedKeyRef.current = initKey;

    if (isOpen && tournament) {
      setName(user?.name || "");
      setWhatsappNumber(user?.whatsapp_number || "");
      setIsAvailableToPlay(false);
      setSquadName(user?.name ? `${user.name}'s Squad` : "Phoenix All-Stars");
      setSquadPlayers([]);
      setNewPlayerInput("");
      setTeamName("");

      // Smart game-specific pre-fill (FC vs PES)
      const rawGame = String(tournament.game_type || (tournament as any).game || "").toLowerCase();
      const tGameKey =
        rawGame.includes("pes") || rawGame.includes("efootball")
          ? "pes"
          : rawGame.includes("fc") || rawGame.includes("fifa")
          ? "fc"
          : null;

      if (tGameKey === "pes") {
        const pesP = user?.game_profiles?.pes;
        if (pesP?.game_id) {
          setGameId(pesP.game_id);
          setOvrRating(pesP.collective_strength ? String(pesP.collective_strength) : "80");
        } else if (user?.game_profiles?.fc?.game_id) {
          setGameId("");
          setOvrRating("80");
        } else {
          setGameId(user?.game_id || "");
          setOvrRating("80");
        }
      } else if (tGameKey === "fc") {
        const fcP = user?.game_profiles?.fc;
        if (fcP?.game_id) {
          setGameId(fcP.game_id);
          setOvrRating(fcP.ovr ? String(fcP.ovr) : "80");
        } else if (user?.game_profiles?.pes?.game_id) {
          setGameId("");
          setOvrRating("80");
        } else {
          setGameId(user?.game_id || "");
          setOvrRating("80");
        }
      } else {
        setGameId(user?.game_id || "");
        setOvrRating("80");
      }
      setGameName("");

      // Fetch live club availability for FCFS selection
      setLiveClubList((tournament.registration_config?.club_list || []).map(String));
      setLiveTakenClubs(tournament.taken_clubs || []);
      apiClient
        .get<{ club_list: string[]; taken_clubs: string[] }>(
          `/tournaments/${tournament.id}/available-clubs`
        )
        .then((res) => {
          if (Array.isArray(res.data?.club_list)) setLiveClubList(res.data.club_list);
          if (Array.isArray(res.data?.taken_clubs)) setLiveTakenClubs(res.data.taken_clubs);
        })
        .catch(() => {});

      // Initialize partner slots for (team_size - 1) partners
      const partnerCount = Math.max(0, (tournament.team_size || (tournament.match_format === "coop" ? 2 : 1)) - 1);
      const initialPartners = Array.from({ length: partnerCount }, () => ({
        name: "",
        game_id: "",
        game_name: "",
        contact_number: "",
      }));
      setTeammates(initialPartners);

      // Pre-fill custom responses if options available
      const initialCustom: Record<string, any> = {};
      (tournament.registration_config?.custom_fields || []).forEach((f) => {
        if (f.field_type === "select" && f.options && f.options.length > 0) {
          initialCustom[f.id] = f.options[0];
        } else {
          initialCustom[f.id] = "";
        }
      });
      setCustomResponses(initialCustom);

      setErrorMsg(null);
      setValidationErrors({});
    }
  }, [isOpen, tournament, user]);

  if (!isOpen || !tournament) return null;

  const handleAddPlayer = () => {
    const trimmed = newPlayerInput.trim();
    if (!trimmed) return;
    if (squadPlayers.length >= 25) {
      setValidationErrors((prev) => ({ ...prev, squad: "Maximum of 25 players reached." }));
      return;
    }
    if (squadPlayers.some((p) => p.toLowerCase() === trimmed.toLowerCase())) {
      setValidationErrors((prev) => ({ ...prev, squad: `"${trimmed}" is already on the squad.` }));
      return;
    }
    setSquadPlayers((prev) => [...prev, trimmed]);
    setNewPlayerInput("");
    setValidationErrors((prev) => {
      const copy = { ...prev };
      delete copy.squad;
      return copy;
    });
  };

  const handleRemovePlayer = (index: number) => {
    setSquadPlayers((prev) => prev.filter((_, i) => i !== index));
  };

  const handleLoadSampleSquad = () => {
    setSquadPlayers(SAMPLE_SQUAD_PRESET);
    setValidationErrors((prev) => {
      const copy = { ...prev };
      delete copy.squad;
      return copy;
    });
  };

  const validate = () => {
    const errors: Record<string, string> = {};

    if (!name.trim()) {
      errors.name = "Full Name is required.";
    } else if (name.trim().length < 2) {
      errors.name = "Name must be at least 2 characters.";
    }

    if (!gameId.trim()) {
      errors.gameId = "Game ID / Gamer Tag is required.";
    } else if (gameId.trim().length < 2) {
      errors.gameId = "Game ID must be at least 2 characters.";
    }

    if (!gameName.trim()) {
      errors.gameName = "In-Game Name (IGN) is required.";
    } else if (gameName.trim().length < 2) {
      errors.gameName = "Game Name must be at least 2 characters.";
    }

    if (!isAvailableToPlay) {
      errors.checkbox = "You must confirm that you are able to play the tournament.";
    }

    if (clubList.length > 0) {
      if (!teamName.trim()) {
        errors.teamName = "Please select an available club from the shortlist.";
      } else if (takenClubSet.has(teamName.trim().toLowerCase())) {
        errors.teamName = `"${teamName}" was just claimed. Please pick another club.`;
      }
    }

    // Co-op team validations
    if (isCoop) {
      teammates.forEach((tm, idx) => {
        if (!tm.name.trim()) {
          errors[`partner_${idx}_name`] = `Partner #${idx + 2} name is required.`;
        }
        if (!tm.game_id.trim()) {
          errors[`partner_${idx}_gameId`] = `Partner #${idx + 2} Game ID is required.`;
        }
        if (!tm.game_name.trim()) {
          errors[`partner_${idx}_gameName`] = `Partner #${idx + 2} IGN is required.`;
        }
      });
    }

    // Required custom fields validation
    customFields.forEach((cf) => {
      if (cf.required) {
        const val = customResponses[cf.id];
        if (val === undefined || val === null || String(val).trim() === "") {
          errors[`custom_${cf.id}`] = `${cf.label} is required.`;
        }
      }
    });

    if (tournament.requires_squad_registration && !isAuction) {
      if (squadPlayers.length === 0) {
        errors.squad = "This tournament requires squad registration. Enter at least 1 player (up to 25).";
      } else if (squadPlayers.length > 25) {
        errors.squad = "Squad roster cannot exceed 25 players.";
      }
    }

    if ((tournament.entry_fee || 0) > 0 && !paymentScreenshotFile) {
      errors.paymentScreenshot = "Please upload your payment screenshot before submitting.";
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!validate()) {
      return;
    }

    setLoading(true);

    const payload: TournamentRegistrationPayload = {
      name: name.trim(),
      game_id: gameId.trim(),
      game_name: gameName.trim(),
      whatsapp_number: whatsappNumber.trim() || undefined,
      is_available_to_play: isAvailableToPlay,
      ovr_rating: parseInt(ovrRating, 10) || 75,
      team_name: teamName.trim() || undefined,
      teammates: isCoop ? teammates : undefined,
      custom_responses: Object.keys(customResponses).length > 0 ? customResponses : undefined,
      payment_reference: (tournament.entry_fee || 0) > 0 ? (paymentReference.trim() || undefined) : undefined,
      ...(tournament.requires_squad_registration && !isAuction ? {
        squad_name: squadName.trim() || `${name.trim()}'s Squad`,
        squad_players: squadPlayers,
      } : {}),
    };

    try {
      const reg = await tournamentApi.register(tournament.id, payload);
      if ((tournament.entry_fee || 0) > 0 && paymentScreenshotFile && reg?.id) {
        await paymentApi.uploadPaymentScreenshot(reg.id, paymentScreenshotFile, paymentReference);
      }
      onSuccess(tournament.id);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        formatErrorMessage(
          err,
          "Registration failed. You may already be registered or the tournament is closed."
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const isFormComplete =
    name.trim().length >= 2 &&
    gameId.trim().length >= 2 &&
    gameName.trim().length >= 2 &&
    isAvailableToPlay &&
    (clubList.length === 0 || (teamName.trim().length > 0 && !takenClubSet.has(teamName.trim().toLowerCase()))) &&
    (!tournament.requires_squad_registration || isAuction || (squadPlayers.length >= 1 && squadPlayers.length <= 25));

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-6 bg-black/90">
      <div
        className={`relative w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden rounded-2xl border bg-[#101015] my-auto ${
          isAuction
            ? "border-amber-500/50 shadow-[0_0_40px_rgba(245,158,11,0.2)]"
            : isCoop
            ? "border-indigo-500/50 shadow-[0_0_40px_rgba(99,102,241,0.2)]"
            : "border-[#ff5500]/40 shadow-[0_0_40px_rgba(255,85,0,0.22)]"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle static gradient accent (GPU-safe on mobile) */}
        <div
          className="pointer-events-none absolute inset-0 z-0 opacity-25"
          style={{
            background:
              "radial-gradient(circle at top right, rgba(255, 85, 0, 0.25), transparent 55%), radial-gradient(circle at bottom left, rgba(79, 70, 229, 0.18), transparent 55%)",
          }}
        />

        {/* Modal Header */}
        <div className="relative shrink-0 border-b border-[#22222a] p-4 sm:p-6 sm:pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-[#ff5500]/20 border border-[#ff5500]/40 text-[10px] font-black uppercase tracking-wider text-[#ff7722] font-display">
                  {tournament.game_type} ESPORTS
                </span>

                {isAuction ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[10px] font-bold text-amber-300 font-display flex items-center gap-1 shadow-sm">
                    <Gavel className="w-3 h-3 text-amber-400" />
                    LIVE AUCTION DRAFT
                  </span>
                ) : isCoop ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-[10px] font-bold text-indigo-300 font-display flex items-center gap-1 shadow-sm">
                    <Users className="w-3 h-3 text-indigo-400" />
                    {`${teamSize}v${teamSize} CO-OP TEAM`}
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-cyan-950/40 border border-cyan-500/30 text-[10px] font-bold text-cyan-400 font-display">
                    1v1 INDIVIDUAL
                  </span>
                )}

                <span className="px-2 py-0.5 rounded-full bg-emerald-950/40 border border-emerald-500/30 text-[10px] font-bold text-emerald-400 font-display">
                  {tournament.entry_fee === 0 ? "FREE ENTRY" : `₹${tournament.entry_fee} ENTRY`}
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-display font-black text-white tracking-wide">
                {isAuction
                  ? "Live Auction Draft Pool Entry"
                  : isCoop
                  ? `Co-op Team Registration (${teamSize} Players)`
                  : "Tournament Registration"}
              </h2>
              <p className="text-xs text-neutral-400 font-medium">
                Enrolling into: <span className="text-neutral-200 font-bold">{tournament.title}</span>
              </p>
            </div>

            <button
              onClick={onClose}
              disabled={loading}
              className="p-1.5 rounded-lg bg-[#181820] text-neutral-400 hover:text-white border border-[#2b2b35] transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 flex items-center gap-4 text-[11px] text-neutral-400 pt-2 border-t border-[#1a1a20]">
            <span className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#ff5500]" />
              Start Date: {new Date(tournament.start_date).toLocaleDateString()}
            </span>
            <span>•</span>
            <span className="flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-emerald-400" />
              Prize: ₹{tournament.prize_pool.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Error Notification */}
        {errorMsg && (
          <div className="mx-6 mt-4 p-3.5 rounded-xl bg-red-950/50 border border-red-500/50 flex items-center gap-2.5 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Adaptive Form Body OR Link Game Required Gate */}
        {(() => {
          const rawG = String(tournament.game_type || (tournament as any).game || "").toLowerCase();
          const reqGame: "fc" | "pes" | null =
            rawG.includes("pes") || rawG.includes("efootball")
              ? "pes"
              : rawG.includes("fc") || rawG.includes("fifa")
              ? "fc"
              : null;
          const needsLink = Boolean(
            user && reqGame && !user.game_profiles?.[reqGame]?.game_id
          );
          if (needsLink && reqGame) {
            const gameLabel = reqGame === "pes" ? "eFootball (PES)" : "EA Sports FC";
            return (
              <div className="relative z-10 p-6 sm:p-8 text-center space-y-4 overflow-y-auto">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-400">
                  <Gamepad2 className="h-7 w-7" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-white font-display uppercase">
                    Link {gameLabel} First
                  </h3>
                  <p className="text-xs text-neutral-300 max-w-md mx-auto leading-relaxed">
                    You haven&apos;t linked your <strong>{gameLabel}</strong> credentials yet. Please link your{" "}
                    {reqGame === "pes" ? "Konami ID" : "EA FC ID"} in your Player Profile Card first, then return to register.
                  </p>
                </div>
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      router.push(`/dashboard?linkGame=${reqGame}`);
                    }}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:brightness-110 text-white font-display text-xs font-bold uppercase tracking-wider shadow-lg shadow-orange-950/50 cursor-pointer"
                  >
                    Go to Dashboard &amp; Link {gameLabel}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#2b2b36] text-xs font-semibold text-neutral-300 hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            );
          }
          return null;
        })()}

        {(!user ||
          (() => {
            const rawG = String(tournament.game_type || (tournament as any).game || "").toLowerCase();
            const reqGame: "fc" | "pes" | null =
              rawG.includes("pes") || rawG.includes("efootball")
                ? "pes"
                : rawG.includes("fc") || rawG.includes("fifa")
                ? "fc"
                : null;
            return !reqGame || Boolean(user.game_profiles?.[reqGame]?.game_id);
          })()) && (
        <form onSubmit={handleSubmit} className="relative z-10 p-4 sm:p-6 space-y-5 flex-1 overflow-y-auto">
          {/* Tournament Info, Rules & Rulebook PDF */}
          {(tournament.description || tournament.rules || tournament.rulebook_pdf_url) && (
            <div className="p-3.5 rounded-xl bg-[#13131b] border border-[#262634] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-display font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Tournament Info & Rules</span>
                </span>
                {tournament.rulebook_pdf_url && (
                  <a
                    href={tournamentApi.getRulebookPdfHref(tournament.id, tournament.rulebook_pdf_url) || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-[10px] font-bold text-cyan-300 uppercase tracking-wider transition-colors"
                  >
                    <FileText className="w-3 h-3" />
                    <span>Rulebook PDF</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </div>
              {tournament.description && (
                <p className="text-xs text-neutral-300 leading-relaxed whitespace-pre-line max-h-24 overflow-y-auto">
                  {tournament.description}
                </p>
              )}
              {tournament.rules && (
                <details className="group">
                  <summary className="text-[11px] font-semibold text-[#ff7722] cursor-pointer select-none hover:underline">
                    View Tournament Rules & Regulations
                  </summary>
                  <div className="mt-2 p-2.5 rounded-lg bg-[#0d0d12] border border-[#1f1f2a] text-[11px] text-neutral-300 whitespace-pre-line max-h-36 overflow-y-auto leading-relaxed">
                    {tournament.rules}
                  </div>
                </details>
              )}
            </div>
          )}

          {/* Auction Mode Header Banner & Explanation */}
          {isAuction && (
            <div className="p-4 rounded-xl bg-gradient-to-r from-amber-950/40 via-[#18150f] to-[#101015] border border-amber-500/40 shadow-[0_0_20px_rgba(245,158,11,0.15)] space-y-2">
              <div className="flex items-center gap-2 text-amber-300 font-display font-bold text-xs uppercase tracking-wider">
                <Gavel className="w-4 h-4 text-amber-400 flex-shrink-0" />
                <span>Phoenix Live Auction Draft Pool</span>
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                {regConfig.auction_banner_note ||
                  "You are submitting your player profile into the official Auction Draft Pool. Franchise owners and captains will bid live for your playing rights on stage."}
              </p>
            </div>
          )}

          {/* Co-op Mode Banner */}
          {isCoop && (
            <div className="p-4 rounded-xl bg-indigo-950/20 border border-indigo-500/30 space-y-2">
              <div className="flex items-center gap-2 text-indigo-300 font-display font-bold text-xs uppercase tracking-wider">
                <Users className="w-4 h-4 text-indigo-400" />
                <span>{`${teamSize}v${teamSize} Co-op Team Registration`}</span>
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                As the Team Captain, register your club/squad and teammate roster below. All partners will appear under your official roster.
              </p>
            </div>
          )}

          {/* Unified Club / Team Selection (FCFS Shortlist OR Custom Name) */}
          <div className="p-4 rounded-xl bg-[#14141d] border border-[#262635] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222232] pb-2">
              <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider font-display flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-[#ff5500]" />
                <span>
                  {clubList.length > 0
                    ? "Select Your Club (First-Come, First-Served) *"
                    : "Club / Team Name (Optional Custom Name)"}
                </span>
              </span>
              {clubList.length > 0 && (
                <span className="text-[10px] font-mono text-neutral-400">
                  {clubList.filter((c) => !takenClubSet.has(c.toLowerCase())).length} / {clubList.length} available
                </span>
              )}
            </div>

            {clubList.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {clubList.map((club) => {
                  const isTaken = takenClubSet.has(club.toLowerCase());
                  const isSelected = teamName.toLowerCase() === club.toLowerCase();
                  return (
                    <button
                      key={club}
                      type="button"
                      disabled={isTaken}
                      onClick={() => {
                        setTeamName(club);
                        if (validationErrors.teamName) {
                          setValidationErrors((prev) => {
                            const copy = { ...prev };
                            delete copy.teamName;
                            return copy;
                          });
                        }
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-bold transition-all flex items-center justify-between gap-1.5 ${
                        isTaken
                          ? "bg-[#0d0d12] border-[#1f1f28] text-neutral-600 cursor-not-allowed line-through"
                          : isSelected
                          ? "bg-gradient-to-r from-[#ff5500]/25 to-amber-500/15 border-[#ff5500] text-white shadow-[0_0_14px_rgba(255,85,0,0.3)] cursor-pointer"
                          : "bg-[#181822] border-[#2c2c3c] text-neutral-200 hover:border-cyan-400/50 active:scale-[0.98] cursor-pointer"
                      }`}
                    >
                      <span className="truncate">{club}</span>
                      {isTaken ? (
                        <span className="shrink-0 rounded bg-red-500/15 px-1.5 py-0.5 text-[9px] font-black uppercase text-red-400 no-underline">
                          Taken
                        </span>
                      ) : isSelected ? (
                        <Check className="w-3.5 h-3.5 shrink-0 text-[#ff7722]" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <input
                type="text"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Enter your fancy / esports team or club name (e.g. Phoenix Titans)"
                className="w-full bg-[#181822] text-white px-3.5 py-3 rounded-xl border border-[#2c2c3c] text-sm focus:outline-none focus:border-[#ff5500]"
              />
            )}

            {validationErrors.teamName && (
              <p className="text-[11px] text-red-400 font-medium">{validationErrors.teamName}</p>
            )}
          </div>

          {/* Captain / Solo Competitor Details Section */}
          <div className="space-y-4 p-4 rounded-xl bg-[#14141d] border border-[#262635]">
            <div className="flex items-center justify-between border-b border-[#222232] pb-2">
              <span className="text-xs font-bold text-neutral-200 uppercase tracking-wider font-display flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#ff5500]" />
                <span>{isCoop ? "Captain / Leader Credentials" : "Competitor Credentials"}</span>
              </span>
              <span className="text-[10px] text-neutral-500 uppercase font-mono">
                {isCoop ? "Player 1 (Team Leader)" : "Solo Competitor"}
              </span>
            </div>

            {/* 1. Full Name */}
            <div className="space-y-1.5">
              <label className="flex items-center justify-between text-xs font-bold text-neutral-300 font-display">
                <span>Full Name <span className="text-[#ff5500]">*</span></span>
                <span className="text-[10px] text-neutral-500 font-normal">Real Identity</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (validationErrors.name) {
                    setValidationErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.name;
                      return copy;
                    });
                  }
                }}
                placeholder="e.g. Alex Morgan"
                className={`w-full rounded-xl bg-[#181822] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 border transition-all outline-none focus:border-[#ff5500] ${
                  validationErrors.name ? "border-red-500 bg-red-950/10" : "border-[#2c2c38]"
                }`}
              />
              {validationErrors.name && (
                <p className="text-[11px] text-red-400 font-medium">{validationErrors.name}</p>
              )}
            </div>

            {/* 2. Game ID & Game Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="flex items-center justify-between text-xs font-bold text-neutral-300 font-display">
                  <span className="flex items-center gap-1">
                    <Gamepad2 className="w-3.5 h-3.5 text-cyan-400" />
                    Game ID <span className="text-[#ff5500]">*</span>
                  </span>
                  <span className="text-[10px] text-neutral-500">
                    {tournament.game_type === "FC" ? "EA ID / Gamertag" : "Konami ID"}
                  </span>
                </label>
                <input
                  type="text"
                  value={gameId}
                  onChange={(e) => {
                    setGameId(e.target.value);
                    if (validationErrors.gameId) {
                      setValidationErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.gameId;
                        return copy;
                      });
                    }
                  }}
                  placeholder={tournament.game_type === "FC" ? "e.g. EA_Alex#99" : "e.g. 1029384756"}
                  className={`w-full rounded-xl bg-[#181822] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 border outline-none focus:border-cyan-400 ${
                    validationErrors.gameId ? "border-red-500 bg-red-950/10" : "border-[#2c2c38]"
                  }`}
                />
                {validationErrors.gameId && (
                  <p className="text-[11px] text-red-400 font-medium">{validationErrors.gameId}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center justify-between text-xs font-bold text-neutral-300 font-display">
                  <span className="flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
                    In-Game Name (IGN) <span className="text-[#ff5500]">*</span>
                  </span>
                  <span className="text-[10px] text-neutral-500">Display Handle</span>
                </label>
                <input
                  type="text"
                  value={gameName}
                  onChange={(e) => {
                    setGameName(e.target.value);
                    if (validationErrors.gameName) {
                      setValidationErrors((prev) => {
                        const copy = { ...prev };
                        delete copy.gameName;
                        return copy;
                      });
                    }
                  }}
                  placeholder="e.g. BlitzSniper"
                  className={`w-full rounded-xl bg-[#181822] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 border outline-none focus:border-yellow-400 ${
                    validationErrors.gameName ? "border-red-500 bg-red-950/10" : "border-[#2c2c38]"
                  }`}
                />
                {validationErrors.gameName && (
                  <p className="text-[11px] text-red-400 font-medium">{validationErrors.gameName}</p>
                )}
              </div>
            </div>

            {/* WhatsApp Contact */}
            <div className="space-y-1.5">
              <label className="flex items-center justify-between text-xs font-bold text-neutral-300 font-display">
                <span className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-400" />
                  WhatsApp / Contact Number
                </span>
                <span className="text-[10px] text-neutral-500">Match Alerts & Coordination</span>
              </label>
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="e.g. +91 98765 43210"
                className="w-full rounded-xl bg-[#181822] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 border border-[#2c2c38] outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          {/* Co-op Teammates Partner Cards */}
          {isCoop && teammates.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider font-display flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Teammate Roster ({teammates.length} Partners)</span>
                </span>
                <span className="text-[10px] text-neutral-400 font-mono">Total Team: {teamSize} Players</span>
              </div>

              {teammates.map((tm, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-[#14141e] border border-indigo-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white font-display flex items-center gap-1.5">
                      <BadgeCheck className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Partner #{idx + 2} Credentials</span>
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono">
                      Slot {idx + 2} of {teamSize}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] font-bold text-neutral-400 uppercase mb-0.5 block">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        value={tm.name}
                        onChange={(e) => {
                          const updated = [...teammates];
                          updated[idx].name = e.target.value;
                          setTeammates(updated);
                          if (validationErrors[`partner_${idx}_name`]) {
                            setValidationErrors((prev) => {
                              const copy = { ...prev };
                              delete copy[`partner_${idx}_name`];
                              return copy;
                            });
                          }
                        }}
                        placeholder="Partner real name"
                        className={`w-full bg-[#181824] text-white px-3 py-2 rounded-lg border text-xs outline-none focus:border-indigo-400 ${
                          validationErrors[`partner_${idx}_name`] ? "border-red-500 bg-red-950/20" : "border-[#2c2c3c]"
                        }`}
                      />
                      {validationErrors[`partner_${idx}_name`] && (
                        <p className="text-[10px] text-red-400 mt-0.5">{validationErrors[`partner_${idx}_name`]}</p>
                      )}
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-neutral-400 uppercase mb-0.5 block">
                        Gamer Tag / Game ID *
                      </label>
                      <input
                        type="text"
                        value={tm.game_id}
                        onChange={(e) => {
                          const updated = [...teammates];
                          updated[idx].game_id = e.target.value;
                          setTeammates(updated);
                          if (validationErrors[`partner_${idx}_gameId`]) {
                            setValidationErrors((prev) => {
                              const copy = { ...prev };
                              delete copy[`partner_${idx}_gameId`];
                              return copy;
                            });
                          }
                        }}
                        placeholder="Partner Game ID"
                        className={`w-full bg-[#181824] text-white px-3 py-2 rounded-lg border text-xs outline-none focus:border-indigo-400 ${
                          validationErrors[`partner_${idx}_gameId`] ? "border-red-500 bg-red-950/20" : "border-[#2c2c3c]"
                        }`}
                      />
                      {validationErrors[`partner_${idx}_gameId`] && (
                        <p className="text-[10px] text-red-400 mt-0.5">{validationErrors[`partner_${idx}_gameId`]}</p>
                      )}
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-neutral-400 uppercase mb-0.5 block">
                        In-Game Name (IGN) *
                      </label>
                      <input
                        type="text"
                        value={tm.game_name}
                        onChange={(e) => {
                          const updated = [...teammates];
                          updated[idx].game_name = e.target.value;
                          setTeammates(updated);
                          if (validationErrors[`partner_${idx}_gameName`]) {
                            setValidationErrors((prev) => {
                              const copy = { ...prev };
                              delete copy[`partner_${idx}_gameName`];
                              return copy;
                            });
                          }
                        }}
                        placeholder="Partner IGN"
                        className={`w-full bg-[#181824] text-white px-3 py-2 rounded-lg border text-xs outline-none focus:border-indigo-400 ${
                          validationErrors[`partner_${idx}_gameName`] ? "border-red-500 bg-red-950/20" : "border-[#2c2c3c]"
                        }`}
                      />
                      {validationErrors[`partner_${idx}_gameName`] && (
                        <p className="text-[10px] text-red-400 mt-0.5">{validationErrors[`partner_${idx}_gameName`]}</p>
                      )}
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-neutral-400 uppercase mb-0.5 block">
                        WhatsApp / Contact (Optional)
                      </label>
                      <input
                        type="text"
                        value={tm.contact_number || ""}
                        onChange={(e) => {
                          const updated = [...teammates];
                          updated[idx].contact_number = e.target.value;
                          setTeammates(updated);
                        }}
                        placeholder="+91 98765 43210"
                        className="w-full bg-[#181824] text-white px-3 py-2 rounded-lg border border-[#2c2c3c] text-xs outline-none focus:border-indigo-400"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Dynamic Custom Questions & Player Stats */}
          {customFields.length > 0 && (
            <div className="space-y-3 p-4 rounded-xl bg-[#14141d] border border-[#2b2b3a]">
              <div className="flex items-center justify-between border-b border-[#222232] pb-2">
                <span className="text-xs font-bold text-neutral-200 uppercase tracking-wider font-display flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Competition Stats & Profile Questions</span>
                </span>
                <span className="text-[10px] text-neutral-500">
                  {customFields.length} Custom {customFields.length === 1 ? "Field" : "Fields"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {customFields.map((cf) => {
                  const errorKey = `custom_${cf.id}`;
                  const hasError = validationErrors[errorKey];

                  return (
                    <div key={cf.id} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-neutral-300 font-display flex items-center gap-1">
                          <span>{cf.label}</span>
                          {cf.required && <span className="text-[#ff5500]">*</span>}
                        </label>
                        {cf.show_on_auction_card && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30 font-mono">
                            Auction Card
                          </span>
                        )}
                      </div>

                      {cf.field_type === "select" ? (
                        <select
                          value={customResponses[cf.id] ?? ""}
                          onChange={(e) => {
                            setCustomResponses((prev) => ({ ...prev, [cf.id]: e.target.value }));
                            if (hasError) {
                              setValidationErrors((prev) => {
                                const copy = { ...prev };
                                delete copy[errorKey];
                                return copy;
                              });
                            }
                          }}
                          className={`w-full bg-[#181822] text-white px-3 py-2 rounded-lg border text-xs focus:outline-none focus:border-[#ff5500] ${
                            hasError ? "border-red-500 bg-red-950/20" : "border-[#2c2c38]"
                          }`}
                        >
                          <option value="">Select option...</option>
                          {(cf.options || []).map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : cf.field_type === "textarea" ? (
                        <textarea
                          rows={2}
                          value={customResponses[cf.id] ?? ""}
                          onChange={(e) => {
                            setCustomResponses((prev) => ({ ...prev, [cf.id]: e.target.value }));
                            if (hasError) {
                              setValidationErrors((prev) => {
                                const copy = { ...prev };
                                delete copy[errorKey];
                                return copy;
                              });
                            }
                          }}
                          placeholder={cf.placeholder || `Enter ${cf.label}...`}
                          className={`w-full bg-[#181822] text-white px-3 py-2 rounded-lg border text-xs focus:outline-none focus:border-[#ff5500] ${
                            hasError ? "border-red-500 bg-red-950/20" : "border-[#2c2c38]"
                          }`}
                        />
                      ) : (
                        <input
                          type={cf.field_type === "number" ? "number" : "text"}
                          value={customResponses[cf.id] ?? ""}
                          onChange={(e) => {
                            setCustomResponses((prev) => ({ ...prev, [cf.id]: e.target.value }));
                            if (hasError) {
                              setValidationErrors((prev) => {
                                const copy = { ...prev };
                                delete copy[errorKey];
                                return copy;
                              });
                            }
                          }}
                          placeholder={cf.placeholder || `Enter ${cf.label}...`}
                          className={`w-full bg-[#181822] text-white px-3 py-2 rounded-lg border text-xs focus:outline-none focus:border-[#ff5500] ${
                            hasError ? "border-red-500 bg-red-950/20" : "border-[#2c2c38]"
                          }`}
                        />
                      )}
                      {hasError && (
                        <p className="text-[10px] text-red-400 font-medium">{hasError}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Auction Player Card Preview (For Auction Mode) */}
          {isAuction && (
            <div className="p-4 rounded-xl bg-[#0c0c12] border border-amber-500/30 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-amber-400 uppercase tracking-wider font-display flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
                  <span>Auction Draft Stage Card Preview</span>
                </span>
                <span className="text-[10px] text-neutral-400">
                  Visible to Franchise Executives on Live Floor
                </span>
              </div>

              <div className="p-3.5 rounded-lg bg-gradient-to-br from-[#181824] via-[#121218] to-[#0e0e14] border border-[#2d2d42] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
                <div className="space-y-0.5">
                  <div className="text-base font-bold text-white font-display flex items-center gap-2">
                    <span>{gameName.trim() || name.trim() || "Player Handle"}</span>
                    <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">
                      LOT CANDIDATE
                    </span>
                  </div>
                  <div className="text-xs text-cyan-400 font-mono">
                    ID: {gameId.trim() || "GAMER_TAG"}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 justify-start sm:justify-end">
                  {customFields
                    .filter((f) => f.show_on_auction_card)
                    .map((f) => (
                      <span
                        key={f.id}
                        className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-[10px] font-bold text-amber-300 font-mono"
                      >
                        {f.label}: {customResponses[f.id] || "—"}
                      </span>
                    ))}
                  {customFields.filter((f) => f.show_on_auction_card).length === 0 && (
                    <span className="text-[10px] text-neutral-500 italic">
                      Base Tier Candidate
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Phase 2: 25-Man Squad Builder (When requires_squad_registration is True and not Auction) */}
          {tournament.requires_squad_registration && !isAuction && (
            <div className="space-y-3 p-4 rounded-xl bg-[#14141d] border border-[#ff5500]/40 shadow-[0_0_20px_rgba(255,85,0,0.1)]">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-bold text-white font-display">
                  <Users className="w-3.5 h-3.5 text-[#ff5500]" />
                  <span>25-Man Squad Roster</span> <span className="text-[#ff5500]">*</span>
                </label>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                    squadPlayers.length >= 1 && squadPlayers.length <= 25
                      ? "bg-emerald-950/60 text-emerald-400 border border-emerald-500/30"
                      : "bg-red-950/60 text-red-400 border border-red-500/30"
                  }`}
                >
                  {squadPlayers.length} / 25 Players
                </span>
              </div>

              {/* Add Player Input Row */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPlayerInput}
                  onChange={(e) => setNewPlayerInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddPlayer();
                    }
                  }}
                  placeholder="Enter squad player name (e.g. L. Messi)"
                  disabled={squadPlayers.length >= 25}
                  className="flex-1 rounded-lg bg-[#1a1a24] px-3 py-2 text-xs text-white placeholder-neutral-500 border border-[#2d2d3c] outline-none focus:border-[#ff5500] disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={handleAddPlayer}
                  disabled={!newPlayerInput.trim() || squadPlayers.length >= 25}
                  className="px-3.5 py-2 rounded-lg bg-[#ff5500] hover:bg-[#ff6611] disabled:opacity-40 text-white font-display text-xs font-bold transition-colors cursor-pointer"
                >
                  Add
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] pt-1">
                <button
                  type="button"
                  onClick={handleLoadSampleSquad}
                  className="text-[#ff7722] hover:text-[#ff9944] hover:underline font-semibold cursor-pointer flex items-center gap-1"
                >
                  <span>⚡ Quick-Load Pro 25-Man Preset</span>
                </button>
                {squadPlayers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSquadPlayers([])}
                    className="text-neutral-500 hover:text-red-400 transition-colors cursor-pointer text-[10px]"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {/* Squad List Badges */}
              {squadPlayers.length > 0 ? (
                <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-[#262635] rounded-lg p-2 bg-[#0c0c12]">
                  <div className="flex flex-wrap gap-1.5">
                    {squadPlayers.map((player, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#171722] border border-[#2d2d3d] text-[11px] text-neutral-200"
                      >
                        <span className="text-[#ff5500] font-mono text-[10px] font-bold">#{idx + 1}</span>
                        <span className="font-semibold">{player}</span>
                        <button
                          type="button"
                          onClick={() => handleRemovePlayer(idx)}
                          className="text-neutral-500 hover:text-red-400 ml-0.5 text-xs font-bold leading-none cursor-pointer"
                          title="Remove player"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 text-center rounded-lg border border-dashed border-[#282836] text-[11px] text-neutral-500">
                  No players registered in squad yet. Type names above or load the 25-player preset.
                </div>
              )}

              {validationErrors.squad && (
                <p className="text-[11px] text-red-400 font-medium">{validationErrors.squad}</p>
              )}
            </div>
          )}

          {/* QR Payment & Screenshot Upload for Paid Tournaments */}
          {(tournament.entry_fee || 0) > 0 && (
            <QRPaymentSection
              entryFee={tournament.entry_fee}
              screenshotFile={paymentScreenshotFile}
              onScreenshotChange={(file) => {
                setPaymentScreenshotFile(file);
                if (file && validationErrors.paymentScreenshot) {
                  setValidationErrors((prev) => {
                    const copy = { ...prev };
                    delete copy.paymentScreenshot;
                    return copy;
                  });
                }
              }}
              paymentReference={paymentReference}
              onPaymentReferenceChange={setPaymentReference}
              error={validationErrors.paymentScreenshot}
            />
          )}

          {/* Mandatory Checkbox: "I confirm that I am able to play" */}
          <div
            className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
              isAvailableToPlay
                ? "bg-emerald-950/20 border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.15)]"
                : validationErrors.checkbox
                ? "bg-red-950/20 border-red-500/50"
                : "bg-[#14141a] border-[#2b2b36] hover:border-neutral-500"
            }`}
            onClick={() => {
              setIsAvailableToPlay((prev) => !prev);
              if (validationErrors.checkbox) {
                setValidationErrors((prev) => {
                  const copy = { ...prev };
                  delete copy.checkbox;
                  return copy;
                });
              }
            }}
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all ${
                  isAvailableToPlay
                    ? "bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-400 text-black font-black"
                    : "border-neutral-500 bg-[#1b1b24]"
                }`}
              >
                {isAvailableToPlay && <Check className="w-3.5 h-3.5 text-black stroke-[3]" />}
              </div>

              <div className="space-y-0.5 select-none">
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>
                    {isAuction
                      ? "I confirm availability for the Live Auction Draft & scheduled matches"
                      : "I confirm that I am able to play this tournament"}
                  </span>
                  <span className="text-[#ff5500] font-black">*</span>
                </p>
                <p className="text-[11px] text-neutral-400 leading-snug">
                  I agree to be present on the scheduled start date, maintain fair play conduct, and coordinate with tournament administrators.
                </p>
              </div>
            </div>
          </div>
          {validationErrors.checkbox && (
            <p className="text-[11px] text-red-400 font-medium pl-1">{validationErrors.checkbox}</p>
          )}

          {/* Modal Actions */}
          <div className="pt-3 flex items-center justify-end gap-3 border-t border-[#1e1e24]">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl bg-[#16161c] hover:bg-[#1f1f26] text-xs font-bold text-neutral-300 font-display transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={loading || !isFormComplete}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-display text-xs font-bold uppercase tracking-wider text-white shadow-lg transition-all ${
                isFormComplete
                  ? isAuction
                    ? "bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 shadow-[0_0_25px_rgba(245,158,11,0.45)] cursor-pointer"
                    : isCoop
                    ? "bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 shadow-[0_0_25px_rgba(99,102,241,0.45)] cursor-pointer"
                    : "bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] hover:to-[#ff3300] shadow-[0_0_25px_rgba(255,85,0,0.45)] cursor-pointer"
                  : "bg-neutral-800 text-neutral-500 border border-neutral-700 cursor-not-allowed opacity-60"
              }`}
            >
              {loading ? (
                <>
                  <LoadingSpinner size="sm" variant="football" />
                  <span>Submitting Entry...</span>
                </>
              ) : isAuction ? (
                <>
                  <Gavel className="w-4 h-4" />
                  <span>{tournament.entry_fee > 0 ? `Pay ₹${tournament.entry_fee} & Enter Draft` : "Enter Auction Pool"}</span>
                </>
              ) : isCoop ? (
                <>
                  <Users className="w-4 h-4" />
                  <span>{tournament.entry_fee > 0 ? `Pay ₹${tournament.entry_fee} & Register Team` : "Register Team Squad"}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>{tournament.entry_fee > 0 ? `Pay ₹${tournament.entry_fee} & Register` : "Confirm & Register"}</span>
                </>
              )}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};

export default TournamentRegistrationModal;
