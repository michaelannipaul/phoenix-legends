export type GameType = "FC" | "PES";
export type MatchFormat = "individual" | "coop" | "auction";

export interface RegistrationCustomField {
  id: string;
  key?: string;
  label: string;
  type?: "text" | "number" | "select" | "tel" | "url" | "checkbox" | "textarea";
  field_type?: "text" | "number" | "select" | "tel" | "url" | "checkbox" | "textarea";
  required?: boolean;
  placeholder?: string;
  options?: string[];
  show_on_auction_card?: boolean;
}

export interface TournamentRegistrationConfig {
  allow_team_registration?: boolean;
  team_size?: number;
  require_team_name?: boolean;
  club_list?: string[];
  teammate_fields?: string[];
  auction_banner_note?: string;
  custom_fields?: RegistrationCustomField[];
}
export type TournamentStatus =
  | "DRAFT"
  | "UPCOMING"
  | "ONGOING"
  | "COMPLETED"
  | "ARCHIVED"
  | "draft"
  | "upcoming"
  | "ongoing"
  | "completed"
  | "archived";
export type PaymentStatus = "free" | "pending" | "completed" | "paid" | "failed" | "refunded";

export interface PaymentQRInfo {
  has_qr: boolean;
  qr_image_url?: string | null;
  recipient_name?: string | null;
  upi_id?: string | null;
  instructions?: string | null;
}
export type UserRole = "player" | "executive" | "admin";
export type TournamentFormat = "Round Robin" | "Group Stage" | "Knockout";
export type KnockoutFormat = "SINGLE_MATCH" | "HOME_AWAY";

export interface GameProfileEntry {
  game_id?: string | null;
  team_name?: string | null;
  ovr?: number | null;
  collective_strength?: number | null;
  division?: string | null;
  playstyle?: string | null;
  platform?: string | null;
  team_screenshot?: string | null;
  updated_at?: string | null;
}

export interface User {
  id: number;
  name?: string | null;
  username: string;
  email: string;
  whatsapp_number?: string | null;
  whatsapp?: string | null;
  phone?: string | null;
  game_id?: string | null;
  game_profiles?: {
    fc?: GameProfileEntry;
    pes?: GameProfileEntry;
    [key: string]: GameProfileEntry | undefined;
  };
  identity_change_history?: string[];
  bio?: string | null;
  identity_edits_remaining?: number;
  next_identity_edit_at?: string | null;
  role: UserRole;
  is_verified?: boolean;
  is_active: boolean;
  created_at?: string;
}

export type AuctionTier = "COMMON" | "EPIC" | "LEGENDARY" | "SURPRISE";
export type AuctionStatus = "PENDING" | "IN_AUCTION" | "SOLD" | "UNSOLD";

export interface Tournament {
  id: number;
  title: string;
  game_type: GameType;
  format_type?: TournamentFormat;
  requires_squad_registration?: boolean;
  knockout_format?: KnockoutFormat | null;
  is_auction?: boolean;
  match_format?: MatchFormat;
  team_size?: number;
  registration_config?: TournamentRegistrationConfig;
  default_purse?: number;
  description?: string | null;
  rules?: string | null;
  rulebook_pdf_url?: string | null;
  rulebook_pdf_filename?: string | null;
  entry_fee: number;
  prize_pool: number;
  start_date: string;
  status: TournamentStatus;
  created_at?: string;
  is_deleted?: boolean;
  registered_players_count: number;
  taken_clubs?: string[];
  max_players?: number;
  format?: string;
  banner_url?: string;
}

export interface Registration {
  id: number;
  user_id: number;
  tournament_id: number;
  payment_status: PaymentStatus;
  registration_date: string;
  player_name?: string | null;
  game_id?: string | null;
  game_name?: string | null;
  contact_number?: string | null;
  is_confirmed?: boolean;
  is_deleted?: boolean;
  auction_tier?: AuctionTier | null;
  base_price?: number;
  sold_to_franchise_id?: number | null;
  sold_price?: number | null;
  auction_status?: AuctionStatus;
  ovr_rating?: number;
  team_name?: string | null;
  teammates?: Array<Record<string, any>> | null;
  custom_responses?: Record<string, any> | null;
  payment_reference?: string | null;
  has_payment_screenshot?: boolean;
  payment_screenshot_url?: string | null;
  payment_screenshot_mime?: string | null;
  payment_verified_at?: string | null;
  payment_admin_note?: string | null;
  display_player_name?: string | null;
  display_game_id?: string | null;
  display_game_name?: string | null;
  display_contact_number?: string | null;
  user?: {
    id: number;
    name?: string | null;
    username: string;
    game_id?: string | null;
    whatsapp_number?: string | null;
    role: UserRole;
  };
  tournament?: {
    id: number;
    title: string;
    game_type: GameType;
    format_type?: TournamentFormat;
    entry_fee: number;
    status: TournamentStatus;
    start_date: string;
    is_auction?: boolean;
  };
}

export interface AuctionFranchise {
  id: number;
  tournament_id: number;
  team_name: string;
  team_short_code: string;
  team_logo_url?: string | null;
  purse_balance: number;
  initial_purse: number;
  owner_id?: number | null;
  owner_name?: string | null;
  owner_username?: string | null;
  owner_email?: string | null;
  owner_role?: string | null;
  is_captain_demoted?: boolean;
  players_count?: number;
  created_at?: string;
}

export interface CaptainAssignment {
  tournament_id: number;
  tournament_name: string;
  franchise_id: number;
  team_name: string;
  short_code: string;
  logo_url?: string | null;
  purse_balance: number;
}

export interface UserSearchItem {
  id: number;
  name?: string | null;
  username?: string | null;
  email: string;
  game_id?: string | null;
  role: string;
}

export interface AuctionPlayer {
  id: number;
  user_id: number;
  tournament_id: number;
  player_name: string;
  name?: string | null;
  full_name?: string | null;
  game_id: string;
  game_name?: string | null;
  contact_number?: string | null;
  auction_tier?: AuctionTier | null;
  base_price: number;
  sold_to_franchise_id?: number | null;
  sold_to_franchise_name?: string | null;
  sold_to_franchise_code?: string | null;
  sold_price?: number | null;
  auction_status: AuctionStatus;
  ovr_rating?: number;
  team_name?: string | null;
  teammates?: Array<Record<string, any>> | null;
  custom_responses?: Record<string, any> | null;
  payment_reference?: string | null;
  has_payment_screenshot?: boolean;
  payment_screenshot_url?: string | null;
  payment_screenshot_mime?: string | null;
  payment_verified_at?: string | null;
  payment_admin_note?: string | null;
}

export interface SoldPlayerItem {
  registration_id?: number;
  player_id: number;
  player_name: string;
  tier?: string | null;
  ign?: string | null;
  ovr_rating?: number;
  franchise_id: number;
  franchise_name: string;
  franchise_short_code: string;
  franchise_logo_url?: string | null;
  sold_price: number;
  winning_bid?: number;
  sold_at?: string | null;
}

export interface AuctionRoomState {
  tournament_id: number;
  tournament_title: string;
  is_auction: boolean;
  status: string;
  current_player?: AuctionPlayer | null;
  current_bid: number;
  next_bid: number;
  highest_bidder_franchise?: {
    id: number;
    team_name: string;
    team_short_code: string;
    team_logo_url?: string | null;
    owner_id?: number | null;
    purse_balance?: number;
  } | null;
  timer_seconds: number;
  spectator_count: number;
  franchises: AuctionFranchise[];
  bid_history: Array<{
    amount: number;
    franchise_id: number;
    team_name: string;
    team_short_code: string;
    timestamp: string;
  }>;
  sold_players?: SoldPlayerItem[];
  auto_timer_enabled?: boolean;
  no_bid_unsold_seconds?: number;
  bid_gap_seconds?: number;
  timer_phase?: "opening_bid" | "bid_gap" | "paused" | "idle" | string;
  timer_expires_at?: string | null;
  timer_remaining_paused_sec?: number | null;
  server_time?: string | null;
  active_warning?: string | null;
}

export interface AuctionSettings {
  auto_timer_enabled: boolean;
  no_bid_unsold_seconds: number;
  bid_gap_seconds: number;
}

export interface AuctionSettingsUpdatePayload {
  auto_timer_enabled?: boolean;
  no_bid_unsold_seconds?: number;
  bid_gap_seconds?: number;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface LoginPayload {
  username_or_email?: string;
  email_or_whatsapp?: string;
  email?: string;
  whatsapp?: string;
  password: string;
}

export interface CaptchaChallenge {
  captcha_token: string;
  captcha_svg: string;
}

export interface SignupPayload {
  name: string;
  email: string;
  whatsapp: string;
  game_id: string;
  primary_game?: "fc" | "pes" | "both";
  game_profiles?: {
    fc?: GameProfileEntry;
    pes?: GameProfileEntry;
  };
  password: string;
  secret_role_code?: string;
  role?: UserRole;
  captcha_token?: string;
  captcha_answer?: string;
}

export interface UserGameProfilesUpdatePayload {
  game: "fc" | "pes";
  profile: GameProfileEntry;
  bio?: string | null;
}

export interface UserIdentityUpdatePayload {
  name?: string;
  username?: string;
  game_id?: string;
  bio?: string | null;
}

export interface ChatMessage {
  id: string;
  user_id: string;
  username: string;
  role: string;
  game_id?: string;
  message: string;
  timestamp: string;
}

export interface SignupResponse {
  message: string;
  email: string;
  user_id: number;
  is_verified: boolean;
  access_token?: string;
  token_type?: string;
  user?: User;
}

export interface VerifyOtpPayload {
  email: string;
  otp: string;
}

export interface VerifyOtpResponse {
  message: string;
  email: string;
  is_verified: boolean;
}

export interface RegisterPayload {
  username?: string;
  name?: string;
  email: string;
  password: string;
  game_id: string;
  whatsapp?: string;
  role?: UserRole;
}

export interface MatchHistoryItem {
  id: string;
  tournament_title: string;
  game_type: GameType;
  opponent_name: string;
  opponent_game_id: string;
  round: string;
  score: string;
  result: "WIN" | "LOSS" | "DRAW";
  date: string;
}

export interface MatchFixture {
  id: number;
  tournament_id: number;
  player1_id?: number | null;
  player2_id?: number | null;
  player1_display_name?: string | null;
  player2_display_name?: string | null;
  player1_team_name?: string | null;
  player2_team_name?: string | null;
  stage: string;
  next_match_id?: number | null;
  match_report?: string | null;
  player1_score: number;
  player2_score: number;
  verified_winner_id?: number | null;
  is_completed: boolean;
  created_at: string;
  updated_at: string;
  player1?: {
    id: number;
    username: string;
    name?: string | null;
    game_id?: string | null;
  };
  player2?: {
    id: number;
    username: string;
    name?: string | null;
    game_id?: string | null;
  };
  verified_winner?: {
    id: number;
    username: string;
    name?: string | null;
  };
}

export interface Announcement {
  id: number;
  message: string;
  message_text?: string;
  admin_id: number;
  tournament_id?: number | null;
  timestamp: string;
  created_at?: string;
  admin?: {
    id: number;
    username: string;
    name?: string | null;
  };
}

export interface StandingRow {
  player_id: number;
  username: string;
  name?: string | null;
  display_name?: string | null;
  displayName?: string | null;
  player_name?: string | null;
  fullName?: string | null;
  game_id?: string | null;
  stage: string;
  // Core tournament specification columns
  MP: number;
  W: number;
  D: number;
  L: number;
  GF: number;
  GA: number;
  GD: number;
  Pts: number;
  // Lowercase compatibility aliases
  played?: number;
  won?: number;
  drawn?: number;
  lost?: number;
  goals_for?: number;
  goals_against?: number;
  goal_difference?: number;
  points?: number;
}

export interface TournamentStandings {
  tournament_id: number;
  format_type: string;
  standings: StandingRow[];
  groups: Record<string, StandingRow[]>;
}

export interface TournamentCreatePayload {
  title: string;
  game_type: GameType;
  format_type: TournamentFormat;
  requires_squad_registration?: boolean;
  knockout_format?: KnockoutFormat | null;
  is_auction?: boolean;
  match_format?: MatchFormat;
  team_size?: number;
  registration_config?: TournamentRegistrationConfig;
  default_purse?: number;
  description?: string | null;
  rules?: string | null;
  rulebook_pdf_url?: string | null;
  rulebook_pdf_filename?: string | null;
  entry_fee: number;
  prize_pool: number;
  start_date: string;
}

export interface MatchScoreUpdatePayload {
  player1_score: number;
  player2_score: number;
  is_completed?: boolean;
  verified_winner_id?: number | null;
  stage?: string;
}

export interface SquadPlayer {
  id: number;
  squad_id: number;
  player_name: string;
  position?: string | null;
  shirt_number?: number | null;
  created_at?: string;
}

export interface TournamentSquad {
  id: number;
  tournament_id: number;
  user_id: number;
  squad_name?: string | null;
  created_at?: string;
  players: SquadPlayer[];
  user?: {
    id: number;
    username: string;
    name?: string | null;
    game_id?: string | null;
  };
}

export type MatchEventType = "GOAL" | "YELLOW_CARD" | "RED_CARD";

export interface MatchEvent {
  id: number;
  match_id: number;
  tournament_id: number;
  squad_player_id?: number | null;
  event_type: MatchEventType;
  minute?: number | null;
  created_at?: string;
  squad_player?: SquadPlayer | null;
}

export interface MatchEventInput {
  squad_player_id?: number | null;
  event_type: MatchEventType;
  minute?: number | null;
}

export interface OfficialMatchResultPayload {
  player1_score: number;
  player2_score: number;
  events: MatchEventInput[];
}

export interface PlayerStatItem {
  squad_player_id: number;
  player_name: string;
  count: number;
  user_id?: number | null;
  username?: string | null;
  competitor_name?: string | null;
  squad_name?: string | null;
}

export interface TournamentStats {
  tournament_id: number;
  top_scorers: PlayerStatItem[];
  most_yellow_cards: PlayerStatItem[];
  most_red_cards: PlayerStatItem[];
}

export interface MatchSheet {
  match: MatchFixture;
  home_squad: TournamentSquad | null;
  away_squad: TournamentSquad | null;
  events: MatchEvent[];
}

export interface TournamentOneClickRegisterPayload {
  name?: string;
  game_id?: string;
  game_name?: string;
  whatsapp?: string;
  whatsapp_number?: string;
  is_available_to_play?: boolean;
  squad_players?: string[];
  squad_name?: string;
  ovr_rating?: number;
  team_name?: string | null;
  teammates?: Array<Record<string, any>> | null;
  custom_responses?: Record<string, any> | null;
  payment_reference?: string | null;
  has_payment_screenshot?: boolean;
  payment_screenshot_url?: string | null;
  payment_screenshot_mime?: string | null;
  payment_verified_at?: string | null;
  payment_admin_note?: string | null;
}

export interface TournamentRegistrationPayload {
  name: string;
  game_id: string;
  game_name: string;
  whatsapp_number?: string;
  is_available_to_play: boolean;
  squad_players?: string[];
  squad_name?: string;
  ovr_rating: number;
  team_name?: string;
  teammates?: Array<Record<string, any>>;
  custom_responses?: Record<string, any>;
  payment_reference?: string;
}

export interface RosterCompetitor {
  slot_number: number;
  registration_id: number;
  user_id: number;
  player_name: string;
  game_id: string;
  game_name: string;
  contact_number?: string | null;
  is_confirmed: boolean;
  ovr_rating?: number;
  team_name?: string | null;
  teammates?: Array<Record<string, any>> | null;
  custom_responses?: Record<string, any> | null;
  payment_reference?: string | null;
  has_payment_screenshot?: boolean;
  payment_screenshot_url?: string | null;
  payment_screenshot_mime?: string | null;
  payment_verified_at?: string | null;
  payment_admin_note?: string | null;
  payment_status: PaymentStatus;
  registration_date: string;
  account_username?: string | null;
  account_email?: string | null;
}

export interface RosterDocument {
  document_id: string;
  federation: string;
  document_title: string;
  classification: string;
  generated_at: string;
  tournament: {
    id: number;
    title: string;
    game_type: GameType;
    format_type?: TournamentFormat;
    entry_fee: number;
    prize_pool: number;
    start_date: string;
    status: TournamentStatus;
  };
  stats: {
    total_registered: number;
    confirmed_available: number;
    free_entries: number;
    paid_entries: number;
    pending_entries: number;
  };
  competitors: RosterCompetitor[];
}

export interface PlatformStats {
  id: number;
  total_prize_money: number;
  active_competitors: number;
  tournaments_hosted: number;
  updated_at?: string;
}

export interface PlatformStatsUpdatePayload {
  total_prize_money?: number;
  active_competitors?: number;
  tournaments_hosted?: number;
}

export interface StaffMember {
  id: number;
  name?: string | null;
  username?: string | null;
  email: string;
  game_id?: string | null;
  role: 'admin' | 'executive' | 'player' | string;
  is_boss?: boolean;
  franchise_name?: string | null;
  tournament_title?: string | null;
  franchise_id?: number | null;
  tournament_id?: number | null;
}

export interface StaffOverviewResponse {
  admins: StaffMember[];
  executives: StaffMember[];
  total_admins: number;
  total_executives: number;
}



