"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Mail,
  MapPin,
  Clock,
  Send,
  CheckCircle2,
  AlertCircle,
  Building2,
  ShieldCheck,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { supportApi, formatErrorMessage } from "@/lib/apiClient";

const SUPPORT_EMAIL = "aniruddhap626@gmail.com";
const WHATSAPP_URL =
  "https://chat.whatsapp.com/DQgzvc9mQXCF1j6bhAUOAw?s=qt&p=a&mlu=4&ilr=4";

export default function ContactPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    message: "",
  });
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.message.trim()) {
      setStatus("error");
      setErrorMessage("Please complete all required fields before submitting.");
      return;
    }

    setStatus("submitting");
    setErrorMessage("");

    try {
      const response = await supportApi.submitInquiry({
        name: formData.name.trim(),
        email: formData.email.trim(),
        message: formData.message.trim(),
      });

      setStatus("success");
      setSuccessMessage(
        response.message || "Inquiry sent successfully! We will respond within 24 hours."
      );
      setFormData({
        name: "",
        email: "",
        message: "",
      });
    } catch (err: unknown) {
      setStatus("error");
      setErrorMessage(
        formatErrorMessage(
          err,
          "Unable to submit message. Please try sending directly to " + SUPPORT_EMAIL
        )
      );
    }
  };

  return (
    <div className="min-h-screen px-4 py-16 sm:px-6 lg:px-8 max-w-4xl mx-auto">
      {/* Back to Home Link */}
      <div className="mb-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-400 hover:text-[#ff5500] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Arena
        </Link>
      </div>

      <div className="rounded-2xl border border-[#23232a] bg-[#121215]/85 p-8 sm:p-12 backdrop-blur-md shadow-2xl">
        {/* Header Badge */}
        <div className="flex items-center gap-3 text-[#ff5500] mb-4">
          <Building2 className="h-8 w-8" />
          <span className="text-xs font-bold uppercase tracking-widest font-display">
            Official Headquarters &amp; Support Desk
          </span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black uppercase text-white font-display tracking-tight">
          Contact Us
        </h1>
        <p className="mt-2 text-xs text-neutral-400 uppercase font-mono">
          Phoenix Legends Esports Operations • Merchant &amp; Competitor Desk
        </p>

        {/* Operational Information Cards (Payment Gateway Compliance) */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Location */}
          <div className="p-5 rounded-xl border border-neutral-800 bg-neutral-900/60 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#ff5500] font-bold text-sm mb-2">
                <MapPin className="h-4 w-4 shrink-0" />
                <span>Operational Location</span>
              </div>
              <p className="text-white font-semibold text-sm">
                Kolkata, West Bengal
              </p>
              <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                India (Pin Code 700001)
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-neutral-800/80 text-[11px] text-neutral-500">
              Official Tournament Operations
            </div>
          </div>

          {/* Direct Support Email */}
          <div className="p-5 rounded-xl border border-neutral-800 bg-neutral-900/60 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#ff5500] font-bold text-sm mb-2">
                <Mail className="h-4 w-4 shrink-0" />
                <span>Support Email</span>
              </div>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="text-white font-semibold text-sm hover:text-[#ff5500] transition-colors break-all"
              >
                {SUPPORT_EMAIL}
              </a>
              <p className="text-xs text-neutral-400 mt-1">
                24/7 Monitored Administrative Inbox
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-neutral-800/80 text-[11px] text-neutral-500">
              Response within 12–24 hours
            </div>
          </div>

          {/* Operational Hours & WhatsApp Desk */}
          <div className="p-5 rounded-xl border border-neutral-800 bg-neutral-900/60 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#25D366] font-bold text-sm mb-2">
                <Clock className="h-4 w-4 shrink-0" />
                <span>Support Hours</span>
              </div>
              <p className="text-white font-semibold text-sm">
                10:00 AM – 10:00 PM IST
              </p>
              <p className="text-xs text-neutral-400 mt-1">
                Monday through Sunday
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-neutral-800/80 text-[11px] text-neutral-500">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#62e08e] hover:underline inline-flex items-center gap-1 font-semibold"
              >
                <span>Live WhatsApp Group</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>

        {/* Regulatory & Merchant Compliance Note */}
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-950/15 p-4 text-xs text-neutral-300">
          <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-white">Merchant &amp; IT Rules (2023) Compliance:</span>{" "}
            Phoenix Legends operates competitive esports leagues from Kolkata, West Bengal, adhering to
            transparent consumer grievance protocols, digital payment processing guidelines, and fair-play tournament standards.
          </div>
        </div>

        {/* Functional Contact Form */}
        <div className="mt-10 pt-8 border-t border-[#23232a]">
          <h2 className="text-xl font-bold uppercase text-white font-display tracking-tight">
            Send an Administrative Query
          </h2>
          <p className="mt-1 text-xs text-neutral-400">
            Have questions about tournament brackets, sponsorship, or payment verification? Submit your details below.
          </p>

          {status === "success" && (
            <div className="mt-6 flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-4 text-emerald-300 text-sm animate-in fade-in">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <p className="font-bold text-white">Inquiry Sent Successfully!</p>
                <p className="text-xs text-emerald-300/90 mt-0.5">
                  {successMessage || "Inquiry sent successfully! We will respond within 24 hours."}
                </p>
              </div>
            </div>
          )}

          {status === "error" && (
            <div className="mt-6 flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-red-300 text-sm animate-in fade-in">
              <AlertCircle className="h-5 w-5 shrink-0 text-red-400" />
              <p>{errorMessage}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Name */}
              <div>
                <label
                  htmlFor="name"
                  className="block text-xs font-bold uppercase tracking-wider text-neutral-300 mb-2"
                >
                  Your Name <span className="text-[#ff5500]">*</span>
                </label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  required
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g. John Doe / Player Tag"
                  className="w-full rounded-lg border border-[#2e2e38] bg-[#181820] px-4 py-3 text-sm text-white placeholder-neutral-500 focus:border-[#ff5500] focus:outline-none focus:ring-1 focus:ring-[#ff5500] transition-colors"
                />
              </div>

              {/* Email */}
              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-bold uppercase tracking-wider text-neutral-300 mb-2"
                >
                  Email Address <span className="text-[#ff5500]">*</span>
                </label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="player@example.com"
                  className="w-full rounded-lg border border-[#2e2e38] bg-[#181820] px-4 py-3 text-sm text-white placeholder-neutral-500 focus:border-[#ff5500] focus:outline-none focus:ring-1 focus:ring-[#ff5500] transition-colors"
                />
              </div>
            </div>

            {/* Message */}
            <div>
              <label
                htmlFor="message"
                className="block text-xs font-bold uppercase tracking-wider text-neutral-300 mb-2"
              >
                Message <span className="text-[#ff5500]">*</span>
              </label>
              <textarea
                id="message"
                name="message"
                rows={5}
                required
                value={formData.message}
                onChange={handleChange}
                placeholder="Describe your inquiry, tournament query, or payment confirmation details..."
                className="w-full rounded-lg border border-[#2e2e38] bg-[#181820] px-4 py-3 text-sm text-white placeholder-neutral-500 focus:border-[#ff5500] focus:outline-none focus:ring-1 focus:ring-[#ff5500] transition-colors resize-y"
              />
            </div>

            {/* Submit Button */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              <button
                type="submit"
                disabled={status === "submitting"}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#ff3300] to-[#ff6600] px-7 py-3 text-sm font-bold uppercase tracking-wider text-white shadow-[0_4px_20px_rgba(255,85,0,0.35)] transition-all hover:from-[#ff4411] hover:to-[#ff7711] hover:shadow-[0_4px_25px_rgba(255,85,0,0.5)] active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                {status === "submitting" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{status === "submitting" ? "Submitting Inquiry..." : "Submit Inquiry"}</span>
              </button>

              <p className="text-[11px] text-neutral-500 text-center sm:text-right">
                Prefer email? Message us directly at{" "}
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="text-neutral-400 hover:text-[#ff5500] underline"
                >
                  {SUPPORT_EMAIL}
                </a>
              </p>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

