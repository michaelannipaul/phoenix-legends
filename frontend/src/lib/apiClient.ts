import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import {
  AuthResponse,
  LoginPayload,
  RegisterPayload,
  SignupPayload,
  SignupResponse,
  VerifyOtpPayload,
  VerifyOtpResponse,
  Tournament,
  TournamentCreatePayload,
  TournamentOneClickRegisterPayload,
  TournamentRegistrationPayload,
  RosterDocument,
  Registration,
  GameType,
  TournamentStatus,
  MatchFixture,
  MatchScoreUpdatePayload,
  TournamentStandings,
  Announcement,
  PlatformStats,
  PlatformStatsUpdatePayload,
  TournamentSquad,
  OfficialMatchResultPayload,
  TournamentStats,
  MatchSheet,
  AuctionFranchise,
  AuctionPlayer,
  AuctionRoomState,
  AuctionTier,
  AuctionStatus,
} from "@/types";


const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "[https://phoenix-legends.onrender.com/api](https://phoenix-legends.onrender.com/api)";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000,
});

/**
 * Request Interceptor:
 * Attaches the JWT Bearer token from localStorage to every outbound HTTP request.
 */
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("phoenix_token");
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Response Interceptor:
 * Handles global HTTP error codes, notably 401 Unauthorized sessions.
 */
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ detail?: string }>) => {
    if (error.response?.status === 401) {
      if (typeof window !== "undefined") {
        // Clear stale session
        localStorage.removeItem("phoenix_token");
        localStorage.removeItem("phoenix_user");
        window.dispatchEvent(new Event("phoenix-auth-logout"));
      }
    }
    return Promise.reject(error);
  }
);

/**
 * Normalizes any error (AxiosError, FastAPI 422 validation array, plain object, or Error instance)
 * into a safe, human-readable string suitable for JSX rendering without React child crashes.
 * Prevents errors like "Objects are not valid as a React child (found: object with keys {type, loc, msg})".
 */
export function formatErrorMessage(
  err: unknown,
  fallback = "An unexpected error occurred. Please try again."
): string {
  if (!err) return fallback;
  if (typeof err === "string") return err;

  const axiosErr = err as AxiosError<{ detail?: any; message?: any; error?: any }>;
  const responseData = axiosErr.response?.data;

  const detail =
    responseData?.detail ??
    responseData?.message ??
    responseData?.error ??
    (axiosErr as any).message;

  if (typeof detail === "string") {
    return detail;
  }

  // FastAPI validation errors: array of [{ loc: [...], msg: "...", type: "..." }]
  if (Array.isArray(detail)) {
    const formatted = detail
      .map((item: any) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const locStr = Array.isArray(item.loc)
            ? item.loc.filter((part: any) => part !== "body").join(".")
            : "";
          const msg = item.msg || item.message || JSON.stringify(item);
          return locStr ? `${locStr}: ${msg}` : msg;
        }
        return String(item);
      })
      .filter(Boolean);

    if (formatted.length > 0) {
      return formatted.join("; ");
    }
  }

  // Object-based error detail
  if (detail && typeof detail === "object") {
    if (detail.msg) return String(detail.msg);
    if (detail.message) return String(detail.message);
    try {
      return JSON.stringify(detail);
    } catch {
      return fallback;
    }
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return fallback;
}

// ==========================================
// Strongly-Typed API Service Modules
// ==========================================

export const authApi = {
  /**
   * Authenticate player credentials (Email OR WhatsApp number) and receive a signed JWT token.
   */
  async login(payload: LoginPayload): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>("/auth/login", payload);
    return response.data;
  },

  /**
   * Step 1: Register a new player account and trigger OTP dispatch.
   */
  async signup(payload: SignupPayload): Promise<SignupResponse> {
    const response = await apiClient.post<SignupResponse>("/auth/signup", payload);
    return response.data;
  },

  /**
   * Step 2: Validate 6-digit OTP code against database to verify email.
   */
  async verifyOtp(payload: VerifyOtpPayload): Promise<VerifyOtpResponse> {
    const response = await apiClient.post<VerifyOtpResponse>("/auth/verify-otp", payload);
    return response.data;
  },

  /**
   * Legacy register endpoint.
   */
  async register(payload: RegisterPayload) {
    const response = await apiClient.post("/auth/register", payload);
    return response.data;
  },
};

export const tournamentApi = {
  /**
   * Fetch all tournaments with optional game_type and status filters.
   */
  async getAll(params?: {
    game_type?: GameType;
    status?: TournamentStatus;
    skip?: number;
    limit?: number;
  }): Promise<Tournament[]> {
    const response = await apiClient.get<Tournament[]>("/tournaments/", {
      params,
    });
    return response.data;
  },

  /**
   * Fetch a single tournament by ID.
   */
  async getById(id: number): Promise<Tournament> {
    const response = await apiClient.get<Tournament>(`/tournaments/${id}`);
    return response.data;
  },

  /**
   * Create tournament (Admin only).
   */
  async create(payload: TournamentCreatePayload): Promise<Tournament> {
    const response = await apiClient.post<Tournament>("/tournaments/", payload);
    return response.data;
  },

  /**
   * Register the authenticated user for an upcoming tournament.
   * Requires competitor details: name, game_id, game_name, and availability confirmation.
   */
  async register(
    tournamentId: number,
    payload: TournamentRegistrationPayload | TournamentOneClickRegisterPayload
  ): Promise<Registration> {
    const response = await apiClient.post<Registration>(
      `/tournaments/${tournamentId}/register`,
      payload
    );
    return response.data;
  },

  /**
   * Retrieve all tournament registrations for the currently logged-in player.
   */
  async getMyRegistrations(): Promise<Registration[]> {
    const response = await apiClient.get<Registration[]>(
      "/tournaments/my-registrations"
    );
    return response.data;
  },

  /**
   * Fetch all players registered for a specific tournament.
   */
  async getRegistrations(tournamentId: number): Promise<Registration[]> {
    const response = await apiClient.get<Registration[]>(
      `/tournaments/${tournamentId}/registrations`
    );
    return response.data;
  },

  /**
   * Fetch official tournament competitor roster document (JSON format).
   */
  async getRosterDocument(tournamentId: number): Promise<RosterDocument> {
    const response = await apiClient.get<RosterDocument>(
      `/tournaments/${tournamentId}/roster-document?format=json`
    );
    return response.data;
  },

  /**
   * Fetch all competitor registrations across all tournaments (Admin only).
   */
  async getAllRegistrationsAdmin(params?: {
    tournament_id?: number;
    search?: string;
  }): Promise<Registration[]> {
    const response = await apiClient.get<Registration[]>(
      "/tournaments/admin/all-registrations",
      { params }
    );
    return response.data;
  },
  /**
   * Fetch all registered squads for a tournament.
   */
  async getSquads(tournamentId: number): Promise<TournamentSquad[]> {
    const response = await apiClient.get<TournamentSquad[]>(
      `/tournaments/${tournamentId}/squads`
    );
    return response.data;
  },

  /**
   * Fetch logged-in user's registered squad for a tournament.
   */
  async getMySquad(tournamentId: number): Promise<TournamentSquad | null> {
    try {
      const response = await apiClient.get<TournamentSquad>(
        `/tournaments/${tournamentId}/my-squad`
      );
      return response.data;
    } catch {
      return null;
    }
  },

  /**
   * Dismiss/Revoke a competitor's tournament registration (Admin only).
   */
  async dismissRegistration(
    tournamentId: number,
    userId: number
  ): Promise<{ message: string; tournament_id: number; user_id: number }> {
    const response = await apiClient.delete<{
      message: string;
      tournament_id: number;
      user_id: number;
    }>(`/admin/tournaments/${tournamentId}/registrations/${userId}`);
    return response.data;
  },

  /**
   * Auto-generate knockout bracket fixtures from Group Stage standings (Admin only).
   */
  async generateBracket(tournamentId: number): Promise<MatchFixture[]> {
    const response = await apiClient.post<MatchFixture[]>(
      `/tournaments/${tournamentId}/generate-bracket`
    );
    return response.data;
  },

  /**
   * Dynamically update tournament lifecycle status (Admin only).
   * Status values: 'DRAFT', 'UPCOMING', 'ONGOING', 'COMPLETED', 'ARCHIVED'.
   */
  async updateStatus(
    tournamentId: number,
    status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
  ): Promise<Tournament> {
    const response = await apiClient.patch<Tournament>(
      `/tournaments/${tournamentId}/status`,
      { status }
    );
    return response.data;
  },

  /**
   * Dynamically update tournament lifecycle status (Admin only).
   * Status values: 'DRAFT', 'UPCOMING', 'ONGOING', 'COMPLETED', 'ARCHIVED'.
   */
  async updateStatus(
    tournamentId: number,
    status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
  ): Promise<Tournament> {
    const response = await apiClient.patch<Tournament>(
      `/tournaments/${tournamentId}/status`,
      { status }
    );
    return response.data;
  },
};

export const matchApi = {
  /**
   * Fetch match fixtures for a specific tournament (Spectator accessible).
   */
  async getFixtures(tournamentId: number, stage?: string): Promise<MatchFixture[]> {
    const response = await apiClient.get<MatchFixture[]>(
      `/tournaments/${tournamentId}/fixtures`,
      { params: stage ? { stage } : undefined }
    );
    return response.data;
  },

  /**
   * Fetch all match fixtures for the logged-in player across tournaments.
   */
  async getMyMatches(playerId?: number): Promise<MatchFixture[]> {
    const response = await apiClient.get<MatchFixture[]>("/matches/", {
      params: playerId ? { player_id: playerId } : undefined,
    });
    return response.data;
  },

  /**
   * Automatically generate fixtures for a tournament (Admin only).
   */
  async generateFixtures(tournamentId: number): Promise<MatchFixture[]> {
    const response = await apiClient.post<MatchFixture[]>(
      `/tournaments/${tournamentId}/fixtures/generate`
    );
    return response.data;
  },

  /**
   * Manually create a match fixture (Admin only).
   */
  async createFixture(
    tournamentId: number,
    payload: {
      player1_id: number;
      player2_id: number;
      stage: string;
      player1_score?: number;
      player2_score?: number;
    }
  ): Promise<MatchFixture> {
    const response = await apiClient.post<MatchFixture>(
      `/tournaments/${tournamentId}/fixtures`,
      payload
    );
    return response.data;
  },

  /**
   * Update live match scores, stage, or winner (Admin only).
   */
  async updateScore(
    fixtureId: number,
    payload: MatchScoreUpdatePayload
  ): Promise<MatchFixture> {
    const response = await apiClient.put<MatchFixture>(
      `/matches/${fixtureId}`,
      payload
    );
    return response.data;
  },

  /**
   * Fetch official match sheet with squads and match events.
   */
  async getMatchSheet(matchId: number): Promise<MatchSheet> {
    const response = await apiClient.get<MatchSheet>(`/matches/${matchId}/sheet`);
    return response.data;
  },

  /**
   * Submit official match result with MatchEvents (Admin only).
   */
  async submitOfficialResult(
    matchId: number,
    payload: OfficialMatchResultPayload
  ): Promise<MatchFixture> {
    const response = await apiClient.put<MatchFixture>(
      `/admin/matches/${matchId}/official-result`,
      payload
    );
    return response.data;
  },

  /**
   * Fetch live computed standings points table for a tournament.
   */
  async getStandings(tournamentId: number): Promise<TournamentStandings> {
    const response = await apiClient.get<TournamentStandings>(
      `/tournaments/${tournamentId}/standings`
    );
    return response.data;
  },

  /**
   * Fetch player stats leaderboards (Top Scorers, Yellow Cards, Red Cards).
   */
  async getStats(tournamentId: number): Promise<TournamentStats> {
    const response = await apiClient.get<TournamentStats>(
      `/tournaments/${tournamentId}/stats`
    );
    return response.data;
  },

  /**
   * Request AI Match Recap generation powered by Gemini 1.5 Pro.
   */
  async generateRecap(
    matchId: number
  ): Promise<{ message: string; fixture_id: number; match_report: string }> {
    const response = await apiClient.post<{
      message: string;
      fixture_id: number;
      match_report: string;
    }>(`/matches/${matchId}/generate-recap`);
    return response.data;
  },
};

export const announcementApi = {
  /**
   * List announcements, optionally filtered by tournament (Spectator accessible).
   */
  async getAll(tournamentId?: number): Promise<Announcement[]> {
    const response = await apiClient.get<Announcement[]>("/announcements/", {
      params: tournamentId ? { tournament_id: tournamentId } : undefined,
    });
    return response.data;
  },

  /**
   * Post announcement (Admin only).
   */
  async create(payload: {
    message: string;
    tournament_id?: number | null;
  }): Promise<Announcement> {
    const response = await apiClient.post<Announcement>(
      "/announcements/",
      payload
    );
    return response.data;
  },

  /**
   * Delete announcement (Admin only).
   */
  async delete(announcementId: number): Promise<void> {
    await apiClient.delete(`/announcements/${announcementId}`);
  },
};

export const settingsApi = {
  /**
   * Fetch live platform community statistics (public endpoint).
   */
  async getStats(): Promise<PlatformStats> {
    const response = await apiClient.get<PlatformStats>("/settings/stats");
    return response.data;
  },

  /**
   * Update platform community statistics (Admin only).
   */
  async updateStats(payload: PlatformStatsUpdatePayload): Promise<PlatformStats> {
    const response = await apiClient.put<PlatformStats>("/admin/settings/stats", payload);
    return response.data;
  },
};

export const auctionApi = {
  /**
   * Fetch all franchises for an auction tournament.
   */
  async getFranchises(tournamentId: number): Promise<AuctionFranchise[]> {
    const response = await apiClient.get<AuctionFranchise[]>(
      `/tournaments/${tournamentId}/auction/franchises`
    );
    return response.data;
  },

  /**
   * Create an auction franchise (Admin only).
   */
  async createFranchise(
    tournamentId: number,
    data: {
      team_name: string;
      team_short_code: string;
      team_logo_url?: string | null;
      initial_purse?: number;
      owner_id?: number | null;
    }
  ): Promise<AuctionFranchise> {
    const response = await apiClient.post<AuctionFranchise>(
      `/admin/tournaments/${tournamentId}/auction/franchises`,
      data
    );
    return response.data;
  },

  /**
   * Update an auction franchise (Admin only).
   */
  async updateFranchise(
    tournamentId: number,
    franchiseId: number,
    data: {
      team_name?: string;
      team_short_code?: string;
      team_logo_url?: string | null;
      purse_balance?: number;
      owner_id?: number | null;
    }
  ): Promise<AuctionFranchise> {
    const response = await apiClient.put<AuctionFranchise>(
      `/admin/tournaments/${tournamentId}/auction/franchises/${franchiseId}`,
      data
    );
    return response.data;
  },

  /**
   * Delete an auction franchise (Admin only).
   */
  async deleteFranchise(
    tournamentId: number,
    franchiseId: number
  ): Promise<{ message: string }> {
    const response = await apiClient.delete<{ message: string }>(
      `/admin/tournaments/${tournamentId}/auction/franchises/${franchiseId}`
    );
    return response.data;
  },

  /**
   * Fetch players registered for an auction tournament with optional tier/status filters.
   */
  async getPlayers(
    tournamentId: number,
    params?: { tier?: AuctionTier; status?: AuctionStatus }
  ): Promise<AuctionPlayer[]> {
    const response = await apiClient.get<AuctionPlayer[]>(
      `/tournaments/${tournamentId}/auction/players`,
      { params }
    );
    return response.data;
  },

  /**
   * Update a player's auction tier and base price (Admin only).
   */
  async updatePlayerTier(
    tournamentId: number,
    registrationId: number,
    data: { auction_tier: AuctionTier; base_price?: number }
  ): Promise<AuctionPlayer> {
    const response = await apiClient.put<AuctionPlayer>(
      `/admin/tournaments/${tournamentId}/auction/players/${registrationId}`,
      data
    );
    return response.data;
  },

  /**
   * Batch update multiple players' auction tiers and base prices (Admin only).
   */
  async batchUpdatePlayerTiers(
    tournamentId: number,
    players: Array<{
      registration_id: number;
      auction_tier: AuctionTier;
      base_price?: number;
    }>
  ): Promise<{ message: string; updated: number }> {
    const response = await apiClient.put<{ message: string; updated: number }>(
      `/admin/tournaments/${tournamentId}/auction/players/batch`,
      { players }
    );
    return response.data;
  },

  /**
   * Get initial auction room state.
   */
  async getAuctionState(tournamentId: number): Promise<AuctionRoomState> {
    const response = await apiClient.get<AuctionRoomState>(
      `/tournaments/${tournamentId}/auction/state`
    );
    return response.data;
  },
};

export const chatApi = {
  /**
   * Ask the Phoenix Legends AI Assistant.
   */
  async askAi(message: string): Promise<{ response: string; escalated: boolean; ticket_id?: number | null }> {
    const response = await apiClient.post<{ response: string; escalated: boolean; ticket_id?: number | null }>("/chat/ask", {
      message,
    });
    return response.data;
  },

  /**
   * Fetch all support tickets (Admin only).
   */
  async getAdminTickets(status?: string): Promise<any[]> {
    const response = await apiClient.get<any[]>("/chat/admin/tickets", {
      params: status ? { status } : undefined,
    });
    return response.data;
  },

  /**
   * Update or resolve a support ticket (Admin only).
   */
  async updateAdminTicket(
    ticketId: number,
    data: { status?: string; admin_response?: string }
  ): Promise<any> {
    const response = await apiClient.put<any>(`/chat/admin/tickets/${ticketId}`, data);
    return response.data;
  },
};

export const healthApi = {

  /**
   * Check connection to backend API.
   */
  async check(): Promise<boolean> {
    try {
      const response = await axios.get("https://phoenix-legends.onrender.com/health", {
        timeout: 3000,
      });
      return response.status === 200;
    } catch {
      return false;
    }
  },
};

export default apiClient;

export const deletePlatformUser = async (targetEmail: string) => {
  const response = await fetch(`https://phoenix-legends.onrender.com/api/admin/delete-user/${targetEmail}`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      // Sends your boss authorization header
      'boss-email': 'aniruddhap626@gmail.com'
    }
  });

  if (!response.ok) throw new Error("Failed to delete user");
  return response.json();
};

export const updateTournamentStatusAdmin = async (
  tournamentId: number,
  status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('phoenix_token') || localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`https://phoenix-legends.onrender.com/api/tournaments/${tournamentId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Failed to update tournament status");
  }
  return response.json();
};

export const getAllPlatformUsers = async () => {
  const response = await fetch(`https://phoenix-legends.onrender.com/api/admin/users`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'boss-email': 'aniruddhap626@gmail.com'
    }
  });
  if (!response.ok) throw new Error("Failed to fetch users");
  return response.json();
};

export const updateTournamentStatusAdmin = async (
  tournamentId: number,
  status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('phoenix_token') || localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`https://phoenix-legends.onrender.com/api/tournaments/${tournamentId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Failed to update tournament status");
  }
  return response.json();
};

export const getPlayerStats = async (email: string) => {
  const response = await fetch(`https://phoenix-legends.onrender.com/api/admin/user-stats/${encodeURIComponent(email)}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'boss-email': 'aniruddhap626@gmail.com'
    }
  });
  if (!response.ok) throw new Error("Failed to fetch player stats");
  return response.json();
};

export const updateTournamentStatusAdmin = async (
  tournamentId: number,
  status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('phoenix_token') || localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`https://phoenix-legends.onrender.com/api/tournaments/${tournamentId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Failed to update tournament status");
  }
  return response.json();
};

export const createRazorpayOrder = async (payload: {
  tournament_id?: number;
  inr_amount?: number;
  fee_amount?: number;
  receipt?: string;
  user_email?: string;
}) => {
  const response = await fetch(`https://phoenix-legends.onrender.com/api/payments/create-order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error("Failed to create Razorpay order");
  return response.json();
};

export const updateTournamentStatusAdmin = async (
  tournamentId: number,
  status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('phoenix_token') || localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`https://phoenix-legends.onrender.com/api/tournaments/${tournamentId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Failed to update tournament status");
  }
  return response.json();
};

export const deleteTournamentAdmin = async (tournamentId: number) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`https://phoenix-legends.onrender.com/api/tournaments/${tournamentId}`, {
    method: 'DELETE',
    headers,
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Failed to delete tournament");
  }
  return response.json();
};

export const updateTournamentStatusAdmin = async (
  tournamentId: number,
  status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('phoenix_token') || localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`https://phoenix-legends.onrender.com/api/tournaments/${tournamentId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Failed to update tournament status");
  }
  return response.json();
};

export const getBossTournaments = async (): Promise<Tournament[]> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const response = await fetch(`https://phoenix-legends.onrender.com/api/admin/tournaments`, {
    method: 'GET',
    headers,
  });
  if (!response.ok) throw new Error("Failed to fetch admin tournaments");
  return response.json();
};

export const updateTournamentStatusAdmin = async (
  tournamentId: number,
  status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('phoenix_token') || localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`https://phoenix-legends.onrender.com/api/tournaments/${tournamentId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Failed to update tournament status");
  }
  return response.json();
};

export const getBossRegistrations = async () => {
  const response = await fetch(`https://phoenix-legends.onrender.com/api/admin/registrations`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'boss-email': 'aniruddhap626@gmail.com',
    },
  });
  if (!response.ok) throw new Error("Failed to fetch registrations");
  return response.json();
};

export const updateTournamentStatusAdmin = async (
  tournamentId: number,
  status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('phoenix_token') || localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`https://phoenix-legends.onrender.com/api/tournaments/${tournamentId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Failed to update tournament status");
  }
  return response.json();
};

export const verifyRazorpayPayment = async (payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  tournament_id: number;
  user_email: string;
}) => {
  const response = await fetch(`https://phoenix-legends.onrender.com/api/payments/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Payment verification failed");
  }
  return response.json();
};

export const updateTournamentStatusAdmin = async (
  tournamentId: number,
  status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('phoenix_token') || localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`https://phoenix-legends.onrender.com/api/tournaments/${tournamentId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Failed to update tournament status");
  }
  return response.json();
};

export const updateTournamentStatusAdmin = async (
  tournamentId: number,
  status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('phoenix_token') || localStorage.getItem('access_token') : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'boss-email': 'aniruddhap626@gmail.com',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`https://phoenix-legends.onrender.com/api/tournaments/${tournamentId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.detail || "Failed to update tournament status");
  }
  return response.json();
};
