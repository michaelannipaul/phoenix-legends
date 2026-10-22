"use client";

import React, { useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { X, Flame } from "lucide-react";
import LoginForm from "./LoginForm";
import SignupForm from "./SignupForm";

import { motion } from "framer-motion";
import AnimatedArenaBg from "./AnimatedArenaBg";

export const AuthModal: React.FC = () => {
  const {
    isAuthModalOpen,
    authModalMode,
    closeAuthModal,
    setAuthModalMode,
  } = useAuth();

  const dialogRef = useRef<HTMLDialogElement>(null);

  // Sync open/close state with native <dialog> element
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isAuthModalOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [isAuthModalOpen]);

  // Handle native cancel/close events (e.g. pressing Escape key)
  const handleDialogClose = () => {
    if (isAuthModalOpen) {
      closeAuthModal();
    }
  };

  // Light dismiss on backdrop click
  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || e.target !== dialog) return;

    const rect = dialog.getBoundingClientRect();
    const isInsideContent =
      rect.top <= e.clientY &&
      e.clientY <= rect.top + rect.height &&
      rect.left <= e.clientX &&
      e.clientX <= rect.left + rect.width;

    if (!isInsideContent) {
      closeAuthModal();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="authModal"
      aria-labelledby="authModalTitle"
      onClose={handleDialogClose}
      onClick={handleBackdropClick}
      className="m-auto rounded-2xl border border-[#2a2a32] bg-[#0c0c11] p-0 text-white shadow-[0_0_60px_rgba(0,0,0,0.9),0_0_30px_rgba(255,85,0,0.2)] backdrop:bg-black/85 backdrop:backdrop-blur-md max-w-lg w-full overflow-hidden"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 280, damping: 24 }}
        className="relative p-6 sm:p-8 max-h-[90vh] overflow-y-auto"
      >
        {/* Stadium floodlights & blueprint accent in modal */}
        <div className="pointer-events-none absolute inset-0 z-0 opacity-40">
          <AnimatedArenaBg showOverlayPattern={true} className="h-full w-full" />
        </div>

        {/* Glow accents */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-48 w-48 rounded-full bg-[#ff5500]/25 blur-3xl z-0" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-[#9333ea]/20 blur-3xl z-0" />

        <div className="relative z-10">
          {/* Header & Close Button */}
          <div className="flex items-center justify-between pb-4">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#ff3300] to-[#ff7700] shadow-[0_0_15px_rgba(255,85,0,0.5)]">
                <Flame className="h-5 w-5 text-white" />
              </div>
              <span className="text-sm font-extrabold uppercase tracking-widest text-[#ff7722] font-display">
                PHOENIX LEGENDS
              </span>
            </div>

            <motion.button
              type="button"
              id="auth-modal-close-btn"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={closeAuthModal}
              className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </motion.button>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="mb-6 grid grid-cols-2 rounded-xl bg-[#0a0a0c]/90 p-1 border border-[#222228]">
            <motion.button
              type="button"
              id="auth-tab-login"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setAuthModalMode("login")}
              className={`rounded-lg py-2 text-xs font-bold font-display uppercase tracking-wider transition-all cursor-pointer ${
                authModalMode === "login"
                  ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.4)]"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Sign In
            </motion.button>
            <motion.button
              type="button"
              id="auth-tab-signup"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setAuthModalMode("signup")}
              className={`rounded-lg py-2 text-xs font-bold font-display uppercase tracking-wider transition-all cursor-pointer ${
                authModalMode === "signup"
                  ? "bg-gradient-to-r from-[#ff5500] to-[#ff2200] text-white shadow-[0_0_15px_rgba(255,85,0,0.4)]"
                  : "text-neutral-400 hover:text-white"
              }`}
            >
              Register
            </motion.button>
          </div>

          {/* Modal Form Content */}
          {authModalMode === "login" ? (
            <LoginForm
              onSuccess={closeAuthModal}
              onSwitchToSignup={() => setAuthModalMode("signup")}
            />
          ) : (
            <SignupForm
              onSuccess={closeAuthModal}
              onSwitchToLogin={() => setAuthModalMode("login")}
            />
          )}
        </div>
      </motion.div>
    </dialog>
  );
};

export default AuthModal;

