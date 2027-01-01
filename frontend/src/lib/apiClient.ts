import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import {
  User,
  AuthResponse,
  LoginPayload,
  RegisterPayload,
  SignupPayload,
  SignupResponse,
  CaptchaChallenge,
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
  CaptainAssignment,
  UserSearchItem,
  StaffMember,
  StaffOverviewResponse,
  AuctionSettings,
  AuctionSettingsUpdatePayload,
  SoldPlayerItem,
} from "@/types";


const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://phoenix-legends.onrender.com/api";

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
    } else if (error.response?.status === 403) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("phoenix-auth-forbidden", {
            detail: error.response?.data?.detail,
          })
        );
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
   * Fetch a fresh anti-bot SVG Captcha challenge.
   */
  async getCaptcha(): Promise<CaptchaChallenge> {
    const response = await apiClient.get<CaptchaChallenge>("/auth/captcha");
    return response.data;
  },

  /**
   * Register a new player account after Captcha verification.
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
   * Fetch live authenticated user profile from /auth/me (or /users/me).
   * Ensures the live role in the database is returned immediately.
   */
  async getMe(): Promise<User> {
    try {
      const response = await apiClient.get<User>("/auth/me");
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const fallback = await apiClient.get<User>("/users/me");
        return fallback.data;
      }
      throw err;
    }
  },

  /**
   * Update per-game credentials, stats (OVR, Collective Strength, Division, Playstyle), and Team SS.
   */
  async updateGameProfiles(payload: {
    game: "fc" | "pes";
    profile: Record<string, any>;
    bio?: string | null;
  }): Promise<User> {
    const response = await apiClient.patch<User>("/auth/me/game-profiles", payload);
    return response.data;
  },

  /**
   * Update player identity (name, username, primary game_id, bio).
   * Email and WhatsApp are permanently locked; identity edits are limited to 3 per 90 days.
   */
  async updateIdentity(payload: {
    name?: string;
    username?: string;
    game_id?: string;
    bio?: string | null;
  }): Promise<User> {
    const response = await apiClient.patch<User>("/auth/me/identity", payload);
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
   * Update tournament configuration (Admin only).
   */
  async update(
    tournamentId: number,
    payload: Partial<TournamentCreatePayload>
  ): Promise<Tournament> {
    const response = await apiClient.patch<Tournament>(
      `/tournaments/${tournamentId}`,
      payload
    );
    return response.data;
  },

  /**
   * Upload an official PDF rulebook for a tournament (Admin only).
   */
  async uploadRulebookPdf(tournamentId: number, file: File): Promise<Tournament> {
    const formData = new FormData();
    formData.append("file", file);
    const response = await apiClient.post<Tournament>(
      `/tournaments/${tournamentId}/rulebook-pdf`,
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      }
    );
    return response.data;
  },

  /**
   * Remove the attached PDF rulebook from a tournament (Admin only).
   */
  async deleteRulebookPdf(tournamentId: number): Promise<Tournament> {
    const response = await apiClient.delete<Tournament>(
      `/tournaments/${tournamentId}/rulebook-pdf`
    );
    return response.data;
  },

  /**
   * Resolve a playable/downloadable URL for a tournament's rulebook PDF.
   */
  getRulebookPdfHref(
    tournamentId: number,
    rulebookPdfUrl?: string | null,
    download = false
  ): string | null {
    if (!rulebookPdfUrl) return null;
    if (/^https?:\/\//i.test(rulebookPdfUrl)) {
      return rulebookPdfUrl;
    }
    const base = API_BASE_URL.replace(/\/+$/, "");
    return `${base}/tournaments/${tournamentId}/rulebook-pdf${download ? "?download=true" : ""}`;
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
};

export const matchApi = {
  /**
   * Fetch match fixtures for a specific tournament (Spectator accessible).
   * Safely returns empty array [] on 404 or when 0 matches are scheduled.
   */
  async getFixtures(tournamentId: number, stage?: string): Promise<MatchFixture[]> {
    try {
      const response = await apiClient.get<MatchFixture[]>(
        `/tournaments/${tournamentId}/fixtures`,
        { params: stage ? { stage } : undefined }
      );
      return Array.isArray(response.data) ? response.data : [];
    } catch (err: any) {
      if (err?.response?.status === 404) {
        return [];
      }
      throw err;
    }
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
   * Generates AI/bracket draws which can take longer on backend — set timeout to 30000ms.
   */
  async generateFixtures(tournamentId: number): Promise<MatchFixture[]> {
    const response = await apiClient.post<MatchFixture[]>(
      `/tournaments/${tournamentId}/fixtures/generate`,
      {},
      { timeout: 30000 }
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
   * Delete a match fixture (Admin or Super Admin only).
   */
  async deleteFixture(
    fixtureId: number
  ): Promise<{ status: string; message: string; fixture_id: number }> {
    const response = await apiClient.delete<{
      status: string;
      message: string;
      fixture_id: number;
    }>(`/matches/${fixtureId}`);
    return response.data;
  },

  /**
   * Bulk-delete all match fixtures for a specific tournament (Admin or Super Admin only).
   */
  async bulkDeleteFixtures(
    tournamentId: number
  ): Promise<{ status: string; message: string; deleted_count: number; tournament_id: number }> {
    const response = await apiClient.delete<{
      status: string;
      message: string;
      deleted_count: number;
      tournament_id: number;
    }>(`/tournaments/${tournamentId}/matches`);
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
   * Targets /api/auction/franchises endpoint.
   */
  async createFranchise(
    tournamentId: number,
    data: {
      team_name?: string;
      name?: string;
      team_short_code?: string;
      short_code?: string;
      team_logo_url?: string | null;
      logo_url?: string | null;
      initial_purse?: number;
      purse_balance?: number;
      owner_id?: number | null;
    }
  ): Promise<AuctionFranchise> {
    const payload = {
      tournament_id: tournamentId,
      name: data.name || data.team_name,
      team_name: data.team_name || data.name,
      short_code: (data.short_code || data.team_short_code || "TEAM").toUpperCase(),
      team_short_code: (data.team_short_code || data.short_code || "TEAM").toUpperCase(),
      purse_balance: data.purse_balance ?? data.initial_purse ?? 100.0,
      initial_purse: data.initial_purse ?? data.purse_balance ?? 100.0,
      logo_url: data.logo_url ?? data.team_logo_url ?? null,
      team_logo_url: data.team_logo_url ?? data.logo_url ?? null,
      owner_id: data.owner_id ?? null,
    };
    let response;
    try {
      response = await apiClient.post<AuctionFranchise>(
        `/v1/auction/franchises`,
        payload
      );
    } catch (err: any) {
      if (err?.response?.status === 404) {
        response = await apiClient.post<AuctionFranchise>(
          `/auction/franchises`,
          payload
        );
      } else {
        throw err;
      }
    }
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
  ): Promise<{ message?: string; status?: string }> {
    try {
      const response = await apiClient.delete<{ message?: string; status?: string }>(
        `/admin/tournaments/${tournamentId}/auction/franchises/${franchiseId}`
      );
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const fallback = await apiClient.delete<{ message?: string; status?: string }>(
          `/tournaments/${tournamentId}/auction/franchises/${franchiseId}`
        );
        return fallback.data;
      }
      throw err;
    }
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
   * Assign, change, or unassign Captain of a franchise (Admin only).
   */
  async assignCaptain(
    tournamentId: number,
    franchiseId: number,
    ownerId: number | null
  ): Promise<AuctionFranchise> {
    const response = await apiClient.patch<AuctionFranchise>(
      `/admin/tournaments/${tournamentId}/auction/franchises/${franchiseId}/captain`,
      { owner_id: ownerId }
    );
    return response.data;
  },

  /**
   * Get active franchise captain assignments for currently logged in user.
   */
  async getMyCaptainAssignments(): Promise<CaptainAssignment[]> {
    const response = await apiClient.get<CaptainAssignment[]>(
      "/users/me/captain-assignments"
    );
    return response.data;
  },

  /**
   * Search registered platform users by query (Admin only).
   */
  async searchUsers(query: string): Promise<UserSearchItem[]> {
    const response = await apiClient.get<UserSearchItem[]>("/admin/users/search", {
      params: { q: query },
    });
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

  /**
   * Get auction timer & automation settings.
   */
  async getAuctionSettings(tournamentId: number): Promise<AuctionSettings> {
    const response = await apiClient.get<AuctionSettings>(
      `/tournaments/${tournamentId}/auction/settings`
    );
    return response.data;
  },

  /**
   * Update auction timer & automation settings (Admin only).
   */
  async updateAuctionSettings(
    tournamentId: number,
    payload: AuctionSettingsUpdatePayload
  ): Promise<AuctionSettings> {
    const response = await apiClient.patch<AuctionSettings>(
      `/admin/tournaments/${tournamentId}/auction/settings`,
      payload
    );
    return response.data;
  },

  /**
   * Pause the active auction timer (Boss Admin only).
   */
  async pauseAuctionTimer(tournamentId: number): Promise<{ status: string; timer_phase?: string; remaining_seconds?: number }> {
    const response = await apiClient.post<{ status: string; timer_phase?: string; remaining_seconds?: number }>(
      `/tournaments/${tournamentId}/auction/timer/pause`
    );
    return response.data;
  },

  /**
   * Resume the active auction timer (Boss Admin only).
   */
  async resumeAuctionTimer(tournamentId: number): Promise<{ status: string; timer_phase?: string; timer_expires_at?: string }> {
    const response = await apiClient.post<{ status: string; timer_phase?: string; timer_expires_at?: string }>(
      `/tournaments/${tournamentId}/auction/timer/resume`
    );
    return response.data;
  },

  /**
   * Reset the active auction timer (Boss Admin only).
   */
  async resetAuctionTimer(tournamentId: number): Promise<{ status: string; timer_phase?: string; timer_expires_at?: string }> {
    const response = await apiClient.post<{ status: string; timer_phase?: string; timer_expires_at?: string }>(
      `/tournaments/${tournamentId}/auction/timer/reset`
    );
    return response.data;
  },

  /**
   * Start a lot / player on the auction block (Boss Admin only).
   */
  async startLot(tournamentId: number, registrationId: number): Promise<any> {
    const response = await apiClient.post(
      `/tournaments/${tournamentId}/auction/start-lot`,
      { registration_id: registrationId }
    );
    return response.data;
  },

  /**
   * Strike the auction gavel (Boss Admin only).
   */
  async strikeGavel(tournamentId: number, count: number = 1): Promise<any> {
    const response = await apiClient.post(
      `/tournaments/${tournamentId}/auction/strike-gavel`,
      { count }
    );
    return response.data;
  },

  /**
   * Mark the active player SOLD to the highest bidder (Boss Admin only).
   */
  async markSold(tournamentId: number): Promise<any> {
    const response = await apiClient.post(
      `/tournaments/${tournamentId}/auction/mark-sold`
    );
    return response.data;
  },

  /**
   * Mark the active player UNSOLD (Boss Admin only).
   */
  async markUnsold(tournamentId: number): Promise<any> {
    const response = await apiClient.post(
      `/tournaments/${tournamentId}/auction/mark-unsold`
    );
    return response.data;
  },

  /**
   * Get all sold players for an auction tournament (newest first).
   */
  async getSoldPlayers(tournamentId: number): Promise<SoldPlayerItem[]> {
    const response = await apiClient.get<SoldPlayerItem[]>(
      `/tournaments/${tournamentId}/auction/sold-players`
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

export const supportApi = {
  /**
   * Submit an administrative query / support ticket via the Contact Us form.
   */
  async submitInquiry(data: {
    name: string;
    email: string;
    message: string;
  }): Promise<{ status: string; message: string; ticket_id?: number }> {
    const response = await apiClient.post<{
      status: string;
      message: string;
      ticket_id?: number;
    }>("/support-tickets", data);
    return response.data;
  },
};

export const healthApi = {
  /**
   * Check connection to backend API with dynamic URL resolution and resilient timeout.
   */
  async check(): Promise<boolean> {
    try {
      const baseUrl = API_BASE_URL.replace(/\/api\/?$/, "");
      const response = await axios.get(`${baseUrl}/health`, {
        timeout: 8000,
      });
      return response.status === 200;
    } catch {
      return false;
    }
  },
};

export default apiClient;

export const deletePlatformUser = async (targetEmail: string) => {
  const response = await apiClient.delete(`/admin/delete-user/${encodeURIComponent(targetEmail)}`);
  return response.data;
};

export const getAllPlatformUsers = async () => {
  const response = await apiClient.get(`/admin/users`);
  return response.data;
};

export const getPlayerStats = async (email: string) => {
  const response = await apiClient.get(`/admin/user-stats/${encodeURIComponent(email)}`);
  return response.data;
};

export const createRazorpayOrder = async (payload: {
  tournament_id?: number;
  inr_amount?: number;
  fee_amount?: number;
  receipt?: string;
  user_email?: string;
}) => {
  const response = await apiClient.post(`/payments/create-order`, payload);
  return response.data;
};

export const deleteTournamentAdmin = async (tournamentId: number) => {
  const response = await apiClient.delete(`/tournaments/${tournamentId}`);
  return response.data;
};

export const permanentDeleteTournamentAdmin = async (tournamentId: number) => {
  const response = await apiClient.delete(`/admin/tournaments/${tournamentId}/permanent`);
  return response.data;
};

export const purgeArchivedTournamentsAdmin = async () => {
  const response = await apiClient.delete(`/admin/tournaments/archived/purge`);
  return response.data;
};

export const getBossTournaments = async (): Promise<Tournament[]> => {
  const response = await apiClient.get<Tournament[]>(`/admin/tournaments`);
  return response.data;
};

export const getBossRegistrations = async () => {
  const response = await apiClient.get(`/admin/registrations`);
  return response.data;
};

export const verifyRazorpayPayment = async (payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  tournament_id: number;
  user_email: string;
}) => {
  const response = await apiClient.post(`/payments/verify`, payload);
  return response.data;
};

export const updateTournamentStatusAdmin = async (
  tournamentId: number,
  status: "DRAFT" | "UPCOMING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | string
) => {
  const response = await apiClient.patch(`/tournaments/${tournamentId}/status`, { status });
  return response.data;
};

export const getStaffOverview = async (): Promise<StaffOverviewResponse> => {
  const response = await apiClient.get<StaffOverviewResponse>(`/admin/staff-overview`);
  return response.data;
};

export const updateUserRoleAdmin = async (
  userId: number,
  role: 'admin' | 'executive' | 'player' | string
): Promise<{ status: string; message: string; user: StaffMember }> => {
  const response = await apiClient.patch(`/admin/users/${userId}/role`, { role });
  return response.data;
};

export const staffApi = {
  getOverview: getStaffOverview,
  updateRole: updateUserRoleAdmin,
};

export const paymentApi = {
  async getPaymentQr(): Promise<{
    has_qr: boolean;
    qr_image_url?: string | null;
    recipient_name?: string | null;
    upi_id?: string | null;
    instructions?: string | null;
  }> {
    const response = await apiClient.get("/settings/payment-qr");
    return response.data;
  },

  getPaymentQrImageUrl(cacheBust?: number | string): string {
    const base = API_BASE_URL.replace(/\/+$/, "");
    return `${base}/settings/payment-qr/image${cacheBust ? `?v=${cacheBust}` : ""}`;
  },

  async updatePaymentQr(params: {
    file?: File | null;
    recipientName?: string;
    upiId?: string;
    instructions?: string;
  }): Promise<{
    status: string;
    has_qr: boolean;
    qr_image_url?: string | null;
    recipient_name?: string | null;
    upi_id?: string | null;
    instructions?: string | null;
  }> {
    const formData = new FormData();
    if (params.file) formData.append("file", params.file);
    if (params.recipientName !== undefined) formData.append("recipient_name", params.recipientName);
    if (params.upiId !== undefined) formData.append("upi_id", params.upiId);
    if (params.instructions !== undefined) formData.append("instructions", params.instructions);
    const response = await apiClient.post("/admin/settings/payment-qr", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
  },

  async deletePaymentQr(): Promise<{ status: string; has_qr: boolean }> {
    const response = await apiClient.delete("/admin/settings/payment-qr");
    return response.data;
  },

  async uploadPaymentScreenshot(
    registrationId: number,
    file: File,
    paymentReference?: string
  ): Promise<Registration> {
    const formData = new FormData();
    formData.append("file", file);
    if (paymentReference && paymentReference.trim()) {
      formData.append("payment_reference", paymentReference.trim());
    }
    const response = await apiClient.post<Registration>(
      `/tournaments/registrations/${registrationId}/payment-screenshot`,
      formData,
      { headers: { "Content-Type": "multipart/form-data" } }
    );
    return response.data;
  },

  async fetchPaymentScreenshotBlobUrl(registrationId: number): Promise<string> {
    const response = await apiClient.get(
      `/tournaments/registrations/${registrationId}/payment-screenshot`,
      { responseType: "blob" }
    );
    return URL.createObjectURL(response.data);
  },

  async verifyRegistrationPayment(
    registrationId: number,
    action: "approve" | "reject",
    note?: string
  ): Promise<Registration> {
    const response = await apiClient.patch<Registration>(
      `/tournaments/registrations/${registrationId}/verify-payment`,
      { action, note }
    );
    return response.data;
  },
};
