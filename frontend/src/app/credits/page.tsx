import React from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles, Layers, Cpu, UserCheck, ExternalLink, Award } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Platform Credits | PHOENIX LEGENDS",
  description: "Acknowledgements, tech stack, AI engineering, leadership, and maintainer credits for Phoenix Legends.",
};

export default function CreditsPage() {
  return (
    <div className="min-h-screen px-4 py-16 sm:px-6 lg:px-8 max-w-5xl mx-auto">
      <div className="mb-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-400 hover:text-orange-500 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Arena
        </Link>
      </div>

      <div className="rounded-2xl border border-gray-800 bg-[#0c0c10]/90 p-8 sm:p-12 backdrop-blur-md">
        <div className="flex items-center gap-3 text-orange-500 mb-4">
          <Sparkles className="h-6 w-6" />
          <span className="text-xs font-bold uppercase tracking-widest font-display text-orange-500">
            Platform Acknowledgements
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black uppercase text-white font-display tracking-tight">
          Platform Credits
        </h1>
        <p className="mt-2 text-xs text-gray-400 uppercase font-mono">
          Architecture, Infrastructure &amp; Engineering Contributors
        </p>

        <div className="mt-10 space-y-10 font-body">
          {/* =========================================================================
              1. Tech Stack & Infrastructure
             ========================================================================= */}
          <section className="rounded-xl border border-gray-800 bg-[#0a0a0a]/50 p-6 sm:p-8 backdrop-blur-sm">
            <div className="flex items-center gap-2.5 text-orange-500 mb-3">
              <Layers className="h-5 w-5" />
              <h2 className="text-sm sm:text-base font-bold text-white font-display uppercase tracking-wider">
                Tech Stack &amp; Infrastructure
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-gray-400 leading-relaxed mb-6">
              Engineered for real-time esports match operations, tournament bracket distribution, and low-latency interaction:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-lg border border-gray-800 bg-[#0a0a0a]/50 p-5 transition-all duration-300 ease-out cursor-pointer hover:shadow-[0_0_25px_rgba(249,115,22,0.15)] hover:border-orange-500/50 hover:-translate-y-1">
                <div className="font-bold text-white font-display uppercase text-sm mb-2 tracking-wide">
                  React &amp; Next.js
                </div>
                <p className="text-gray-400 text-xs leading-relaxed">
                  Powers dynamic UI components, Framer Motion graphics, and server-side rendering across tournament routes.
                </p>
              </div>

              <div className="rounded-lg border border-gray-800 bg-[#0a0a0a]/50 p-5 transition-all duration-300 ease-out cursor-pointer hover:shadow-[0_0_25px_rgba(249,115,22,0.15)] hover:border-orange-500/50 hover:-translate-y-1">
                <div className="font-bold text-white font-display uppercase text-sm mb-2 tracking-wide">
                  Vercel
                </div>
                <p className="text-gray-400 text-xs leading-relaxed">
                  Provides high-availability edge network infrastructure, continuous automated deployment, and DNS routing.
                </p>
              </div>

              <div className="rounded-lg border border-gray-800 bg-[#0a0a0a]/50 p-5 transition-all duration-300 ease-out cursor-pointer hover:shadow-[0_0_25px_rgba(249,115,22,0.15)] hover:border-orange-500/50 hover:-translate-y-1">
                <div className="font-bold text-white font-display uppercase text-sm mb-2 tracking-wide">
                  Supabase
                </div>
                <p className="text-gray-400 text-xs leading-relaxed">
                  Delivers relational Postgres database management, real-time event subscriptions, and secure access policies.
                </p>
              </div>
            </div>
          </section>

          {/* =========================================================================
              2. AI & Engineering Section Refinement (3-Column Grid)
             ========================================================================= */}
          <section className="rounded-xl border border-gray-800 bg-[#0a0a0a]/50 p-6 sm:p-8 backdrop-blur-sm">
            <div className="flex items-center gap-2.5 text-cyan-400 mb-3">
              <Cpu className="h-5 w-5" />
              <h2 className="text-sm sm:text-base font-bold text-white font-display uppercase tracking-wider">
                AI &amp; Engineering
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-gray-400 leading-relaxed mb-6">
              Advanced agentic design, system architecture, and full-stack codebase acceleration powered by industry-leading AI tools:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Card 1: Antigravity IDE */}
              <div className="rounded-lg border border-gray-800 bg-[#0a0a0a]/50 p-5 transition-all duration-300 ease-out cursor-pointer hover:shadow-[0_0_25px_rgba(249,115,22,0.15)] hover:border-orange-500/50 hover:-translate-y-1">
                <div className="font-bold text-white font-display uppercase text-sm mb-2 tracking-wide">
                  Antigravity IDE
                </div>
                <p className="text-gray-400 text-xs leading-relaxed">
                  Next-generation agentic pair programming, tool orchestration, and full-stack codebase synthesis.
                </p>
              </div>

              {/* Card 2: Google Gemini */}
              <div className="rounded-lg border border-gray-800 bg-[#0a0a0a]/50 p-5 transition-all duration-300 ease-out cursor-pointer hover:shadow-[0_0_25px_rgba(249,115,22,0.15)] hover:border-orange-500/50 hover:-translate-y-1">
                <div className="font-bold text-white font-display uppercase text-sm mb-2 tracking-wide">
                  Google Gemini
                </div>
                <p className="text-gray-400 text-xs leading-relaxed">
                  Advanced multimodal reasoning, automated system testing, and responsive UI optimization.
                </p>
              </div>

              {/* Card 3: Google AI Studio */}
              <div className="rounded-lg border border-gray-800 bg-[#0a0a0a]/50 p-5 transition-all duration-300 ease-out cursor-pointer hover:shadow-[0_0_25px_rgba(249,115,22,0.15)] hover:border-orange-500/50 hover:-translate-y-1">
                <div className="font-bold text-white font-display uppercase text-sm mb-2 tracking-wide">
                  Google AI Studio
                </div>
                <p className="text-gray-400 text-xs leading-relaxed">
                  Foundational AI infrastructure, advanced prompt engineering, and multimodal model deployment.
                </p>
              </div>
            </div>
          </section>

          {/* =========================================================================
              3. Leadership & Operations
             ========================================================================= */}
          <section className="rounded-xl border border-gray-800 bg-[#0a0a0a]/50 p-6 sm:p-8 backdrop-blur-sm transition-all duration-300 ease-out cursor-pointer hover:shadow-[0_0_25px_rgba(249,115,22,0.15)] hover:border-orange-500/50 hover:-translate-y-1">
            <div className="flex items-center gap-2.5 text-orange-500 mb-4">
              <Award className="h-5 w-5" />
              <h2 className="text-sm sm:text-base font-bold text-white font-display uppercase tracking-wider">
                Leadership &amp; Operations
              </h2>
            </div>
            <div className="flex flex-col gap-4 text-sm sm:text-base text-gray-300 leading-relaxed">
              <div className="flex flex-col gap-1">
                <p>
                  Special Thanks to{" "}
                  <span className="text-orange-500 font-semibold tracking-wide">
                    SHILTON NASKAR
                  </span>
                  , Head Admin of Phoenix Legends.
                </p>
                <p className="text-sm text-gray-400">
                  For strategic governance, core platform concepts, and operational permissions.
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <p>
                  <span className="text-orange-500 font-semibold tracking-wide">
                    ABHRADEEP BERA
                  </span>{" "}
                  for Ideation and Support.
                </p>
                <p className="text-sm text-gray-400">
                  For innovative feature ideation and conceptualizing unique platform mechanics.
                </p>
              </div>
            </div>
          </section>

          {/* =========================================================================
              4. Project Maintainer
             ========================================================================= */}
          <section className="rounded-xl border border-gray-800 bg-[#0a0a0a]/50 p-6 sm:p-8 backdrop-blur-sm transition-all duration-300 ease-out cursor-pointer hover:shadow-[0_0_25px_rgba(249,115,22,0.15)] hover:border-orange-500/50 hover:-translate-y-1">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
              <div>
                <div className="flex items-center gap-2 text-orange-500 mb-2">
                  <UserCheck className="h-5 w-5" />
                  <span className="text-xs font-bold uppercase tracking-widest font-display">
                    Project Maintainer
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-white font-display tracking-wide uppercase">
                  Maintained by{" "}
                  <span className="text-orange-500 font-semibold tracking-wide">
                    Aniruddha Paul
                  </span>
                </h3>
                <p className="mt-1 text-xs sm:text-sm text-gray-400">
                  Lead Developer, Architecture &amp; Tournament Operations
                </p>
              </div>

              <a
                href="mailto:aniruddhap626@gmail.com"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-700 bg-gray-900/60 px-4 py-2 text-xs font-semibold text-gray-200 hover:text-white hover:border-orange-500 transition-colors uppercase tracking-wider font-display shrink-0"
              >
                <span>Contact Maintainer</span>
                <ExternalLink className="h-3.5 w-3.5 text-gray-400" />
              </a>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
