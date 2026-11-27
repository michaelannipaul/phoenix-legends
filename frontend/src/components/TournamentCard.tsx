"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Tournament } from "@/types";
import { Trophy, Calendar, Users, IndianRupee, Flame, CheckCircle, ArrowRight, Gavel, CreditCard, User, FileText } from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";
import { useAuth } from "@/context/AuthContext";
import { createRazorpayOrder, verifyRazorpayPayment } from "@/lib/apiClient";

interface TournamentCardProps {
  tournament: Tournament;
  onRegister?: (tournamentId: number) => void;
  isRegistered?: boolean;
  isRegistering?: boolean;
}

export const TournamentCard: React.FC<TournamentCardProps> = ({
  tournament,
  onRegister,
  isRegistered = false,
  isRegistering = false,
}) => {
  const router = useRouter();
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const [isPaying, setIsPaying] = useState(false);
  const [paymentCompleted, setPaymentCompleted] = useState(false);

  const currentStatus = (tournament.status || "UPCOMING").toUpperCase();

  // Database-driven visibility: automatically hide ARCHIVED, DRAFT, and soft-deleted tournaments
  if (tournament.is_deleted || currentStatus === "ARCHIVED" || currentStatus === "DRAFT") {
    return null;
  }

  const isFC = tournament.game_type === "FC";
  const isFree = tournament.entry_fee === 0;
  const maxPlayers = tournament.max_players || 64;
  const progressPercent = Math.min(
    100,
    Math.round((tournament.registered_players_count / maxPlayers) * 100)
  );

  /**
   * Dynamically injects and loads the official Razorpay Checkout SDK script.
   */
  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window !== "undefined" && (window as any).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  /**
   * Handles initiating the Razorpay checkout flow, creating an Order ID on the backend,
   * opening the Razorpay modal, and verifying the cryptographically signed transaction.
   */
  const handleRazorpayPayment = async (e: React.MouseEvent) => {
    e.stopPropagation();

    if (!isAuthenticated || !user) {
      if (openAuthModal) openAuthModal("login");
      else router.push("/login");
      return;
    }

    setIsPaying(true);
    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        alert("Razorpay checkout SDK failed to load. Please check your network connection.");
        setIsPaying(false);
        return;
      }

      // 1. Generate Order ID from Backend
      const orderData = await createRazorpayOrder({
        tournament_id: tournament.id,
        inr_amount: tournament.entry_fee,
        user_email: user.email,
      });

      // 2. Configure and Open Checkout Popup
      const options = {
        key: orderData.key_id || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_placeholder",
        amount: orderData.amount_paise || tournament.entry_fee * 100,
        currency: "INR",
        name: "Phoenix Legends Esports",
        description: `Entry Fee for ${tournament.title}`,
        image: "/favicon.ico",
        order_id: orderData.order_id,
        prefill: {
          name: user.name || user.username || "",
          email: user.email || "",
          contact: user.phone || user.whatsapp_number || "",
        },
        theme: {
          color: "#ff5500",
        },
        handler: async function (response: any) {
          try {
            // 3. Verify Payment Signature on Backend
            const verifyRes = await verifyRazorpayPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              tournament_id: tournament.id,
              user_email: user.email,
            });

            alert(verifyRes.message || "Payment verified! You are now enrolled in the tournament.");
            setPaymentCompleted(true);
            router.refresh();
          } catch (verifyErr: any) {
            console.error("Payment verification error:", verifyErr);
            alert(verifyErr.message || "Payment verification failed. Please contact support.");
          } finally {
            setIsPaying(false);
          }
        },
        modal: {
          ondismiss: function () {
            setIsPaying(false);
          },
        },
      };

      const rzp = new (window as any).Razorpay(options);
      rzp.on("payment.failed", function (response: any) {
        alert(`Payment failed: ${response.error?.description || "Transaction cancelled"}`);
        setIsPaying(false);
      });
      rzp.open();
    } catch (err: any) {
      console.error("Payment initiation error:", err);
      alert(err?.message || "Failed to initialize payment.");
      setIsPaying(false);
    }
  };

  const formattedDate = new Date(tournament.start_date).toLocaleDateString(
    "en-US",
    {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }
  );

  const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // If the click originated from an inner button or link, let that element handle it
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("a")) {
      return;
    }
    router.push(`/tournaments/${tournament.id}`);
  };

  return (
    <div
      onClick={handleCardClick}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          router.push(`/tournaments/${tournament.id}`);
        }
      }}
      className={`group relative flex flex-col justify-between overflow-hidden rounded-xl border bg-[#111114] p-5 cursor-pointer hover:scale-105 transition-transform duration-300 ${
        isFC
          ? "border-[#25252b] hover:border-[#ff5500]/60 hover:shadow-[0_0_25px_rgba(255,85,0,0.2)]"
          : "border-[#25252b] hover:border-[#00e5ff]/60 hover:shadow-[0_0_25px_rgba(0,229,255,0.2)]"
      }`}
    >
      {/* Top Banner & Header Tags */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          {/* Game Designation Badge */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold tracking-wider font-display uppercase ${
              isFC
                ? "bg-[#ff5500]/15 text-[#ff5500] border border-[#ff5500]/30"
                : "bg-[#00e5ff]/15 text-[#00e5ff] border border-[#00e5ff]/30"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            {isFC ? "EA SPORTS FC" : "eFOOTBALL PES"}
          </span>

          {/* Tournament Status & Format Pills */}
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {(tournament.match_format === "auction" || tournament.is_auction) ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-400 border border-amber-500/30 shadow-[0_0_10px_rgba(245,158,11,0.2)]">
                <Gavel className="h-3 w-3" />
                LIVE AUCTION DRAFT
              </span>
            ) : tournament.match_format === "coop" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-bold text-indigo-400 border border-indigo-500/30 shadow-[0_0_10px_rgba(99,102,241,0.2)]">
                <Users className="h-3 w-3" />
                {`${tournament.team_size || 2}v${tournament.team_size || 2} CO-OP`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-xs font-bold text-cyan-400 border border-cyan-500/30">
                <User className="h-3 w-3" />
                1v1 INDIVIDUAL
              </span>
            )}
            {currentStatus === "UPCOMING" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/60 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 border border-emerald-500/30">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                UPCOMING
              </span>
            )}
            {currentStatus === "ONGOING" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-950/60 px-2.5 py-0.5 text-xs font-semibold text-red-400 border border-red-500/30 shadow-[0_0_10px_rgba(239,68,68,0.3)]">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />
                LIVE NOW
              </span>
            )}
            {currentStatus === "COMPLETED" && (
              <span className="rounded-full bg-neutral-800 px-2.5 py-0.5 text-xs font-medium text-neutral-400">
                FINISHED
              </span>
            )}
          </div>
        </div>

        {/* Tournament Title */}
        <h3 className="mb-1.5 text-lg font-bold text-white transition-colors group-hover:text-[#ff7722] font-display">
          {tournament.title}
        </h3>

        {tournament.description && (
          <p className="mb-2.5 text-xs text-neutral-400 line-clamp-2 leading-relaxed">
            {tournament.description}
          </p>
        )}

        {/* Date & Schedule */}
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-neutral-400">
          <Calendar className="h-3.5 w-3.5 text-neutral-500" />
          <span>{formattedDate}</span>
          {tournament.format && (
            <>
              <span>•</span>
              <span className="text-neutral-400">{tournament.format}</span>
            </>
          )}
          {tournament.rulebook_pdf_url && (
            <>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-400">
                <FileText className="h-3 w-3" />
                PDF Rules
              </span>
            </>
          )}
        </div>

        {/* Key Metrics: Prize Pool & Entry Fee */}
        <div className="mb-5 grid grid-cols-2 gap-3 rounded-lg border border-[#222228] bg-[#0c0c0e] p-3">
          <div>
            <div className="flex items-center gap-1 text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
              <Trophy className="h-3 w-3 text-[#ffaa00]" />
              Prize Pool
            </div>
            <div className="mt-0.5 text-base font-extrabold text-[#ffaa00] font-display">
              ₹{tournament.prize_pool.toLocaleString('en-IN')}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1 text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
              <IndianRupee className="h-3 w-3 text-neutral-400" />
              Entry Fee
            </div>
            <div className="mt-0.5 text-base font-extrabold font-display">
              {isFree ? (
                <span className="text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.3)]">
                  FREE ENTRY
                </span>
              ) : (
                <span className="text-white">₹{tournament.entry_fee.toLocaleString('en-IN')}</span>
              )}
            </div>
          </div>
        </div>

        {/* Competitor Registration Progress */}
        <div className="mb-4">
          <div className="mb-1.5 flex justify-between text-xs text-neutral-400">
            <span className="flex items-center gap-1">
              <Users className="h-3.5 w-3.5 text-neutral-400" />
              Competitors
            </span>
            <span className="font-semibold text-white">
              {tournament.registered_players_count} / {maxPlayers}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#1e1e24]">
            <div
              className={`h-full transition-all duration-500 ${
                isFC
                  ? "bg-gradient-to-r from-[#ff3300] to-[#ff7700]"
                  : "bg-gradient-to-r from-[#00b0ff] to-[#00e5ff]"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="pt-2">
        {tournament.is_auction && (
          <Link
            href={`/tournaments/${tournament.id}/live-auction`}
            onClick={(e) => e.stopPropagation()}
            className="mb-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/50 bg-amber-500/20 py-2.5 text-xs font-black uppercase text-amber-300 transition-all hover:bg-amber-500 hover:text-black shadow-lg shadow-amber-500/20"
          >
            <Gavel className="h-4 w-4" />
            <span>Enter Live Auction</span>
          </Link>
        )}
        {isRegistered || paymentCompleted ? (
          <div className="flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 py-2.5 text-sm font-bold text-emerald-400">
            <CheckCircle className="h-4 w-4" />
            <span>Enrolled in Tournament</span>
          </div>
        ) : currentStatus === "UPCOMING" ? (
          !isFree ? (
            <button
              onClick={handleRazorpayPayment}
              disabled={isPaying}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 py-2.5 text-sm font-bold text-white shadow-[0_0_15px_rgba(16,185,129,0.35)] transition-all duration-200 hover:from-emerald-500 hover:to-teal-500 hover:shadow-[0_0_25px_rgba(16,185,129,0.6)] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {isPaying ? (
                <span className="flex items-center gap-2">
                  <LoadingSpinner size="sm" variant="football" />
                  Connecting Razorpay...
                </span>
              ) : (
                <>
                  <CreditCard className="h-4 w-4 text-emerald-200" />
                  <span>Register Now (₹{tournament.entry_fee.toLocaleString('en-IN')})</span>
                </>
              )}
            </button>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (onRegister) {
                  onRegister(tournament.id);
                }
              }}
              disabled={isRegistering}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#ff3300] to-[#ff6600] py-2.5 text-sm font-bold text-white shadow-[0_0_15px_rgba(255,85,0,0.35)] transition-all duration-200 hover:from-[#ff4411] hover:to-[#ff7711] hover:shadow-[0_0_25px_rgba(255,85,0,0.6)] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {isRegistering ? (
                <span className="flex items-center gap-2">
                  <LoadingSpinner size="sm" variant="football" />
                  Registering...
                </span>
              ) : (
                <>
                  <span>Register Now</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          )
        ) : currentStatus === "ONGOING" ? (
          <Link
            href={`/tournaments/${tournament.id}`}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/60 bg-red-600/20 hover:bg-red-600 py-2.5 text-sm font-bold text-red-300 hover:text-white transition-all shadow-md shadow-red-950/40"
          >
            <span className="relative flex h-2.5 w-2.5 mr-1">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
            </span>
            <span>Watch Live</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        ) : (
          <Link
            href={`/tournaments/${tournament.id}`}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-neutral-700 bg-neutral-800 py-2.5 text-sm font-medium text-neutral-300 hover:bg-neutral-700 hover:text-white transition-colors"
          >
            <span>View Results</span>
          </Link>
        )}
      </div>
    </div>
  );
};

export default TournamentCard;
