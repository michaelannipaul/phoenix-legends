"use client";

import React, { useMemo } from "react";
import { Flame, Shield } from "lucide-react";
import { TournamentStandings, StandingRow } from "@/types";
import { getPlayerDisplayName } from "@/components/StandingsTable";

interface TournamentStatisticsProps {
  standings: TournamentStandings | null;
}

interface CompetitorStat {
  player_id: number;
  username: string;
  displayName: string;
  game_id?: string | null;
  mp: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
}

export const TournamentStatistics: React.FC<TournamentStatisticsProps> = ({
  standings,
}) => {
  const { topGoalscorers, bestDefence } = useMemo(() => {
    const allRows: StandingRow[] =
      standings?.standings && standings.standings.length > 0
        ? standings.standings
        : standings?.groups
        ? Object.values(standings.groups).flat()
        : [];

    const map = new Map<number, CompetitorStat>();

    for (const row of allRows) {
      const mp = row.MP ?? row.played ?? 0;
      const gf = row.GF ?? row.goals_for ?? 0;
      const ga = row.GA ?? row.goals_against ?? 0;
      const gd = row.GD ?? row.goal_difference ?? gf - ga;
      const pts = row.Pts ?? row.points ?? 0;
      const displayName = getPlayerDisplayName(row);

      if (!map.has(row.player_id)) {
        map.set(row.player_id, {
          player_id: row.player_id,
          username: row.username,
          displayName,
          game_id: row.game_id,
          mp,
          gf,
          ga,
          gd,
          pts,
        });
      } else {
        const existing = map.get(row.player_id)!;
        existing.mp += mp;
        existing.gf += gf;
        existing.ga += ga;
        existing.gd = existing.gf - existing.ga;
        existing.pts += pts;
        if (
          existing.displayName === "Unknown Competitor" &&
          displayName !== "Unknown Competitor"
        ) {
          existing.displayName = displayName;
        }
      }
    }

    const competitors = Array.from(map.values());

    // Rank 1: TOP GOALSCORERS (highest Goals For, GF in current tournament)
    const scorers = [...competitors]
      .filter((c) => c.gf > 0)
      .sort((a, b) => b.gf - a.gf || b.gd - a.gd || b.pts - a.pts || a.mp - b.mp);

    // Rank 2: BEST DEFENCE (lowest Goals Against, GA in current tournament. Exclude players with 0 MP)
    const defence = [...competitors]
      .filter((c) => c.mp > 0)
      .sort((a, b) => a.ga - b.ga || b.mp - a.mp || b.gd - a.gd || b.pts - a.pts);

    return { topGoalscorers: scorers, bestDefence: defence };
  }, [standings]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold font-display text-white">
            Player Statistics & Leaderboards
          </h2>
          <p className="text-xs text-neutral-400">
            Official tournament performance rankings: Golden Boot top goalscorers and Golden Glove best defence.
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-orange-950/40 text-orange-400 border border-orange-500/30">
          Tournament Performance Tracked
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* 1. TOP GOALSCORERS (Golden Boot) */}
        <div className="rounded-2xl border border-[#262635] bg-[#121216] overflow-hidden shadow-xl">
          <div className="bg-gradient-to-r from-amber-950/40 to-[#181820] px-5 py-3.5 border-b border-[#23232c] flex items-center justify-between">
            <span className="font-display font-bold text-white text-sm tracking-wider uppercase flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" />
              Top Goalscorers
            </span>
            <span className="text-[10px] font-mono text-amber-400 font-bold bg-amber-950/70 px-2 py-0.5 rounded border border-amber-500/30">
              Golden Boot
            </span>
          </div>

          {topGoalscorers.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              No goals recorded in official matches yet.
            </div>
          ) : (
            <div className="divide-y divide-[#1c1c24]">
              {topGoalscorers.map((scorer, idx) => (
                <div
                  key={scorer.player_id}
                  className="p-3.5 flex items-center justify-between hover:bg-neutral-900/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-display font-black text-xs ${
                        idx === 0
                          ? "bg-amber-400/20 text-amber-400 border border-amber-400/40"
                          : idx === 1
                          ? "bg-slate-300/20 text-slate-300 border border-slate-300/40"
                          : idx === 2
                          ? "bg-amber-700/20 text-amber-600 border border-amber-600/40"
                          : "text-neutral-500 font-mono"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div>
                      <p className="font-bold text-white text-sm">
                        {scorer.displayName}
                      </p>
                      <p className="text-[10px] text-neutral-400">
                        Gamertag: <span className="text-neutral-300 font-semibold">{scorer.game_id || "N/A"}</span>
                        {" • "}
                        {scorer.mp} {scorer.mp === 1 ? "Match" : "Matches"} Played
                        {" • "}
                        GD: <span className={scorer.gd > 0 ? "text-emerald-400" : scorer.gd < 0 ? "text-red-400" : "text-neutral-400"}>{scorer.gd > 0 ? `+${scorer.gd}` : scorer.gd}</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-emerald-400 font-mono font-bold text-xs">
                      ⚽ {scorer.gf} {scorer.gf === 1 ? "Goal" : "Goals"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 2. BEST DEFENCE (Golden Glove) */}
        <div className="rounded-2xl border border-[#262635] bg-[#121216] overflow-hidden shadow-xl">
          <div className="bg-gradient-to-r from-cyan-950/40 to-[#181820] px-5 py-3.5 border-b border-[#23232c] flex items-center justify-between">
            <span className="font-display font-bold text-white text-sm tracking-wider uppercase flex items-center gap-2">
              <Shield className="w-4 h-4 text-cyan-400" />
              Best Defence
            </span>
            <span className="text-[10px] font-mono text-cyan-400 font-bold bg-cyan-950/70 px-2 py-0.5 rounded border border-cyan-500/30">
              Golden Glove
            </span>
          </div>

          {bestDefence.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              No official matches played yet.
            </div>
          ) : (
            <div className="divide-y divide-[#1c1c24]">
              {bestDefence.map((defender, idx) => (
                <div
                  key={defender.player_id}
                  className="p-3.5 flex items-center justify-between hover:bg-neutral-900/40 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-display font-black text-xs ${
                        idx === 0
                          ? "bg-cyan-400/20 text-cyan-400 border border-cyan-400/40"
                          : idx === 1
                          ? "bg-slate-300/20 text-slate-300 border border-slate-300/40"
                          : idx === 2
                          ? "bg-amber-700/20 text-amber-600 border border-amber-600/40"
                          : "text-neutral-500 font-mono"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div>
                      <p className="font-bold text-white text-sm">
                        {defender.displayName}
                      </p>
                      <p className="text-[10px] text-neutral-400">
                        Gamertag: <span className="text-neutral-300 font-semibold">{defender.game_id || "N/A"}</span>
                        {" • "}
                        {defender.mp} {defender.mp === 1 ? "Match" : "Matches"} Played
                        {" • "}
                        GD: <span className={defender.gd > 0 ? "text-emerald-400" : defender.gd < 0 ? "text-red-400" : "text-neutral-400"}>{defender.gd > 0 ? `+${defender.gd}` : defender.gd}</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-cyan-400 font-mono font-bold text-xs">
                      🛡️ {defender.ga} {defender.ga === 1 ? "Goal Conceded" : "Goals Conceded"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TournamentStatistics;
