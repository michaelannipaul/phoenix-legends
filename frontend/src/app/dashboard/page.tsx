"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import AdminDashboard from "@/components/AdminDashboard";
import PlayerDashboard from "@/components/PlayerDashboard";
import {
  Shield,
  User,
  LayoutDashboard,
} from "lucide-react";

import LoadingSpinner from "@/components/LoadingSpinner";

export default function DashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading, isAdmin } = useAuth();
  const [viewMode, setViewMode] = useState<"admin" | "player">("admin");

  // Enforce strict route protection: redirect unauthenticated users to /login
  useEffect(() => {
    if (!authLoading && (!isAuthenticated || !user)) {
      router.replace("/login");
    }
  }, [authLoading, isAuthenticated, user, router]);

  // Loading & Redirect state
  if (authLoading || !isAuthenticated || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner
          size="lg"
          variant="football"
          label={authLoading ? "Verifying Player Passport..." : "Redirecting to Login..."}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Role-Based Switcher Header (if user is Administrator) */}
      {isAdmin && (
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-3.5 rounded-xl border border-[#2b2b36] bg-black/40 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#ff5500]" />
            <span className="text-xs font-bold text-white font-display uppercase tracking-wider">
              Federation Command Switcher:
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="dashboard-view-admin-btn"
              onClick={() => setViewMode("admin")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
                viewMode === "admin"
                  ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.4)]"
                  : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Admin HQ View</span>
            </button>

            <button
              id="dashboard-view-player-btn"
              onClick={() => setViewMode("player")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
                viewMode === "player"
                  ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.4)]"
                  : "bg-[#16161c] text-neutral-400 hover:text-white border border-[#23232b]"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Competitor View</span>
            </button>
          </div>
        </div>
      )}

      {/* Render appropriate Dashboard View */}
      {isAdmin && viewMode === "admin" ? <AdminDashboard /> : <PlayerDashboard />}
    </div>
  );
}
