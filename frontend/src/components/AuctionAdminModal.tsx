"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Gavel,
  Shield,
  Coins,
  Users,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  ExternalLink,
  Sparkles,
  Filter,
  Search,
  Save,
} from "lucide-react";
import { auctionApi } from "@/lib/apiClient";
import {
  AuctionPlayer,
  AuctionFranchise,
  AuctionTier,
  Tournament,
} from "@/types";

interface AuctionAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  tournament: Tournament;
  onSuccess?: () => void;
}

export const AuctionAdminModal: React.FC<AuctionAdminModalProps> = ({
  isOpen,
  onClose,
  tournament,
  onSuccess,
}) => {
  const [activeTab, setActiveTab] = useState<"players" | "franchises">("players");
  const [players, setPlayers] = useState<AuctionPlayer[]>([]);
  const [franchises, setFranchises] = useState<AuctionFranchise[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters for players
  const [tierFilter, setTierFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Franchise Form state
  const [newTeamName, setNewTeamName] = useState<string>("");
  const [newTeamCode, setNewTeamCode] = useState<string>("");
  const [newTeamLogo, setNewTeamLogo] = useState<string>("");
  const [newPurse, setNewPurse] = useState<number>(tournament.default_purse || 100.0);
  const [newOwnerId, setNewOwnerId] = useState<string>("");

  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const [playersData, franchisesData] = await Promise.all([
        auctionApi.getPlayers(tournament.id),
        auctionApi.getFranchises(tournament.id),
      ]);
      setPlayers(playersData);
      setFranchises(franchisesData);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load auction data";
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen, tournament.id]);

  // Handle single player tier/price update locally in state
  const handlePlayerChange = (
    registrationId: number,
    field: "auction_tier" | "base_price",
    value: AuctionTier | number
  ) => {
    setPlayers((prev) =>
      prev.map((p) => (p.id === registrationId ? { ...p, [field]: value } : p))
    );
  };

  // Save single player classification
  const handleSaveSinglePlayer = async (player: AuctionPlayer) => {
    try {
      setSaving(true);
      setErrorMsg(null);
      await auctionApi.updatePlayerTier(tournament.id, player.id, {
        auction_tier: player.auction_tier || "COMMON",
        base_price: player.base_price,
      });
      setSuccessMsg(`Updated ${player.player_name}'s tier and base price.`);
      setTimeout(() => setSuccessMsg(null), 3000);
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save player tier";
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  // Batch save all displayed players
  const handleBatchSaveAll = async () => {
    try {
      setSaving(true);
      setErrorMsg(null);
      const payload = players.map((p) => ({
        registration_id: p.id,
        auction_tier: p.auction_tier || "COMMON",
        base_price: Number(p.base_price) || 0.2,
      }));

      const res = await auctionApi.batchUpdatePlayerTiers(tournament.id, payload);
      setSuccessMsg(`Successfully classified ${res.updated} players!`);
      setTimeout(() => setSuccessMsg(null), 3500);
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to batch update players";
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  // Quick preset: classify all uncategorized to COMMON at 0.20 Cr
  const handleDefaultUncategorized = () => {
    setPlayers((prev) =>
      prev.map((p) =>
        !p.auction_tier
          ? { ...p, auction_tier: "COMMON", base_price: 0.2 }
          : p
      )
    );
  };

  // Create franchise
  const handleCreateFranchise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim() || !newTeamCode.trim()) {
      setErrorMsg("Team Name and Short Code are required.");
      return;
    }

    try {
      setSaving(true);
      setErrorMsg(null);
      const ownerIdNum = newOwnerId ? parseInt(newOwnerId.trim(), 10) : null;
      await auctionApi.createFranchise(tournament.id, {
        name: newTeamName.trim(),
        team_name: newTeamName.trim(),
        short_code: newTeamCode.trim().toUpperCase(),
        team_short_code: newTeamCode.trim().toUpperCase(),
        logo_url: newTeamLogo.trim() || null,
        team_logo_url: newTeamLogo.trim() || null,
        purse_balance: Number(newPurse) || 100.0,
        initial_purse: Number(newPurse) || 100.0,
        owner_id: ownerIdNum && !isNaN(ownerIdNum) ? ownerIdNum : null,
      });

      setSuccessMsg(`Franchise "${newTeamName}" registered successfully.`);
      setTimeout(() => setSuccessMsg(null), 3000);
      setNewTeamName("");
      setNewTeamCode("");
      setNewTeamLogo("");
      setNewOwnerId("");
      loadData();
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create franchise";
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  // Delete franchise
  const handleDeleteFranchise = async (franchiseId: number, teamName: string) => {
    if (!window.confirm(`Are you sure you want to delete "${teamName}"?`)) return;

    try {
      setSaving(true);
      setErrorMsg(null);
      await auctionApi.deleteFranchise(tournament.id, franchiseId);
      setSuccessMsg(`Deleted franchise ${teamName}`);
      setTimeout(() => setSuccessMsg(null), 3000);
      await loadData();
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to delete franchise";
      setErrorMsg(msg);
    } finally {
      setSaving(false);
    }
  };

  // Filtered players
  const filteredPlayers = useMemo(() => {
    return players.filter((p) => {
      const matchesSearch =
        p.player_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.game_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.game_name && p.game_name.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesTier =
        tierFilter === "ALL"
          ? true
          : tierFilter === "UNCATEGORIZED"
          ? !p.auction_tier
          : p.auction_tier === tierFilter;

      return matchesSearch && matchesTier;
    });
  }, [players, searchQuery, tierFilter]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-md">
      <div className="relative flex h-[92vh] w-full max-w-5xl flex-col rounded-2xl border border-neutral-800 bg-[#0d0d11] shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-neutral-800 bg-[#121218] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-black shadow-lg shadow-orange-500/20">
              <Gavel className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-white tracking-wide">
                  Auction Console & Player Classification
                </h2>
                <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-400 border border-amber-500/20">
                  IPL Engine
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                {tournament.title} &bull; Manage Franchises & Categorize Competitors
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={`/tournaments/${tournament.id}/live-auction`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-red-600 to-orange-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-lg shadow-red-500/25 transition-all hover:brightness-110"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Launch Live Floor</span>
            </a>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center justify-between border-b border-neutral-800 bg-[#0a0a0e] px-6 py-2.5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab("players")}
              className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-all ${
                activeTab === "players"
                  ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                  : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              <Users className="h-4 w-4" />
              <span>Player Tiers & Prices ({players.length})</span>
            </button>

            <button
              onClick={() => setActiveTab("franchises")}
              className={`flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-semibold transition-all ${
                activeTab === "franchises"
                  ? "bg-amber-500/15 text-amber-400 border border-amber-500/30"
                  : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              <Shield className="h-4 w-4" />
              <span>Franchises & Purses ({franchises.length})</span>
            </button>
          </div>

          {activeTab === "players" && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDefaultUncategorized}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800/80 px-3 py-1.5 text-xs font-medium text-neutral-300 hover:bg-neutral-700"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span>Auto-Fill Common (0.2 Cr)</span>
              </button>
              <button
                type="button"
                onClick={handleBatchSaveAll}
                disabled={saving || players.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-black shadow-lg shadow-amber-500/25 transition-all hover:bg-amber-400 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? "Saving..." : "Save All Classifications"}</span>
              </button>
            </div>
          )}
        </div>

        {/* Feedback Messages */}
        {errorMsg && (
          <div className="flex items-center gap-2 bg-red-950/80 border-b border-red-800/50 px-6 py-2 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="flex items-center gap-2 bg-emerald-950/80 border-b border-emerald-800/50 px-6 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === "players" ? (
            <div className="space-y-4">
              {/* Filter and Search Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-800 bg-[#121218] p-3">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-neutral-400" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                    Tier Filter:
                  </span>
                  {["ALL", "UNCATEGORIZED", "COMMON", "EPIC", "LEGENDARY", "SURPRISE"].map(
                    (tier) => (
                      <button
                        key={tier}
                        onClick={() => setTierFilter(tier)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-all ${
                          tierFilter === tier
                            ? "bg-amber-500 text-black"
                            : "bg-neutral-800/60 text-neutral-400 hover:text-neutral-200"
                        }`}
                      >
                        {tier}
                      </button>
                    )
                  )}
                </div>

                <div className="relative min-w-[240px]">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-neutral-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search player or game ID..."
                    className="w-full rounded-lg border border-neutral-700 bg-neutral-900 py-1.5 pl-9 pr-3 text-xs text-white placeholder-neutral-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Player Classification Grid / Table */}
              {loading ? (
                <div className="flex h-48 items-center justify-center text-sm text-neutral-400">
                  Loading registered players...
                </div>
              ) : filteredPlayers.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-neutral-800 text-center">
                  <Users className="h-8 w-8 text-neutral-600 mb-2" />
                  <p className="text-sm font-medium text-neutral-400">
                    No registered players match the selected filter.
                  </p>
                  <p className="text-xs text-neutral-500 mt-1">
                    Players must register for this tournament before they can be auctioned.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-800/80 rounded-xl border border-neutral-800 bg-[#121218]">
                  <div className="grid grid-cols-12 gap-3 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-neutral-400 bg-neutral-900/50">
                    <span className="col-span-4">Player Details</span>
                    <span className="col-span-3">Auction Tier</span>
                    <span className="col-span-3">Base Price (Cr)</span>
                    <span className="col-span-2 text-right">Actions</span>
                  </div>

                  {filteredPlayers.map((player) => {
                    const currentTier = player.auction_tier;
                    const tierColor =
                      currentTier === "LEGENDARY"
                        ? "text-amber-400 border-amber-500/40 bg-amber-500/10"
                        : currentTier === "EPIC"
                        ? "text-purple-400 border-purple-500/40 bg-purple-500/10"
                        : currentTier === "SURPRISE"
                        ? "text-rose-400 border-rose-500/40 bg-rose-500/10"
                        : currentTier === "COMMON"
                        ? "text-emerald-400 border-emerald-500/40 bg-emerald-500/10"
                        : "text-neutral-400 border-neutral-700 bg-neutral-800/50";

                    return (
                      <div
                        key={player.id}
                        className="grid grid-cols-12 items-center gap-3 px-4 py-3 text-xs transition-colors hover:bg-neutral-800/30"
                      >
                        {/* Player Info */}
                        <div className="col-span-4">
                          <div className="font-semibold text-white text-sm">
                            {player.player_name}
                          </div>
                          <div className="text-neutral-400 flex items-center gap-2 mt-0.5">
                            <span className="font-mono text-neutral-300">
                              ID: {player.game_id}
                            </span>
                            {player.game_name && (
                              <span className="text-neutral-500">&bull; {player.game_name}</span>
                            )}
                          </div>
                          {player.sold_to_franchise_name && (
                            <span className="mt-1 inline-block rounded bg-emerald-950 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-800/50">
                              SOLD: {player.sold_to_franchise_name} ({player.sold_price} Cr)
                            </span>
                          )}
                        </div>

                        {/* Tier Selector */}
                        <div className="col-span-3">
                          <select
                            value={player.auction_tier || ""}
                            onChange={(e) =>
                              handlePlayerChange(
                                player.id,
                                "auction_tier",
                                (e.target.value as AuctionTier) || "COMMON"
                              )
                            }
                            className={`w-full rounded-lg border py-1.5 px-2.5 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-amber-500 ${tierColor}`}
                          >
                            <option value="" disabled>
                              Select Tier
                            </option>
                            <option value="COMMON">COMMON (Standard)</option>
                            <option value="EPIC">EPIC (Star Talent)</option>
                            <option value="LEGENDARY">LEGENDARY (Marquee)</option>
                            <option value="SURPRISE">SURPRISE (Wildcard)</option>
                          </select>
                        </div>

                        {/* Base Price Input & Quick Buttons */}
                        <div className="col-span-3">
                          <div className="flex items-center gap-1.5">
                            <div className="relative flex-1">
                              <span className="absolute left-2.5 top-1.5 text-neutral-500 font-bold">
                                ₹
                              </span>
                              <input
                                type="number"
                                step="0.05"
                                min="0.05"
                                value={player.base_price ?? 0.2}
                                onChange={(e) =>
                                  handlePlayerChange(
                                    player.id,
                                    "base_price",
                                    parseFloat(e.target.value) || 0.05
                                  )
                                }
                                className="w-full rounded-lg border border-neutral-700 bg-neutral-900 py-1.5 pl-6 pr-8 text-xs font-semibold text-white focus:border-amber-500 focus:outline-none"
                              />
                              <span className="absolute right-2 top-1.5 text-[10px] text-neutral-500">
                                Cr
                              </span>
                            </div>

                            {/* Quick Presets */}
                            <div className="flex items-center gap-1">
                              {[0.2, 0.5, 1.0].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() =>
                                    handlePlayerChange(player.id, "base_price", preset)
                                  }
                                  className="rounded bg-neutral-800 px-1.5 py-1 text-[10px] font-bold text-neutral-300 hover:bg-neutral-700"
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Action: Save Single */}
                        <div className="col-span-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleSaveSinglePlayer(player)}
                            disabled={saving}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-400 hover:bg-amber-500/20 disabled:opacity-50"
                          >
                            <Save className="h-3 w-3" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Franchise Creation Form */}
              <div className="lg:col-span-5">
                <div className="rounded-xl border border-neutral-800 bg-[#121218] p-5 shadow-lg">
                  <div className="flex items-center gap-2 mb-4 border-b border-neutral-800 pb-3">
                    <Plus className="h-4 w-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                      Register Auction Franchise
                    </h3>
                  </div>

                  <form onSubmit={handleCreateFranchise} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">
                        Team Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={newTeamName}
                        onChange={(e) => setNewTeamName(e.target.value)}
                        placeholder="e.g. Mumbai Kings FC"
                        className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs text-white placeholder-neutral-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-neutral-300 mb-1">
                          Short Code (2-4 chars) *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={5}
                          value={newTeamCode}
                          onChange={(e) => setNewTeamCode(e.target.value)}
                          placeholder="e.g. MK"
                          className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs font-mono uppercase text-white placeholder-neutral-500 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-300 mb-1">
                          Purse Balance (Cr) *
                        </label>
                        <input
                          type="number"
                          step="1.0"
                          min="5.0"
                          value={newPurse}
                          onChange={(e) => setNewPurse(parseFloat(e.target.value) || 100.0)}
                          className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">
                        Team Logo URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={newTeamLogo}
                        onChange={(e) => setNewTeamLogo(e.target.value)}
                        placeholder="https://.../logo.png"
                        className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs text-white placeholder-neutral-500 focus:border-amber-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-300 mb-1">
                        Owner / Executive User ID (Optional)
                      </label>
                      <input
                        type="number"
                        value={newOwnerId}
                        onChange={(e) => setNewOwnerId(e.target.value)}
                        placeholder="User ID of Franchise Executive"
                        className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs text-white placeholder-neutral-500 focus:border-amber-500 focus:outline-none"
                      />
                      <p className="mt-1 text-[10px] text-neutral-500">
                        Links an Executive user to this team for placing bids in the live room.
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 py-2.5 text-xs font-bold text-black shadow-lg shadow-orange-500/20 transition-all hover:brightness-110 disabled:opacity-50"
                    >
                      {saving ? "Registering Franchise..." : "Add Franchise to Auction"}
                    </button>
                  </form>
                </div>
              </div>

              {/* Franchise List */}
              <div className="lg:col-span-7">
                <div className="rounded-xl border border-neutral-800 bg-[#121218] p-5">
                  <div className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-3">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-amber-400" />
                      <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                        Active Franchises ({franchises.length})
                      </h3>
                    </div>
                    <span className="text-xs text-neutral-400">
                      Total Allocated Purse: ₹
                      {franchises.reduce((acc, f) => acc + (f.purse_balance || 0), 0).toFixed(2)}{" "}
                      Cr
                    </span>
                  </div>

                  {franchises.length === 0 ? (
                    <div className="flex h-48 flex-col items-center justify-center text-center">
                      <Shield className="h-8 w-8 text-neutral-600 mb-2" />
                      <p className="text-sm text-neutral-400">No franchises registered yet.</p>
                      <p className="text-xs text-neutral-500 mt-1">
                        Create at least 2 franchises before starting the live auction.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {franchises.map((f) => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-900/60 p-3.5 transition-all hover:border-neutral-700"
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-neutral-800 to-neutral-700 font-display font-black text-amber-400 text-sm border border-neutral-700">
                              {f.team_logo_url ? (
                                <img
                                  src={f.team_logo_url}
                                  alt={f.team_name}
                                  className="h-full w-full rounded-xl object-cover"
                                />
                              ) : (
                                f.team_short_code
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-white text-sm">
                                  {f.team_name}
                                </span>
                                <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] font-mono font-bold text-amber-400">
                                  {f.team_short_code}
                                </span>
                              </div>
                              <div className="text-xs text-neutral-400 flex items-center gap-3 mt-0.5">
                                <span>
                                  Owner:{" "}
                                  <strong className="text-neutral-200">
                                    {f.owner_username || f.owner_name || "Unassigned"}
                                  </strong>
                                </span>
                                <span>&bull;</span>
                                <span>
                                  Squad:{" "}
                                  <strong className="text-neutral-200">
                                    {f.players_count || 0}
                                  </strong>{" "}
                                  players
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-4">
                            <div className="text-right">
                              <div className="flex items-center gap-1 font-mono font-black text-emerald-400 text-sm">
                                <Coins className="h-3.5 w-3.5" />
                                <span>₹{Number(f.purse_balance).toFixed(2)} Cr</span>
                              </div>
                              <span className="text-[10px] text-neutral-500">
                                Initial: ₹{Number(f.initial_purse).toFixed(2)} Cr
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteFranchise(f.id, f.team_name)}
                              className="rounded-lg p-1.5 text-neutral-500 hover:bg-red-950/60 hover:text-red-400 transition-colors"
                              title="Delete franchise"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuctionAdminModal;
