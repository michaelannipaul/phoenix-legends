"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import LoginForm from "@/components/LoginForm";
import { ArrowLeft, Trophy } from "lucide-react";
import { motion } from "framer-motion";
import AnimatedArenaBg from "@/components/AnimatedArenaBg";

export default function LoginPage() {
  const router = useRouter();

  return (
    <AnimatedArenaBg className="min-h-[calc(100vh-5rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md relative z-10">
        {/* Navigation Breadcrumb */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-6 flex items-center justify-between"
        >
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Arena Home
          </Link>

          <div className="flex items-center gap-1.5 text-xs text-[#ff5500] font-display font-semibold">
            <Trophy className="w-3.5 h-3.5" />
            <span>EST. 2025</span>
          </div>
        </motion.div>

        {/* Card Container with Framer Motion Spring Transition */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
          className="rounded-2xl border border-[#23232c] bg-[#121216]/90 p-6 sm:p-8 backdrop-blur-xl shadow-[0_0_50px_rgba(0,0,0,0.8),0_0_20px_rgba(255,85,0,0.12)] relative"
        >
          {/* Top accent bar */}
          <div className="absolute top-0 left-8 right-8 h-1 bg-gradient-to-r from-transparent via-[#ff5500] to-transparent rounded-full" />

          <LoginForm
            onSuccess={() => {
              router.push("/dashboard");
            }}
            onSwitchToSignup={() => {
              router.push("/signup");
            }}
          />
        </motion.div>

        {/* Footer info */}
        <p className="text-center text-xs text-neutral-500 mt-6">
          By signing in, you agree to Phoenix Legends Competitive Tournament Rules and Code of Conduct.
        </p>
      </div>
    </AnimatedArenaBg>
  );
}
