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
  AlertCircle,
  X,
} from "lucide-react";

import LoadingSpinner from "@/components/LoadingSpinner";

export default function DashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading, isAdmin } = useAuth();
  const [viewMode, setViewMode] = useState<"admin" | "player">("admin");
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  // Check for permission update notice from route guards
  useEffect(() => {
    if (typeof window !== "undefined") {
      const notice = sessionStorage.getItem("permission_notice");
      if (notice) {
        setPermissionNotice(notice);
        sessionStorage.removeItem("permission_notice");
      }
    }
  }, []);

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
      {/* Dynamic Permission Notice Toast */}
      {permissionNotice && (
        <div className="mb-6 flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/40 p-3.5 text-xs text-amber-200 shadow-lg animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="font-semibold">{permissionNotice}</span>
          </div>
          <button
            onClick={() => setPermissionNotice(null)}
            className="text-neutral-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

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
