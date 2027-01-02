"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  Suspense,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  User,
  UserRole,
  LoginPayload,
  SignupPayload,
  SignupResponse,
  VerifyOtpPayload,
  VerifyOtpResponse,
  AuthResponse,
} from "@/types";
import { authApi } from "@/lib/apiClient";

export interface DecodedToken {
  sub?: string;
  id?: number | string;
  role?: string;
  username?: string;
  email?: string;
  is_verified?: boolean;
  exp?: number;
  iat?: number;
  [key: string]: unknown;
}

/**
 * Safely decodes a standard JSON Web Token payload in the browser.
 */
export function parseJwt(token: string): DecodedToken | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      window
        .atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch (error) {
    console.error("[AuthContext] Failed to decode JWT:", error);
    return null;
  }
}

export interface AuthContextType {
  user: User | null;
  token: string | null;
  id: number | null;
  userId: number | null;
  role: UserRole | null;
  isAdmin: boolean;
  isExecutive: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAuthModalOpen: boolean;
  authModalMode: "login" | "signup";
  openAuthModal: (mode?: "login" | "signup" | "register") => void;
  closeAuthModal: () => void;
  setAuthModalMode: (mode: "login" | "signup" | "register") => void;
  login: (payload: LoginPayload) => Promise<AuthResponse>;
  signup: (payload: SignupPayload) => Promise<SignupResponse>;
  verifyOtp: (payload: VerifyOtpPayload) => Promise<VerifyOtpResponse>;
  logout: () => void;
  updateUser: (updatedUser: Partial<User>) => void;
  syncLiveProfile: (tokenOverride?: string | null) => Promise<User | null>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

/**
 * Route-dependent synchronization and unauthorized access guard component.
 * Rendered inside a Suspense boundary within AuthProvider to satisfy Next.js
 * static/partial prerendering requirements for usePathname().
 */
const AuthRouteSync: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, token, role, isLoading, syncLiveProfile } = useAuth();

  // Dynamic live profile re-fetch on route navigation
  useEffect(() => {
    const activeToken =
      typeof window !== "undefined" ? localStorage.getItem("phoenix_token") : null;
    if (activeToken) {
      syncLiveProfile(activeToken);
    }
  }, [pathname, syncLiveProfile]);

  // Route & response guard for demoted users: automatically redirect with notice
  useEffect(() => {
    if (!isLoading && token && user) {
      const isBoss = user.email === "aniruddhap626@gmail.com";
      const currentRole = (role || user.role || "player").toLowerCase();
      const isAdminUser = currentRole === "admin" || isBoss;

      if (pathname?.startsWith("/admin") && !isAdminUser) {
        if (typeof window !== "undefined") {
          sessionStorage.setItem("permission_notice", "Your access permissions have been updated.");
        }
        router.replace("/dashboard");
      } else if (pathname?.startsWith("/boss-admin") && !isBoss) {
        if (typeof window !== "undefined") {
          sessionStorage.setItem("permission_notice", "Your access permissions have been updated.");
        }
        router.replace("/dashboard");
      }
    }
  }, [isLoading, token, user, role, pathname, router]);

  // Handle 403 Forbidden event from API client: sync live profile and redirect if on restricted page
  useEffect(() => {
    const handleForbidden = async () => {
      const liveUser = await syncLiveProfile();
      const isBoss = liveUser?.email === "aniruddhap626@gmail.com";
      const liveRole = (liveUser?.role || "player").toLowerCase();
      const isAdminUser = liveRole === "admin" || isBoss;

      if (pathname?.startsWith("/admin") && !isAdminUser) {
        if (typeof window !== "undefined") {
          sessionStorage.setItem("permission_notice", "Your access permissions have been updated.");
        }
        router.replace("/dashboard");
      } else if (pathname?.startsWith("/boss-admin") && !isBoss) {
        if (typeof window !== "undefined") {
          sessionStorage.setItem("permission_notice", "Your access permissions have been updated.");
        }
        router.replace("/dashboard");
      }
    };

    window.addEventListener("phoenix-auth-forbidden", handleForbidden);
    return () => window.removeEventListener("phoenix-auth-forbidden", handleForbidden);
  }, [syncLiveProfile, pathname, router]);

  return null;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<number | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<"login" | "signup">("login");

  /**
   * Logs out user, purges tokens from localStorage, and clears state.
   */
  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setUserId(null);
    setUserRole(null);
    localStorage.removeItem("phoenix_token");
    localStorage.removeItem("phoenix_user");
  }, []);

  /**
   * Synchronizes user profile with the live database (/auth/me or /users/me).
   * Ensures instant upgrade/revoke of permissions without relying on cached data.
   */
  const syncLiveProfile = useCallback(
    async (tokenOverride?: string | null): Promise<User | null> => {
      const activeToken =
        tokenOverride ||
        (typeof window !== "undefined"
          ? localStorage.getItem("phoenix_token")
          : null);
      if (!activeToken) return null;

      try {
        const liveUser = await authApi.getMe();
        if (liveUser) {
          setUser(liveUser);
          setUserId(liveUser.id);
          const liveRole = (liveUser.role as UserRole) || "player";
          setUserRole(liveRole);
          try {
            localStorage.setItem("phoenix_user", JSON.stringify(liveUser));
          } catch {}
          return liveUser;
        }
      } catch (err: any) {
        if (err?.response?.status === 401) {
          logout();
        }
      }
      return null;
    },
    [logout]
  );

  // Synchronize session by reading and decoding JWT from localStorage on mount
  useEffect(() => {
    let activeStoredToken: string | null = null;
    try {
      const storedToken = localStorage.getItem("phoenix_token");
      const storedUser = localStorage.getItem("phoenix_user");

      if (storedToken) {
        const decoded = parseJwt(storedToken);

        // Verify token expiration
        if (decoded?.exp && Date.now() >= decoded.exp * 1000) {
          console.warn("[AuthContext] Stored session has expired. Clearing credentials.");
          localStorage.removeItem("phoenix_token");
          localStorage.removeItem("phoenix_user");
          setToken(null);
          setUser(null);
          setUserId(null);
          setUserRole(null);
        } else {
          activeStoredToken = storedToken;
          setToken(storedToken);

          // Extract user id and role from decoded JWT payload
          const extractedId = decoded?.id
            ? Number(decoded.id)
            : decoded?.sub
            ? Number(decoded.sub)
            : null;
          const extractedRole = (decoded?.role as UserRole) || "player";

          setUserId(extractedId);
          setUserRole(extractedRole);

          if (storedUser) {
            try {
              const parsedUser: User = JSON.parse(storedUser);
              setUser(parsedUser);
            } catch {
              if (extractedId) {
                setUser({
                  id: extractedId,
                  username: decoded?.username || "",
                  email: decoded?.email || "",
                  role: extractedRole,
                  is_active: true,
                  is_verified: decoded?.is_verified ?? false,
                });
              }
            }
          }
        }
      }
    } catch (err) {
      console.error("[AuthContext] Error restoring session:", err);
    } finally {
      setIsLoading(false);
    }

    // Immediately trigger live profile synchronization from live DB
    if (activeStoredToken) {
      syncLiveProfile(activeStoredToken);
    }

    // Handle force-logout broadcast from API client (e.g. on 401 response)
    const handleForceLogout = () => {
      setToken(null);
      setUser(null);
      setUserId(null);
      setUserRole(null);
    };

    window.addEventListener("phoenix-auth-logout", handleForceLogout);
    return () => {
      window.removeEventListener("phoenix-auth-logout", handleForceLogout);
    };
  }, [syncLiveProfile]);

  // Dynamic live profile re-fetch on window focus (throttled to at most once per 60s so form inputs stay smooth)
  useEffect(() => {
    let lastSyncedAt = Date.now();
    const handleFocus = () => {
      const now = Date.now();
      if (now - lastSyncedAt < 60_000) return;
      lastSyncedAt = now;
      const activeToken =
        typeof window !== "undefined" ? localStorage.getItem("phoenix_token") : null;
      if (activeToken) {
        syncLiveProfile(activeToken);
      }
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [syncLiveProfile]);

  const setModalMode = useCallback((mode: "login" | "signup" | "register") => {
    setAuthModalMode(mode === "register" ? "signup" : mode);
  }, []);

  const openAuthModal = useCallback((mode: "login" | "signup" | "register" = "login") => {
    setAuthModalMode(mode === "register" ? "signup" : mode);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  /**
   * Securely commits login credentials, stores token, and updates global id/role claims.
   */
  const login = async (payload: LoginPayload): Promise<AuthResponse> => {
    const res = await authApi.login(payload);
    const decoded = parseJwt(res.access_token);

    const extractedId = decoded?.id
      ? Number(decoded.id)
      : decoded?.sub
      ? Number(decoded.sub)
      : res.user.id;
    const extractedRole = (decoded?.role as UserRole) || res.user.role;

    setToken(res.access_token);
    setUser(res.user);
    setUserId(extractedId);
    setUserRole(extractedRole);

    localStorage.setItem("phoenix_token", res.access_token);
    localStorage.setItem("phoenix_user", JSON.stringify(res.user));
    closeAuthModal();
    return res;
  };

  /**
   * Step 1: Submits signup request and triggers 6-digit OTP dispatch.
   */
  const signup = async (payload: SignupPayload): Promise<SignupResponse> => {
    const res = await authApi.signup(payload);
    if (res.access_token && res.user) {
      const decoded = parseJwt(res.access_token);
      const extractedId = decoded?.id
        ? Number(decoded.id)
        : decoded?.sub
        ? Number(decoded.sub)
        : res.user.id;
      const extractedRole = (decoded?.role as UserRole) || res.user.role;

      setToken(res.access_token);
      setUser(res.user);
      setUserId(extractedId);
      setUserRole(extractedRole);

      localStorage.setItem("phoenix_token", res.access_token);
      localStorage.setItem("phoenix_user", JSON.stringify(res.user));
    }
    return res;
  };

  /**
   * Step 2: Submits OTP code for verification.
   */
  const verifyOtp = async (payload: VerifyOtpPayload): Promise<VerifyOtpResponse> => {
    const res = await authApi.verifyOtp(payload);
    // If the currently logged in user is verifying their email, update user state
    if (user && user.email === payload.email) {
      const updatedUser = { ...user, is_verified: true };
      setUser(updatedUser);
      localStorage.setItem("phoenix_user", JSON.stringify(updatedUser));
    }
    return res;
  };

  /**
   * Updates in-memory user state and synchronizes with localStorage session.
   */
  const updateUser = useCallback((updatedFields: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return null;
      const updated = { ...prev, ...updatedFields };
      try {
        localStorage.setItem("phoenix_user", JSON.stringify(updated));
      } catch (err) {
        console.error("[AuthContext] Failed to persist updated user to localStorage:", err);
      }
      return updated;
    });
  }, []);

  const contextValue = useMemo<AuthContextType>(
    () => ({
      user,
      token,
      id: userId,
      userId,
      role: userRole,
      isAdmin: userRole === "admin" || user?.email === "aniruddhap626@gmail.com",
      isExecutive:
        userRole === "executive" ||
        userRole === "admin" ||
        user?.email === "aniruddhap626@gmail.com",
      isAuthenticated: !!token,
      isLoading,
      isAuthModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      setAuthModalMode: setModalMode,
      login,
      signup,
      verifyOtp,
      logout,
      updateUser,
      syncLiveProfile,
    }),
    [
      user,
      token,
      userId,
      userRole,
      isLoading,
      isAuthModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      logout,
      updateUser,
      syncLiveProfile,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      <Suspense fallback={null}>
        <AuthRouteSync />
      </Suspense>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
