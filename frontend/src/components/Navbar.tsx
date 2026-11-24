"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { healthApi } from "@/lib/apiClient";
import {
  Flame,
  Trophy,
  LayoutDashboard,
  Users,
  LogIn,
  LogOut,
  Menu,
  X,
  Radio,
  ChevronDown,
  Shield,
  Award,
  Gamepad2,
} from "lucide-react";

export const Navbar: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout, openAuthModal, isAdmin, isExecutive } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Guarantee matching initial server/client HTML before client auth state resolves
  useEffect(() => {
    setMounted(true);
  }, []);

  // Monitor scroll for navbar glassmorphism intensity
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Check backend server health with adaptive retry (5s on standby, 15s when live)
  useEffect(() => {
    let isSubscribed = true;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const checkServer = async () => {
      const isHealthy = await healthApi.check();
      if (!isSubscribed) return;
      setBackendOnline(isHealthy);
      // Fast polling (5s) while on STANDBY or spinning up; 15s once live
      const nextInterval = isHealthy ? 15000 : 5000;
      timerId = setTimeout(checkServer, nextInterval);
    };

    checkServer();

    return () => {
      isSubscribed = false;
      if (timerId) clearTimeout(timerId);
    };
  }, []);

  // Close dropdown on outside click or escape key
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setProfileDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setProfileDropdownOpen(false);
      }
    };

    if (profileDropdownOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("touchstart", handleOutsideClick);
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileDropdownOpen]);

  // Close dropdown and mobile menu when route/pathname changes
  useEffect(() => {
    setProfileDropdownOpen(false);
    setMobileMenuOpen(false);
  }, [pathname]);

  const handleLogout = () => {
    logout();
    setProfileDropdownOpen(false);
    setMobileMenuOpen(false);
    router.push("/");
  };

  const navLinks = [
    { label: "Home", href: "/", icon: Flame },
    { label: "Tournaments", href: "/tournaments", icon: Trophy },
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Community", href: "/#community", icon: Users },
  ];

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${isScrolled
        ? "border-b border-[#25252b] bg-[#0a0a0c]/90 backdrop-blur-xl shadow-[0_4px_30px_rgba(0,0,0,0.8)]"
        : "border-b border-white/5 bg-transparent"
        }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link href="/" className="group flex items-center gap-3">
          <div className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-[#ff5500]/40 bg-[#16161a] p-1 transition-all duration-300 group-hover:border-[#ff5500] group-hover:shadow-[0_0_20px_rgba(255,85,0,0.5)]">
            <Image
              src="/images/logo.jpg"
              alt="Phoenix Legends Logo"
              width={36}
              height={36}
              className="object-contain"
              priority
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-black tracking-wider text-white font-display">
                PHOENIX
              </span>
              <span className="bg-gradient-to-r from-[#ff5500] to-[#ff2200] bg-clip-text text-lg font-black tracking-wider text-transparent font-display">
                LEGENDS
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold tracking-widest text-neutral-400 uppercase">
                Competitive Esports
              </span>
              {/* Server Pulse Indicator */}
              <span
                title={
                  backendOnline === null
                    ? "Checking API..."
                    : backendOnline
                      ? "Backend Live"
                      : "Local Fallback Mode"
                }
                className="inline-flex items-center gap-1 text-[9px] font-bold"
              >
                <Radio
                  className={`h-2.5 w-2.5 ${backendOnline
                    ? "text-emerald-400 animate-pulse"
                    : "text-amber-500"
                    }`}
                />
                <span
                  className={
                    backendOnline ? "text-emerald-400" : "text-amber-500"
                  }
                >
                  {backendOnline ? "LIVE API" : "STANDBY"}
                </span>
              </span>
            </div>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-1 lg:gap-2">
          {navLinks.map((link) => {
            const Icon = link.icon;
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.label}
                href={link.href}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-all duration-200 ${isActive
                  ? "bg-[#ff5500]/15 text-[#ff7722] border border-[#ff5500]/30 shadow-[0_0_15px_rgba(255,85,0,0.2)]"
                  : "text-neutral-300 hover:bg-neutral-800/60 hover:text-white"
                  }`}
              >
                <Icon
                  className={`h-4 w-4 ${isActive ? "text-[#ff5500]" : "text-neutral-400"
                    }`}
                />
                <span>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Auth CTA / User Profile dropdown */}
        <div className="hidden md:flex items-center gap-3">
          {!mounted ? (
            <div className="h-9 w-28 rounded-lg bg-neutral-800/40 animate-pulse" />
          ) : isAuthenticated && user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                id="user-profile-menu-button"
                aria-expanded={profileDropdownOpen}
                aria-haspopup="true"
                onClick={() => setProfileDropdownOpen((prev) => !prev)}
                className={`flex items-center gap-2.5 rounded-lg border px-3 py-1.5 transition-all duration-200 cursor-pointer ${profileDropdownOpen
                  ? "border-[#ff5500] bg-[#1a1a22] shadow-[0_0_15px_rgba(255,85,0,0.3)] ring-1 ring-[#ff5500]/50"
                  : "border-[#2e2e38] bg-[#141418] hover:border-[#ff5500]/50 hover:bg-[#18181f]"
                  }`}
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-tr from-[#ff3300] to-[#ff7700] text-xs font-bold text-white shadow-sm">
                  {(user.name || user.username || "PL").slice(0, 2).toUpperCase()}
                </div>
                <div className="text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white max-w-[110px] truncate">
                      {user.name || user.username || user.email}
                    </span>
                    {isAdmin ? (
                      <span className="rounded bg-red-500/20 px-1 py-0.2 text-[9px] font-bold text-red-400 border border-red-500/40 uppercase tracking-wider">
                        Admin
                      </span>
                    ) : user.role === "executive" ? (
                      <span className="rounded bg-amber-500/20 px-1 py-0.2 text-[9px] font-bold text-amber-300 border border-amber-500/40 uppercase tracking-wider">
                        Executive
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[10px] text-neutral-400 max-w-[110px] truncate">
                    {user.game_id || "Competitor"}
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${profileDropdownOpen
                    ? "rotate-180 text-[#ff5500]"
                    : "text-neutral-400"
                    }`}
                />
              </button>

              {/* Profile Dropdown Menu */}
              {profileDropdownOpen && (
                <div
                  id="user-profile-dropdown"
                  className="absolute right-0 top-full mt-2 w-64 origin-top-right rounded-xl border border-[#2a2a35] bg-[#0d0d11]/98 backdrop-blur-2xl p-2 shadow-[0_12px_36px_rgba(0,0,0,0.9),0_0_20px_rgba(255,85,0,0.15)] z-50 animate-in fade-in zoom-in-95 duration-150"
                >
                  {/* User Profile Header Card */}
                  <div className="rounded-lg bg-[#14141a] border border-[#22222a] p-3 mb-1.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-[#ff3300] to-[#ff7700] text-sm font-bold text-white shadow-[0_0_12px_rgba(255,85,0,0.4)]">
                        {(user.name || user.username || "PL").slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-white truncate">
                          {user.name || user.username || "Player"}
                        </div>
                        <div className="text-[11px] text-neutral-400 truncate">
                          {user.email}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/5">
                      {user.game_id && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#ff5500]/15 px-2 py-0.5 text-[10px] font-semibold text-[#ff7722] border border-[#ff5500]/30">
                          <Gamepad2 className="h-3 w-3" />
                          <span className="truncate max-w-[120px]">{user.game_id}</span>
                        </span>
                      )}
                      {isAdmin ? (
                        <span className="inline-flex items-center gap-1 rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-400 border border-red-500/40 uppercase tracking-wider">
                          <Shield className="h-3 w-3" />
                          Admin
                        </span>
                      ) : user.role === "executive" ? (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-500/40 uppercase tracking-wider">
                          <Award className="h-3 w-3" />
                          Executive
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-400 border border-emerald-500/30">
                          Verified Player
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Navigation Links */}
                  <div className="space-y-0.5">
                    <Link
                      href="/dashboard"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-neutral-300 hover:bg-[#ff5500]/15 hover:text-white transition-colors"
                    >
                      <LayoutDashboard className="h-4 w-4 text-[#ff5500]" />
                      <span>Player Dashboard</span>
                    </Link>

                    {(isAdmin || isExecutive) && (
                      <Link
                        href="/admin"
                        onClick={() => setProfileDropdownOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-neutral-300 hover:bg-red-500/15 hover:text-white transition-colors"
                      >
                        <Shield className="h-4 w-4 text-red-400" />
                        <span>Staff HQ</span>
                      </Link>
                    )}

                    <Link
                      href="/tournaments"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-neutral-300 hover:bg-[#ff5500]/15 hover:text-white transition-colors"
                    >
                      <Trophy className="h-4 w-4 text-[#ff5500]" />
                      <span>Browse Tournaments</span>
                    </Link>
                  </div>

                  {/* Dropdown Divider */}
                  <div className="my-1.5 h-px bg-white/10" />

                  {/* Boss Admin Link (Restricted to Boss email) */}
                  {user?.email === "aniruddhap626@gmail.com" && (
                    <Link
                      href="/boss-admin"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-bold text-red-500 hover:bg-red-950/40 hover:text-red-400 transition-colors"
                    >
                      <Shield className="h-4 w-4 text-red-500" />
                      <span>Boss Admin</span>
                    </Link>
                  )}

                  {/* Logout Button */}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/15 hover:text-red-300 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-4 w-4 text-red-400" />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => openAuthModal("login")}
              className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#ff3300] to-[#ff6600] px-4 py-2 text-sm font-bold text-white shadow-[0_0_15px_rgba(255,85,0,0.35)] transition-all duration-200 hover:from-[#ff4411] hover:to-[#ff7711] hover:shadow-[0_0_25px_rgba(255,85,0,0.6)] cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign In / Join</span>
            </button>
          )}
        </div>

        {/* Mobile menu button */}
        <div className="flex md:hidden items-center gap-2">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="rounded-lg border border-neutral-800 p-2 text-neutral-400 hover:text-white cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-6 w-6" />
            ) : (
              <Menu className="h-6 w-6" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-[#222228] bg-[#0c0c0e]/95 px-4 pt-3 pb-6 backdrop-blur-xl">
          <nav className="flex flex-col gap-2">
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.label}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold ${isActive
                    ? "bg-[#ff5500]/15 text-[#ff7722]"
                    : "text-neutral-300 hover:bg-neutral-800"
                    }`}
                >
                  <Icon className="h-4 w-4 text-[#ff5500]" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-4 pt-4 border-t border-neutral-800">
            {!mounted ? (
              <div className="h-10 w-full rounded-lg bg-neutral-800/40 animate-pulse" />
            ) : isAuthenticated && user ? (
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-white">
                    {user.name || user.username || user.email}
                  </div>
                  <div className="text-xs text-neutral-400">
                    {user.game_id || "Competitor"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 rounded-lg bg-red-950/60 px-3 py-1.5 text-xs font-semibold text-red-400 border border-red-500/30 hover:bg-red-900/60 transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  openAuthModal("login");
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#ff3300] to-[#ff6600] py-2.5 text-sm font-bold text-white shadow-[0_0_15px_rgba(255,85,0,0.35)] cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                <span>Sign In / Register</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

export default Navbar;
