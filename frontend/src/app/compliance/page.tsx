import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, CheckCircle2, Mail, ExternalLink } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Government IT Rules (2023) Compliance | PHOENIX LEGENDS",
  description: "Official compliance statement under the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Amendment Rules, 2023.",
};

export default function CompliancePage() {
  return (
    <div className="min-h-screen px-4 py-16 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      <div className="mb-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-400 hover:text-orange-500 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Arena
        </Link>
      </div>

      <div className="rounded-2xl border border-[#23232a] bg-[#121215]/80 p-8 sm:p-12 backdrop-blur-md">
        <div className="flex items-center gap-3 text-emerald-400 mb-4">
          <ShieldCheck className="h-8 w-8" />
          <span className="text-xs font-bold uppercase tracking-widest font-display text-emerald-400">
            Regulatory &amp; Compliance Statement
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black uppercase text-white font-display tracking-tight">
          Govt. IT Rules (2023) Compliance
        </h1>
        <p className="mt-2 text-xs text-neutral-500 uppercase font-mono">
          Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Amendment Rules, 2023
        </p>

        <div className="mt-8 space-y-6 text-sm text-neutral-300 leading-relaxed font-body">
          {/* Statutory Overview */}
          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              1. Platform Commitment &amp; Legal Framework
            </h2>
            <p>
              Phoenix Legends operates strictly as a skill-based esports tournament platform dedicated to
              competitive electronic sports (EA Sports FC and eFootball PES). We maintain full compliance
              with the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Amendment
              Rules, 2023 issued by the Ministry of Electronics and Information Technology (MeitY), Government of India.
            </p>
          </section>

          {/* Pure Skill-Based Esports Verification */}
          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              2. Skill-Based Competitions (No Wagering / Gambling)
            </h2>
            <p>
              In accordance with statutory mandates:
            </p>
            <ul className="mt-3 space-y-2 list-none">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Strictly Skill-Based:</strong> All tournament outcomes depend entirely on the digital dexterity, tactical sports strategy, and technical mastery of human participants.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Zero Betting or Wagering:</strong> The platform does not host, facilitate, or promote betting, wagering, or gambling games of chance.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Transparent Prize Pools:</strong> Prize allocations and qualification rules are predetermined and transparently published prior to tournament commencement.
                </span>
              </li>
            </ul>
          </section>

          {/* Grievance Redressal Mechanism */}
          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              3. Grievance Redressal Officer
            </h2>
            <p>
              In compliance with Rule 3(2) of the Intermediary Guidelines, competitors may submit grievances,
              dispute inquiries, or compliance questions to our dedicated Grievance Officer:
            </p>
            <div className="mt-3 rounded-lg border border-gray-800 bg-[#0a0a0a]/60 p-4 text-xs space-y-1.5">
              <div><strong>Designation:</strong> Grievance &amp; Compliance Desk</div>
              <div>
                <strong>Email:</strong>{" "}
                <a
                  href="mailto:aniruddhap626@gmail.com"
                  className="text-orange-500 hover:underline font-semibold"
                >
                  aniruddhap626@gmail.com
                </a>
              </div>
              <div><strong>Response Timeline:</strong> Acknowledgement within 24 hours, resolution within 15 days.</div>
            </div>
          </section>

          {/* Community Standards */}
          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              4. Digital Ethics &amp; Fair Play
            </h2>
            <p>
              Phoenix Legends enforces a strict anti-cheat policy, anti-harassment digital media ethics, and user data privacy standards. For additional details regarding our platform conduct, consult our{" "}
              <Link href="/terms" className="text-orange-500 hover:underline">
                Terms of Competition
              </Link>{" "}
              and{" "}
              <Link href="/rules" className="text-orange-500 hover:underline">
                Fair Play Rules
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
