"use client";

import React, { useState, useEffect } from "react";
import { Tournament, TournamentRegistrationPayload } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { tournamentApi, formatErrorMessage } from "@/lib/apiClient";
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
} from "lucide-react";
import { motion } from "framer-motion";
import LoadingSpinner from "@/components/LoadingSpinner";
import AnimatedArenaBg from "@/components/AnimatedArenaBg";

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
  const { user } = useAuth();

  const [name, setName] = useState("");
  const [gameId, setGameId] = useState("");
  const [gameName, setGameName] = useState("");
  const [ovrRating, setOvrRating] = useState<string>("80");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [isAvailableToPlay, setIsAvailableToPlay] = useState(false);

  // Phase 2: 25-Man Squad Builder state
  const [squadName, setSquadName] = useState("");
  const [squadPlayers, setSquadPlayers] = useState<string[]>([]);
  const [newPlayerInput, setNewPlayerInput] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<{
    name?: string;
    gameId?: string;
    gameName?: string;
    ovrRating?: string;
    checkbox?: string;
    squad?: string;
  }>({});

  const SAMPLE_SQUAD_PRESET = [
    "L. Messi", "C. Ronaldo", "K. Mbappe", "E. Haaland", "Vinicius Jr.",
    "K. De Bruyne", "L. Modric", "J. Bellingham", "Rodri", "F. Valverde",
    "T. Kroos", "A. Davies", "V. van Dijk", "R. Dias", "A. Hakimi",
    "T. Alexander-Arnold", "Marquinhos", "T. Courtois", "Ederson", "B. Saka",
    "H. Kane", "M. Salah", "Pedri", "Gavi", "A. Bastoni"
  ];

  // Initialize or pre-fill form fields when modal opens or user/tournament changes
  useEffect(() => {
    if (isOpen && tournament) {
      setName(user?.name || "");
      setGameId(user?.game_id || "");
      // Pre-fill IGN with username or name if available
      setGameName(user?.username || user?.name || "");
      setOvrRating("80");
      setWhatsappNumber(user?.whatsapp_number || "");
      setIsAvailableToPlay(false);
      setSquadName(user?.name ? `${user.name}'s Squad` : "Phoenix All-Stars");
      setSquadPlayers([]);
      setNewPlayerInput("");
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
    setValidationErrors((prev) => ({ ...prev, squad: undefined }));
  };

  const handleRemovePlayer = (index: number) => {
    setSquadPlayers((prev) => prev.filter((_, i) => i !== index));
  };

  const handleLoadSampleSquad = () => {
    setSquadPlayers(SAMPLE_SQUAD_PRESET);
    setValidationErrors((prev) => ({ ...prev, squad: undefined }));
  };

  const validate = () => {
    const errors: {
      name?: string;
      gameId?: string;
      gameName?: string;
      ovrRating?: string;
      checkbox?: string;
      squad?: string;
    } = {};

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

    const parsedOvr = parseInt(ovrRating, 10);
    if (!ovrRating || isNaN(parsedOvr)) {
      errors.ovrRating = "Current OVR / Rating is required.";
    }

    if (!isAvailableToPlay) {
      errors.checkbox = "You must confirm that you are able to play the tournament.";
    }

    if (tournament.requires_squad_registration) {
      if (squadPlayers.length === 0) {
        errors.squad = "This tournament requires squad registration. Enter at least 1 player (up to 25).";
      } else if (squadPlayers.length > 25) {
        errors.squad = "Squad roster cannot exceed 25 players.";
      }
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
      ...(tournament.requires_squad_registration ? {
        squad_name: squadName.trim() || `${name.trim()}'s Squad`,
        squad_players: squadPlayers,
      } : {}),
    };

    try {
      await tournamentApi.register(tournament.id, payload);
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
    (!tournament.requires_squad_registration || (squadPlayers.length >= 1 && squadPlayers.length <= 25));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/85 backdrop-blur-md animate-fade-in">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 280, damping: 24 }}
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-[#ff5500]/40 bg-[#101015] shadow-[0_0_60px_rgba(255,85,0,0.3)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Animated Stadium Floodlights & Blueprint Accent */}
        <div className="pointer-events-none absolute inset-0 z-0 opacity-25">
          <AnimatedArenaBg showOverlayPattern={true} className="h-full w-full" />
        </div>
        <div className="pointer-events-none absolute -bottom-20 -left-20 h-48 w-48 rounded-full bg-cyan-500/10 blur-3xl" />

        {/* Modal Header */}
        <div className="relative border-b border-[#22222a] p-6 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#ff5500]/20 border border-[#ff5500]/40 text-[10px] font-black uppercase tracking-wider text-[#ff7722] font-display">
                  {tournament.game_type} ESPORTS
                </span>
                <span className="px-2 py-0.5 rounded-full bg-cyan-950/40 border border-cyan-500/30 text-[10px] font-bold text-cyan-400 font-display">
                  {tournament.format_type || "Knockout"}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-950/40 border border-emerald-500/30 text-[10px] font-bold text-emerald-400 font-display">
                  {tournament.entry_fee === 0 ? "FREE ENTRY" : `₹${tournament.entry_fee} ENTRY`}
                </span>
                {tournament.requires_squad_registration && (
                  <span className="px-2 py-0.5 rounded-full bg-orange-950/40 border border-orange-500/40 text-[10px] font-bold text-orange-400 font-display">
                    25-MAN SQUAD
                  </span>
                )}
                {tournament.knockout_format && (
                  <span className="px-2 py-0.5 rounded-full bg-purple-950/40 border border-purple-500/40 text-[10px] font-bold text-purple-400 font-display">
                    {tournament.knockout_format === "HOME_AWAY" ? "2-LEG (HOME/AWAY)" : "1-LEG (SINGLE)"}
                  </span>
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-display font-black text-white tracking-wide">
                Tournament Registration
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

        {/* Registration Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-[11px] text-neutral-400 leading-relaxed">
            Please fill in your competitor entries below. These details will be officially recorded on
            the tournament roster document for match verification.
          </p>

          {/* 1. Full Name */}
          <div className="space-y-1.5">
            <label className="flex items-center justify-between text-xs font-bold text-neutral-300 font-display">
              <span className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#ff5500]" />
                Full Name / Player Name <span className="text-[#ff5500]">*</span>
              </span>
              <span className="text-[10px] text-neutral-500 uppercase font-normal">Real Identity</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (validationErrors.name) {
                  setValidationErrors((prev) => ({ ...prev, name: undefined }));
                }
              }}
              placeholder="e.g. Alex Morgan"
              className={`w-full rounded-xl bg-[#16161e] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 border transition-all outline-none focus:border-[#ff5500] focus:ring-2 focus:ring-[#ff5500]/30 focus:shadow-[0_0_15px_rgba(255,85,0,0.25)] ${
                validationErrors.name ? "border-red-500 bg-red-950/10 focus:ring-red-500/30" : "border-[#2c2c38]"
              }`}
            />
            {validationErrors.name && (
              <p className="text-[11px] text-red-400 font-medium">{validationErrors.name}</p>
            )}
          </div>

          {/* 2. Game ID (Gamer Tag / PSN / EA ID / Konami ID) */}
          <div className="space-y-1.5">
            <label className="flex items-center justify-between text-xs font-bold text-neutral-300 font-display">
              <span className="flex items-center gap-1.5">
                <Gamepad2 className="w-3.5 h-3.5 text-cyan-400" />
                Game ID / Gamer Tag <span className="text-[#ff5500]">*</span>
              </span>
              <span className="text-[10px] text-neutral-500 uppercase font-normal">
                {tournament.game_type === "FC" ? "EA ID / PSN / Gamertag" : "Konami ID / User ID"}
              </span>
            </label>
            <input
              type="text"
              value={gameId}
              onChange={(e) => {
                setGameId(e.target.value);
                if (validationErrors.gameId) {
                  setValidationErrors((prev) => ({ ...prev, gameId: undefined }));
                }
              }}
              placeholder={
                tournament.game_type === "FC"
                  ? "e.g. EA_AlexPro#99 or PSN: PhoenixAlex"
                  : "e.g. KONAMI_Alex#1234 or Mobile ID"
              }
              className={`w-full rounded-xl bg-[#16161e] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 border transition-all outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/30 focus:shadow-[0_0_15px_rgba(0,229,255,0.25)] ${
                validationErrors.gameId ? "border-red-500 bg-red-950/10 focus:ring-red-500/30" : "border-[#2c2c38]"
              }`}
            />
            {validationErrors.gameId && (
              <p className="text-[11px] text-red-400 font-medium">{validationErrors.gameId}</p>
            )}
          </div>

          {/* 3. Game Name (In-Game Nickname / Handle) */}
          <div className="space-y-1.5">
            <label className="flex items-center justify-between text-xs font-bold text-neutral-300 font-display">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
                Game Name / In-Game Nickname (IGN) <span className="text-[#ff5500]">*</span>
              </span>
              <span className="text-[10px] text-neutral-500 uppercase font-normal">Bracket Display Name</span>
            </label>
            <input
              type="text"
              value={gameName}
              onChange={(e) => {
                setGameName(e.target.value);
                if (validationErrors.gameName) {
                  setValidationErrors((prev) => ({ ...prev, gameName: undefined }));
                }
              }}
              placeholder="e.g. PhoenixStriker or BlitzKing"
              className={`w-full rounded-xl bg-[#16161e] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 border transition-colors outline-none focus:border-yellow-400 ${
                validationErrors.gameName ? "border-red-500 bg-red-950/10" : "border-[#2c2c38]"
              }`}
            />
            {validationErrors.gameName && (
              <p className="text-[11px] text-red-400 font-medium">{validationErrors.gameName}</p>
            )}
          </div>

          {/* 4. Current OVR / Rating (Required numerical input) */}
          <div className="space-y-1.5">
            <label className="flex items-center justify-between text-xs font-bold text-neutral-300 font-display">
              <span className="flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                Current OVR / Rating <span className="text-[#ff5500]">*</span>
              </span>
              <span className="text-[10px] text-amber-400/90 font-mono font-semibold">
                In-Game Rating
              </span>
            </label>
            <div className="relative">
              <input
                type="number"
                value={ovrRating}
                onChange={(e) => {
                  setOvrRating(e.target.value);
                  if (validationErrors.ovrRating) {
                    setValidationErrors((prev) => ({ ...prev, ovrRating: undefined }));
                  }
                }}
                placeholder="e.g. 85"
                className={`w-full rounded-xl bg-[#16161e] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 border transition-colors outline-none focus:border-amber-400 font-mono ${
                  validationErrors.ovrRating ? "border-red-500 bg-red-950/10" : "border-[#2c2c38]"
                }`}
              />
              <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold font-mono text-neutral-500 pointer-events-none">
                OVR
              </div>
            </div>
            {validationErrors.ovrRating ? (
              <p className="text-[11px] text-red-400 font-medium">{validationErrors.ovrRating}</p>
            ) : (
              <p className="text-[10px] text-neutral-500">
                Your current in-game team or player overall rating.
              </p>
            )}
          </div>

          {/* Phase 2: 25-Man Squad Builder (When requires_squad_registration is True) */}
          {tournament.requires_squad_registration && (
            <div className="space-y-3 p-4 rounded-xl bg-[#14141d] border border-[#ff5500]/40 shadow-[0_0_20px_rgba(255,85,0,0.1)]">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-bold text-white font-display">
                  <Users className="w-3.5 h-3.5 text-[#ff5500]" />
                  25-Man Squad Roster <span className="text-[#ff5500]">*</span>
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

              <p className="text-[11px] text-neutral-400 leading-relaxed">
                This tournament requires official in-game squad registration. Enter up to 25 player names (e.g. L. Messi, C. Ronaldo) for deep match events and golden boot stats.
              </p>

              {/* Squad Name */}
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                  Club / Squad Name
                </label>
                <input
                  type="text"
                  value={squadName}
                  onChange={(e) => setSquadName(e.target.value)}
                  placeholder="e.g. Phoenix Galácticos"
                  className="w-full rounded-lg bg-[#1a1a24] px-3 py-2 text-xs text-white placeholder-neutral-500 border border-[#2d2d3c] outline-none focus:border-[#ff5500]"
                />
              </div>

              {/* Add Player Input Row */}
              <div className="space-y-1.5">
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
                    placeholder="Enter player name (e.g. L. Messi) and press Add"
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

                {/* Preset Controls */}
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

          {/* 4. WhatsApp / Contact Number (Optional/Recommended) */}
          <div className="space-y-1.5">
            <label className="flex items-center justify-between text-xs font-bold text-neutral-300 font-display">
              <span className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-emerald-400" />
                WhatsApp / Phone Number
              </span>
              <span className="text-[10px] text-neutral-500 uppercase font-normal">Match Alerts & Coordination</span>
            </label>
            <input
              type="text"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="e.g. +91 98765 43210"
              className="w-full rounded-xl bg-[#16161e] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 border border-[#2c2c38] transition-colors outline-none focus:border-emerald-400"
            />
            <p className="text-[10px] text-neutral-500">
              Used by tournament coordinators to dispatch lobby codes and match fixtures.
            </p>
          </div>

          {/* 5. Mandatory Checkbox: "I am able to play the tournament" */}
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
                setValidationErrors((prev) => ({ ...prev, checkbox: undefined }));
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
                  <span>I confirm that I am able to play this tournament</span>
                  <span className="text-[#ff5500] font-black">*</span>
                </p>
                <p className="text-[11px] text-neutral-400 leading-snug">
                  I agree to be present on the scheduled start date, maintain fair play conduct, and
                  coordinate with tournament administrators.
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

            <motion.button
              type="submit"
              whileHover={{ scale: isFormComplete && !loading ? 1.05 : 1 }}
              whileTap={{ scale: isFormComplete && !loading ? 0.98 : 1 }}
              disabled={loading || !isFormComplete}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-display text-xs font-bold uppercase tracking-wider text-white shadow-lg transition-all ${
                isFormComplete
                  ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] hover:to-[#ff3300] shadow-[0_0_25px_rgba(255,85,0,0.45)] cursor-pointer"
                  : "bg-neutral-800 text-neutral-500 border border-neutral-700 cursor-not-allowed opacity-60"
              }`}
            >
              {loading ? (
                <>
                  <LoadingSpinner size="sm" variant="football" />
                  <span>Submitting Entry...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Confirm & Register</span>
                </>
              )}
            </motion.button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default TournamentRegistrationModal;
