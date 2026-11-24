"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Gavel,
  Shield,
  Coins,
  Users,
  Volume2,
  VolumeX,
  Radio,
  Flame,
  ArrowLeft,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  Settings,
  ChevronRight,
  Eye,
  Award,
  ChevronDown,
  Clock,
  Pause,
  Play,
  SlidersHorizontal,
  Trophy,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { tournamentApi, auctionApi } from "@/lib/apiClient";
import {
  Tournament,
  AuctionRoomState,
  AuctionPlayer,
  AuctionFranchise,
  AuctionTier,
  SoldPlayerItem,
} from "@/types";
import AuctionAdminModal from "@/components/AuctionAdminModal";
import PlayerCard from "@/components/PlayerCard";



// -----------------------------------------------------------------------------
// Web Audio API Synthesizer (Zero-latency sound effects without external files)
// -----------------------------------------------------------------------------
class AuctionSoundManager {
  private ctx: AudioContext | null = null;
  public enabled: boolean = true;

  private initCtx() {
    if (!this.ctx && typeof window !== "undefined") {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => { });
    }
  }

  playBidChime() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.15);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.25);
    } catch {
      // Audio autoplay policy fallback
    }
  }

  playGavelStrike(strikeNum: number) {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "triangle";
      // Lower pitched wooden thud
      const pitch = strikeNum === 3 ? 120 : 160;
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.2);

      gain.gain.setValueAtTime(0.6, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.3);
    } catch {
      // Autoplay fallback
    }
  }

  playSoldFanfare() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
      const start = this.ctx.currentTime;

      notes.forEach((freq, i) => {
        if (!this.ctx) return;
        const noteStart = start + i * 0.08;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, noteStart);

        gain.gain.setValueAtTime(0.2, noteStart);
        gain.gain.exponentialRampToValueAtTime(0.001, noteStart + 0.3);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(noteStart);
        osc.stop(noteStart + 0.3);
      });
    } catch {
      // Autoplay fallback
    }
  }

  playTick() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(1000, now);

      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.04);
    } catch { }
  }
}

const sounds = new AuctionSoundManager();

export function getBidIncrement(price: number): number {
  const p = Math.round(Number(price) * 100) / 100;
  if (p < 1.0) {
    return 0.05;
  } else if (p < 2.0) {
    return 0.10;
  } else if (p < 5.0) {
    return 0.25;
  } else {
    return 0.50;
  }
}

export function calculateNextBid(currentBid: number, basePrice: number = 0.20): number {
  const cur = Number(currentBid);
  if (cur <= 0) {
    return Math.round(Math.max(Number(basePrice), 0.05) * 100) / 100;
  }
  const inc = getBidIncrement(cur);
  return Math.round((cur + inc) * 100) / 100;
}

// -----------------------------------------------------------------------------
// Live Auction Main Page
// -----------------------------------------------------------------------------
export default function LiveAuctionPage() {
  const params = useParams();
  const tournamentId = parseInt(params.id as string, 10);
  const { user, token, isAdmin } = useAuth();

  // State
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [roomState, setRoomState] = useState<AuctionRoomState | null>(null);
  const [availablePlayers, setAvailablePlayers] = useState<AuctionPlayer[]>([]);
  const [selectedQueuePlayerId, setSelectedQueuePlayerId] = useState<number | "">("");
  const [userRole, setUserRole] = useState<"HOST" | "BUILDER" | "SPECTATOR">("SPECTATOR");
  const [myFranchise, setMyFranchise] = useState<AuctionFranchise | null>(null);
  const [selectedAdminFranchiseId, setSelectedAdminFranchiseId] = useState<number | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<
    "connecting" | "connected" | "disconnected" | "error"
  >("connecting");
  const [spectatorCount, setSpectatorCount] = useState<number>(1);
  const [viewersList, setViewersList] = useState<string[]>([]);
  const [isSpectatorsDropdownOpen, setIsSpectatorsDropdownOpen] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState<boolean>(false);
  const [soldFranchiseFilter, setSoldFranchiseFilter] = useState<string>("ALL");
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [gavelStrikeCount, setGavelStrikeCount] = useState<number>(0);
  const [reactions, setReactions] = useState<Array<{ id: number; emoji: string; x: number }>>([]);

  // Server-authoritative timer state & clock offset
  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number>(0);
  const serverClockOffsetRef = useRef<number>(0);
  const lastTickAudioSecondRef = useRef<number>(-1);

  const accessToken = useMemo(() => token || "", [token]);
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const socketRef = useRef<WebSocket | null>(null);
  const isConnectingRef = useRef<boolean>(false);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pingTimeoutCheckRef = useRef<NodeJS.Timeout | null>(null);
  const pongTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const lastMessageReceivedAtRef = useRef<number>(Date.now());
  const isMountedRef = useRef<boolean>(true);
  const hiddenAtRef = useRef<number>(0);

  // Derived user roles & Captain detection with live DB privilege verification
  const isBoss = user?.email === "aniruddhap626@gmail.com" || Boolean((user as any)?.is_boss);
  const userRoleLower = (user?.role || "").toLowerCase();
  const isUserAdmin = isAdmin || userRoleLower === "admin" || isBoss;
  const hasExecutivePrivilege = userRoleLower === "executive" || isUserAdmin;

  const userAssignedFranchise = useMemo(() => {
    if (!user || !roomState?.franchises) return null;
    return roomState.franchises.find((f) => f.owner_id === user.id) || null;
  }, [user, roomState?.franchises]);

  // Live bidding rights strictly require BOTH assigned franchise AND active executive/admin role (or Boss Admin)
  const isUserCaptain = Boolean(userAssignedFranchise) && hasExecutivePrivilege;
  const isUserExecutive = !isBoss && !isAdmin && isUserCaptain;
  const isUserSpectator = !isBoss && !isUserCaptain;

  // Filtered sold players based on dropdown selection
  const filteredSoldPlayers = useMemo(() => {
    const list = roomState?.sold_players || [];
    if (soldFranchiseFilter === "ALL") return list;
    const fId = parseInt(soldFranchiseFilter, 10);
    return list.filter((sp) => sp.franchise_id === fId);
  }, [roomState?.sold_players, soldFranchiseFilter]);

  // Toggle sound (Mute/Unmute audio sound effects)
  const toggleSound = () => {
    const nextSound = !soundEnabled;
    sounds.enabled = nextSound;
    setSoundEnabled(nextSound);
  };

  // Synchronized countdown loop
  useEffect(() => {
    const timerInterval = setInterval(() => {
      if (!roomState || !roomState.current_player) {
        setTimerSecondsLeft(0);
        return;
      }
      const phase = roomState.timer_phase || "idle";
      if (phase === "paused") {
        const remaining = Math.max(0, Math.round(roomState.timer_remaining_paused_sec || 0));
        setTimerSecondsLeft(remaining);
        return;
      }
      if ((phase === "opening_bid" || phase === "bid_gap") && roomState.timer_expires_at) {
        const expiryMs = Date.parse(roomState.timer_expires_at);
        const currentServerMs = Date.now() + serverClockOffsetRef.current;
        const diffSec = Math.max(0, (expiryMs - currentServerMs) / 1000);
        const rounded = Math.round(diffSec);
        setTimerSecondsLeft(rounded);
        if (rounded <= 5 && rounded > 0 && lastTickAudioSecondRef.current !== rounded) {
          lastTickAudioSecondRef.current = rounded;
          sounds.playTick();
        }
        return;
      }
      setTimerSecondsLeft(roomState.timer_seconds || 0);
    }, 250);

    return () => clearInterval(timerInterval);
  }, [roomState]);

  // Load Initial Tournament Metadata & Player Queue (Clean authenticated non-admin reads)
  const loadInitialData = useCallback(async () => {
    if (isNaN(tournamentId)) return;
    try {
      const tourney = await tournamentApi.getById(tournamentId);
      setTournament(tourney);

      const [stateData, playersData, franchisesData] = await Promise.all([
        auctionApi.getAuctionState(tournamentId),
        auctionApi.getPlayers(tournamentId),
        auctionApi.getFranchises(tournamentId).catch(() => []),
      ]);

      const mergedFranchises = (stateData.franchises && stateData.franchises.length > 0)
        ? stateData.franchises
        : (franchisesData || []);

      if (stateData.server_time) {
        const serverMs = Date.parse(stateData.server_time);
        if (!isNaN(serverMs)) {
          serverClockOffsetRef.current = serverMs - Date.now();
        }
      }

      setRoomState({
        ...stateData,
        franchises: mergedFranchises,
        sold_players: stateData.sold_players || [],
      });
      setAvailablePlayers(playersData || []);
    } catch (err) {
      console.error("[LiveAuction] Failed to load initial state:", err);
    }
  }, [tournamentId]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Handle incoming server broadcasts
  const handleWsMessage = useCallback((msg: {
    type: string;
    data?: any;
    player?: AuctionPlayer;
    franchise?: AuctionFranchise;
    franchises?: AuctionFranchise[];
    amount?: number;
    current_bid?: number;
    next_bid?: number;
    base_price?: number;
    bid_history?: any[];
    strike?: number;
    message?: string;
    seconds?: number;
    timer_seconds?: number;
    count?: number;
    sold_price?: number;
    reason?: string;
    viewers?: string[];
    track_url?: string;
    is_playing?: boolean;
    track_title?: string;
    timer_phase?: string;
    timer_expires_at?: string | null;
    timer_remaining_paused_sec?: number | null;
    server_time?: string | null;
    auto_timer_enabled?: boolean;
    no_bid_unsold_seconds?: number;
    bid_gap_seconds?: number;
    sold_item?: SoldPlayerItem;
    sold_players?: SoldPlayerItem[];
  }) => {
    lastMessageReceivedAtRef.current = Date.now();

    if (msg.server_time) {
      const serverMs = Date.parse(msg.server_time);
      if (!isNaN(serverMs)) {
        serverClockOffsetRef.current = serverMs - Date.now();
      }
    }

    switch (msg.type) {
      case "PONG":
      case "pong": {
        if (pongTimeoutRef.current) {
          clearTimeout(pongTimeoutRef.current);
          pongTimeoutRef.current = null;
        }
        setConnectionStatus("connected");
        break;
      }

      case "INIT_STATE": {
        const payload = msg.data || (msg as any).state || msg;
        if (payload.server_time) {
          const serverMs = Date.parse(payload.server_time);
          if (!isNaN(serverMs)) {
            serverClockOffsetRef.current = serverMs - Date.now();
          }
        }
        setRoomState((prev) => {
          const incomingFranchises = (payload.franchises && payload.franchises.length > 0)
            ? payload.franchises
            : prev?.franchises || [];
          const incomingSold = (payload.sold_players && Array.isArray(payload.sold_players))
            ? payload.sold_players
            : prev?.sold_players || [];
          return {
            ...payload,
            franchises: incomingFranchises,
            sold_players: incomingSold,
          };
        });
        if (payload.your_role) setUserRole(payload.your_role);
        if (payload.your_franchise) setMyFranchise(payload.your_franchise);
        if (payload.spectator_count) setSpectatorCount(payload.spectator_count);
        if (payload.viewers && Array.isArray(payload.viewers)) {
          setViewersList(payload.viewers);
        }
        break;
      }

      case "ROOM_STATE": {
        const payload = msg.data || (msg as any).state || msg;
        if (payload.server_time) {
          const serverMs = Date.parse(payload.server_time);
          if (!isNaN(serverMs)) {
            serverClockOffsetRef.current = serverMs - Date.now();
          }
        }
        setRoomState((prev) => {
          const incomingFranchises = (payload.franchises && payload.franchises.length > 0)
            ? payload.franchises
            : prev?.franchises || [];
          const incomingSold = (payload.sold_players && Array.isArray(payload.sold_players))
            ? payload.sold_players
            : prev?.sold_players || [];
          return {
            ...prev,
            ...payload,
            franchises: incomingFranchises,
            sold_players: incomingSold,
          };
        });
        break;
      }

      case "VIEWER_UPDATE": {
        const viewers = msg.viewers || (msg as any).data?.viewers;
        if (Array.isArray(viewers)) {
          setViewersList(viewers);
        }
        break;
      }

      case "PLAYER_ON_BLOCK": {
        const p = msg.player || (msg as any).data?.player;
        const base = Number(msg.base_price || p?.base_price || 0.20);
        const nextB = Number(msg.next_bid || calculateNextBid(0, base));
        setRoomState((prev) =>
          prev
            ? {
              ...prev,
              current_player: p,
              current_bid: 0.0,
              next_bid: nextB,
              highest_bidder_franchise: null,
              timer_seconds: msg.seconds || msg.timer_seconds || 30,
              timer_phase: msg.timer_phase || "opening_bid",
              timer_expires_at: msg.timer_expires_at || null,
              timer_remaining_paused_sec: null,
              server_time: msg.server_time || null,
              bid_history: [],
            }
            : null
        );
        setGavelStrikeCount(0);
        setBannerNotice(`🔨 ${p?.player_name} is now ON THE AUCTION BLOCK!`);
        sounds.playBidChime();
        break;
      }

      case "NEW_BID": {
        const incomingAmount = Number(
          msg.amount !== undefined
            ? msg.amount
            : msg.current_bid !== undefined
              ? msg.current_bid
              : (msg as any).bid?.amount || 0
        );
        const franchiseData = msg.franchise || (msg as any).highest_bidder;
        setRoomState((prev) => {
          if (!prev) return null;
          const basePrice = prev.current_player?.base_price || 0.20;
          const nextBidVal =
            msg.next_bid || calculateNextBid(incomingAmount || prev.current_bid, basePrice);
          let updatedHistory = msg.bid_history || prev.bid_history || [];
          if (!msg.bid_history && (msg as any).bid) {
            updatedHistory = [...(prev.bid_history || []), (msg as any).bid];
          }
          return {
            ...prev,
            current_bid: incomingAmount || prev.current_bid,
            next_bid: nextBidVal,
            highest_bidder_franchise: (franchiseData as any) || prev.highest_bidder_franchise,
            bid_history: updatedHistory,
            timer_seconds: msg.bid_gap_seconds || prev.bid_gap_seconds || 60,
            timer_phase: msg.timer_phase || "bid_gap",
            timer_expires_at: msg.timer_expires_at || null,
            timer_remaining_paused_sec: null,
            server_time: msg.server_time || null,
          };
        });
        setGavelStrikeCount(0);
        sounds.playBidChime();
        break;
      }

      case "TIMER_PAUSED": {
        setRoomState((prev) =>
          prev
            ? {
                ...prev,
                timer_phase: "paused",
                timer_remaining_paused_sec: msg.timer_remaining_paused_sec ?? prev.timer_seconds,
              }
            : null
        );
        setBannerNotice("⏸ Auction Timer paused by host.");
        break;
      }

      case "TIMER_RESUMED": {
        setRoomState((prev) =>
          prev
            ? {
                ...prev,
                timer_phase: msg.timer_phase || "bid_gap",
                timer_expires_at: msg.timer_expires_at || prev.timer_expires_at,
                timer_remaining_paused_sec: null,
              }
            : null
        );
        setBannerNotice("▶ Auction Timer resumed.");
        break;
      }

      case "SETTINGS_UPDATED": {
        setRoomState((prev) =>
          prev
            ? {
                ...prev,
                auto_timer_enabled: msg.auto_timer_enabled ?? prev.auto_timer_enabled,
                no_bid_unsold_seconds: msg.no_bid_unsold_seconds ?? prev.no_bid_unsold_seconds,
                bid_gap_seconds: msg.bid_gap_seconds ?? prev.bid_gap_seconds,
              }
            : null
        );
        break;
      }

      case "GAVEL_STRIKE": {
        const strike = msg.strike || msg.count || 1;
        setGavelStrikeCount(strike);
        setBannerNotice(msg.message || `🔨 Gavel Strike #${strike}!`);
        sounds.playGavelStrike(strike);
        break;
      }

      case "PLAYER_SOLD": {
        const soldData = (msg as any).data || msg;
        const player = soldData.player || msg.player;
        const franchise = soldData.franchise || msg.franchise;
        const price = soldData.winning_bid || soldData.sold_price || msg.sold_price;
        const incomingSoldItem: SoldPlayerItem | undefined = msg.sold_item || soldData.sold_item;
        const incomingSoldList: SoldPlayerItem[] | undefined = msg.sold_players || soldData.sold_players;

        setRoomState((prev) => {
          if (!prev) return null;
          let updatedSoldPlayers = incomingSoldList || prev.sold_players || [];
          if (!incomingSoldList && incomingSoldItem) {
            const exists = updatedSoldPlayers.some(
              (sp) =>
                (sp.registration_id && sp.registration_id === incomingSoldItem.registration_id) ||
                sp.player_id === incomingSoldItem.player_id
            );
            if (!exists) {
              updatedSoldPlayers = [incomingSoldItem, ...updatedSoldPlayers];
            }
          }
          return {
            ...prev,
            current_player: player,
            status: "SOLD",
            franchises: (msg.franchises && msg.franchises.length > 0) ? msg.franchises : prev.franchises,
            sold_players: updatedSoldPlayers,
            timer_phase: "idle",
            timer_expires_at: null,
          };
        });
        setGavelStrikeCount(3);
        setBannerNotice(
          `🏆 SOLD! ${player?.player_name || "Player"} sold to ${franchise?.team_name || "Franchise"
          } for ₹${price} Cr!`
        );
        sounds.playSoldFanfare();
        loadInitialData();
        break;
      }

      case "PLAYER_UNSOLD": {
        const player = msg.player || (msg as any).data?.player;
        setRoomState((prev) =>
          prev
            ? {
              ...prev,
              current_player: null,
              current_bid: 0,
              highest_bidder_franchise: null,
              bid_history: [],
              timer_phase: "idle",
              timer_expires_at: null,
            }
            : null
        );
        setBannerNotice(`❌ ${player?.player_name || "Player"} went UNSOLD.`);
        setGavelStrikeCount(0);
        loadInitialData();
        break;
      }

      case "TIMER_TICK": {
        const sec = msg.seconds ?? msg.timer_seconds ?? 0;
        setRoomState((prev) => (prev ? { ...prev, timer_seconds: sec } : null));
        break;
      }

      case "SPECTATOR_COUNT": {
        if (msg.count !== undefined) setSpectatorCount(msg.count);
        break;
      }

      case "BID_REJECTED": {
        setBannerNotice(`⚠️ Bid Rejected: ${msg.reason || "Invalid bid"}`);
        break;
      }

      case "COMMAND_REJECTED": {
        setBannerNotice(`⚠️ Action Rejected: ${msg.reason || "Unauthorized action"}`);
        break;
      }

      case "ERROR": {
        setBannerNotice(`⚠️ ${msg.message || "An auction floor error occurred."}`);
        break;
      }

      default:
        break;
    }
  }, [loadInitialData]);

  // Keep a stable ref to handleWsMessage so WebSocket listeners don't recreate on message changes
  const handleWsMessageRef = useRef(handleWsMessage);
  useEffect(() => {
    handleWsMessageRef.current = handleWsMessage;
  }, [handleWsMessage]);

  // Connect to Auction WebSocket with resilient backoff & stable refs
  const connectWebSocket = useCallback(() => {
    if (isNaN(tournamentId)) return;

    // Guard against duplicate sockets or connections in progress
    if (
      socketRef.current &&
      (socketRef.current.readyState === WebSocket.OPEN ||
        socketRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    if (isConnectingRef.current) return;
    isConnectingRef.current = true;

    if (socketRef.current) {
      try {
        socketRef.current.close(1000, "Resetting connection");
      } catch {}
      socketRef.current = null;
    }

    setConnectionStatus("connecting");
    const wsProtocol =
      typeof window !== "undefined" && window.location.protocol === "https:" ? "wss:" : "ws:";

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "";
    let wsUrl: string;
    if (apiUrl) {
      const baseWs = apiUrl.replace(/^http:\/\//, "ws://").replace(/^https:\/\//, "wss://");
      const cleanBase = baseWs.replace(/\/+$/, "");
      wsUrl = `${cleanBase}/ws/auction/${tournamentId}`;
    } else {
      wsUrl = `${wsProtocol}//phoenix-legends.onrender.com/api/ws/auction/${tournamentId}`;
    }

    const currentUser = userRef.current;
    const usernameParam = currentUser?.username || currentUser?.name || currentUser?.game_id || "";
    const queryParts: string[] = [];
    if (accessToken) queryParts.push(`token=${encodeURIComponent(accessToken)}`);
    if (usernameParam) queryParts.push(`username=${encodeURIComponent(usernameParam)}`);
    const queryStr = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
    wsUrl = `${wsUrl}${queryStr}`;

    try {
      const ws = new WebSocket(wsUrl);
      socketRef.current = ws;

      ws.onopen = () => {
        isConnectingRef.current = false;
        if (!isMountedRef.current) return;
        setConnectionStatus("connected");
        reconnectAttemptRef.current = 0;
        lastMessageReceivedAtRef.current = Date.now();

        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
        if (pingTimeoutCheckRef.current) clearInterval(pingTimeoutCheckRef.current);
        if (pongTimeoutRef.current) clearTimeout(pongTimeoutRef.current);

        // Heartbeat every 25s
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: "ping", action: "PING" }));
            } catch {}

            // Expect a pong or any server activity within 12s, otherwise reconnect if prolonged silence (>40s)
            if (pongTimeoutRef.current) clearTimeout(pongTimeoutRef.current);
            pongTimeoutRef.current = setTimeout(() => {
              if (ws.readyState === WebSocket.OPEN) {
                const gap = Date.now() - lastMessageReceivedAtRef.current;
                if (gap > 40000) {
                  console.warn(
                    `[LiveAuction] Unanswered ping and prolonged silence (${Math.round(
                      gap / 1000
                    )}s). Reconnecting.`
                  );
                  try {
                    ws.close(4001, "Heartbeat timeout");
                  } catch {}
                }
              }
            }, 12000);
          }
        }, 25000);

        // Zombie socket detection: check every 10s, force close only if >45s without any server message
        pingTimeoutCheckRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            const gap = Date.now() - lastMessageReceivedAtRef.current;
            if (gap > 45000) {
              console.warn(
                `[LiveAuction] Zombie socket detected (${Math.round(gap / 1000)}s silence). Force-closing.`
              );
              try {
                ws.close(4002, "Zombie timeout");
              } catch {}
            }
          }
        }, 10000);
      };

      ws.onmessage = (event) => {
        lastMessageReceivedAtRef.current = Date.now();
        if (pongTimeoutRef.current) {
          clearTimeout(pongTimeoutRef.current);
          pongTimeoutRef.current = null;
        }
        if (!isMountedRef.current) return;
        try {
          const msg = JSON.parse(event.data);
          handleWsMessageRef.current?.(msg);
        } catch (e) {
          console.error("[LiveAuction] Error parsing WS message:", e);
        }
      };

      ws.onerror = () => {
        console.warn("[LiveAuction] WS error event observed.");
      };

      ws.onclose = (event) => {
        isConnectingRef.current = false;
        console.log(
          `[LiveAuction] WebSocket closed (code: ${event.code}, reason: "${event.reason || "none"}")`
        );
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
        if (pingTimeoutCheckRef.current) clearInterval(pingTimeoutCheckRef.current);
        if (pongTimeoutRef.current) clearTimeout(pongTimeoutRef.current);
        if (!isMountedRef.current) return;

        setConnectionStatus("connecting");
        if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
        const attempt = reconnectAttemptRef.current;
        const delayMs = Math.min(1000 * Math.pow(1.5, attempt), 10000);
        reconnectAttemptRef.current += 1;
        reconnectTimeoutRef.current = setTimeout(() => {
          if (isMountedRef.current) {
            connectWebSocket();
          }
        }, delayMs);
      };
    } catch (e) {
      isConnectingRef.current = false;
      console.error("[LiveAuction] Failed to instantiate WS:", e);
      if (isMountedRef.current) {
        setConnectionStatus("connecting");
        if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
        const attempt = reconnectAttemptRef.current;
        const delayMs = Math.min(1000 * Math.pow(1.5, attempt), 10000);
        reconnectAttemptRef.current += 1;
        reconnectTimeoutRef.current = setTimeout(() => {
          if (isMountedRef.current) {
            connectWebSocket();
          }
        }, delayMs);
      }
    }
  }, [tournamentId, accessToken]);

  // Initial WebSocket lifecycle - strictly keyed on primitive tournamentId and accessToken
  useEffect(() => {
    isMountedRef.current = true;
    connectWebSocket();

    return () => {
      isMountedRef.current = false;
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (pingTimeoutCheckRef.current) clearInterval(pingTimeoutCheckRef.current);
      if (pongTimeoutRef.current) clearTimeout(pongTimeoutRef.current);
      if (socketRef.current) {
        try {
          socketRef.current.close(1000, "Component unmounted");
        } catch {}
        socketRef.current = null;
      }
    };
  }, [tournamentId, accessToken, connectWebSocket]);

  // Tab-visibility and network reconnection listener
  useEffect(() => {
    const onVisibilityChange = async () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        return;
      }

      const hiddenDuration = hiddenAtRef.current > 0 ? Date.now() - hiddenAtRef.current : 0;
      hiddenAtRef.current = 0;

      // Check if socket is disconnected or silent for >35s
      const isSocketDead =
        !socketRef.current ||
        socketRef.current.readyState !== WebSocket.OPEN ||
        Date.now() - lastMessageReceivedAtRef.current > 35000;

      // If hidden for >10s or socket appears dead, refresh REST state
      if (hiddenDuration > 10000 || isSocketDead) {
        try {
          const stateData = await auctionApi.getAuctionState(tournamentId);
          if (stateData) {
            setRoomState((prev) => ({
              ...prev,
              ...stateData,
              franchises:
                stateData.franchises && stateData.franchises.length > 0
                  ? stateData.franchises
                  : prev?.franchises || [],
              sold_players: stateData.sold_players || prev?.sold_players || [],
            }));
          }
        } catch (err) {
          console.warn("[LiveAuction] REST sync on resume failed:", err);
        }
      }

      // Only reconnect if socket is actually closed / not open
      if (isSocketDead) {
        reconnectAttemptRef.current = 0;
        connectWebSocket();
      }
    };

    const onOnline = () => {
      if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
        reconnectAttemptRef.current = 0;
        connectWebSocket();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", onOnline);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", onOnline);
    };
  }, [tournamentId, connectWebSocket]);

  // Actions to send via WebSocket
  const sendWsAction = (action: string, payload: Record<string, any> = {}) => {
    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      setBannerNotice("⚠️ Reconnecting to live floor, please wait...");
      return;
    }
    try {
      socketRef.current.send(JSON.stringify({ action, ...payload }));
    } catch (err) {
      console.error("[LiveAuction] Failed to send WS message:", err);
    }
  };

  // Active player on block details
  const activePlayer = roomState?.current_player;
  const currentBid = roomState?.current_bid || 0;
  const highestFranchise = roomState?.highest_bidder_franchise;

  // Real-time calculated next required bid based on IPL dynamic rules
  const nextCalculatedBid = useMemo(() => {
    if (!activePlayer) return 0.20;
    if (!currentBid || currentBid <= 0) {
      return Number(activePlayer.base_price) || 0.20;
    }
    return calculateNextBid(currentBid, activePlayer.base_price || 0.20);
  }, [activePlayer, currentBid]);

  // Determine effective franchise for Boss Admin or Captain
  const effectiveFranchise = useMemo(() => {
    const franchises = roomState?.franchises || [];
    if (franchises.length === 0) return null;

    if (isBoss) {
      if (selectedAdminFranchiseId) {
        const found = franchises.find((f) => f.id === selectedAdminFranchiseId);
        if (found) return found;
      }
      if (user) {
        const owned = franchises.find((f) => f.owner_id === user.id);
        if (owned) return owned;
      }
      if (myFranchise) {
        const live = franchises.find((f) => f.id === myFranchise.id);
        if (live) return live;
      }
      return franchises[0];
    }

    // Captain (regular admin or executive): strictly their assigned franchise
    if (!hasExecutivePrivilege) return null;

    if (user) {
      const owned = franchises.find((f) => f.owner_id === user.id);
      if (owned) return owned;
    }
    if (myFranchise) {
      const live = franchises.find((f) => f.id === myFranchise.id);
      if (live) return live;
      return myFranchise;
    }
    return null;
  }, [roomState?.franchises, isBoss, hasExecutivePrivilege, selectedAdminFranchiseId, myFranchise, user]);

  // Real-time check if current user's franchise holds the leading bid
  const isHighestBidder = Boolean(
    effectiveFranchise?.id &&
    highestFranchise?.id &&
    highestFranchise.id === effectiveFranchise.id &&
    currentBid > 0
  );

  // Determine whether current user can submit a bid
  const canBid = useMemo(() => {
    if (isUserSpectator) return false;
    if (!activePlayer || activePlayer.auction_status === "SOLD") return false;
    if (!effectiveFranchise) return false;
    // Cannot bid against self if already highest bidder and lot has active bids
    if (isHighestBidder) return false;
    // Check purse balance
    return (effectiveFranchise.purse_balance || 0) >= nextCalculatedBid;
  }, [isUserSpectator, activePlayer, effectiveFranchise, isHighestBidder, nextCalculatedBid]);

  // Place Bid (Boss Admin or Captain)
  const handlePlaceBid = () => {
    if (!activePlayer) {
      alert("No player is currently on the auction block.");
      return;
    }
    if (!canBid) return;

    const payload: { action: string; amount: number; franchise_id?: number } = {
      action: "PLACE_BID",
      amount: nextCalculatedBid,
    };
    if (effectiveFranchise?.id) {
      payload.franchise_id = effectiveFranchise.id;
    }
    sendWsAction("PLACE_BID", payload);
  };

  // Host: Toggle Timer Pause/Resume (Boss Admin only)
  const handleToggleTimerPause = async () => {
    if (!isBoss) return;
    if (roomState?.timer_phase === "paused") {
      sendWsAction("RESUME_TIMER");
      try {
        await auctionApi.resumeAuctionTimer(tournamentId);
      } catch (e) {
        console.warn("[LiveAuction] REST resume error:", e);
      }
    } else {
      sendWsAction("PAUSE_TIMER");
      try {
        await auctionApi.pauseAuctionTimer(tournamentId);
      } catch (e) {
        console.warn("[LiveAuction] REST pause error:", e);
      }
    }
  };

  // Host: Start Player on block (Boss Admin only)
  const handleStartPlayer = async () => {
    if (!isBoss) return;
    if (!selectedQueuePlayerId) {
      alert("Please select a player to bring to the auction block.");
      return;
    }
    const regId = Number(selectedQueuePlayerId);
    setSelectedQueuePlayerId("");
    sendWsAction("START_PLAYER", { registration_id: regId });
    try {
      await auctionApi.startLot(tournamentId, regId);
    } catch (e) {
      console.warn("[LiveAuction] REST start-lot error:", e);
    }
  };

  // Host: Strike Gavel (Boss Admin only)
  const handleStrikeGavel = async () => {
    if (!isBoss) return;
    const nextStrike = gavelStrikeCount >= 2 ? 1 : gavelStrikeCount + 1;
    sendWsAction("GAVEL_STRIKE", { count: nextStrike });
    try {
      await auctionApi.strikeGavel(tournamentId, nextStrike);
    } catch (e) {
      console.warn("[LiveAuction] REST strike-gavel error:", e);
    }
  };

  // Host: Mark Sold (Boss Admin only)
  const handleMarkSold = async () => {
    if (!isBoss) return;
    if (!highestFranchise) {
      alert("No bids placed yet. Cannot sell player.");
      return;
    }
    sendWsAction("MARK_SOLD");
    try {
      await auctionApi.markSold(tournamentId);
    } catch (e) {
      console.warn("[LiveAuction] REST mark-sold error:", e);
    }
  };

  // Host: Mark Unsold (Boss Admin only)
  const handleMarkUnsold = async () => {
    if (!isBoss) return;
    sendWsAction("MARK_UNSOLD");
    try {
      await auctionApi.markUnsold(tournamentId);
    } catch (e) {
      console.warn("[LiveAuction] REST mark-unsold error:", e);
    }
  };

  // Host: Reset Timer (Boss Admin only)
  const handleResetTimer = async () => {
    if (!isBoss) return;
    sendWsAction("RESET_TIMER");
    setBannerNotice("Timer reset to opening window.");
    try {
      await auctionApi.resetAuctionTimer(tournamentId);
    } catch (e) {
      console.warn("[LiveAuction] REST reset timer error:", e);
    }
  };


  // Spawn visual crowd reaction
  const handleAddReaction = (emoji: string) => {
    const id = Date.now() + Math.random();
    const x = Math.floor(Math.random() * 80) + 10;
    setReactions((prev) => [...prev, { id, emoji, x }]);
    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2000);
  };

  // Tier Styling Tokens
  const tierConfig = useMemo(() => {
    const tier = activePlayer?.auction_tier || "COMMON";
    switch (tier) {
      case "LEGENDARY":
        return {
          glow: "shadow-[0_0_50px_rgba(245,158,11,0.35)] border-amber-500/60 bg-gradient-to-b from-amber-950/40 via-[#13110d] to-[#0a0a0d]",
          badge: "bg-gradient-to-r from-amber-500 to-yellow-400 text-black shadow-amber-500/40",
          text: "text-amber-400",
          ring: "stroke-amber-400",
        };
      case "EPIC":
        return {
          glow: "shadow-[0_0_50px_rgba(168,85,247,0.35)] border-purple-500/60 bg-gradient-to-b from-purple-950/40 via-[#110d18] to-[#0a0a0d]",
          badge: "bg-gradient-to-r from-purple-500 to-indigo-500 text-white shadow-purple-500/40",
          text: "text-purple-400",
          ring: "stroke-purple-400",
        };
      case "SURPRISE":
        return {
          glow: "shadow-[0_0_50px_rgba(244,63,94,0.35)] border-rose-500/60 bg-gradient-to-b from-rose-950/40 via-[#180d12] to-[#0a0a0d]",
          badge: "bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-rose-500/40",
          text: "text-rose-400",
          ring: "stroke-rose-400",
        };
      default:
        return {
          glow: "shadow-[0_0_40px_rgba(16,185,129,0.25)] border-emerald-500/40 bg-gradient-to-b from-emerald-950/30 via-[#0d1411] to-[#0a0a0d]",
          badge: "bg-gradient-to-r from-emerald-500 to-teal-400 text-black shadow-emerald-500/30",
          text: "text-emerald-400",
          ring: "stroke-emerald-400",
        };
    }
  }, [activePlayer?.auction_tier]);

  return (
    <div className="relative min-h-screen bg-[#07070a] text-white selection:bg-amber-500 selection:text-black">
      {/* Floating Reactions Container */}
      <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
        {reactions.map((r) => (
          <div
            key={r.id}
            style={{ left: `${r.x}%` }}
            className="absolute bottom-16 text-3xl animate-bounce"
          >
            {r.emoji}
          </div>
        ))}
      </div>


      {/* Top Esports Broadcast Bar */}
      <header className="sticky top-0 z-40 border-b border-neutral-800/80 bg-[#0a0a0f]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link
              href={`/tournaments/${tournamentId}`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-900/80 text-neutral-400 transition-colors hover:border-neutral-700 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-2.5 w-2.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
                </span>
                <h1 className="text-sm font-black uppercase tracking-wider font-display sm:text-base">
                  {tournament?.title || "IPL Auction Room"}
                </h1>
                <span className="hidden rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-400 sm:inline-block">
                  Live Bidding Floor
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Official Real-Time WebSocket Auction &bull; Zero-Latency Dynamic Bidding
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Spectator Count & Boss Admin Interactive Viewer Dropdown */}
            <div className="relative">
              <div
                id="spectators-badge"
                onClick={isBoss ? () => setIsSpectatorsDropdownOpen((v) => !v) : undefined}
                className={`flex items-center gap-1.5 rounded-full border border-neutral-800 bg-neutral-900/90 px-3 py-1 text-xs font-semibold text-neutral-300 transition-all ${isBoss
                    ? "cursor-pointer hover:border-amber-500/60 hover:text-white select-none ring-1 ring-amber-500/20 shadow-[0_0_15px_rgba(245,158,11,0.15)]"
                    : ""
                  }`}
                title={isBoss ? "Click to view active spectators list" : undefined}
              >
                <Eye className="h-3.5 w-3.5 text-emerald-400" />
                <span>{spectatorCount} Spectators</span>
                {isBoss && (
                  <ChevronDown
                    className={`h-3 w-3 text-neutral-400 transition-transform ${isSpectatorsDropdownOpen ? "rotate-180 text-amber-400" : ""
                      }`}
                  />
                )}
              </div>

              {/* Boss Admin-only Spectators Dropdown */}
              {isBoss && isSpectatorsDropdownOpen && (
                <div
                  id="spectators-dropdown-menu"
                  className="absolute right-0 mt-2 w-64 rounded-2xl border border-neutral-800 bg-[#0e0e14]/98 p-3 shadow-2xl backdrop-blur-2xl z-50 animate-in fade-in zoom-in-95"
                >
                  <div className="flex items-center justify-between border-b border-neutral-800 pb-2 mb-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" />
                      Active Viewers ({viewersList.length || spectatorCount})
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsSpectatorsDropdownOpen(false)}
                      className="text-neutral-500 hover:text-white text-xs p-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 scrollbar-thin scrollbar-thumb-neutral-800">
                    {viewersList.length === 0 ? (
                      <p className="text-[11px] text-neutral-500 italic py-1 text-center">
                        No active viewers recorded
                      </p>
                    ) : (
                      viewersList.map((viewerName, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-lg bg-neutral-900/60 px-2.5 py-1.5 text-xs text-neutral-200 border border-neutral-800/50"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                            <span className="truncate font-medium">{viewerName}</span>
                          </div>
                          <span className="text-[9px] font-bold text-neutral-500 uppercase tracking-widest">
                            Live
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Connection Status Pill */}
            <div
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold border ${connectionStatus === "connected"
                  ? "border-emerald-500/30 bg-emerald-950/60 text-emerald-400"
                  : "border-amber-500/30 bg-amber-950/60 text-amber-400"
                }`}
            >
              <Radio className="h-3 w-3 animate-pulse" />
              <span className="hidden sm:inline">
                {connectionStatus === "connected" ? "SYNCED" : "CONNECTING"}
              </span>
            </div>

            {/* Audio Toggle Button */}
            <button
              type="button"
              onClick={toggleSound}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all cursor-pointer ${
                soundEnabled
                  ? "border-neutral-800 bg-neutral-900/80 text-neutral-300 hover:text-white hover:border-amber-500/50"
                  : "border-red-500/30 bg-red-950/40 text-red-400 hover:border-red-500"
              }`}
              title={soundEnabled ? "Mute Auction Sound Effects" : "Unmute Auction Sound Effects"}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            {/* Admin Console Trigger (Boss Admin only) */}
            {isBoss && tournament && (
              <button
                onClick={() => setIsAdminModalOpen(true)}
                className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-400 shadow-lg shadow-amber-500/10 transition-all hover:bg-amber-500/20"
              >
                <Settings className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Admin Console</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Dynamic Auction Announcement Banner */}
      {bannerNotice && (
        <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 px-4 py-2 text-center text-xs font-black tracking-wider text-black shadow-lg animate-fade-in">
          {bannerNotice}
        </div>
      )}

      {/* Main Theater Mode Stage */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Horizontal Franchise Purses Strip */}
        {roomState?.franchises && roomState.franchises.length > 0 && (
          <div className="mb-6 rounded-2xl border border-neutral-800/80 bg-[#0d0d14]/90 p-3.5 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between mb-2.5 px-1">
              <div className="flex items-center gap-2">
                <Coins className="h-4 w-4 text-emerald-400" />
                <span className="text-xs font-black uppercase tracking-wider text-neutral-300">
                  Franchise Purses ({roomState.franchises.length})
                </span>
              </div>
              <span className="text-[10px] text-neutral-500 font-mono">
                Real-Time Floor Cap
              </span>
            </div>

            <div className="flex items-center gap-3 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-neutral-800">
              {roomState.franchises.map((f) => {
                const isLeading = highestFranchise && highestFranchise.id === f.id && currentBid > 0;
                const isEffective = effectiveFranchise && effectiveFranchise.id === f.id;
                return (
                  <div
                    key={f.id}
                    className={`flex items-center gap-3 shrink-0 rounded-xl px-3.5 py-2.5 transition-all ${
                      isLeading
                        ? "border-2 border-amber-500 bg-amber-500/10 shadow-[0_0_20px_rgba(245,158,11,0.25)]"
                        : isEffective
                          ? "border border-amber-500/50 bg-neutral-900/90 ring-1 ring-amber-500/20"
                          : "border border-neutral-800 bg-neutral-900/50 hover:border-neutral-700"
                    }`}
                  >
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-lg font-mono text-xs font-black shrink-0 ${
                        isLeading
                          ? "bg-amber-500 text-black shadow-lg shadow-amber-500/40"
                          : "bg-neutral-800 text-amber-400 border border-neutral-700"
                      }`}
                    >
                      {f.team_short_code}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white truncate max-w-[130px]">
                          {f.team_name}
                        </span>
                        {isLeading && (
                          <span className="rounded bg-amber-500 px-1 py-0.2 text-[8px] font-black uppercase tracking-wider text-black">
                            Leading
                          </span>
                        )}
                        {isEffective && !isLeading && (
                          <span className="rounded bg-neutral-800 border border-neutral-700 px-1 py-0.2 text-[8px] font-bold uppercase tracking-wider text-neutral-300">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] mt-0.5">
                        <span className="font-mono font-black text-emerald-400">
                          ₹{Number(f.purse_balance).toFixed(2)} Cr
                        </span>
                        <span className="text-neutral-500">&bull;</span>
                        <span className="text-neutral-400">
                          Squad: {f.players_count || 0}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* ================================================================= */}
          {/* CENTER STAGE: Player on the Block (7 Columns on Desktop) */}
          {/* ================================================================= */}
          <div className="lg:col-span-7 space-y-6">
            <div
              className={`relative overflow-hidden rounded-2xl border p-6 sm:p-8 transition-all duration-500 ${tierConfig.glow}`}
            >
              {/* Radial Stadium Lighting Effect */}
              <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />
              <div className="pointer-events-none absolute -left-20 -bottom-20 h-64 w-64 rounded-full bg-orange-600/10 blur-3xl" />

              {/* Status Header & Live Countdown Bar */}
              <div className="border-b border-neutral-800/80 pb-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Flame className="h-5 w-5 text-amber-500 animate-pulse" />
                    <span className="text-xs font-bold uppercase tracking-widest text-neutral-400">
                      {activePlayer ? "CURRENT LOT ON STAGE" : "WAITING FOR NEXT LOT"}
                    </span>
                  </div>

                  {/* Countdown Badge if lot is active */}
                  {activePlayer && roomState?.auto_timer_enabled !== false && (
                    <div
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-mono font-black ${
                        roomState?.timer_phase === "paused"
                          ? "border border-yellow-500/40 bg-yellow-500/10 text-yellow-400 shadow-lg shadow-yellow-500/10"
                          : timerSecondsLeft <= 10
                            ? "border border-red-500/60 bg-red-950/60 text-red-400 animate-pulse shadow-lg shadow-red-500/20"
                            : timerSecondsLeft <= 15
                              ? "border border-amber-500/50 bg-amber-950/50 text-amber-400"
                              : "border border-emerald-500/40 bg-emerald-950/40 text-emerald-400"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {roomState?.timer_phase === "paused"
                          ? "PAUSED"
                          : `00:${String(timerSecondsLeft).padStart(2, "0")}`}
                      </span>
                    </div>
                  )}
                </div>

                {/* Broadcast-ready animated countdown bar */}
                {activePlayer && roomState?.auto_timer_enabled !== false && roomState?.timer_phase && roomState.timer_phase !== "idle" && (
                  <div className="mt-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider">
                      <span
                        className={`flex items-center gap-1.5 ${
                          roomState.timer_phase === "paused"
                            ? "text-yellow-400"
                            : timerSecondsLeft <= 10
                              ? "text-red-400 animate-pulse"
                              : timerSecondsLeft <= 15
                                ? "text-amber-400"
                                : "text-emerald-400"
                        }`}
                      >
                        {roomState.timer_phase === "paused"
                          ? "⏸ Auto-Timer Paused By Host"
                          : roomState.timer_phase === "opening_bid"
                            ? "Opening Bid Window (Auto-Unsold on Expiry)"
                            : "Thinking / Counter-Bid Window (Auto-Sold on Expiry)"}
                      </span>
                      <span className="font-mono text-xs font-black text-neutral-400">
                        {timerSecondsLeft}s remaining
                      </span>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-900 border border-neutral-800">
                      <div
                        className={`h-full transition-all duration-300 ease-linear rounded-full ${
                          roomState.timer_phase === "paused"
                            ? "bg-yellow-500"
                            : timerSecondsLeft <= 10
                              ? "bg-gradient-to-r from-red-600 via-rose-500 to-red-600 animate-pulse"
                              : timerSecondsLeft <= 15
                                ? "bg-gradient-to-r from-amber-500 to-orange-500"
                                : "bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-500"
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.max(
                              0,
                              (timerSecondsLeft /
                                ((roomState.timer_phase === "opening_bid"
                                  ? roomState.no_bid_unsold_seconds || 30
                                  : roomState.bid_gap_seconds || 60) || 60)) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Player Card Details - Ultimate Team Style */}
              {activePlayer ? (
                <div className="mt-6 flex flex-col items-center text-center">
                  <PlayerCard
                    player={activePlayer}
                    currentBid={currentBid}
                    highestFranchise={highestFranchise}
                    className="w-full max-w-sm mb-4"
                  />

                  {/* Leading Franchise Highlight */}
                  {highestFranchise ? (
                    <div className="mt-6 flex items-center gap-3 rounded-full border border-neutral-800 bg-neutral-900/80 px-5 py-2.5 shadow-xl">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 font-mono text-xs font-black text-black">
                        {highestFranchise.team_short_code}
                      </div>
                      <div className="text-left">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                          Current Highest Bidder
                        </span>
                        <span className="text-sm font-black text-white">
                          {highestFranchise.team_name}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-6 text-xs text-neutral-500 italic">
                      No bids submitted yet &bull; Starting price is ₹{activePlayer.base_price} Cr
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-neutral-800 bg-neutral-900/50 text-neutral-600">
                    <Gavel className="h-8 w-8" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-neutral-300">
                    The Auction Block is Quiet
                  </h3>
                  <p className="mt-1 text-xs text-neutral-500 max-w-sm">
                    {isAdmin
                      ? "Select a player from the queue below to start the next auction lot."
                      : "Waiting for the auction host to bring the next player to the block."}
                  </p>
                </div>
              )}
            </div>

            {/* =============================================================== */}
            {/* CONDITIONAL CONTROLS PANEL */}
            {/* =============================================================== */}
            <div className="rounded-2xl border border-neutral-800 bg-[#0f0f14] p-5 shadow-xl">
              {/* BIDDING CONTROLS: Available to Boss Admin OR Active Franchise Captains */}
              {(isBoss || isUserCaptain) ? (
                <div className="space-y-4">
                  <div className="flex flex-col gap-2 border-b border-neutral-800/80 pb-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2.5">
                      <Shield className="h-4 w-4 text-amber-400" />
                      <span className="text-xs font-black uppercase tracking-wider text-neutral-300">
                        {effectiveFranchise ? (
                          <>
                            {effectiveFranchise.team_name} ({effectiveFranchise.team_short_code})
                          </>
                        ) : (
                          "Franchise Captain"
                        )}
                      </span>
                      {isBoss ? (
                        <span className="rounded-full bg-red-950/80 border border-red-500/40 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-red-400">
                          Boss Admin
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-500/20 border border-amber-500/50 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-amber-300">
                          Franchise Captain
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {!isBoss && isUserCaptain && effectiveFranchise && (
                        <div className="flex items-center gap-1.5 text-xs text-amber-300 font-bold">
                          <span>Bidding as Captain: {effectiveFranchise.team_name}</span>
                          <span className="text-neutral-500">|</span>
                        </div>
                      )}
                      {/* Boss Admin Proxy Bidding: Switcher with live balance */}
                      {isBoss && roomState?.franchises && roomState.franchises.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] uppercase font-bold text-neutral-400">
                            Bid On Behalf Of:
                          </span>
                          <select
                            value={effectiveFranchise?.id || ""}
                            onChange={(e) =>
                              setSelectedAdminFranchiseId(
                                e.target.value ? parseInt(e.target.value, 10) : null
                              )
                            }
                            className="rounded-lg border border-amber-500/40 bg-neutral-900 px-2.5 py-1 text-xs font-bold text-white focus:border-amber-500 focus:outline-none"
                          >
                            {roomState.franchises.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.team_short_code} ({f.team_name}) &bull; ₹{Number(f.purse_balance).toFixed(2)} Cr
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="flex items-center gap-1 font-mono text-xs font-black text-emerald-400">
                        <Coins className="h-3.5 w-3.5" />
                        <span>Purse: ₹{effectiveFranchise?.purse_balance?.toFixed(2) || "0.00"} Cr</span>
                      </div>
                    </div>
                  </div>

                  {/* Giant Tactile BID Button */}
                  <button
                    type="button"
                    onClick={handlePlaceBid}
                    disabled={!canBid}
                    className={`group relative flex w-full flex-col items-center justify-center rounded-2xl py-5 transition-all duration-200 active:scale-[0.98] ${canBid
                        ? "bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 text-black font-black shadow-[0_0_35px_rgba(245,158,11,0.4)] hover:brightness-110 cursor-pointer"
                        : "bg-neutral-800/60 text-neutral-500 border border-neutral-700/50 cursor-not-allowed opacity-60"
                      }`}
                  >
                    <span className="text-xs font-black uppercase tracking-widest opacity-80">
                      {!activePlayer
                        ? "LOT NOT ACTIVE"
                        : isHighestBidder
                          ? "YOU HOLD THE HIGHEST BID"
                          : effectiveFranchise && (effectiveFranchise.purse_balance || 0) < nextCalculatedBid
                            ? "INSUFFICIENT PURSE BALANCE"
                            : currentBid === 0
                              ? "SUBMIT OPENING BID"
                              : "TAP TO SUBMIT COUNTER-BID"}
                    </span>
                    <span className="mt-1 font-mono text-3xl font-black tracking-tight sm:text-4xl">
                      BID ₹{nextCalculatedBid.toFixed(2)} Cr
                    </span>
                    <span className="text-[10px] font-semibold opacity-70 mt-1">
                      {currentBid > 0
                        ? `Current Bid: ₹${currentBid.toFixed(2)} Cr`
                        : `Opening Base: ₹${(activePlayer?.base_price || 0.20).toFixed(2)} Cr`} &bull; Dynamic Increment Rule Applied
                    </span>
                  </button>

                  {!canBid && activePlayer && (
                    <p className="text-center text-xs text-amber-400/80 flex items-center justify-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {!effectiveFranchise
                        ? (roomState?.franchises && roomState.franchises.length > 0
                            ? (isBoss ? "Select a franchise to bid on behalf of above." : "No franchise assigned to your account.")
                            : "No franchises registered in tournament.")
                        : (effectiveFranchise.purse_balance || 0) < nextCalculatedBid
                          ? `Insufficient purse balance (Available: ₹${effectiveFranchise.purse_balance?.toFixed(2)} Cr, Needed: ₹${nextCalculatedBid.toFixed(2)} Cr)`
                          : isHighestBidder
                            ? "You currently lead this lot."
                            : "Bidding not available at this moment."}
                    </p>
                  )}
                </div>
              ) : (
                /* SPECTATOR CONTROLS (Live Reactions Only - All Bidding & Host Controls Hidden) */
                <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
                  <div>
                    <span className="text-xs font-bold text-neutral-300 uppercase tracking-wider block">
                      Spectator Live Broadcast
                    </span>
                    <p className="text-[11px] text-neutral-500">
                      Live audience view &bull; React in real time to the bidding action!
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {["🔥", "👏", "💰", "⚡", "🤯"].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => handleAddReaction(emoji)}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-900/80 text-xl transition-all hover:scale-125 hover:border-amber-500/50 active:scale-95 cursor-pointer"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* HOST (Boss Admin) CONTROLS - Strictly visible to Boss Admin */}
              {isBoss && (
                <div className="mt-6 border-t border-neutral-800 pt-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                      <Gavel className="h-3.5 w-3.5" />
                      Host Stage Controls (Boss Admin)
                    </span>
                    <span className="text-[10px] text-neutral-500 font-mono">
                      Host Privilege Active
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Pull Player to Block */}
                    <div className="flex items-center gap-2">
                      <select
                        value={selectedQueuePlayerId}
                        onChange={(e) =>
                          setSelectedQueuePlayerId(
                            e.target.value ? parseInt(e.target.value, 10) : ""
                          )
                        }
                        className="w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs font-semibold text-white focus:border-amber-500 focus:outline-none"
                      >
                        <option value="">-- Next Player / Lot --</option>
                        {availablePlayers
                          .filter((p) => p.auction_status !== "SOLD")
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.player_name} ({p.auction_tier || "COMMON"} - ₹{Number(p.base_price).toFixed(2)} Cr)
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleStartPlayer}
                        className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-black hover:bg-amber-400 shrink-0 cursor-pointer"
                      >
                        Start Lot
                      </button>
                    </div>

                    {/* Stage Actions */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleStrikeGavel}
                        className="flex-1 rounded-xl border border-red-500/50 bg-red-950/40 py-2 text-xs font-bold text-red-300 hover:bg-red-900/40 cursor-pointer"
                      >
                        Strike Gavel ({gavelStrikeCount}/3)
                      </button>

                      <button
                        type="button"
                        onClick={handleMarkSold}
                        disabled={!highestFranchise}
                        className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-black uppercase text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                      >
                        Mark Sold
                      </button>

                      <button
                        type="button"
                        onClick={handleMarkUnsold}
                        className="rounded-xl border border-neutral-700 bg-neutral-800 px-3 py-2 text-xs font-medium text-neutral-300 hover:bg-neutral-700 cursor-pointer"
                        title="Mark player unsold"
                      >
                        Mark Unsold
                      </button>
                    </div>

                    {/* Server-Authoritative Timer Controls */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-800/80 sm:col-span-2">
                      <button
                        type="button"
                        onClick={handleToggleTimerPause}
                        disabled={!activePlayer}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                          roomState?.timer_phase === "paused"
                            ? "border-emerald-500/50 bg-emerald-950/60 text-emerald-400 hover:bg-emerald-900/60"
                            : "border-yellow-500/50 bg-yellow-950/40 text-yellow-300 hover:bg-yellow-900/40"
                        } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        {roomState?.timer_phase === "paused" ? (
                          <>
                            <Play className="h-3.5 w-3.5" />
                            <span>Resume Timer</span>
                          </>
                        ) : (
                          <>
                            <Pause className="h-3.5 w-3.5" />
                            <span>Pause Timer</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleResetTimer}
                        disabled={!activePlayer}
                        className="rounded-xl border border-neutral-700 bg-neutral-800/80 px-3 py-2 text-xs font-medium text-neutral-300 hover:bg-neutral-700 disabled:opacity-40 cursor-pointer"
                        title="Reset countdown timer for current lot"
                      >
                        Reset Timer
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsAdminModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-400 hover:bg-amber-500/20 cursor-pointer"
                        title="Open Timer Settings"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>Timer Settings</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ================================================================= */}
          {/* SIDEBAR: Live Ticker & Franchise Purses (5 Columns on Desktop) */}
          {/* ================================================================= */}
          <div className="lg:col-span-5 space-y-6">
            {/* LIVE BID TICKER */}
            <div className="rounded-2xl border border-neutral-800 bg-[#0d0d12] p-5 shadow-xl">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-amber-400" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-white">
                    Live Bidding Stream
                  </h3>
                </div>
                <span className="text-[10px] font-mono text-neutral-400">
                  {roomState?.bid_history?.length || 0} Bids Logged
                </span>
              </div>

              <div className="mt-4 flex max-h-64 flex-col gap-2.5 overflow-y-auto pr-1">
                {roomState?.bid_history && roomState.bid_history.length > 0 ? (
                  roomState.bid_history.map((bid, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-xl border border-neutral-800/80 bg-neutral-900/50 p-3 transition-colors hover:bg-neutral-800/40"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-neutral-800 font-mono text-[10px] font-bold text-amber-400">
                          {bid.team_short_code}
                        </span>
                        <div>
                          <div className="text-xs font-bold text-white">{bid.team_name}</div>
                          <span className="text-[10px] text-neutral-500 font-mono">
                            {bid.timestamp}
                          </span>
                        </div>
                      </div>
                      <div className="font-mono text-sm font-black text-amber-400">
                        ₹{Number(bid.amount).toFixed(2)} Cr
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-xs text-neutral-500">
                    Awaiting opening bid for this lot...
                  </div>
                )}
              </div>
            </div>

            {/* REAL-TIME SOLD PLAYERS PANEL */}
            <div className="rounded-2xl border border-neutral-800 bg-[#0d0d12] p-5 shadow-xl">
              <div className="flex flex-col gap-2 border-b border-neutral-800 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-400" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-white">
                    Sold Players ({roomState?.sold_players?.length || 0})
                  </h3>
                </div>

                {/* Quick Franchise Filter Dropdown */}
                {roomState?.franchises && roomState.franchises.length > 0 && (
                  <select
                    value={soldFranchiseFilter}
                    onChange={(e) => setSoldFranchiseFilter(e.target.value)}
                    className="rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-[11px] font-bold text-neutral-300 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="ALL">All Franchises ({roomState?.sold_players?.length || 0})</option>
                    {roomState.franchises.map((f) => {
                      const count = (roomState.sold_players || []).filter((sp) => sp.franchise_id === f.id).length;
                      return (
                        <option key={f.id} value={String(f.id)}>
                          {f.team_short_code} ({count})
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>

              <div className="mt-4 flex max-h-72 flex-col gap-2.5 overflow-y-auto pr-1">
                {filteredSoldPlayers.length > 0 ? (
                  filteredSoldPlayers.map((sp, idx) => (
                    <div
                      key={sp.player_id || sp.registration_id || idx}
                      className="flex items-center justify-between rounded-xl border border-neutral-800/80 bg-neutral-900/50 p-3 transition-colors hover:bg-neutral-800/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-black ${
                            sp.tier === "LEGENDARY"
                              ? "bg-amber-500/20 text-amber-400 border border-amber-500/40"
                              : sp.tier === "EPIC"
                                ? "bg-purple-500/20 text-purple-400 border border-purple-500/40"
                                : sp.tier === "SURPRISE"
                                  ? "bg-rose-500/20 text-rose-400 border border-rose-500/40"
                                  : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                          }`}
                        >
                          {sp.franchise_short_code || "IPL"}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-white truncate">
                              {sp.player_name}
                            </span>
                            <span className="rounded bg-neutral-800 px-1 py-0.2 text-[8px] font-bold uppercase tracking-wider text-neutral-400">
                              {sp.tier}
                            </span>
                          </div>
                          <div className="text-[10px] text-neutral-400 truncate">
                            Bought by <span className="font-semibold text-neutral-300">{sp.franchise_name}</span>
                            {sp.sold_at && (
                              <span className="text-neutral-500 font-mono ml-1.5">
                                &bull; {new Date(sp.sold_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 ml-2">
                        <div className="font-mono text-xs font-black text-emerald-400">
                          ₹{Number(sp.sold_price ?? sp.winning_bid ?? 0).toFixed(2)} Cr
                        </div>
                        <span className="rounded bg-emerald-950/80 border border-emerald-500/30 px-1 py-0.2 text-[8px] font-black uppercase text-emerald-400">
                          SOLD
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-xs text-neutral-500">
                    {soldFranchiseFilter === "ALL"
                      ? "No players sold yet in this auction."
                      : "No players acquired by this franchise yet."}
                  </div>
                )}
              </div>
            </div>

            {/* FRANCHISE PURSE LEADERBOARD */}
            <div className="rounded-2xl border border-neutral-800 bg-[#0d0d12] p-5 shadow-xl">
              <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                <div className="flex items-center gap-2">
                  <Coins className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-white">
                    Franchise Purses ({roomState?.franchises?.length || 0})
                  </h3>
                </div>
                <span className="text-[10px] text-neutral-400">Real-Time Sync</span>
              </div>

              <div className="mt-4 space-y-3 max-h-72 overflow-y-auto pr-1">
                {roomState?.franchises && roomState.franchises.length > 0 ? (
                  roomState.franchises.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between rounded-xl border border-neutral-800/60 bg-neutral-900/40 p-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-800 font-mono text-xs font-black text-amber-400">
                          {f.team_short_code}
                        </div>
                        <div>
                          <span className="text-xs font-bold text-white block">
                            {f.team_name}
                          </span>
                          <span className="text-[10px] text-neutral-400">
                            Squad: {f.players_count || 0} players
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="font-mono text-xs font-black text-emerald-400">
                          ₹{Number(f.purse_balance).toFixed(2)} Cr
                        </div>
                        <span className="text-[10px] text-neutral-500">
                          Cap: ₹{Number(f.initial_purse).toFixed(2)} Cr
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-xs text-neutral-500">
                    No franchises registered yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Admin Modal for Player Classification & Franchise Setup (Boss Admin Only) */}
      {isBoss && tournament && (
        <AuctionAdminModal
          isOpen={isAdminModalOpen}
          onClose={() => setIsAdminModalOpen(false)}
          tournament={tournament}
          onSuccess={() => loadInitialData()}
        />
      )}
    </div>
  );
}
