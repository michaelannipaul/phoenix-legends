"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { getPlayerStats } from "@/lib/apiClient";
import {
  ArrowLeft,
  Trophy,
  Swords,
  Medal,
  Calendar,
  Mail,
  Phone,
  Shield,
  User as UserIcon,
  Flame,
  CheckCircle2,
  Clock,
  Percent,
} from "lucide-react";

interface PlayerStatsData {
  user: {
    id: number;
    name: string;
    email: string;
    phone: string;
    username: string;
    role: string;
    created_at: string | null;
  };
  total_matches: number;
  match_wins: number;
  tournaments_participated: number;
  tournament_championships: number;
  win_rate: number;
}

export default function PlayerStatsPage() {
  const params = useParams();
  const router = useRouter();
  const { user: currentUser, isLoading: authLoading } = useAuth();

  const rawEmail = params?.email as string;
  const decodedEmail = rawEmail ? decodeURIComponent(rawEmail) : "";

  const [stats, setStats] = useState<PlayerStatsData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && currentUser && currentUser.email !== "aniruddhap626@gmail.com") {
      router.push("/dashboard");
    }
  }, [currentUser, authLoading, router]);

  useEffect(() => {
    if (currentUser?.email === "aniruddhap626@gmail.com" && decodedEmail) {
      fetchStats();
    }
  }, [currentUser, decodedEmail]);

  const fetchStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getPlayerStats(decodedEmail);
      setStats(data);
    } catch (err: any) {
      console.error("Error fetching player stats:", err);
      setError(err?.message || "Failed to load player dossier.");
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-white">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-red-500" />
      </div>
    );
  }

  if (currentUser?.email !== "aniruddhap626@gmail.com") {
    return (
      <div className="min-h-screen bg-black p-10 flex flex-col items-center justify-center text-center">
        <h1 className="text-3xl font-extrabold text-red-600 mb-2">403 Access Denied</h1>
        <p className="text-neutral-400">Restricted Command Sector. Boss authorization required.</p>
        <Link
          href="/dashboard"
          className="mt-6 px-4 py-2 bg-neutral-800 text-white rounded font-semibold hover:bg-neutral-700"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070709] text-white py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        
        {/* Top Navigation */}
        <div className="flex items-center justify-between">
          <Link
            href="/boss-admin"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#14141a] border border-red-900/50 text-red-400 hover:text-white hover:bg-red-950/40 transition-colors text-sm font-bold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Central Command</span>
          </Link>
          <span className="text-xs uppercase tracking-widest font-extrabold text-red-500/80 bg-red-950/30 px-3 py-1 rounded-full border border-red-900/40">
            CONFIDENTIAL • BOSS DOSSIER
          </span>
        </div>

        {loading ? (
          <div className="p-16 flex flex-col items-center justify-center gap-3">
            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-red-500" />
            <p className="text-neutral-400 text-sm">Decentralized Intel Gathering...</p>
          </div>
        ) : error || !stats ? (
          <div className="p-8 rounded-xl border border-red-900/60 bg-red-950/20 text-center">
            <p className="text-red-400 font-bold mb-4">{error || "Player not found."}</p>
            <button
              onClick={fetchStats}
              className="px-4 py-2 bg-red-600 text-white rounded font-bold hover:bg-red-500 text-xs"
            >
              Retry Intel Lookup
            </button>
          </div>
        ) : (
          <>
            {/* Player Header Banner */}
            <div className="relative overflow-hidden rounded-2xl border border-red-900/60 bg-gradient-to-r from-[#120a0d] via-[#0d0d12] to-[#0a0a0e] p-6 sm:p-8 shadow-[0_0_30px_rgba(255,0,0,0.1)]">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-red-600 to-[#ff5500] flex items-center justify-center text-white text-2xl font-black shadow-[0_0_20px_rgba(255,50,0,0.4)] shrink-0">
                    {stats.user.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-3 flex-wrap">
                      <h1 className="text-2xl sm:text-3xl font-black text-white tracking-wide">
                        {stats.user.name}
                      </h1>
                      <span className="bg-red-950/80 text-red-400 text-[11px] font-bold px-2.5 py-0.5 rounded-full border border-red-800 uppercase tracking-wider">
                        {stats.user.role}
                      </span>
                    </div>
                    <p className="text-neutral-400 text-sm">@{stats.user.username}</p>
                    <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-neutral-400">
                      <span className="flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-red-400" />
                        {stats.user.email}
                      </span>
                      {stats.user.phone && (
                        <span className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-emerald-400" />
                          {stats.user.phone}
                        </span>
                      )}
                      {stats.user.created_at && (
                        <span className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-neutral-500" />
                          Joined {new Date(stats.user.created_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-start md:items-end justify-center bg-black/40 border border-white/5 rounded-xl p-4 min-w-[160px]">
                  <span className="text-xs uppercase tracking-wider text-neutral-400 font-semibold">
                    Player Record ID
                  </span>
                  <span className="text-xl font-black text-red-500 font-mono">
                    #{stats.user.id}
                  </span>
                </div>
              </div>
            </div>

            {/* Performance Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* Total Matches */}
              <div className="p-5 rounded-xl border border-neutral-800 bg-[#0e0e14] space-y-2">
                <div className="flex items-center justify-between text-neutral-400">
                  <span className="text-xs font-bold uppercase tracking-wider">Total Matches</span>
                  <Swords className="h-5 w-5 text-blue-400" />
                </div>
                <div className="text-3xl font-black text-white">{stats.total_matches}</div>
                <p className="text-[11px] text-neutral-500">Official arena fixtures played</p>
              </div>

              {/* Match Wins */}
              <div className="p-5 rounded-xl border border-neutral-800 bg-[#0e0e14] space-y-2">
                <div className="flex items-center justify-between text-neutral-400">
                  <span className="text-xs font-bold uppercase tracking-wider">Match Wins</span>
                  <Medal className="h-5 w-5 text-emerald-400" />
                </div>
                <div className="text-3xl font-black text-emerald-400">{stats.match_wins}</div>
                <p className="text-[11px] text-neutral-500">
                  Win Rate: <span className="text-emerald-400 font-bold">{stats.win_rate}%</span>
                </p>
              </div>

              {/* Tournaments Participated */}
              <div className="p-5 rounded-xl border border-neutral-800 bg-[#0e0e14] space-y-2">
                <div className="flex items-center justify-between text-neutral-400">
                  <span className="text-xs font-bold uppercase tracking-wider">Tournaments</span>
                  <Flame className="h-5 w-5 text-amber-400" />
                </div>
                <div className="text-3xl font-black text-white">{stats.tournaments_participated}</div>
                <p className="text-[11px] text-neutral-500">Events registered & verified</p>
              </div>

              {/* Championships Won */}
              <div className="p-5 rounded-xl border border-red-900/70 bg-gradient-to-br from-[#1c0e12] to-[#0e0e14] space-y-2 shadow-[0_0_20px_rgba(255,50,0,0.15)]">
                <div className="flex items-center justify-between text-neutral-400">
                  <span className="text-xs font-bold uppercase tracking-wider text-red-400">Championships</span>
                  <Trophy className="h-5 w-5 text-yellow-400" />
                </div>
                <div className="text-3xl font-black text-yellow-400">
                  {stats.tournament_championships}
                </div>
                <p className="text-[11px] text-neutral-400">Tournament Finals Won</p>
              </div>

            </div>

            {/* Win Ratio Analysis Bar */}
            <div className="p-6 rounded-xl border border-neutral-800 bg-[#0e0e14] space-y-3">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-neutral-300 uppercase tracking-wider">Competitive Performance Ratio</span>
                <span className="text-emerald-400 font-mono">{stats.win_rate}% Success</span>
              </div>
              <div className="w-full bg-neutral-900 h-3 rounded-full overflow-hidden border border-white/5">
                <div
                  className="bg-gradient-to-r from-red-600 via-amber-500 to-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, stats.win_rate))}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-neutral-500 font-mono">
                <span>0% Losses</span>
                <span>{stats.match_wins} Victories / {stats.total_matches} Total</span>
                <span>100% Dominance</span>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
