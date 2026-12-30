"use client";

import React, { useState, useEffect } from "react";
import { User, GameProfileEntry } from "@/types";
import { authApi, formatErrorMessage } from "@/lib/apiClient";
import {
  User as UserIcon,
  Gamepad2,
  Shield,
  Lock,
  Edit3,
  Check,
  X,
  Upload,
  Image as ImageIcon,
  AlertCircle,
  Sparkles,
  Trophy,
  Zap,
  Calendar,
  Mail,
  Phone,
  Maximize2,
} from "lucide-react";

interface PlayerProfileCardProps {
  user: User;
  onUserUpdated: (updated: User) => void;
}

const FC_DIVISIONS = [
  "FC Champion",
  "Legendary I",
  "Legendary II",
  "Legendary III",
  "World Class I",
  "World Class II",
  "Pro I",
  "Amateur / Unranked",
];

const PES_DIVISIONS = [
  "Division 1",
  "Division 2",
  "Division 3",
  "Division 4",
  "Division 5+",
  "Unranked",
];

const PLAYSTYLES = [
  "Quick Counter",
  "Possession Game",
  "Long Ball Counter",
  "Out Wide",
  "Long Ball",
  "Tiki-Taka / Wing Play",
];

const PLATFORMS = ["Mobile", "PS5", "Xbox", "PC"];

function compressImageToDataUrl(file: File, maxDim = 1200, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not process image."));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new Error("Invalid image file."));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

export const PlayerProfileCard: React.FC<PlayerProfileCardProps> = ({
  user,
  onUserUpdated,
}) => {
  const [activeGameTab, setActiveGameTab] = useState<"fc" | "pes">(() => {
    if (!user.game_profiles?.fc?.game_id && user.game_profiles?.pes?.game_id) {
      return "pes";
    }
    return "fc";
  });

  // Identity Editor Modal
  const [showIdentityModal, setShowIdentityModal] = useState(false);
  const [idName, setIdName] = useState(user.name || "");
  const [idUsername, setIdUsername] = useState(user.username || "");
  const [idGameId, setIdGameId] = useState(user.game_id || "");
  const [idBio, setIdBio] = useState(user.bio || "");
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [identityError, setIdentityError] = useState<string | null>(null);

  // Game Stats & Team SS Editor
  const [editingGame, setEditingGame] = useState<"fc" | "pes" | null>(null);
  const [gpGameId, setGpGameId] = useState("");
  const [gpTeamName, setGpTeamName] = useState("");
  const [gpOvr, setGpOvr] = useState("");
  const [gpStrength, setGpStrength] = useState("");
  const [gpDivision, setGpDivision] = useState("");
  const [gpPlaystyle, setGpPlaystyle] = useState("");
  const [gpPlatform, setGpPlatform] = useState("Mobile");
  const [gpScreenshot, setGpScreenshot] = useState<string | null>(null);
  const [savingGame, setSavingGame] = useState(false);
  const [gameError, setGameError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [zoomedScreenshot, setZoomedScreenshot] = useState<string | null>(null);

  useEffect(() => {
    setIdName(user.name || "");
    setIdUsername(user.username || "");
    setIdGameId(user.game_id || "");
    setIdBio(user.bio || "");
  }, [user]);

  const editsRemaining =
    typeof user.identity_edits_remaining === "number"
      ? user.identity_edits_remaining
      : 3;

  const currentProfile: GameProfileEntry | undefined =
    user.game_profiles?.[activeGameTab];

  const openGameEditor = (game: "fc" | "pes") => {
    const existing = user.game_profiles?.[game] || {};
    setEditingGame(game);
    setGpGameId(existing.game_id || (game === "fc" && !user.game_profiles?.pes?.game_id ? user.game_id || "" : ""));
    setGpTeamName(existing.team_name || "");
    setGpOvr(existing.ovr ? String(existing.ovr) : "");
    setGpStrength(existing.collective_strength ? String(existing.collective_strength) : "");
    setGpDivision(existing.division || "");
    setGpPlaystyle(existing.playstyle || "");
    setGpPlatform(existing.platform || "Mobile");
    setGpScreenshot(existing.team_screenshot || null);
    setGameError(null);
  };

  const handleScreenshotSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setGameError("Please select a valid PNG, JPG, or WEBP screenshot.");
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      setGpScreenshot(compressed);
      setGameError(null);
    } catch (err) {
      setGameError(formatErrorMessage(err, "Could not process image."));
    }
  };

  const handleSaveGameProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGame) return;
    if (!gpGameId.trim()) {
      setGameError(
        editingGame === "fc"
          ? "EA Sports FC ID / UID is required."
          : "eFootball (PES) Konami / Owner ID is required."
      );
      return;
    }
    setSavingGame(true);
    setGameError(null);
    try {
      const updated = await authApi.updateGameProfiles({
        game: editingGame,
        profile: {
          game_id: gpGameId.trim(),
          team_name: gpTeamName.trim() || null,
          ovr: editingGame === "fc" && gpOvr ? Number(gpOvr) : null,
          collective_strength:
            editingGame === "pes" && gpStrength ? Number(gpStrength) : null,
          division: gpDivision.trim() || null,
          playstyle: gpPlaystyle.trim() || null,
          platform: editingGame === "fc" ? gpPlatform.trim() || "Mobile" : null,
          team_screenshot: gpScreenshot,
        },
      });
      onUserUpdated(updated);
      setEditingGame(null);
      setToastMsg(
        `${editingGame === "fc" ? "EA Sports FC" : "eFootball (PES)"} card updated!`
      );
      setTimeout(() => setToastMsg(null), 4000);
    } catch (err) {
      setGameError(formatErrorMessage(err, "Failed to update game profile."));
    } finally {
      setSavingGame(false);
    }
  };

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingIdentity(true);
    setIdentityError(null);
    try {
      const updated = await authApi.updateIdentity({
        name: idName.trim(),
        username: idUsername.trim(),
        game_id: idGameId.trim(),
        bio: idBio.trim() || null,
      });
      onUserUpdated(updated);
      setShowIdentityModal(false);
      setToastMsg("Player identity updated successfully!");
      setTimeout(() => setToastMsg(null), 4000);
    } catch (err) {
      setIdentityError(formatErrorMessage(err, "Failed to update identity."));
    } finally {
      setSavingIdentity(false);
    }
  };

  const initials = (user.name || user.username || "PL")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="rounded-2xl border border-[#262632] bg-gradient-to-br from-[#0e0e14] via-[#0a0a0f] to-[#120c0a] p-5 sm:p-6 shadow-2xl">
      {toastMsg && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-300">
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-400" />
            {toastMsg}
          </span>
          <button onClick={() => setToastMsg(null)} className="text-neutral-400 hover:text-white cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT: Community Identity Passport */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-[#22222e] bg-black/40 p-5 space-y-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff5500] to-[#ff2200] font-display text-lg font-black text-white shadow-lg shadow-orange-950/50">
                  {initials}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-black text-white font-display tracking-wide">
                      {user.name || user.username}
                    </h2>
                    <span className="rounded-full bg-[#ff5500]/15 border border-[#ff5500]/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#ff7733]">
                      {user.role}
                    </span>
                  </div>
                  <p className="text-xs font-mono text-neutral-400">@{user.username}</p>
                  {user.game_id && (
                    <p className="mt-1 text-[11px] text-cyan-300 font-mono flex items-center gap-1">
                      <Gamepad2 className="h-3 w-3" />
                      Primary ID: {user.game_id}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIdentityError(null);
                  setShowIdentityModal(true);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-[#2e2e3c] bg-[#16161f] px-3 py-1.5 text-[11px] font-bold text-neutral-200 hover:border-[#ff5500]/60 hover:text-white transition-all cursor-pointer"
              >
                <Edit3 className="h-3 w-3 text-[#ff5500]" />
                Edit Identity
              </button>
            </div>

            {user.bio ? (
              <p className="text-xs text-neutral-300 leading-relaxed rounded-lg bg-[#12121a] border border-[#20202b] p-3">
                {user.bio}
              </p>
            ) : (
              <p className="text-xs text-neutral-500 italic">
                No player bio yet — click Edit Identity to add your community tagline.
              </p>
            )}

            {/* Locked Contact Credentials */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between rounded-lg border border-[#1e1e28] bg-[#0b0b10] px-3 py-2 text-xs">
                <span className="flex items-center gap-2 text-neutral-300 truncate">
                  <Mail className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </span>
                <span
                  title="Email is permanently locked for account integrity"
                  className="flex items-center gap-1 text-[10px] font-bold uppercase text-neutral-500 shrink-0 ml-2"
                >
                  <Lock className="h-3 w-3" /> Locked
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-[#1e1e28] bg-[#0b0b10] px-3 py-2 text-xs">
                <span className="flex items-center gap-2 text-neutral-300">
                  <Phone className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
                  <span>{user.whatsapp_number || "Not set"}</span>
                </span>
                <span
                  title="Phone / WhatsApp is permanently locked for anti-duplicate security"
                  className="flex items-center gap-1 text-[10px] font-bold uppercase text-neutral-500 shrink-0 ml-2"
                >
                  <Lock className="h-3 w-3" /> Locked
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#1d1d27] flex items-center justify-between text-[11px]">
            <span className="text-neutral-400 flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-amber-400" />
              Identity Quota (90 days):
            </span>
            <span
              className={`font-bold ${
                editsRemaining > 0 ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {editsRemaining} / 3 edits left
            </span>
          </div>
        </div>

        {/* RIGHT: Multi-Game Community Credentials & Squad Card */}
        <div className="lg:col-span-7 rounded-xl border border-[#22222e] bg-black/40 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-white font-display uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#ff5500]" />
                Game Credentials &amp; Squad Updates
              </h3>
              <p className="text-[11px] text-neutral-400">
                Keep your OVR, Collective Strength, Division &amp; Team SS updated anytime (unlimited updates).
              </p>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl bg-[#12121a] p-1 border border-[#232330]">
              <button
                type="button"
                onClick={() => {
                  setActiveGameTab("fc");
                  setEditingGame(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeGameTab === "fc"
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                EA Sports FC {user.game_profiles?.fc?.game_id ? "✓" : ""}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveGameTab("pes");
                  setEditingGame(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeGameTab === "pes"
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                eFootball PES {user.game_profiles?.pes?.game_id ? "✓" : ""}
              </button>
            </div>
          </div>

          {/* Editor Form OR Display Card */}
          {editingGame === activeGameTab ? (
            <form onSubmit={handleSaveGameProfile} className="space-y-3 pt-1">
              {gameError && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-2.5 text-xs text-red-300 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {gameError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                    {activeGameTab === "fc" ? "EA Sports FC ID / UID *" : "Konami / Owner ID *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={gpGameId}
                    onChange={(e) => setGpGameId(e.target.value)}
                    placeholder={activeGameTab === "fc" ? "e.g. PhoenixFC99" : "e.g. ASAA-123-456-789"}
                    className="w-full rounded-lg border border-[#2a2a38] bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                    {activeGameTab === "fc" ? "Club / Squad Name" : "Dream Team Name"}
                  </label>
                  <input
                    type="text"
                    value={gpTeamName}
                    onChange={(e) => setGpTeamName(e.target.value)}
                    placeholder="e.g. Phoenix Legends FC"
                    className="w-full rounded-lg border border-[#2a2a38] bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                  />
                </div>

                {activeGameTab === "fc" ? (
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                      Recent Squad OVR
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={gpOvr}
                      onChange={(e) => setGpOvr(e.target.value)}
                      placeholder="e.g. 108"
                      className="w-full rounded-lg border border-[#2a2a38] bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                      Collective Strength
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={5000}
                      value={gpStrength}
                      onChange={(e) => setGpStrength(e.target.value)}
                      placeholder="e.g. 3180"
                      className="w-full rounded-lg border border-[#2a2a38] bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                    Current / Highest Division
                  </label>
                  <select
                    value={gpDivision}
                    onChange={(e) => setGpDivision(e.target.value)}
                    className="w-full rounded-lg border border-[#2a2a38] bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                  >
                    <option value="">Select Division</option>
                    {(activeGameTab === "fc" ? FC_DIVISIONS : PES_DIVISIONS).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                    Playstyle
                  </label>
                  <select
                    value={gpPlaystyle}
                    onChange={(e) => setGpPlaystyle(e.target.value)}
                    className="w-full rounded-lg border border-[#2a2a38] bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                  >
                    <option value="">Select Playstyle</option>
                    {PLAYSTYLES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                {activeGameTab === "fc" && (
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                      Platform
                    </label>
                    <select
                      value={gpPlatform}
                      onChange={(e) => setGpPlatform(e.target.value)}
                      className="w-full rounded-lg border border-[#2a2a38] bg-[#121218] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                    >
                      {PLATFORMS.map((pl) => (
                        <option key={pl} value={pl}>
                          {pl}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Team Screenshot Upload */}
              <div className="rounded-xl border border-dashed border-[#2f2f3d] bg-[#101016] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-neutral-300">
                    <ImageIcon className="h-4 w-4 text-[#ff5500]" />
                    <span className="font-semibold">Team / Squad Screenshot (Team SS)</span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c1c26] hover:bg-[#252532] border border-[#303040] px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer transition-all">
                    <Upload className="h-3.5 w-3.5 text-[#ff5500]" />
                    {gpScreenshot ? "Change Team SS" : "Upload Team SS"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleScreenshotSelect}
                      className="hidden"
                    />
                  </label>
                </div>
                {gpScreenshot && (
                  <div className="mt-2.5 flex items-center gap-3">
                    <img
                      src={gpScreenshot}
                      alt="Team Screenshot Preview"
                      className="h-16 w-28 rounded-lg object-cover border border-[#2d2d3a]"
                    />
                    <button
                      type="button"
                      onClick={() => setGpScreenshot(null)}
                      className="text-[11px] text-red-400 hover:text-red-300 underline cursor-pointer"
                    >
                      Remove SS
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingGame(null)}
                  className="rounded-lg border border-[#2b2b36] px-3.5 py-2 text-xs font-semibold text-neutral-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGame}
                  className="rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-orange-950/40 hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {savingGame ? "Saving..." : "Save Game Card"}
                </button>
              </div>
            </form>
          ) : currentProfile?.game_id ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-[#232330] bg-[#101016] p-3">
                  <div className="text-[10px] font-bold uppercase text-neutral-500">
                    {activeGameTab === "fc" ? "EA FC ID" : "Konami ID"}
                  </div>
                  <div className="mt-1 text-xs font-mono font-bold text-white truncate">
                    {currentProfile.game_id}
                  </div>
                </div>

                <div className="rounded-xl border border-[#232330] bg-[#101016] p-3">
                  <div className="text-[10px] font-bold uppercase text-neutral-500">
                    {activeGameTab === "fc" ? "Squad OVR" : "Team Strength"}
                  </div>
                  <div className="mt-1 text-lg font-black font-display text-[#ff7722]">
                    {activeGameTab === "fc"
                      ? currentProfile.ovr || "—"
                      : currentProfile.collective_strength || "—"}
                  </div>
                </div>

                <div className="rounded-xl border border-[#232330] bg-[#101016] p-3">
                  <div className="text-[10px] font-bold uppercase text-neutral-500">
                    Division
                  </div>
                  <div className="mt-1 text-xs font-bold text-emerald-400 truncate">
                    {currentProfile.division || "Not set"}
                  </div>
                </div>

                <div className="rounded-xl border border-[#232330] bg-[#101016] p-3">
                  <div className="text-[10px] font-bold uppercase text-neutral-500">
                    Playstyle
                  </div>
                  <div className="mt-1 text-xs font-bold text-cyan-300 truncate">
                    {currentProfile.playstyle || "Not set"}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-[#232330] bg-[#0d0d13] p-3.5">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    <Trophy className="h-3.5 w-3.5 text-amber-400" />
                    {currentProfile.team_name || "No Squad Name Set"}
                    {activeGameTab === "fc" && currentProfile.platform && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-neutral-300">
                        {currentProfile.platform}
                      </span>
                    )}
                  </div>
                  {currentProfile.updated_at && (
                    <div className="text-[10px] text-neutral-500 flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      Updated {new Date(currentProfile.updated_at).toLocaleDateString()}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  {currentProfile.team_screenshot && (
                    <button
                      type="button"
                      onClick={() => setZoomedScreenshot(currentProfile.team_screenshot || null)}
                      className="flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
                    >
                      <Maximize2 className="h-3 w-3" />
                      View Team SS
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openGameEditor(activeGameTab)}
                    className="flex items-center gap-1.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6611] px-3.5 py-1.5 text-[11px] font-bold text-white shadow-md shadow-orange-950/40 cursor-pointer"
                  >
                    <Zap className="h-3 w-3" />
                    Update Stats &amp; SS
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#2b2b38] bg-[#0d0d13] p-6 text-center space-y-3">
              <Gamepad2 className="h-8 w-8 text-neutral-500 mx-auto" />
              <div>
                <p className="text-sm font-bold text-white">
                  {activeGameTab === "fc"
                    ? "EA Sports FC Not Linked Yet"
                    : "eFootball (PES) Not Linked Yet"}
                </p>
                <p className="text-xs text-neutral-400 mt-1">
                  Link your {activeGameTab === "fc" ? "EA FC ID, OVR & Team SS" : "Konami ID, Collective Strength & Team SS"} to auto-fill tournaments and show your card to captains.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openGameEditor(activeGameTab)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-orange-950/40 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Link {activeGameTab === "fc" ? "EA Sports FC" : "eFootball (PES)"} Now
              </button>
            </div>
          )}
        </div>
      </div>

      {/* IDENTITY EDIT MODAL */}
      {showIdentityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#2a2a36] bg-[#111118] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-white font-display uppercase">
                Edit Player Identity
              </h3>
              <button
                type="button"
                onClick={() => setShowIdentityModal(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 text-xs text-amber-200 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-amber-400" />
                {editsRemaining} of 3 identity changes remaining (90-day window)
              </p>
              <p className="text-[11px] text-amber-300/80">
                Name, Username, and Primary Gaming ID can only be changed 3 times every 3 months. Email &amp; WhatsApp are permanently locked.
              </p>
              {editsRemaining === 0 && user.next_identity_edit_at && (
                <p className="text-[11px] font-bold text-red-300">
                  Next edit unlocks on {new Date(user.next_identity_edit_at).toLocaleDateString()}.
                </p>
              )}
            </div>

            {identityError && (
              <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-2.5 text-xs text-red-300 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {identityError}
              </div>
            )}

            <form onSubmit={handleSaveIdentity} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={idName}
                  onChange={(e) => setIdName(e.target.value)}
                  className="w-full rounded-lg border border-[#2a2a38] bg-[#171720] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                  Username (@handle)
                </label>
                <input
                  type="text"
                  required
                  value={idUsername}
                  onChange={(e) => setIdUsername(e.target.value)}
                  className="w-full rounded-lg border border-[#2a2a38] bg-[#171720] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                  Primary Gaming Name / ID
                </label>
                <input
                  type="text"
                  required
                  value={idGameId}
                  onChange={(e) => setIdGameId(e.target.value)}
                  className="w-full rounded-lg border border-[#2a2a38] bg-[#171720] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                  Community Bio (Free to update anytime)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={idBio}
                  onChange={(e) => setIdBio(e.target.value)}
                  placeholder="e.g. Div 1 Quick Counter | FC Mobile & PES Captain"
                  className="w-full rounded-lg border border-[#2a2a38] bg-[#171720] px-3 py-2 text-xs text-white focus:border-[#ff5500] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-500 uppercase mb-1">
                    Email (Locked)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={user.email}
                    className="w-full rounded-lg border border-[#20202a] bg-[#0b0b10] px-2.5 py-2 text-[11px] text-neutral-500 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-neutral-500 uppercase mb-1">
                    Phone (Locked)
                  </label>
                  <input
                    type="text"
                    disabled
                    value={user.whatsapp_number || "N/A"}
                    className="w-full rounded-lg border border-[#20202a] bg-[#0b0b10] px-2.5 py-2 text-[11px] text-neutral-500 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowIdentityModal(false)}
                  className="rounded-lg border border-[#2b2b36] px-3.5 py-2 text-xs font-semibold text-neutral-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingIdentity}
                  className="rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-orange-950/40 disabled:opacity-50 cursor-pointer"
                >
                  {savingIdentity ? "Saving..." : "Save Identity"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TEAM SCREENSHOT ZOOM MODAL */}
      {zoomedScreenshot && (
        <div
          onClick={() => setZoomedScreenshot(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 cursor-pointer"
        >
          <div className="relative max-w-3xl w-full">
            <button
              type="button"
              onClick={() => setZoomedScreenshot(null)}
              className="absolute -top-10 right-0 text-white hover:text-[#ff5500] flex items-center gap-1 text-xs font-bold"
            >
              <X className="h-4 w-4" /> Close
            </button>
            <img
              src={zoomedScreenshot}
              alt="Squad Screenshot"
              className="w-full max-h-[80vh] object-contain rounded-xl border border-[#2e2e3c]"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default PlayerProfileCard;
