"use client";

import React, { useState, useMemo } from "react";
import {
  Trophy,
  Crown,
  Sparkles,
  ChevronRight,
  RefreshCw,
  GitBranch,
  Shield,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { MatchFixture } from "@/types";
import { tournamentApi, formatErrorMessage } from "@/lib/apiClient";
import MatchDetails from "@/components/MatchDetails";

interface KnockoutBracketProps {
  tournamentId: number;
  fixtures: MatchFixture[];
  isAdmin?: boolean;
  onRefresh?: () => void;
}

export default function KnockoutBracket({
  tournamentId,
  fixtures,
  isAdmin = false,
  onRefresh,
}: KnockoutBracketProps) {
  const [selectedMatchId, setSelectedMatchId] = useState<number | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generateSuccess, setGenerateSuccess] = useState<string | null>(null);

  // Filter knockout matches
  const knockoutFixtures = useMemo(() => {
    return fixtures.filter((f) => {
      const s = (f.stage || "").toLowerCase();
      return (
        s.includes("quarter") ||
        s.includes("semi") ||
        s.includes("final") ||
        f.next_match_id !== null && f.next_match_id !== undefined
      );
    });
  }, [fixtures]);

  // Group by round
  const { quarterfinals, semifinals, finals } = useMemo(() => {
    const qf: MatchFixture[] = [];
    const sf: MatchFixture[] = [];
    const f: MatchFixture[] = [];

    knockoutFixtures.forEach((m) => {
      const stage = (m.stage || "").toLowerCase();
      if (stage.includes("quarter")) {
        qf.push(m);
      } else if (stage.includes("semi")) {
        sf.push(m);
      } else if (stage.includes("final")) {
        f.push(m);
      } else {
        // Fallback based on position or next_match_id if stage is generic
        if (m.next_match_id) {
          sf.push(m);
        } else {
          f.push(m);
        }
      }
    });

    // Sort to keep bracket order consistent
    qf.sort((a, b) => a.id - b.id);
    sf.sort((a, b) => a.id - b.id);
    f.sort((a, b) => a.id - b.id);

    return { quarterfinals: qf, semifinals: sf, finals: f };
  }, [knockoutFixtures]);

  // Find the ultimate champion if Final is completed
  const championFixture = finals.find((m) => m.is_completed && m.verified_winner_id);
  const champion = useMemo(() => {
    if (!championFixture) return null;
    if (championFixture.verified_winner_id === championFixture.player1_id) {
      return championFixture.player1;
    }
    if (championFixture.verified_winner_id === championFixture.player2_id) {
      return championFixture.player2;
    }
    return null;
  }, [championFixture]);

  // Handle Generate Bracket via Admin
  const handleGenerateBracket = async () => {
    if (!isAdmin) return;
    setIsGenerating(true);
    setGenerateError(null);
    setGenerateSuccess(null);
    try {
      await tournamentApi.generateBracket(tournamentId);
      setGenerateSuccess("Knockout bracket successfully generated from group standings!");
      if (onRefresh) onRefresh();
    } catch (err) {
      setGenerateError(
        formatErrorMessage(
          err,
          "Failed to auto-generate bracket. Ensure players are registered or group stage matches exist."
        )
      );
    } finally {
      setIsGenerating(false);
    }
  };

  // Render an individual match node
  const renderMatchNode = (match: MatchFixture, roundTitle: string) => {
    const p1 = match.player1;
    const p2 = match.player2;
    const isP1Winner = match.is_completed && match.verified_winner_id === match.player1_id;
    const isP2Winner = match.is_completed && match.verified_winner_id === match.player2_id;

    return (
      <div
        key={match.id}
        onClick={() => setSelectedMatchId(match.id)}
        className="group relative cursor-pointer overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/90 p-3.5 shadow-xl transition-all duration-300 hover:border-amber-500/60 hover:bg-neutral-900 hover:shadow-amber-500/10 hover:scale-[1.02]"
      >
        {/* Match Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 pb-2 mb-2.5 text-[11px]">
          <span className="font-bold uppercase tracking-wider text-neutral-400">
            {roundTitle} &bull; M#{match.id}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
              match.is_completed
                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                : "bg-neutral-800 text-neutral-400"
            }`}
          >
            {match.is_completed ? "Completed" : "Scheduled"}
          </span>
        </div>

        {/* Competitor 1 */}
        <div
          className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
            isP1Winner
              ? "bg-amber-500/15 text-amber-200 border border-amber-500/30 font-bold"
              : "text-neutral-300 hover:bg-neutral-800/50"
          }`}
        >
          <div className="flex items-center gap-2 truncate">
            {isP1Winner ? (
              <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-neutral-600 shrink-0" />
            )}
            <span className="truncate">
              {match.player1_display_name || (p1 ? p1.name || p1.username : match.player1_id ? `Player #${match.player1_id}` : "TBD")}
            </span>
          </div>
          <span
            className={`font-mono text-sm font-black ${
              isP1Winner ? "text-amber-300" : "text-neutral-400"
            }`}
          >
            {match.player1_score ?? 0}
          </span>
        </div>

        {/* Competitor 2 */}
        <div
          className={`mt-1.5 flex items-center justify-between rounded-xl px-3 py-2 text-xs transition-colors ${
            isP2Winner
              ? "bg-amber-500/15 text-amber-200 border border-amber-500/30 font-bold"
              : "text-neutral-300 hover:bg-neutral-800/50"
          }`}
        >
          <div className="flex items-center gap-2 truncate">
            {isP2Winner ? (
              <Crown className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-neutral-600 shrink-0" />
            )}
            <span className="truncate">
              {match.player2_display_name || (p2 ? p2.name || p2.username : match.player2_id ? `Player #${match.player2_id}` : "TBD")}
            </span>
          </div>
          <span
            className={`font-mono text-sm font-black ${
              isP2Winner ? "text-amber-300" : "text-neutral-400"
            }`}
          >
            {match.player2_score ?? 0}
          </span>
        </div>

        {/* Hover Cue */}
        <div className="mt-2 flex items-center justify-between text-[10px] text-neutral-500 opacity-0 group-hover:opacity-100 transition-opacity">
          <span>Click to view AI match report & squads</span>
          <ChevronRight className="h-3 w-3 text-amber-400" />
        </div>
      </div>
    );
  };

  const hasKnockouts = knockoutFixtures.length > 0;

  return (
    <div className="relative rounded-3xl border border-neutral-800 bg-neutral-950/90 p-4 sm:p-8 shadow-2xl backdrop-blur-xl">
      {/* HEADER BAR */}
      <div className="flex flex-col gap-4 border-b border-neutral-800/80 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-black shadow-lg shadow-amber-500/20">
              <GitBranch className="h-4 w-4" />
            </span>
            <h2 className="text-xl font-black uppercase tracking-wider text-white font-display">
              Pro-Esports Knockout Bracket
            </h2>
          </div>
          <p className="mt-1 text-xs text-neutral-400">
            Interactive elimination tree &bull; Seeded from Group Stage standings &bull; Official match recaps
          </p>
        </div>

        {/* Admin Generate Bracket Button */}
        {isAdmin && (
          <div className="flex items-center gap-3">
            <button
              onClick={handleGenerateBracket}
              disabled={isGenerating}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 px-4 py-2 text-xs font-black uppercase tracking-wider text-black shadow-lg shadow-amber-500/20 hover:brightness-110 disabled:opacity-50 transition-all"
            >
              <RefreshCw className={`h-4 w-4 ${isGenerating ? "animate-spin" : ""}`} />
              <span>{isGenerating ? "Generating Tree..." : "Generate Bracket"}</span>
            </button>
          </div>
        )}
      </div>

      {/* Notifications */}
      {generateSuccess && (
        <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-3 text-center text-xs font-semibold text-emerald-400">
          {generateSuccess}
        </div>
      )}
      {generateError && (
        <div className="mt-4 rounded-xl border border-red-500/30 bg-red-950/30 p-3 text-center text-xs font-semibold text-red-400">
          {generateError}
        </div>
      )}

      {/* EMPTY STATE */}
      {!hasKnockouts ? (
        <div className="py-16 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-neutral-800 bg-neutral-900 text-neutral-500">
            <GitBranch className="h-8 w-8 text-neutral-600" />
          </div>
          <h3 className="mt-4 text-base font-black text-white font-display uppercase tracking-wider">
            Knockout Bracket Not Generated Yet
          </h3>
          <p className="mt-1 text-xs text-neutral-400 max-w-md mx-auto">
            {isAdmin
              ? "Click 'Generate Bracket' above to automatically seed the top qualifiers from the Group Stage standings into the championship tree."
              : "The tournament bracket is being prepared by administrators. Top competitors from the group stage will advance here."}
          </p>
          {isAdmin && (
            <button
              onClick={handleGenerateBracket}
              disabled={isGenerating}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-black hover:bg-amber-400"
            >
              <Sparkles className="h-4 w-4" />
              <span>Generate Knockout Bracket Now</span>
            </button>
          )}
        </div>
      ) : (
        <div className="mt-8 space-y-8">
          {/* CHAMPION PEDESTAL (IF DECIDED) */}
          {champion && (
            <div className="relative overflow-hidden rounded-2xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-500/10 via-yellow-500/20 to-amber-500/10 p-6 text-center shadow-[0_0_50px_rgba(251,191,36,0.25)] animate-fade-in">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-amber-400/20 via-transparent to-transparent" />
              <Crown className="mx-auto h-10 w-10 text-yellow-300 animate-bounce" />
              <span className="mt-2 inline-block rounded-full border border-yellow-400/40 bg-yellow-400/20 px-3 py-0.5 text-[10px] font-black uppercase tracking-widest text-yellow-200">
                Tournament Grand Champion
              </span>
              <h3 className="mt-1 text-3xl font-black uppercase tracking-tight text-white font-display drop-shadow-md">
                {champion.username}
              </h3>
              {champion.name && (
                <p className="text-xs text-amber-200/80 font-medium">
                  {champion.name} {champion.game_id ? `(${champion.game_id})` : ""}
                </p>
              )}
            </div>
          )}

          {/* TREE LAYOUT COLUMNS */}
          <div className="overflow-x-auto pb-4">
            <div className="min-w-[760px] grid grid-cols-3 gap-6 items-center">
              {/* ROUND 1: QUARTERFINALS (If any) */}
              <div className="space-y-4">
                <div className="text-center border-b border-neutral-800 pb-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-400">
                    Quarter-Finals
                  </h4>
                  <span className="text-[10px] text-neutral-500">Best of 8</span>
                </div>
                {quarterfinals.length > 0 ? (
                  quarterfinals.map((m) => renderMatchNode(m, "QF"))
                ) : (
                  <div className="rounded-xl border border-dashed border-neutral-800 p-4 text-center text-xs text-neutral-500">
                    Direct Semifinals Setup
                  </div>
                )}
              </div>

              {/* ROUND 2: SEMIFINALS */}
              <div className="space-y-6">
                <div className="text-center border-b border-neutral-800 pb-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-400">
                    Semi-Finals
                  </h4>
                  <span className="text-[10px] text-neutral-500">Final 4</span>
                </div>
                {semifinals.length > 0 ? (
                  semifinals.map((m) => renderMatchNode(m, "SF"))
                ) : (
                  <div className="rounded-xl border border-dashed border-neutral-800 p-4 text-center text-xs text-neutral-500">
                    Direct Final Setup
                  </div>
                )}
              </div>

              {/* ROUND 3: GRAND FINAL */}
              <div className="space-y-6">
                <div className="text-center border-b border-neutral-800 pb-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-400">
                    Grand Final
                  </h4>
                  <span className="text-[10px] text-neutral-500">Championship Match</span>
                </div>
                {finals.length > 0 ? (
                  finals.map((m) => renderMatchNode(m, "Final"))
                ) : (
                  <div className="rounded-xl border border-dashed border-neutral-800 p-4 text-center text-xs text-neutral-500">
                    Pending Previous Rounds
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MATCH DETAILS MODAL WITH AI RECAP */}
      <MatchDetails
        matchId={selectedMatchId}
        isOpen={selectedMatchId !== null}
        onClose={() => setSelectedMatchId(null)}
        isAdmin={isAdmin}
      />
    </div>
  );
}
