"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import AdminDashboard from "@/components/AdminDashboard";
import { ArrowLeft, ShieldAlert, Lock, ArrowRight } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";

export default function AdminPage() {
  const router = useRouter();
  const { user, isAuthenticated, isAdmin, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && (!isAuthenticated || !user)) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, user, router]);

  if (isLoading || !isAuthenticated || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner
          size="lg"
          variant="stadium"
          label={isLoading ? "CHECKING ADMIN PRIVILEGES..." : "REDIRECTING TO LOGIN..."}
        />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="rounded-2xl border border-red-500/40 bg-red-950/20 p-8 sm:p-12 shadow-2xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 border border-red-500/30 text-red-500 mb-4">
            <ShieldAlert className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold font-display text-white">403 FORBIDDEN — ADMIN ACCESS ONLY</h1>
          <p className="mt-2 text-sm text-neutral-400">
            Your current account role is <span className="text-white font-semibold">{user.role}</span>.
            Administrator permissions are required to access this endpoint.
          </p>
          <div className="mt-6 flex items-center justify-center gap-4">
            <Link
              href="/dashboard"
              className="px-5 py-2.5 rounded-lg bg-[#181820] border border-[#2d2d38] text-xs font-bold text-neutral-200 hover:text-white"
            >
              Go to Player Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-4">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white font-semibold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>
      </div>

      <AdminDashboard />
    </div>
  );
}
