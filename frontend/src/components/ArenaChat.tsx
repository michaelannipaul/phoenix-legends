"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { ChatMessage } from "@/types";
import {
  MessageSquare,
  X,
  Send,
  Radio,
  Minimize2,
  Users,
  Shield,
  Award,
  Sparkles,
  LogIn,
} from "lucide-react";

export const ArenaChat: React.FC = () => {
  const { user, token, isAuthenticated, openAuthModal } = useAuth();
  const [isOpen, setIsOpen] = useState(false);

  // Live WebSocket Arena Chat States
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [connectionStatus, setConnectionStatus] = useState<
    "connected" | "connecting" | "disconnected"
  >("disconnected");
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [unreadLiveCount, setUnreadLiveCount] = useState(0);

  const socketRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Keep references to UI toggles to prevent unnecessary WebSocket teardowns and re-subscriptions
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  // Generate persistent spectator ID for unauthenticated visitors
  const [spectatorId] = useState(() => {
    if (typeof window !== "undefined") {
      let stored = sessionStorage.getItem("phoenix_spectator_id");
      if (!stored) {
        stored = "spectator_" + Math.random().toString(36).substring(2, 9);
        sessionStorage.setItem("phoenix_spectator_id", stored);
      }
      return stored;
    }
    return "spectator_anon";
  });

  const activeUserId = user?.id ? String(user.id) : spectatorId;

  // Scroll to bottom helper for live arena
  const scrollToBottom = useCallback((smooth = true) => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({
        behavior: smooth ? "smooth" : "auto",
      });
    }
  }, []);

  // Connect to live WebSocket and manage real-time presence channel subscription
  useEffect(() => {
    let isMounted = true;

    // Explicit cleanup helper to unsubscribe from channel and untrack presence
    const cleanupSubscription = () => {
      // 1. Cancel pending reconnection timers
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }

      // 2. Unsubscribe and untrack presence from channel
      if (socketRef.current) {
        const ws = socketRef.current;
        // Unbind event handlers so closing doesn't trigger spurious reconnects or errors
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;

        if (ws.readyState === WebSocket.OPEN) {
          try {
            // Send explicit unsubscribe and presence leave notification to the channel
            ws.send(
              JSON.stringify({
                type: "presence_leave",
                action: "unsubscribe",
                channel: "phoenix-arena-global",
                user_id: activeUserId,
              })
            );
          } catch {
            // Ignore if send fails during window tear-down
          }
          ws.close(1000, "Component unmounted / unsubscribed");
        } else if (ws.readyState === WebSocket.CONNECTING) {
          ws.close(1000, "Component unmounted before connection opened");
        }

        socketRef.current = null;
      }
    };

    // Close channel connection and notify backend immediately when page reloads or tab closes
    const handleBeforeUnload = () => {
      cleanupSubscription();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("beforeunload", handleBeforeUnload);
      window.addEventListener("pagehide", handleBeforeUnload);
    }

    const connectWebSocket = () => {
      // Clean up any stale or lingering connection first
      cleanupSubscription();

      if (!token) {
        setConnectionStatus("disconnected");
        return;
      }

      setConnectionStatus("connecting");

      const wsProtocol =
        typeof window !== "undefined" && window.location.protocol === "https:"
          ? "wss:"
          : "ws:";
      const wsUrl = `${wsProtocol}//phoenix-legends.onrender.com/api/chat/ws/${activeUserId}?token=${encodeURIComponent(token)}`;

      try {
        const ws = new WebSocket(wsUrl);
        socketRef.current = ws;

        ws.onopen = () => {
          if (!isMounted) {
            ws.close(1000, "Unmounted after connect");
            return;
          }
          setConnectionStatus("connected");
          // Track presence on the channel
          try {
            ws.send(
              JSON.stringify({
                type: "presence_join",
                action: "subscribe",
                channel: "phoenix-arena-global",
                user_id: activeUserId,
              })
            );
          } catch {
            // Silent catch
          }
        };

        ws.onmessage = (event) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(event.data);

            if (data.type === "init") {
              if (Array.isArray(data.history)) {
                setMessages(data.history);
              }
              if (typeof data.online_count === "number") {
                setOnlineCount(data.online_count);
              }
              setTimeout(() => scrollToBottom(false), 100);
            } else if (data.type === "presence" || typeof data.online_count === "number") {
              if (typeof data.online_count === "number") {
                setOnlineCount(data.online_count);
              }
            } else if (data.type === "message" || data.message) {
              const newMsg: ChatMessage = {
                id: data.id || Math.random().toString(36).substring(7),
                user_id: String(data.user_id || ""),
                username: data.username || "Competitor",
                role: data.role || "player",
                game_id: data.game_id,
                message: data.message || "",
                timestamp: data.timestamp || new Date().toISOString(),
              };

              setMessages((prev) => {
                if (prev.some((m) => m.id === newMsg.id)) return prev;
                return [...prev, newMsg];
              });

              // Increment unread count if chat is closed
              if (!isOpenRef.current) {
                setUnreadLiveCount((c) => c + 1);
              }

              setTimeout(() => scrollToBottom(true), 50);
            }
          } catch (e) {
            console.error("Failed to parse chat message:", e);
          }
        };

        ws.onclose = (event: WebSocketEventMap["close"]) => {
          if (!isMounted) return;
          setConnectionStatus("disconnected");
          // Don't auto-reconnect if client initiated clean closure (1000) or unauthorized (1008)
          if (event.code === 1008 || event.code === 1000 || !token) {
            return;
          }
          reconnectTimeoutRef.current = setTimeout(() => {
            if (isMounted) connectWebSocket();
          }, 4000);
        };

        ws.onerror = (err) => {
          console.warn("WebSocket error:", err);
          ws.close();
        };
      } catch (e) {
        console.error("Failed to instantiate WebSocket:", e);
        setConnectionStatus("disconnected");
        if (!token) return;
        reconnectTimeoutRef.current = setTimeout(() => {
          if (isMounted) connectWebSocket();
        }, 4000);
      }
    };

    connectWebSocket();

    // Explicit cleanup function on unmount / reload to unsubscribe and untrack presence
    return () => {
      isMounted = false;
      if (typeof window !== "undefined") {
        window.removeEventListener("beforeunload", handleBeforeUnload);
        window.removeEventListener("pagehide", handleBeforeUnload);
      }
      cleanupSubscription();
    };
  }, [activeUserId, token, scrollToBottom]);

  // Toggle chat opening
  const handleToggleChat = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        setUnreadLiveCount(0);
        setTimeout(() => scrollToBottom(false), 150);
      }
      return next;
    });
  };

  // Send message in Live Arena (WebSocket)
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      alert("Chat is currently reconnecting. Please wait a moment.");
      return;
    }

    const payload = {
      message: inputText.trim(),
      username: user?.name || user?.username || "Player",
      role: user?.role || "player",
      game_id: user?.game_id || "Competitor",
    };

    socketRef.current.send(JSON.stringify(payload));
    setInputText("");
    setTimeout(() => scrollToBottom(true), 50);
  };

  const formatTime = (isoString?: string) => {
    if (!isoString) return "";
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  const getRoleBadge = (role?: string) => {
    const normalized = (role || "player").toLowerCase();
    if (normalized === "admin") {
      return (
        <span className="inline-flex items-center gap-0.5 rounded bg-red-500/20 px-1.5 py-0.2 text-[9px] font-bold text-red-400 border border-red-500/30 uppercase tracking-wider">
          <Shield className="w-2.5 h-2.5" />
          Admin
        </span>
      );
    }
    if (normalized === "executive") {
      return (
        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.2 text-[9px] font-bold text-amber-300 border border-amber-500/30 uppercase tracking-wider">
          <Award className="w-2.5 h-2.5" />
          Exec
        </span>
      );
    }
    return null;
  };

  return (
    <>
      {/* Circular Floating Action Button (FAB) */}
      <button
        id="global-chat-trigger"
        onClick={handleToggleChat}
        aria-label={isOpen ? "Close Arena Chat" : "Open Arena Chat"}
        title={isOpen ? "Close Chat" : "Phoenix Arena Chat"}
        className={`fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full shadow-[0_4px_25px_rgba(255,85,0,0.45)] transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer ${
          isOpen
            ? "bg-[#181820] text-neutral-300 border border-[#2e2e38] hover:border-[#ff5500]/60 hover:text-white"
            : "bg-gradient-to-tr from-[#ff3300] via-[#ff5500] to-[#ff7700] text-white hover:shadow-[0_6px_35px_rgba(255,85,0,0.65)]"
        }`}
      >
        <div className="relative flex items-center justify-center">
          <MessageSquare className="w-6 h-6" />

          {/* Unread message count badge */}
          {unreadLiveCount > 0 && !isOpen && (
            <span className="absolute -top-2.5 -right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-black text-white ring-2 ring-[#0a0a0c] animate-bounce">
              {unreadLiveCount > 9 ? "9+" : unreadLiveCount}
            </span>
          )}

          {/* Connection status indicator dot */}
          {!isOpen && (
            <span
              className={`absolute -bottom-2 -right-2 h-3.5 w-3.5 rounded-full border-2 border-[#0a0a0c] ${
                connectionStatus === "connected"
                  ? "bg-emerald-400"
                  : connectionStatus === "connecting"
                  ? "bg-amber-400 animate-pulse"
                  : "bg-red-500"
              }`}
              title={`Connection: ${connectionStatus}`}
            />
          )}
        </div>
      </button>

      {/* Main Floating Chat Panel (Positioned above the FAB) */}
      {isOpen && (
        <div
          id="global-chatbox-panel"
          className="fixed bottom-24 right-4 sm:right-6 w-[92vw] sm:w-[400px] h-[560px] max-h-[calc(100vh-120px)] z-50 flex flex-col rounded-2xl border border-[#2a2a35] bg-[#0c0c11]/98 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.9),0_0_35px_rgba(255,85,0,0.22)] overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          {/* Top Header */}
          <div className="flex items-center justify-between border-b border-[#22222a] bg-[#121218]/95 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-[#ff3300] to-[#ff7700] text-white shadow-[0_0_12px_rgba(255,85,0,0.4)]">
                <Radio className="w-4 h-4 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-black tracking-wider text-white font-display uppercase">
                    Phoenix Arena
                  </h3>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${connectionStatus === "connected"
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                      : connectionStatus === "connecting"
                        ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                        : "bg-red-500/20 text-red-400 border border-red-500/30"
                      }`}
                  >
                    {connectionStatus}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-neutral-400">
                  <Users className="w-3 h-3 text-[#ff5500]" />
                  <span>{onlineCount} in channel</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setIsOpen(false)}
                title="Minimize Chat"
                className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                title="Close Chat"
                className="rounded-lg p-1.5 text-neutral-400 hover:bg-red-500/20 hover:text-red-400 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* LIVE ARENA FEED */}
          <>
              <div
                ref={chatContainerRef}
                className="flex-1 overflow-y-auto p-4 space-y-3.5 scrollbar-thin scrollbar-thumb-neutral-800 scrollbar-track-transparent"
              >
                {messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center text-neutral-500 px-4">
                    <Sparkles className="w-8 h-8 text-[#ff5500]/40 mb-2 animate-pulse" />
                    <p className="text-xs font-semibold text-neutral-400">
                      Welcome to the Phoenix Arena Live Chat!
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-1">
                      Connect with fellow FC & PES competitors. Share strategies, challenge rivals, and celebrate victories.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMe =
                      user &&
                      (String(user.id) === String(msg.user_id) ||
                        user.username === msg.username);
                    const roleBadge = getRoleBadge(msg.role);

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col text-xs transition-all ${isMe ? "items-end" : "items-start"
                          }`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-1">
                          <span
                            className={`font-bold ${isMe
                              ? "text-[#ff7722]"
                              : msg.role === "admin"
                                ? "text-red-400"
                                : msg.role === "executive"
                                  ? "text-amber-300"
                                  : "text-neutral-300"
                              }`}
                          >
                            {msg.username}
                          </span>
                          {roleBadge}
                          <span className="text-[10px] text-neutral-500">
                            {formatTime(msg.timestamp)}
                          </span>
                        </div>

                        <div
                          className={`max-w-[85%] rounded-xl px-3.5 py-2 text-xs break-words shadow-sm ${isMe
                            ? "bg-gradient-to-r from-[#ff4400] to-[#ff6600] text-white rounded-tr-none shadow-[0_2px_12px_rgba(255,85,0,0.3)]"
                            : msg.role === "admin"
                              ? "bg-[#181216] border border-red-500/40 text-neutral-100 rounded-tl-none"
                              : msg.role === "executive"
                                ? "bg-[#16141a] border border-amber-500/40 text-neutral-100 rounded-tl-none"
                                : "bg-[#15151c] border border-[#262630] text-neutral-200 rounded-tl-none"
                            }`}
                        >
                          {msg.message}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Live Arena Input */}
              <div className="border-t border-[#22222a] bg-[#101016]/95 p-3">
                {isAuthenticated ? (
                  <form onSubmit={handleSendMessage} className="flex items-center gap-2">
                    <input
                      type="text"
                      id="global-chat-input"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder="Drop a message in the arena..."
                      maxLength={500}
                      className="flex-1 rounded-xl border border-[#2a2a35] bg-[#161620] px-3.5 py-2 text-xs text-white placeholder-neutral-500 transition-colors focus:border-[#ff5500] focus:outline-none focus:ring-1 focus:ring-[#ff5500]"
                    />
                    <button
                      type="submit"
                      id="global-chat-send-btn"
                      disabled={!inputText.trim()}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#ff3300] to-[#ff6600] text-white shadow-md transition-all duration-200 hover:from-[#ff4411] hover:to-[#ff7711] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#2a2a35] bg-[#14141c] p-2.5">
                    <span className="text-[11px] text-neutral-400">
                      Spectator mode. Sign in to chat!
                    </span>
                    <button
                      type="button"
                      id="chat-signin-prompt-btn"
                      onClick={() => openAuthModal("login")}
                      className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#ff3300] to-[#ff6600] px-3 py-1.5 text-xs font-bold text-white shadow transition-all hover:scale-105 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      Sign In
                    </button>
                  </div>
                )}
              </div>
            </>
        </div>
      )}
    </>
  );
};

export default ArenaChat;
