"use client";

import React, { useState, useEffect } from "react";
import { RosterDocument } from "@/types";
import { tournamentApi, formatErrorMessage } from "@/lib/apiClient";
import {
  X,
  Printer,
  Download,
  Copy,
  Check,
  ShieldCheck,
  Calendar,
  Trophy,
  Users,
  Gamepad2,
  FileText,
  Clock,
  Sparkles,
  Trash2,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import LoadingSpinner from "@/components/LoadingSpinner";

interface RosterDocumentModalProps {
  isOpen: boolean;
  tournamentId: number | null;
  onClose: () => void;
  onDismissSuccess?: () => void;
}

export const RosterDocumentModal: React.FC<RosterDocumentModalProps> = ({
  isOpen,
  tournamentId,
  onClose,
  onDismissSuccess,
}) => {
  const [doc, setDoc] = useState<RosterDocument | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [dismissingUserId, setDismissingUserId] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchDoc = async () => {
    if (!tournamentId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await tournamentApi.getRosterDocument(tournamentId);
      setDoc(data);
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to generate official roster document."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && tournamentId) {
      setActionSuccess(null);
      fetchDoc();
    }
  }, [isOpen, tournamentId]);

  const handleDismissCompetitor = async (userId: number, competitorName: string) => {
    if (!tournamentId) return;
    const confirmed = window.confirm(
      `Are you sure you want to dismiss competitor "${competitorName}" (User #${userId}) from this tournament? This will remove their slot from the official roster.`
    );
    if (!confirmed) return;

    setDismissingUserId(userId);
    setErrorMsg(null);
    setActionSuccess(null);

    try {
      const res = await tournamentApi.dismissRegistration(tournamentId, userId);
      setActionSuccess(res.message || `Competitor "${competitorName}" has been successfully dismissed.`);
      // Refresh the roster list automatically
      const updatedDoc = await tournamentApi.getRosterDocument(tournamentId);
      setDoc(updatedDoc);
      if (onDismissSuccess) {
        onDismissSuccess();
      }
    } catch (err: unknown) {
      setErrorMsg(formatErrorMessage(err, "Failed to dismiss competitor registration."));
    } finally {
      setDismissingUserId(null);
    }
  };

  if (!isOpen || !tournamentId) return null;

  // Print Document (Print to PDF)
  const handlePrint = () => {
    window.print();
  };

  // Direct CSV Download
  const handleDownloadCsv = () => {
    if (!doc) return;
    const csvRows: string[] = [
      [
        "Slot #",
        "Registration ID",
        "Player Full Name",
        "In-Game ID (Gamer Tag)",
        "Game Name (IGN)",
        "WhatsApp / Contact",
        "Confirmed Able to Play",
        "Payment Status",
        "Registration Date (UTC)",
      ].join(","),
    ];

    doc.competitors.forEach((c) => {
      csvRows.push(
        [
          c.slot_number,
          c.registration_id,
          `"${(c.player_name || "").replace(/"/g, '""')}"`,
          `"${(c.game_id || "").replace(/"/g, '""')}"`,
          `"${(c.game_name || "").replace(/"/g, '""')}"`,
          `"${(c.contact_number || "N/A").replace(/"/g, '""')}"`,
          c.is_confirmed ? "CONFIRMED" : "PENDING",
          c.payment_status.toUpperCase(),
          c.registration_date ? new Date(c.registration_date).toISOString() : "N/A",
        ].join(",")
      );
    });

    const csvContent = "\ufeff" + csvRows.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `phoenix_legends_tournament_${doc.tournament.id}_roster.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Copy Markdown / Text Report
  const handleCopyText = () => {
    if (!doc) return;
    const textReport = [
      "============================================================",
      "       PHOENIX LEGENDS ESPORTS FEDERATION",
      "  OFFICIAL TOURNAMENT REGISTRATION ROSTER & DOSSIER",
      "============================================================",
      `Document ID: ${doc.document_id}`,
      `Generated:   ${doc.generated_at}`,
      `Tournament:  ${doc.tournament.title} (${doc.tournament.game_type})`,
      `Format:      ${doc.tournament.format_type || "Knockout"}`,
      `Scheduled:   ${doc.tournament.start_date ? new Date(doc.tournament.start_date).toLocaleString() : "TBD"}`,
      `Prize Pool:  ₹${doc.tournament.prize_pool}`,
      `Total Enrolled: ${doc.stats.total_registered} Competitors`,
      "------------------------------------------------------------",
      "REGISTERED COMPETITOR ENTRIES:",
      ...doc.competitors.map(
        (c) =>
          `#${c.slot_number} | ${c.player_name} | Game ID: ${c.game_id} | IGN: ${c.game_name} | Contact: ${c.contact_number || "N/A"} | Confirmed: ${c.is_confirmed ? "YES" : "NO"}`
      ),
      "------------------------------------------------------------",
      "Certified by Phoenix Legends Tournament Administration",
      "============================================================",
    ].join("\n");

    navigator.clipboard.writeText(textReport);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto bg-black/85 backdrop-blur-md animate-fade-in print:p-0 print:bg-white print:static print:z-auto">
      <div
        className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#2e2e3a] bg-[#0e0e12] shadow-2xl print:border-none print:shadow-none print:max-h-none print:rounded-none print:bg-white print:text-black"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Controls Bar (Hidden during print) */}
        <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#22222c] bg-[#121217]/95 px-6 py-3.5 backdrop-blur-md print:hidden">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#ff5500]" />
            <span className="text-xs font-bold uppercase tracking-wider text-white font-display">
              Official Document Console
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyText}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a1a24] hover:bg-[#242432] text-xs font-semibold text-neutral-300 border border-[#2e2e3e] transition-colors cursor-pointer"
              title="Copy Summary Text"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Copied" : "Copy Dossier"}</span>
            </button>

            <button
              onClick={handleDownloadCsv}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a1a24] hover:bg-[#242432] text-xs font-semibold text-cyan-400 border border-cyan-500/30 transition-colors cursor-pointer"
              title="Download CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#ff5500] to-[#ff2200] hover:from-[#ff6611] text-xs font-bold font-display uppercase tracking-wider text-white shadow-md transition-all cursor-pointer"
              title="Print Document or Save as PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[#1a1a24] hover:bg-[#242432] text-neutral-400 hover:text-white border border-[#2e2e3e] transition-colors cursor-pointer ml-2"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status Alerts */}
        {actionSuccess && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/50 flex items-center justify-between text-xs text-emerald-300 print:hidden animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{actionSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionSuccess(null)}
              className="text-emerald-400 hover:text-white text-xs ml-3 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-red-950/70 border border-red-500/50 flex items-center justify-between text-xs text-red-300 print:hidden animate-fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-red-400 hover:text-white text-xs ml-3 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Loading State with Football Spinner */}
        {loading && (
          <div className="flex flex-col items-center justify-center p-16 gap-3">
            <LoadingSpinner
              size="lg"
              variant="football"
              label="COMPILING OFFICIAL TOURNAMENT DOSSIER..."
            />
          </div>
        )}

        {/* Document Content View */}
        {doc && !loading && (
          <div className="p-6 sm:p-10 space-y-8 print:p-4 print:text-black">
            {/* 1. Official Header & Watermark */}
            <div className="relative overflow-hidden rounded-xl border border-[#262632] bg-[#121218] p-6 shadow-inner print:border-neutral-300 print:bg-white print:p-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#22222d] pb-5 print:border-neutral-300">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff5500] to-[#ff2200] text-2xl font-black text-white shadow-[0_0_25px_rgba(255,85,0,0.4)] print:bg-black print:text-white">
                    PL
                  </div>
                  <div>
                    <h1 className="text-xl sm:text-2xl font-display font-black tracking-wider text-white print:text-black">
                      PHOENIX LEGENDS ESPORTS FEDERATION
                    </h1>
                    <p className="text-xs uppercase tracking-widest text-[#ff7722] font-bold font-display print:text-neutral-700">
                      Official Tournament Registration Dossier & Roster
                    </p>
                  </div>
                </div>

                <div className="text-right sm:border-l sm:border-[#262632] sm:pl-4 print:border-neutral-300">
                  <span className="inline-block px-2.5 py-1 rounded bg-red-950/40 border border-red-500/40 text-[10px] font-black uppercase tracking-wider text-red-400 print:bg-neutral-100 print:text-neutral-800 print:border-neutral-400">
                    Official Record
                  </span>
                  <p className="text-[11px] text-neutral-400 font-mono mt-1 print:text-neutral-600">
                    Doc Ref: {doc.document_id}
                  </p>
                  <p className="text-[10px] text-neutral-500 font-mono print:text-neutral-600">
                    Issued: {doc.generated_at}
                  </p>
                </div>
              </div>

              {/* Tournament Specifications Grid */}
              <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="space-y-0.5">
                  <p className="text-[10px] uppercase font-bold text-neutral-500 print:text-neutral-600">Tournament Title</p>
                  <p className="font-bold text-white print:text-black text-sm">{doc.tournament.title}</p>
                </div>

                <div className="space-y-0.5">
                  <p className="text-[10px] uppercase font-bold text-neutral-500 print:text-neutral-600">Game & Format</p>
                  <p className="font-semibold text-neutral-200 print:text-black">
                    {doc.tournament.game_type} • {doc.tournament.format_type || "Knockout"}
                  </p>
                </div>

                <div className="space-y-0.5">
                  <p className="text-[10px] uppercase font-bold text-neutral-500 print:text-neutral-600">Prize Pool / Fee</p>
                  <p className="font-semibold text-emerald-400 print:text-black">
                    ₹{doc.tournament.prize_pool} / {doc.tournament.entry_fee === 0 ? "FREE" : `₹${doc.tournament.entry_fee}`}
                  </p>
                </div>

                <div className="space-y-0.5">
                  <p className="text-[10px] uppercase font-bold text-neutral-500 print:text-neutral-600">Scheduled Date</p>
                  <p className="font-semibold text-neutral-200 print:text-black">
                    {doc.tournament.start_date ? new Date(doc.tournament.start_date).toLocaleDateString() : "TBD"}
                  </p>
                </div>
              </div>
            </div>

            {/* 2. Statistical Verification Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 print:grid-cols-4">
              <div className="p-3 rounded-xl bg-[#131319] border border-[#22222b] print:border-neutral-300 print:bg-neutral-50">
                <p className="text-[10px] uppercase font-bold text-neutral-500 print:text-neutral-600">Total Enrolled</p>
                <p className="text-xl font-display font-black text-white print:text-black">{doc.stats.total_registered}</p>
              </div>

              <div className="p-3 rounded-xl bg-[#131319] border border-emerald-500/30 print:border-neutral-300 print:bg-neutral-50">
                <p className="text-[10px] uppercase font-bold text-emerald-400 print:text-neutral-600">Confirmed Ready</p>
                <p className="text-xl font-display font-black text-emerald-400 print:text-black">
                  {doc.stats.confirmed_available} / {doc.stats.total_registered}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#131319] border border-[#22222b] print:border-neutral-300 print:bg-neutral-50">
                <p className="text-[10px] uppercase font-bold text-neutral-500 print:text-neutral-600">Free Tier Entries</p>
                <p className="text-xl font-display font-black text-neutral-200 print:text-black">{doc.stats.free_entries}</p>
              </div>

              <div className="p-3 rounded-xl bg-[#131319] border border-[#22222b] print:border-neutral-300 print:bg-neutral-50">
                <p className="text-[10px] uppercase font-bold text-neutral-500 print:text-neutral-600">Paid Entries</p>
                <p className="text-xl font-display font-black text-cyan-400 print:text-black">
                  {doc.stats.paid_entries} <span className="text-xs text-neutral-500">({doc.stats.pending_entries} pend)</span>
                </p>
              </div>
            </div>

            {/* 3. Official Competitor Roster Table */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#22222b] pb-2 print:border-neutral-400">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white font-display print:text-black">
                  Registered Competitor Roster ({doc.competitors.length} Entries)
                </h3>
                <span className="text-[11px] text-neutral-400 print:text-neutral-600">
                  Certified Match Eligibility
                </span>
              </div>

              {doc.competitors.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500 border border-dashed border-[#2b2b36] rounded-xl">
                  No competitors have officially registered for this tournament yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#23232c] bg-[#101015] print:border-neutral-300 print:bg-white">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#23232c] bg-[#16161f] text-[10px] font-bold uppercase tracking-wider text-neutral-400 print:bg-neutral-100 print:text-black print:border-neutral-300">
                        <th className="px-3.5 py-3">Slot #</th>
                        <th className="px-3.5 py-3">Player Full Name</th>
                        <th className="px-3.5 py-3">In-Game ID (Gamer Tag)</th>
                        <th className="px-3.5 py-3">In-Game Name (IGN)</th>
                        <th className="px-3.5 py-3">WhatsApp / Phone</th>
                        <th className="px-3.5 py-3 text-center">Able to Play</th>
                        <th className="px-3.5 py-3 text-center">Status</th>
                        <th className="px-3.5 py-3 text-right">Registered Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e1e27] print:divide-neutral-200">
                      {doc.competitors.map((c) => (
                        <tr
                          key={c.registration_id}
                          className="hover:bg-[#16161e] transition-colors print:hover:bg-transparent print:break-inside-avoid print:text-black print:border-b-neutral-300"
                        >
                          <td className="px-3.5 py-3 font-display font-bold text-[#ff5500] print:text-black">
                            #{c.slot_number}
                          </td>
                          <td className="px-3.5 py-3 font-bold text-white print:text-black">
                            {c.player_name}
                          </td>
                          <td className="px-3.5 py-3 font-mono text-cyan-300 print:text-black">
                            {c.game_id}
                          </td>
                          <td className="px-3.5 py-3 font-semibold text-yellow-300 print:text-black">
                            {c.game_name}
                          </td>
                          <td className="px-3.5 py-3 text-neutral-300 print:text-black font-mono text-[11px]">
                            {c.contact_number || "—"}
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            {c.is_confirmed ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/50 border border-emerald-500/40 text-[10px] font-bold text-emerald-400 print:border-none print:text-black">
                                <Check className="w-3 h-3 text-emerald-400 print:text-black" />
                                <span>CONFIRMED</span>
                              </span>
                            ) : (
                              <span className="text-neutral-500">Unconfirmed</span>
                            )}
                          </td>
                          <td className="px-3.5 py-3 text-center">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase print:border-none print:text-black ${
                                  c.payment_status === "free"
                                    ? "bg-neutral-800 text-neutral-300"
                                    : c.payment_status === "completed"
                                    ? "bg-emerald-950 text-emerald-400"
                                    : "bg-amber-950 text-amber-400"
                                }`}
                              >
                                {c.payment_status}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDismissCompetitor(
                                    c.user_id,
                                    c.player_name || c.game_name || "Competitor"
                                  )
                                }
                                disabled={dismissingUserId === c.user_id}
                                className="print:hidden inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-950/80 hover:bg-red-800 text-red-300 hover:text-white border border-red-700/60 text-[10px] font-bold transition-all cursor-pointer shadow-sm hover:shadow-red-900/40 disabled:opacity-50"
                                title="Dismiss / Revoke competitor registration"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                                <span>{dismissingUserId === c.user_id ? "..." : "Dismiss"}</span>
                              </button>
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-right font-mono text-[11px] text-neutral-400 print:text-black">
                            {c.registration_date
                              ? new Date(c.registration_date).toLocaleDateString()
                              : "N/A"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 4. Official Administrative Stamp & Certification Seal */}
            <div className="pt-6 border-t border-[#22222d] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 print:border-neutral-300">
              <div className="space-y-1">
                <p className="text-xs font-bold text-white uppercase tracking-wider font-display print:text-black flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#ff5500] print:text-black" />
                  <span>Administrative Certification</span>
                </p>
                <p className="text-[11px] text-neutral-400 max-w-lg leading-relaxed print:text-neutral-600">
                  This document serves as the authentic, official record of tournament registrations
                  governed by Phoenix Legends Esports. All listed competitors have affirmed readiness
                  to compete on the scheduled match date.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-dashed border-[#ff5500]/40 bg-[#161620] text-center min-w-[200px] print:border-neutral-400 print:bg-neutral-50">
                <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 print:text-black">
                  FEDERATION OPERATIONS DESK
                </div>
                <div className="my-1 font-display font-black text-sm text-[#ff5500] print:text-black">
                  VERIFIED & SEALED
                </div>
                <div className="text-[9px] font-mono text-neutral-500 print:text-neutral-600">
                  HASH: {doc.document_id.slice(-8)}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RosterDocumentModal;
