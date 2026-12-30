import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  RefreshCw,
  Clock,
  Ban,
  ShieldCheck,
  Mail,
  Receipt,
  CreditCard,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy | PHOENIX LEGENDS",
  description:
    "Official Refund and Cancellation Policy for Phoenix Legends competitive esports tournaments and platform fees.",
};

const SUPPORT_EMAIL = "aniruddhap626@gmail.com";
const WHATSAPP_URL =
  "https://chat.whatsapp.com/DQgzvc9mQXCF1j6bhAUOAw?s=qt&p=a&mlu=4&ilr=4";

export default function RefundPolicyPage() {
  return (
    <div className="min-h-screen px-4 py-16 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      {/* Back to Arena Link */}
      <div className="mb-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-400 hover:text-[#ff5500] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Arena
        </Link>
      </div>

      <div className="rounded-2xl border border-[#23232a] bg-[#121215]/80 p-8 sm:p-12 backdrop-blur-md shadow-2xl">
        {/* Header Badge */}
        <div className="flex items-center gap-3 text-[#ff5500] mb-4">
          <RefreshCw className="h-8 w-8" />
          <span className="text-xs font-bold uppercase tracking-widest font-display">
            Official Platform Guidelines
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black uppercase text-white font-display tracking-tight">
          Refund &amp; Cancellation Policy
        </h1>
        <p className="mt-2 text-xs text-neutral-500 uppercase font-mono">
          Last Updated: November 2026 • Platform: Phoenix Legends Esports Community
        </p>

        {/* Core Rules Quick Summary Cards */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: 50% Refund Before 24h Mark */}
          <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-950/20 text-neutral-300">
            <div className="flex items-center gap-2 text-amber-400 font-bold text-sm mb-1">
              <Clock className="h-4 w-4 shrink-0" />
              <span>&gt; 24h Pre-Kickoff</span>
            </div>
            <p className="text-2xl font-black text-amber-400 font-display mt-2">
              50% Refund
            </p>
            <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
              If a player informs organizers at least 24 hours prior to scheduled kick-off.
            </p>
          </div>

          {/* Card 2: Late Cancellation (< 24h) */}
          <div className="p-4 rounded-xl border border-red-500/30 bg-red-950/20 text-neutral-300">
            <div className="flex items-center gap-2 text-red-400 font-bold text-sm mb-1">
              <Ban className="h-4 w-4 shrink-0" />
              <span>&lt; 24h Cancellation</span>
            </div>
            <p className="text-2xl font-black text-red-500 font-display mt-2">
              No Refund (0%)
            </p>
            <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
              Informing less than 24 hours before kick-off forfeits the registration fee.
            </p>
          </div>

          {/* Card 3: Ban & Toxicity Penalty */}
          <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-950/20 text-neutral-300">
            <div className="flex items-center gap-2 text-rose-400 font-bold text-sm mb-1">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Ban Penalty</span>
            </div>
            <p className="text-2xl font-black text-rose-500 font-display mt-2">
              No Refund (0%)
            </p>
            <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
              Banned for threats, rule breaches, hacking, or toxicity forfeit all refund eligibility.
            </p>
          </div>

          {/* Card 4: 100% Full Refund if Community Fails */}
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-950/20 text-neutral-300">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm mb-1">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Organizer Cancel</span>
            </div>
            <p className="text-2xl font-black text-emerald-400 font-display mt-2">
              100% Refund
            </p>
            <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
              If Phoenix Legends fails or is unable to conduct the scheduled tournament.
            </p>
          </div>
        </div>

        {/* Complete Policy Statement & Numbered Rules */}
        <div className="mt-10 space-y-8 text-sm text-neutral-300 leading-relaxed font-body">
          <section className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-6">
            <h2 className="text-base font-bold uppercase tracking-wider text-white font-display mb-4">
              Complete Cancellation &amp; Refund Rules
            </h2>
            <ol className="space-y-4 list-decimal list-inside text-neutral-300">
              <li className="pl-1">
                <strong className="text-white">Pre-Tournament Cancellation:</strong> If a player wishes to withdraw before the tournament starts, they must inform the organizers at least 24 hours prior to the scheduled kick-off.
              </li>
              <li className="pl-1">
                <strong className="text-white">50% Refund Eligibility:</strong> Players who notify us before the 24-hour mark will receive a <span className="text-amber-400 font-semibold">50% refund</span> of their tournament entry fee.
              </li>
              <li className="pl-1">
                <strong className="text-white">Late Cancellation Penalty:</strong> If a player informs us less than 24 hours before kick-off, <span className="text-red-400 font-semibold">no refund will be given</span>.
              </li>
              <li className="pl-1">
                <strong className="text-white">Ban Penalty:</strong> If a player is banned from the tournament for any reason (including threatening behavior, rule breaches, hacking, or toxicity), <span className="text-red-400 font-semibold">they are not eligible for any refund</span>.
              </li>
              <li className="pl-1">
                <strong className="text-white">Community Failure to Conduct:</strong> If the Phoenix Legends community or administrative staff fails to conduct or cancels an event entirely, an automatic <span className="text-emerald-400 font-semibold">100% full refund</span> will be provided to all registered participants.
              </li>
              <li className="pl-1">
                <strong className="text-white">Submission of Cancellation Requests:</strong> To request an eligible cancellation, players must contact our support desk via email at{" "}
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="text-[#ff5500] hover:underline font-medium"
                >
                  {SUPPORT_EMAIL}
                </a>{" "}
                and attach their valid <strong>payment screenshot / UTR Transaction Reference</strong> along with their registered gaming credentials.
              </li>
              <li className="pl-1">
                <strong className="text-white">Settlement Timeline:</strong> All approved refunds will be credited back to the original method of payment (UPI, Net Banking, Credit/Debit Card) within <span className="text-white font-semibold">5 to 7 business days</span> from the date of approval.
              </li>
            </ol>
          </section>

          {/* Cancellation Submission Guide */}
          <section className="space-y-3">
            <h3 className="text-lg font-bold text-white font-display flex items-center gap-2">
              <Receipt className="h-5 w-5 text-[#ff5500]" />
              How to Request a Cancellation
            </h3>
            <p className="text-neutral-400">
              To expedite your request prior to the 24-hour pre-kickoff deadline, draft an email to our support desk with the following details:
            </p>
            <div className="rounded-lg border border-[#2a2a32] bg-[#16161c] p-4 text-xs font-mono space-y-1 text-neutral-300">
              <p><span className="text-neutral-500">To:</span> {SUPPORT_EMAIL}</p>
              <p><span className="text-neutral-500">Subject:</span> Tournament Cancellation Request - [Your Player Name]</p>
              <p><span className="text-neutral-500">Body details required:</span></p>
              <ul className="list-disc list-inside pl-4 text-neutral-400 space-y-0.5">
                <li>Registered Name &amp; Contact Number / WhatsApp</li>
                <li>Tournament Name &amp; Game Title (EA FC / eFootball)</li>
                <li>UPI Transaction / UTR Reference ID</li>
                <li>Attachment: Screenshot or PDF of the Payment Receipt</li>
              </ul>
            </div>
          </section>

          {/* Processing and Crediting Timeline */}
          <section className="space-y-3">
            <h3 className="text-lg font-bold text-white font-display flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-[#ff5500]" />
              Refund Processing Timeline (5 to 7 Business Days)
            </h3>
            <p className="text-neutral-400">
              Once verified and initiated by the Phoenix Legends billing team, funds are processed directly via Razorpay and your banking gateway. Please allow 5 to 7 business days for the funds to reflect on your bank statement. Saturdays, Sundays, and national holidays are excluded from banking business day calculations.
            </p>
          </section>

          {/* Supportive Contacts */}
          <section className="border-t border-[#23232a] pt-6">
            <h3 className="text-sm font-bold text-white font-display uppercase tracking-wider mb-3">
              Official Support Desk
            </h3>
            <div className="flex flex-col sm:flex-row gap-3">
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="inline-flex items-center gap-2 rounded-lg border border-[#ff5500]/40 bg-[#ff5500]/10 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#ff5500]/20"
              >
                <Mail className="h-4 w-4 text-[#ff5500]" />
                <span>{SUPPORT_EMAIL}</span>
              </a>

              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-[#25D366]/40 bg-[#25D366]/10 px-4 py-2.5 text-xs font-bold text-[#62e08e] transition-colors hover:bg-[#25D366]/20"
              >
                <span>Live WhatsApp Support</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-70" />
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
