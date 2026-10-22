import React from "react";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Competition | PHOENIX LEGENDS",
  description: "Terms and conditions for competing in Phoenix Legends tournaments.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen px-4 py-16 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      <div className="mb-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-400 hover:text-[#ff5500] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Arena
        </Link>
      </div>

      <div className="rounded-2xl border border-[#23232a] bg-[#121215]/80 p-8 sm:p-12 backdrop-blur-md">
        <div className="flex items-center gap-3 text-[#ff5500] mb-4">
          <FileText className="h-8 w-8" />
          <span className="text-xs font-bold uppercase tracking-widest font-display">
            Official Guidelines
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black uppercase text-white font-display tracking-tight">
          Terms of Competition
        </h1>
        <p className="mt-2 text-xs text-neutral-500 uppercase font-mono">
          Effective Date: October 2026
        </p>

        <div className="mt-8 space-y-6 text-sm text-neutral-300 leading-relaxed font-body">
          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              1. Eligibility & Registration
            </h2>
            <p>
              All players registering for Phoenix Legends tournaments must provide valid gamer tags
              and verified contact information. Players must be compliant with EA Sports and Konami
              esports community guidelines.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              2. Tournament Brackets & Schedule
            </h2>
            <p>
              Match schedules are strictly observed. Players failing to report to the tournament
              lobby within 15 minutes of the designated match time may face administrative forfeit.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              3. Prize Pool Distribution
            </h2>
            <p>
              Cash prize pools are distributed following completion of the tournament finals and match
              log verification. Prize claims are processed directly to validated recipient accounts
              within 48 to 72 hours.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              4. Dispute Resolution
            </h2>
            <p>
              In the event of network disconnection or match score disputes, screenshots or video
              evidence must be submitted immediately to tournament administrators via our{" "}
              <a
                href="https://chat.whatsapp.com/DQgzvc9mQXCF1j6bhAUOAw?s=qt&p=a&mlu=4&ilr=4"
                target="_blank"
                rel="noopener noreferrer"
                className="text-orange-500 hover:underline"
              >
                WhatsApp community
              </a>
              . All administrator decisions are final.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
