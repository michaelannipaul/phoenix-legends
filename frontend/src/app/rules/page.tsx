import React from "react";
import Link from "next/link";
import { ArrowLeft, Scale } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Fair Play Rules | PHOENIX LEGENDS",
  description: "Fair play, sportsmanship, and anti-cheat policies for Phoenix Legends.",
};

export default function RulesPage() {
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
          <Scale className="h-8 w-8" />
          <span className="text-xs font-bold uppercase tracking-widest font-display">
            Esports Integrity
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black uppercase text-white font-display tracking-tight">
          Fair Play & Integrity Rules
        </h1>
        <p className="mt-2 text-xs text-neutral-500 uppercase font-mono">
          Phoenix Legends Competitive Code of Conduct
        </p>

        <div className="mt-8 space-y-6 text-sm text-neutral-300 leading-relaxed font-body">
          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              1. Zero Tolerance for Cheating & Exploits
            </h2>
            <p>
              The use of third-party modification software, macro scripts, or intentional network
              manipulation (lag switching) is strictly prohibited and results in an immediate permanent
              ban across all current and future Phoenix Legends seasons.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              2. Match Verification & Score Reporting
            </h2>
            <p>
              Both match participants are required to capture an end-of-match screenshot displaying
              the final score, gamer tags, and match statistics. In case of contested results, these
              records serve as primary evidence for match rulings.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              3. Sportsmanship & Conduct
            </h2>
            <p>
              Competitors must maintain respect toward opponents, tournament referees, and community
              members. Toxic behavior, harassment, or defamatory remarks in public arena chats or
              match channels will result in penalty points or disqualification.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              4. Reporting Infractions
            </h2>
            <p>
              To report suspicious activity or misconduct during a tournament match, email our fair play
              compliance desk at{" "}
              <a
                href="mailto:aniruddhap626@gmail.com"
                className="text-[#ff5500] hover:underline font-semibold"
              >
                aniruddhap626@gmail.com
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
