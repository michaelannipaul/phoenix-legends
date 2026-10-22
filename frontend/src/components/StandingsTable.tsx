"use client";

import React from "react";
import { Trophy } from "lucide-react";
import { StandingRow, TournamentStandings } from "@/types";

/**
 * Resolves the player's actual registered display name, falling back to
 * "Unknown Competitor" if missing or if it matches raw database timestamp strings (e.g. host_1792613363769).
 */
export const getPlayerDisplayName = (
  row: Partial<StandingRow> | { [key: string]: any }
): string => {
  // Check registered display name fields in order of specificity
  const candidate =
    row.display_name ||
    row.displayName ||
    row.player_name ||
    row.fullName ||
    row.name;

  if (typeof candidate === "string" && candidate.trim() !== "") {
    const trimmed = candidate.trim();
    // Do not expose raw database timestamp / generated system host strings
    if (!trimmed.startsWith("host_") && !/^host_\d+$/.test(trimmed)) {
      return trimmed;
    }
  }

  // Fallback to username only if valid and not an auto-generated system host string or raw number
  if (
    typeof row.username === "string" &&
    row.username.trim() !== "" &&
    !row.username.startsWith("host_") &&
    !/^host_\d+$/.test(row.username) &&
    !/^\d+$/.test(row.username)
  ) {
    return row.username.trim();
  }

  return "Unknown Competitor";
};

interface StandingsTableProps {
  standings: TournamentStandings | null;
  formatType?: string;
}

export const StandingsTable: React.FC<StandingsTableProps> = ({
  standings,
  formatType = "Knockout",
}) => {
  if (!standings || Object.keys(standings.groups).length === 0) {
    return (
      <div className="p-8 rounded-2xl border border-dashed border-[#262630] text-center text-neutral-400">
        No standings generated yet. Results will appear once matches begin.
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {Object.entries(standings.groups).map(([groupTitle, rows]) => (
        <div
          key={groupTitle}
          className="rounded-2xl border border-[#262630] bg-[#121216] overflow-hidden shadow-xl"
        >
          <div className="bg-[#181820] px-6 py-3.5 border-b border-[#23232c] flex items-center justify-between">
            <span className="font-display font-bold text-white text-sm tracking-wider uppercase flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#ff5500]" />
              {groupTitle}
            </span>
            <span className="text-[11px] text-neutral-400 font-semibold">
              {rows.length} Competitors
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0e0e12] text-neutral-400 uppercase tracking-wider font-semibold border-b border-[#1e1e24]">
                <tr>
                  <th className="py-3 px-4 w-12 text-center">#</th>
                  <th className="py-3 px-4">Player</th>
                  <th className="py-3 px-4">Gamertag</th>
                  <th
                    className="py-3 px-3 text-center font-bold"
                    title="Matches Played"
                  >
                    MP
                  </th>
                  <th
                    className="py-3 px-3 text-center font-bold text-emerald-400"
                    title="Wins"
                  >
                    W
                  </th>
                  <th
                    className="py-3 px-3 text-center font-bold text-amber-400"
                    title="Draws"
                  >
                    D
                  </th>
                  <th
                    className="py-3 px-3 text-center font-bold text-red-400"
                    title="Losses"
                  >
                    L
                  </th>
                  <th className="py-3 px-3 text-center" title="Goals For">
                    GF
                  </th>
                  <th className="py-3 px-3 text-center" title="Goals Against">
                    GA
                  </th>
                  <th
                    className="py-3 px-3 text-center font-semibold"
                    title="Goal Difference (GF - GA)"
                  >
                    GD
                  </th>
                  <th
                    className="py-3 px-4 text-center font-black text-[#ff5500]"
                    title="Points (3 for W, 1 for D, 0 for L)"
                  >
                    Pts
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1c1c22]">
                {rows.map((row, idx) => {
                  const mp = row.MP ?? row.played ?? 0;
                  const w = row.W ?? row.won ?? 0;
                  const d = row.D ?? row.drawn ?? 0;
                  const l = row.L ?? row.lost ?? 0;
                  const gf = row.GF ?? row.goals_for ?? 0;
                  const ga = row.GA ?? row.goals_against ?? 0;
                  const gd = row.GD ?? row.goal_difference ?? gf - ga;
                  const pts = row.Pts ?? row.points ?? w * 3 + d;
                  const playerName = getPlayerDisplayName(row);

                  return (
                    <tr
                      key={row.player_id}
                      className={`hover:bg-neutral-900/60 transition-colors ${
                        idx < 2 ? "bg-orange-500/[0.02]" : ""
                      }`}
                    >
                      <td className="py-3.5 px-4 text-center font-bold">
                        {idx === 0 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#ffaa00]/20 text-[#ffaa00] font-display text-xs">
                            1
                          </span>
                        ) : idx === 1 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300/20 text-slate-300 font-display text-xs">
                            2
                          </span>
                        ) : (
                          <span className="text-neutral-500 font-mono text-xs">
                            {idx + 1}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-white">
                        {playerName}
                        {idx < 2 && (
                          <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-emerald-950/60 text-emerald-400 border border-emerald-500/30">
                            Qualify
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-neutral-400">
                        {row.game_id || "N/A"}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-neutral-200 font-bold">
                        {mp}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-emerald-400 font-bold">
                        {w}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-amber-400">
                        {d}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-red-400">
                        {l}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-neutral-300">
                        {gf}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono text-neutral-400">
                        {ga}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono font-semibold">
                        <span
                          className={
                            gd > 0
                              ? "text-emerald-400"
                              : gd < 0
                              ? "text-red-400"
                              : "text-neutral-400"
                          }
                        >
                          {gd > 0 ? `+${gd}` : gd}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono font-black text-sm text-[#ff5500]">
                        {pts}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
};

export default StandingsTable;
