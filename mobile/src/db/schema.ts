/**
 * Canonical Local Device Database Schema (v1)
 *
 * Strictly SEPARATED domain collections so every query fetches ONLY what it needs:
 *  - `player_profile` : Pure identity & display data (NO stats, NO online players, NO ledger)
 *  - `player_stats`   : Gameplay counters, streaks, XP/level, performance rating
 *  - `local_wallet`   : Offline virtual coins & diamonds (isolated from online PostgreSQL ledger)
 *  - `match_history`  : Compact ring-buffer of latest local/online match results
 *  - `auth_session`   : Firebase-ready auth linkage metadata (NO raw passwords)
 */

export const DB_SCHEMA_VERSION = 1;
export const MAX_STATUS_LENGTH = 100;
export const MAX_DISPLAY_NAME_LENGTH = 20;
export const MIN_DISPLAY_NAME_LENGTH = 2;
export const MAX_MATCH_HISTORY = 100;

export const DB_KEYS = {
  SCHEMA_VERSION: 'ludo_samrat.db.schema_version',
  PLAYER_PROFILE: 'ludo_samrat.db.player_profile',
  PLAYER_STATS: 'ludo_samrat.db.player_stats',
  LOCAL_WALLET: 'ludo_samrat.db.local_wallet',
  MATCH_HISTORY: 'ludo_samrat.db.match_history',
  AUTH_SESSION: 'ludo_samrat.db.auth_session',
  APP_SETTINGS: 'ludo_samrat.db.app_settings',
  LUCKY7_HISTORY: 'ludo_samrat.db.lucky7_history',
  SPIN_STATE: 'ludo_samrat.db.spin_state',
  DAILY_GIFT_STATE: 'ludo_samrat.db.daily_gift_state',
} as const;

export interface DailyGiftStateRecord {
  next_claim_at: number;
  streak: number;
  total_claimed: number;
  last_coins: number;
  last_diamonds: number;
}

export interface SpinStateRecord {
  next_free_spin_at: number;
  total_spins: number;
  total_won: number;
  last_reward: number;
}

export interface AppSettingsRecord {
  language: string;
  audio_enabled: boolean;
  music_enabled: boolean;
  vibration_enabled: boolean;
  search_privacy: 'public' | 'private';
  updated_at: string;
}

export function createDefaultSettings(nowIso = new Date().toISOString()): AppSettingsRecord {
  return {
    language: 'en',
    audio_enabled: true,
    music_enabled: true,
    vibration_enabled: true,
    search_privacy: 'public',
    updated_at: nowIso,
  };
}

export type AuthProviderType = 'guest' | 'google' | 'apple' | 'phone' | 'email';

export interface PlayerProfileRecord {
  player_id: string;
  /** Populated once user links / signs in via Firebase Authentication SDK. */
  firebase_uid: string | null;
  auth_provider: AuthProviderType;
  username: string;
  display_name: string;
  avatar_id: string;
  status_text: string;
  country_code: string;
  email: string | null;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlayerStatsRecord {
  games_won: number;
  games_lost: number;
  matches_played: number;
  win_streak: number;
  best_win_streak: number;
  tokens_captured: number;
  tokens_killed: number;
  performance_rating: number;
  tournaments_won: number;
  xp: number;
  level: number;
  updated_at: string;
}

export interface LocalWalletRecord {
  coins: number;
  diamonds: number;
  updated_at: string;
}

export interface MatchHistoryRecord {
  match_id: string;
  mode: 'vs_computer' | 'pass_and_play' | 'online' | 'tournament';
  won: boolean;
  rank: number;
  tokens_captured: number;
  tokens_killed: number;
  prize_coins: number;
  ended_at: string;
}

export interface AuthSessionRecord {
  player_id: string;
  firebase_uid: string | null;
  auth_provider: AuthProviderType;
  is_guest: boolean;
  device_id: string;
  last_login_at: string;
  linked_at: string | null;
}

export interface AvatarOption {
  id: string;
  label: string;
  bg: string;
  ring: string;
  accent: string;
}

export const ROYAL_AVATARS: readonly AvatarOption[] = [
  { id: 'royal_blue', label: 'Samrat', bg: '#153F8A', ring: '#F4C64E', accent: '#75B8FF' },
  { id: 'royal_red', label: 'Raja', bg: '#7E1624', ring: '#F4C64E', accent: '#FF8694' },
  { id: 'royal_green', label: 'Warrior', bg: '#105B3A', ring: '#F4C64E', accent: '#62E8A2' },
  { id: 'royal_gold', label: 'Champion', bg: '#6E4C0A', ring: '#FFE074', accent: '#FFE694' },
  { id: 'royal_purple', label: 'Mystic', bg: '#471C7A', ring: '#E5BEFF', accent: '#C68BFF' },
  { id: 'royal_teal', label: 'Ace', bg: '#0E4E66', ring: '#6BE6F8', accent: '#9BF2FF' },
] as const;

export const RECOMMENDED_STATUSES: readonly string[] = [
  'Ready, Set, Ludo!',
  "Who's ready to Ludo?",
  "Let's play and be friends!",
  'Playing for the crown!',
  'Catch me if you can!',
  'Six machine is online!',
] as const;

/** Strip control chars and clamp status text cleanly to 100 chars. */
export function sanitizeStatusText(raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, MAX_STATUS_LENGTH);
}

/** Validate & normalize display name (2..20 printable chars). */
export function sanitizeDisplayName(raw: string): string | null {
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  if (cleaned.length < MIN_DISPLAY_NAME_LENGTH) {
    return null;
  }
  return cleaned.slice(0, MAX_DISPLAY_NAME_LENGTH);
}

/** XP required to advance from `level` to `level + 1`. */
export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 180 + (safeLevel - 1) * 90;
}

/** Compute level + remainder progress from cumulative XP. */
export function computeLevelProgress(totalXp: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progress: number;
} {
  let xpLeft = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (xpLeft >= xpRequiredForLevel(level)) {
    xpLeft -= xpRequiredForLevel(level);
    level += 1;
  }
  const nextLevelXp = xpRequiredForLevel(level);
  return {
    level,
    currentXp: xpLeft,
    nextLevelXp,
    progress: nextLevelXp > 0 ? Math.min(1, xpLeft / nextLevelXp) : 0,
  };
}

/** Balanced performance rating from win ratio, captures, streak, and tournaments. */
export function computePerformanceRating(stats: Pick<
  PlayerStatsRecord,
  'games_won' | 'games_lost' | 'best_win_streak' | 'tokens_captured' | 'tournaments_won'
>): number {
  const total = stats.games_won + stats.games_lost;
  if (total === 0) {
    return 0;
  }
  const winRate = stats.games_won / total;
  const raw =
    winRate * 500 +
    Math.min(250, stats.games_won * 18) +
    Math.min(120, stats.best_win_streak * 20) +
    Math.min(80, stats.tokens_captured * 4) +
    Math.min(50, stats.tournaments_won * 25);
  return Math.round(raw);
}

export function createEmptyStats(nowIso = new Date().toISOString()): PlayerStatsRecord {
  return {
    games_won: 0,
    games_lost: 0,
    matches_played: 0,
    win_streak: 0,
    best_win_streak: 0,
    tokens_captured: 0,
    tokens_killed: 0,
    performance_rating: 0,
    tournaments_won: 0,
    xp: 0,
    level: 1,
    updated_at: nowIso,
  };
}

export function findAvatarOption(avatarId?: string | null): AvatarOption {
  return ROYAL_AVATARS.find(a => a.id === avatarId) ?? ROYAL_AVATARS[0];
}
