import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy | PHOENIX LEGENDS",
  description: "Privacy Policy and data protection terms for Phoenix Legends Esports Portal.",
};

export default function PrivacyPage() {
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
          <ShieldCheck className="h-8 w-8" />
          <span className="text-xs font-bold uppercase tracking-widest font-display">
            Legal & Compliance
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black uppercase text-white font-display tracking-tight">
          Privacy Policy
        </h1>
        <p className="mt-2 text-xs text-neutral-500 uppercase font-mono">
          Last Updated: October 2026
        </p>

        <div className="mt-8 space-y-6 text-sm text-neutral-300 leading-relaxed font-body">
          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              1. Information We Collect
            </h2>
            <p>
              Phoenix Legends Esports Portal collects player gamertags (PSN ID, EA ID, Konami ID),
              email addresses, and tournament performance data exclusively to administer competitive
              brackets, match validations, and prize distribution.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              2. Data Protection & Security
            </h2>
            <p>
              Your personal data and tournament submissions are safeguarded using enterprise-grade
              encryption. We do not sell, rent, or trade competitor data to third parties.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              3. Communication & Community
            </h2>
            <p>
              Communication regarding tournament updates, match alerts, and bracket schedules may be
              dispatched through verified email notifications and official community channels.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-bold text-white font-display mb-2">
              4. Contact & Inquiries
            </h2>
            <p>
              For any privacy-related requests or data deletion queries, please contact our
              administrator at{" "}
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
