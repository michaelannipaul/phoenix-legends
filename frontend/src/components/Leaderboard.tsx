"use client";

import { useState, useEffect } from "react";
import { getPlayerDisplayName } from "./StandingsTable";

type PlayerStats = {
    id: string;
    username: string;
    displayName?: string;
    display_name?: string;
    fullName?: string;
    player_name?: string;
    name?: string;
    points: number;
    wins: number;
    goal_difference: number;
};

export default function Leaderboard() {
    const [data, setData] = useState<PlayerStats[]>([]);
    const [sortField, setSortField] = useState<"points" | "wins" | "goal_difference">("points");

    useEffect(() => {
        // Replace with your actual configured apiClient
        fetch("http://127.0.0.1:8000/api/leaderboard")
            .then((res) => res.json())
            .then((data) => setData(data || []))
            .catch((err) => console.error("Failed to fetch leaderboard:", err));
    }, []);

    const sortedData = [...data].sort((a, b) => {
        const valA = a[sortField] ?? 0;
        const valB = b[sortField] ?? 0;
        if (valA < valB) return 1;
        if (valA > valB) return -1;
        return 0;
    });

    return (
        <div className="bg-[#0a0a0a] text-white p-6 rounded-xl border border-orange-500/30 shadow-[0_0_15px_rgba(255,100,0,0.2)] font-sans">
            <h2 className="text-2xl font-bold text-orange-500 mb-4 uppercase tracking-wider font-['Orbitron']">
                Global Rankings
            </h2>
            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="border-b border-gray-800 text-gray-400">
                            <th className="p-3">Player</th>
                            <th
                                className={`p-3 cursor-pointer hover:text-orange-400 ${sortField === 'points' ? 'text-orange-500' : ''}`}
                                onClick={() => setSortField("points")}
                            >
                                Points ↕
                            </th>
                            <th
                                className={`p-3 cursor-pointer hover:text-orange-400 ${sortField === 'wins' ? 'text-orange-500' : ''}`}
                                onClick={() => setSortField("wins")}
                            >
                                Wins ↕
                            </th>
                            <th
                                className={`p-3 cursor-pointer hover:text-orange-400 ${sortField === 'goal_difference' ? 'text-orange-500' : ''}`}
                                onClick={() => setSortField("goal_difference")}
                            >
                                GD ↕
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {sortedData.map((player, index) => (
                            <tr key={player.id} className="border-b border-gray-900 hover:bg-gray-900/50 transition-colors">
                                <td className="p-3 font-medium">
                                    <span className="text-gray-500 mr-2">#{index + 1}</span> {getPlayerDisplayName(player)}
                                </td>
                                <td className="p-3 text-orange-400 font-bold">{player.points}</td>
                                <td className="p-3">{player.wins}</td>
                                <td className="p-3">{player.goal_difference > 0 ? `+${player.goal_difference}` : player.goal_difference}</td>
                            </tr>
                        ))}
                        {sortedData.length === 0 && (
                            <tr>
                                <td colSpan={4} className="p-4 text-center text-gray-500">No rankings available yet.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}