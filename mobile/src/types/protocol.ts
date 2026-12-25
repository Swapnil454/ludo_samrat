/**
 * Canonical types matching backend REST API and proto/ws_protocol.md (v1).
 */

export type Currency = 'COIN' | 'INR' | 'USD';
export type GameMode = 'classic' | 'quick' | 'one_kill_win' | 'team_up_classic' | 'team_up_quick';
export type GamePhase = 'awaiting_roll' | 'awaiting_move' | 'finished';
export type SeatColor = 'RED' | 'GREEN' | 'YELLOW' | 'BLUE';

export const SEAT_COLORS: Record<number, SeatColor> = {
  0: 'RED',
  1: 'GREEN',
  2: 'YELLOW',
  3: 'BLUE',
};

export const ALLOWED_EMOTES = [
  { id: 'clap', label: '👏' },
  { id: 'fire', label: '🔥' },
  { id: 'laugh', label: '😂' },
  { id: 'wow', label: '😮' },
  { id: 'thumbs_up', label: '👍' },
  { id: 'sad', label: '😢' },
  { id: 'angry', label: '😤' },
  { id: 'gg', label: 'GG' },
] as const;

export interface EconomyBootstrap {
  mode: 'virtual' | 'real_money';
  active_currency: Currency;
  real_money_enabled: boolean;
  deposits_enabled: boolean;
  withdrawals_enabled: boolean;
  kyc_required: boolean;
  starter_bonus: number;
  daily_bonus: number;
  geo_allowed: boolean;
}

export interface BootstrapResponse {
  economy: EconomyBootstrap;
  features: Record<string, boolean>;
  min_app_version: string;
  server_ts_ms: number;
}

export interface User {
  id: string;
  username: string;
  display_name: string;
  avatar_id: string;
  auth_provider: string;
  kyc_status: 'unverified' | 'pending' | 'verified' | 'rejected';
  role: string;
  last_daily_claim_at?: string;
  created_at: string;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  access_expires_in_sec: number;
  refresh_expires_in_sec: number;
}

export interface MatchTier {
  id: string;
  slug: string;
  title: string;
  mode: GameMode;
  player_count: number;
  tokens_per_player: number;
  currency: Currency;
  entry_fee: number;
  rake_bps: number;
  pot_total: number;
  winner_prize: number;
  turn_timeout_sec: number;
  quick_first_wins: boolean;
  allow_bots: boolean;
}

export interface UserBalances {
  currency: Currency;
  bonus: number;
  deposit: number;
  winnings: number;
  total: number;
}

export interface LedgerEntryView {
  id: number;
  transaction_id: string;
  tx_type: string;
  currency: Currency;
  bucket: string;
  amount_signed: number;
  balance_after: number;
  reference_type: string;
  reference_id: string;
  created_at: string;
}

export interface ClientEnvelope {
  v: 1;
  type: string;
  req_id?: string;
  match_id?: string;
  payload?: Record<string, unknown>;
}

export interface ServerEnvelope<T = Record<string, unknown>> {
  v: 1;
  type: string;
  seq?: number;
  match_id?: string;
  ts_ms: number;
  req_id?: string;
  payload: T;
}

export interface PlayerState {
  seat: number;
  user_id: string;
  is_bot: boolean;
  status: 'active' | 'finished' | 'forfeited';
  rank: number;
  tokens: number[]; // -1 base, 0..50 outer loop, 51..55 home lane, 56 home
}

export interface RoomSnapshot {
  match_id: string;
  mode: GameMode;
  currency: Currency;
  entry_fee: number;
  pot_total: number;
  players: PlayerState[];
  current_seat: number;
  phase: GamePhase;
  pending_dice: number;
  legal_moves: number[];
  turn_deadline_ms: number;
  server_seed_hash: string;
  last_seq: number;
}

export interface MatchFoundPayload {
  match_id: string;
  config_id: string;
  mode: GameMode;
  currency: Currency;
  entry_fee: number;
  pot_total: number;
  rake_total: number;
  server_seed_hash: string;
}

export interface MatchRanking {
  seat: number;
  user_id: string;
  rank: number;
  status: string;
  payout: number;
}

export interface MatchEndedPayload {
  match_id: string;
  reason: string;
  rankings: MatchRanking[];
  server_seed: string;
}
