"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Shield, ShieldCheck, ExternalLink, Gamepad2, Mail } from "lucide-react";

// Official Instagram Vector Icon
const InstagramIcon: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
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
const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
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

const WHATSAPP_URL = "https://chat.whatsapp.com/DQgzvc9mQXCF1j6bhAUOAw?s=qt&p=a&mlu=4&ilr=4";
const INSTAGRAM_URL = "https://www.instagram.com/phoenixlegends_fc?rpxt=anJqeXgwa3E1Nmhk";
const CONTACT_EMAIL = "aniruddhap626@gmail.com";

export const Footer: React.FC = () => {
  return (
    <footer className="relative border-t border-[#202026] bg-[#08080a]/90 backdrop-blur-md text-neutral-400">
      {/* Fiery top edge highlight */}
      <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-[#ff5500]/50 to-transparent" />

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          {/* Column 1: Brand Info */}
          <div className="md:col-span-1">
            <div className="flex items-center gap-2.5">
              <div className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[#ff5500]/40 bg-[#16161a] p-1">
                <Image
                  src="/images/logo.jpg"
                  alt="Phoenix Legends Logo"
                  width={28}
                  height={28}
                  className="object-contain"
                />
              </div>
              <span className="text-base font-extrabold tracking-wider text-white font-display">
                PHOENIX{" "}
                <span className="bg-gradient-to-r from-[#ff5500] to-[#ff2200] bg-clip-text text-transparent">
                  LEGENDS
                </span>
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-neutral-400">
              The premier competitive esports community dedicated to EA Sports FC
              and eFootball PES tournaments. Rise through the brackets, compete with
              elite talent, and claim real cash prize pools.
            </p>
            <Link
              href="/compliance"
              className="mt-4 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white transition-colors"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <span>Govt. IT Rules (2023) Compliant</span>
            </Link>
          </div>

          {/* Column 2: Navigation */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-white font-display">
              Navigation
            </h4>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link
                  href="/"
                  className="transition-colors hover:text-[#ff7722]"
                >
                  Home Arena
                </Link>
              </li>
              <li>
                <Link
                  href="/tournaments"
                  className="transition-colors hover:text-[#ff7722]"
                >
                  All Tournaments
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard"
                  className="transition-colors hover:text-[#ff7722]"
                >
                  Player Dashboard
                </Link>
              </li>
              <li>
                <Link
                  href="/#community"
                  className="transition-colors hover:text-[#ff7722]"
                >
                  WhatsApp & Instagram
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="inline-flex items-center gap-1.5 text-neutral-300 transition-colors hover:text-[#ff5500]"
                >
                  <Mail className="h-3 w-3 text-[#ff5500]" />
                  <span>Contact Us</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Esports Disciplines & Platforms */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-white font-display">
              Supported Titles
            </h4>
            <ul className="mt-3 space-y-2 text-xs">
              <li className="flex items-center gap-1.5 text-neutral-300">
                <span className="h-1.5 w-1.5 rounded-full bg-[#ff5500]" />
                EA Sports FC 25 / FC 26
              </li>
              <li className="flex items-center gap-1.5 text-neutral-300">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00e5ff]" />
                Konami eFootball PES 2025
              </li>
              <li className="flex items-center gap-1.5 text-neutral-400">
                <Gamepad2 className="h-3.5 w-3.5 text-neutral-500" />
                Cross-Play (PS5 • Xbox • PC)
              </li>
              <li className="flex items-center gap-1.5 text-neutral-400">
                <Shield className="h-3.5 w-3.5 text-neutral-500" />
                Anti-Cheat & Match Verification
              </li>
            </ul>
          </div>

          {/* Column 4: Community & Support */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-widest text-white font-display">
              Live Channels
            </h4>
            <p className="mt-3 text-xs text-neutral-400">
              Join our active competitor groups and follow live tournament media:
            </p>
            <div className="mt-3 flex flex-col gap-2">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-[#25D366]/40 bg-[#25D366]/10 px-3 py-2 text-xs font-bold text-[#62e08e] transition-colors hover:bg-[#25D366]/20"
              >
                <WhatsAppIcon className="h-3.5 w-3.5 text-[#25D366]" />
                <span>FC Mobile Family WhatsApp</span>
                <ExternalLink className="h-3 w-3 ml-auto opacity-70" />
              </a>

              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-[#E1306C]/40 bg-[#E1306C]/10 px-3 py-2 text-xs font-bold text-[#ff80ab] transition-colors hover:bg-[#E1306C]/20"
              >
                <InstagramIcon className="h-3.5 w-3.5 text-[#E1306C]" />
                <span>Follow @PHOENIXLEGENDS_FC</span>
                <ExternalLink className="h-3 w-3 ml-auto opacity-70" />
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Bar: Copyright, Maintainer Signature & Legal Links */}
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-[#1a1a20] pt-6 text-xs text-neutral-500 sm:flex-row">
          {/* Left: Copyright & Maintainer */}
          <div className="flex flex-col items-center sm:items-start gap-1 text-center sm:text-left">
            <div>
              &copy; 2026 PHOENIX LEGENDS Esports Portal. All rights reserved.
            </div>
            <div className="text-sm text-gray-500 hover:text-gray-300 transition-colors">
              Maintained by Aniruddha Paul
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              For brand advertisement or sponsorship inquiries, please DM us via the{" "}
              <Link
                href="/contact"
                className="text-neutral-400 hover:text-[#ff5500] underline transition-colors"
              >
                Contact Us
              </Link>{" "}
              page.
            </p>
          </div>

          {/* Right: Working Legal Links & Contact Us */}
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
            <Link
              href="/privacy"
              className="text-gray-500 hover:text-gray-300 text-xs sm:text-sm transition-colors"
            >
              Privacy Policy
            </Link>
            <span className="text-neutral-600">•</span>
            <Link
              href="/terms"
              className="text-gray-500 hover:text-gray-300 text-xs sm:text-sm transition-colors"
            >
              Terms &amp; Conditions
            </Link>
            <span className="text-neutral-600">•</span>
            <Link
              href="/refund-policy"
              className="text-gray-500 hover:text-gray-300 text-xs sm:text-sm transition-colors"
            >
              Refund &amp; Cancellation Policy
            </Link>
            <span className="text-neutral-600">•</span>
            <Link
              href="/rules"
              className="text-gray-500 hover:text-gray-300 text-xs sm:text-sm transition-colors"
            >
              Fair Play Rules
            </Link>
            <span className="text-neutral-600">•</span>
            <Link
              href="/credits"
              className="text-gray-500 hover:text-gray-300 text-xs sm:text-sm transition-colors"
            >
              Platform Credits
            </Link>
            <span className="text-neutral-600">•</span>
            <Link
              href="/contact"
              className="text-neutral-400 hover:text-[#ff5500] text-xs sm:text-sm transition-colors font-medium inline-flex items-center gap-1"
            >
              <Mail className="h-3 w-3 text-[#ff5500]" />
              <span>Contact Us</span>
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
