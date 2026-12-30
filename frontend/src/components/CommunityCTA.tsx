"use client";

import React, { useState } from "react";
import { Users, ShieldCheck, Zap, ExternalLink, Flame, QrCode, Sparkles, Check } from "lucide-react";

const WHATSAPP_URL = "https://chat.whatsapp.com/DQgzvc9mQXCF1j6bhAUOAw?s=qt&p=a&mlu=4&ilr=4";
const INSTAGRAM_URL = "https://www.instagram.com/phoenixlegends_fc?rpxt=anJqeXgwa3E1Nmhk";

// Official Instagram Vector Icon
const InstagramIcon: React.FC<{ className?: string }> = ({ className = "h-5 w-5" }) => (
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

// Official WhatsApp Vector Icon
const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = "h-5 w-5" }) => (
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="currentColor"
    className={className}
  >
    <path d="M17.472 14.382c-.301-.15-1.78-.879-2.056-.98-.276-.1-.477-.15-.678.15-.2.301-.777.98-.953 1.18-.176.201-.351.226-.652.076-.301-.15-1.27-.468-2.42-1.493-.895-.798-1.5-1.784-1.676-2.085-.176-.301-.019-.464.132-.614.136-.135.301-.351.452-.527.15-.176.201-.301.301-.502.101-.201.05-.376-.025-.526-.075-.15-.678-1.634-.929-2.238-.244-.588-.493-.509-.678-.518-.176-.009-.376-.009-.577-.009-.201 0-.527.075-.803.376s-1.054 1.03-1.054 2.511 1.079 2.912 1.23 3.113c.15.201 2.123 3.242 5.143 4.547.718.31 1.279.496 1.716.635.722.23 1.38.197 1.9.12.58-.087 1.78-.727 2.03-1.43.25-.704.25-1.306.175-1.43-.075-.126-.276-.201-.577-.351z" />
    <path d="M12.004 2C6.48 2 2 6.48 2 12c0 1.82.49 3.525 1.344 5.006L2 22l5.123-1.319A9.957 9.957 0 0 0 12.004 22C17.524 22 22 17.52 22 12s-4.476-10-9.996-10zm0 18.002a8.006 8.006 0 0 1-4.084-1.115l-.293-.174-3.037.781.81-2.95-.191-.305A7.994 7.994 0 0 1 4 12c0-4.414 3.586-8 8.004-8 4.418 0 8.004 3.586 8.004 8 0 4.414-3.586 8.002-8.004 8.002z" />
  </svg>
);

export const CommunityCTA: React.FC = () => {
  const [showWhatsappQr, setShowWhatsappQr] = useState(false);
  const [showInstaQr, setShowInstaQr] = useState(false);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  const handleCopy = (url: string, key: string) => {
    navigator.clipboard.writeText(url);
    setCopiedLink(key);
    setTimeout(() => setCopiedLink(null), 2500);
  };

  const whatsappQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(
    WHATSAPP_URL
  )}`;
  const instaQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(
    INSTAGRAM_URL
  )}`;

  return (
    <section id="community" className="relative overflow-hidden py-16 sm:py-20">
      {/* Background radial glow */}
      <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-96 w-[850px] rounded-full bg-[#ff5500]/10 blur-[130px]" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#ff5500]/30 bg-[#ff5500]/10 px-3.5 py-1 text-xs font-bold text-[#ff7722] font-display uppercase tracking-widest">
            <Flame className="h-3.5 w-3.5" />
            Official Community Hub
          </div>
          <h2 className="mt-3 text-3xl font-black text-white sm:text-4xl font-display">
            JOIN THE PHOENIX LEGENDS FAMILY
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-neutral-400">
            Connect directly with competitors, receive real-time bracket kick-off alerts,
            and follow exclusive esports reels and match highlights across our official platforms.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-8 md:grid-cols-2">
          {/* Card 1: WhatsApp - Phoenix Legends Family (FC + eFootball) */}
          <div className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#1e3428] bg-gradient-to-b from-[#0e1c15] to-[#0a140f] p-7 transition-all duration-300 hover:border-[#25D366] hover:shadow-[0_0_40px_rgba(37,211,102,0.25)]">
            <div className="pointer-events-none absolute -top-24 -right-24 h-48 w-48 rounded-full bg-[#25D366]/15 blur-3xl" />

            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#25D366] text-black shadow-[0_0_20px_rgba(37,211,102,0.45)]">
                  <WhatsAppIcon className="h-7 w-7" />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowWhatsappQr((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#25D366]/30 bg-[#25D366]/10 px-3 py-1 text-xs font-bold text-[#62e08e] hover:bg-[#25D366]/20 transition-all font-display"
                    title="Toggle QR Code for Mobile Scanning"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>{showWhatsappQr ? "Hide QR" : "Scan QR"}</span>
                  </button>
                  <span className="rounded-full bg-[#25D366]/20 px-3 py-1 text-xs font-bold text-[#62e08e] border border-[#25D366]/40 font-display">
                    COMMUNITY CHAT
                  </span>
                </div>
              </div>

              <div className="mt-5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#25D366] font-display">
                  Official WhatsApp Group
                </span>
                <h3 className="text-2xl font-black text-white font-display mt-0.5">
                  Phoenix Legends Family
                </h3>
              </div>

              <p className="mt-2 text-sm text-neutral-300 leading-relaxed">
                The primary communication lifeline for tournament players. Coordinate fixture times,
                receive kick-off reminders 15 minutes before your match, and access direct admin assistance.
              </p>

              {/* Collapsible QR Code view for desktop scanning */}
              {showWhatsappQr && (
                <div className="my-5 flex flex-col items-center justify-center rounded-xl border border-[#25D366]/30 bg-[#08120c] p-4 text-center animate-fade-in">
                  <div className="rounded-lg bg-white p-2 shadow-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={whatsappQrUrl}
                      alt="Phoenix Legends Family WhatsApp QR Code"
                      width={160}
                      height={160}
                      className="h-40 w-40 object-contain"
                    />
                  </div>
                  <span className="mt-2.5 text-xs font-medium text-neutral-300">
                    Scan with your phone camera or WhatsApp to join directly
                  </span>
                </div>
              )}

              <ul className="mt-6 space-y-2.5 text-xs text-neutral-300">
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#25D366] shrink-0" />
                  <span>Real-time match kickoff announcements & schedules</span>
                </li>
                <li className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-[#25D366] shrink-0" />
                  <span>Immediate referee & tournament organizer rulings</span>
                </li>
                <li className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#25D366] shrink-0" />
                  <span>Daily EA Sports FC &amp; Konami eFootball scrims &amp; clan battles</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 pt-6 border-t border-[#192b21] flex flex-col sm:flex-row items-center gap-3">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full sm:flex-1 items-center justify-center gap-2 rounded-xl bg-[#25D366] py-3 text-sm font-bold text-black shadow-[0_0_20px_rgba(37,211,102,0.4)] transition-all hover:bg-[#20ba59] hover:shadow-[0_0_30px_rgba(37,211,102,0.6)]"
              >
                <WhatsAppIcon className="h-4 w-4" />
                <span>Join Our Community</span>
                <ExternalLink className="h-4 w-4 ml-0.5" />
              </a>

              <button
                type="button"
                onClick={() => handleCopy(WHATSAPP_URL, "whatsapp")}
                className="w-full sm:w-auto px-4 py-3 rounded-xl border border-[#25D366]/40 bg-[#25D366]/10 text-xs font-bold text-[#62e08e] hover:bg-[#25D366]/20 transition-all font-display whitespace-nowrap"
              >
                {copiedLink === "whatsapp" ? (
                  <span className="inline-flex items-center gap-1.5 text-white">
                    <Check className="h-3.5 w-3.5 text-[#25D366]" /> Copied Link
                  </span>
                ) : (
                  "Copy Invite"
                )}
              </button>
            </div>
          </div>

          {/* Card 2: Instagram - @PHOENIXLEGENDS_FC */}
          <div className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#3e1a2d] bg-gradient-to-b from-[#1c0d18] to-[#120810] p-7 transition-all duration-300 hover:border-[#E1306C] hover:shadow-[0_0_40px_rgba(225,48,108,0.25)]">
            <div className="pointer-events-none absolute -top-24 -right-24 h-48 w-48 rounded-full bg-gradient-to-br from-[#833AB4]/20 via-[#FD1D1D]/20 to-[#F77737]/20 blur-3xl" />

            <div>
              <div className="flex items-center justify-between">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] text-white shadow-[0_0_20px_rgba(220,39,67,0.45)]">
                  <InstagramIcon className="h-6 w-6" />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInstaQr((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E1306C]/30 bg-[#E1306C]/10 px-3 py-1 text-xs font-bold text-[#ff80ab] hover:bg-[#E1306C]/20 transition-all font-display"
                    title="Toggle QR Code for Mobile Scanning"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>{showInstaQr ? "Hide QR" : "Scan QR"}</span>
                  </button>
                  <span className="rounded-full bg-gradient-to-r from-[#833AB4]/30 to-[#E1306C]/30 px-3 py-1 text-xs font-bold text-[#ff99bb] border border-[#E1306C]/40 font-display">
                    OFFICIAL IG
                  </span>
                </div>
              </div>

              <div className="mt-5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#ff6699] font-display">
                  Official Instagram Channel
                </span>
                <h3 className="text-2xl font-black text-white font-display mt-0.5">
                  @PHOENIXLEGENDS_FC
                </h3>
              </div>

              <p className="mt-2 text-sm text-neutral-300 leading-relaxed">
                The visual showcase of Phoenix Legends esports. Catch clutch goal highlights, bracket reveal
                trailers, champion victory ceremonies, and pro player spotlights.
              </p>

              {/* Collapsible QR Code view for desktop scanning */}
              {showInstaQr && (
                <div className="my-5 flex flex-col items-center justify-center rounded-xl border border-[#E1306C]/30 bg-[#14060f] p-4 text-center animate-fade-in">
                  <div className="rounded-lg bg-white p-2 shadow-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={instaQrUrl}
                      alt="@PHOENIXLEGENDS_FC Instagram QR Code"
                      width={160}
                      height={160}
                      className="h-40 w-40 object-contain"
                    />
                  </div>
                  <span className="mt-2.5 text-xs font-medium text-neutral-300">
                    Scan with your phone to open @phoenixlegends_fc on Instagram
                  </span>
                </div>
              )}

              <ul className="mt-6 space-y-2.5 text-xs text-neutral-300">
                <li className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#E1306C] shrink-0" />
                  <span>Clutch goal reels & esports tournament highlights</span>
                </li>
                <li className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-[#FD1D1D] shrink-0" />
                  <span>Official champion trophy reveals & prize distributions</span>
                </li>
                <li className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#F77737] shrink-0" />
                  <span>Community giveaways, vote polls, and player features</span>
                </li>
              </ul>
            </div>

            <div className="mt-8 pt-6 border-t border-[#291321] flex flex-col sm:flex-row items-center gap-3">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full sm:flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#F77737] py-3 text-sm font-bold text-white shadow-[0_0_20px_rgba(225,48,108,0.4)] transition-all hover:opacity-95 hover:shadow-[0_0_30px_rgba(225,48,108,0.6)]"
              >
                <InstagramIcon className="h-4 w-4" />
                <span>Follow @PHOENIXLEGENDS_FC</span>
                <ExternalLink className="h-4 w-4 ml-0.5" />
              </a>

              <button
                type="button"
                onClick={() => handleCopy(INSTAGRAM_URL, "instagram")}
                className="w-full sm:w-auto px-4 py-3 rounded-xl border border-[#E1306C]/40 bg-[#E1306C]/10 text-xs font-bold text-[#ff80ab] hover:bg-[#E1306C]/20 transition-all font-display whitespace-nowrap"
              >
                {copiedLink === "instagram" ? (
                  <span className="inline-flex items-center gap-1.5 text-white">
                    <Check className="h-3.5 w-3.5 text-[#E1306C]" /> Copied Link
                  </span>
                ) : (
                  "Copy Profile"
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CommunityCTA;
