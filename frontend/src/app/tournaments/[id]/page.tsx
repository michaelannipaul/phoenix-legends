import React, { Suspense } from "react";
import TournamentDetailsClient from "@/components/TournamentDetailsClient";
import { Metadata } from "next";

// Fallback skeleton loader matching Phoenix Legends design system
export function TournamentSkeleton() {
  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-pulse pb-16">
      {/* Navigation Breadcrumb Skeleton */}
      <div className="flex items-center justify-between">
        <div className="h-4 w-36 bg-neutral-800/80 rounded" />
        <div className="h-6 w-44 bg-neutral-800/60 rounded-full" />
      </div>

      {/* Tournament Header Showcase Skeleton */}
      <div className="relative overflow-hidden rounded-2xl border border-[#2b2b36] bg-black/40 backdrop-blur-md p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 flex-1">
            <div className="flex items-center gap-2.5">
              <div className="h-6 w-24 bg-neutral-800 rounded-full" />
              <div className="h-6 w-20 bg-neutral-800/70 rounded-full" />
            </div>
            <div className="h-10 w-3/4 sm:w-1/2 bg-neutral-800 rounded-lg mt-2" />
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <div className="h-4 w-32 bg-neutral-800/60 rounded" />
              <div className="h-4 w-28 bg-neutral-800/60 rounded" />
              <div className="h-4 w-36 bg-neutral-800/60 rounded" />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row md:flex-col items-start md:items-end gap-3">
            <div className="h-14 w-44 bg-neutral-800/70 rounded-xl" />
            <div className="h-10 w-36 bg-neutral-800/50 rounded-lg" />
          </div>
        </div>
      </div>

      {/* Tabs Bar Skeleton */}
      <div className="flex items-center gap-2 border-b border-[#222228] pb-2 overflow-x-auto">
        {[1, 2, 3, 4, 5].map((tab) => (
          <div key={tab} className="h-10 w-28 bg-neutral-800/60 rounded-lg shrink-0" />
        ))}
      </div>

      {/* Content Area Skeleton */}
      <div className="rounded-2xl border border-[#222228] bg-black/40 backdrop-blur-md p-6 space-y-4 min-h-[360px]">
        <div className="flex justify-between items-center pb-4 border-b border-neutral-800/50">
          <div className="h-6 w-48 bg-neutral-800/80 rounded" />
          <div className="h-8 w-24 bg-neutral-800/60 rounded-lg" />
        </div>
        <div className="space-y-3 pt-2">
          {[1, 2, 3, 4, 5, 6].map((row) => (
            <div
              key={row}
              className="h-12 w-full bg-[#17171d] rounded-xl flex items-center justify-between px-4 border border-neutral-800/30"
            >
              <div className="flex items-center gap-3">
                <div className="h-4 w-6 bg-neutral-800 rounded" />
                <div className="h-4 w-32 bg-neutral-800 rounded" />
              </div>
              <div className="flex items-center gap-4">
                <div className="h-4 w-12 bg-neutral-800 rounded" />
                <div className="h-4 w-16 bg-neutral-800 rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Fetch data on the server with graceful fallback error handling
async function getTournamentDetails(id: string) {
  if (!id || isNaN(Number(id))) {
    return null;
  }

  const baseUrl =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000/api";

  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/tournaments/${id}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      // 404 Not Found or other HTTP errors handled gracefully without throwing
      return null;
    }

    const data = await res.json();
    const s = (data?.status || "").toUpperCase();
    if (data?.is_deleted || s === "ARCHIVED" || s === "DRAFT") {
      return null;
    }
    return data;
  } catch {
    // Network errors (e.g. ECONNREFUSED, timeout) return null fallback gracefully
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  try {
    const resolvedParams = await params;
    const tournament = await getTournamentDetails(resolvedParams.id);

    if (!tournament) {
      return {
        title: "Tournament Not Found — Phoenix Legends",
        description: "The requested tournament does not exist or could not be loaded.",
      };
    }

    return {
      title: `${tournament.title} (${tournament.game_type || "Esports"}) — Phoenix Legends`,
      description: `Spectator live points table, group stage draws, and match fixtures for ${tournament.title}. Prize pool: ₹${tournament.prize_pool || 0}.`,
    };
  } catch {
    return {
      title: "Tournament Details — Phoenix Legends",
      description: "Official Phoenix Legends tournament arena, live standings, and fixtures.",
    };
  }
}

// Data fetching child component suspended inside TournamentPage
async function TournamentDetailsLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  let tourneyId = 0;
  let tournament = null;

  try {
    const resolvedParams = await params;
    tourneyId = parseInt(resolvedParams.id, 10) || 0;
    if (tourneyId > 0) {
      tournament = await getTournamentDetails(resolvedParams.id);
    }
  } catch {
    tournament = null;
  }

  return (
    <TournamentDetailsClient
      tournamentId={tourneyId}
      initialTournament={tournament}
    />
  );
}

export default function TournamentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="min-h-screen bg-transparent text-white px-4 sm:px-6 lg:px-8 py-8">
      <Suspense fallback={<TournamentSkeleton />}>
        <TournamentDetailsLoader params={params} />
      </Suspense>
    </div>
  );
}