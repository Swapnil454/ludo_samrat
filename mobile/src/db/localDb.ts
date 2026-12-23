import { getPersistenceAdapter } from './persistenceAdapter';
import {
  computeLevelProgress,
  computePerformanceRating,
  createDefaultSettings,
  createEmptyStats,
  DB_KEYS,
  DB_SCHEMA_VERSION,
  MAX_MATCH_HISTORY,
  ROYAL_AVATARS,
  sanitizeDisplayName,
  sanitizeStatusText,
  type AppSettingsRecord,
  type AuthProviderType,
  type AuthSessionRecord,
  type LocalWalletRecord,
  type MatchHistoryRecord,
  type PlayerProfileRecord,
  type PlayerStatsRecord,
  type SpinStateRecord,
  type DailyGiftStateRecord,
} from './schema';

function readJson<T>(key: string): T | null {
  const raw = getPersistenceAdapter().getItem(key);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson<T>(key: string, value: T): void {
  getPersistenceAdapter().setItem(key, JSON.stringify(value));
}

function generateLocalPlayerId(): string {
  const hex = () => Math.floor(Math.random() * 16).toString(16);
  return Array.from({ length: 24 }, hex).join('');
}

export interface GuestInitInput {
  playerId?: string;
  username?: string;
  displayName: string;
  deviceId: string;
  avatarId?: string;
  countryCode?: string;
  starterCoins?: number;
  starterDiamonds?: number;
}

export interface RecordMatchInput {
  matchId: string;
  mode: MatchHistoryRecord['mode'];
  won: boolean;
  rank: number;
  tokensCaptured: number;
  tokensKilled: number;
  prizeCoins: number;
}

export interface FirebaseLinkPayload {
  firebaseUid: string;
  provider: Exclude<AuthProviderType, 'guest'>;
  email: string | null;
  displayName?: string | null;
  photoUrl?: string | null;
}

/**
 * Separated domain repositories — fetching `localDb.profile.get()` NEVER reads
 * online players, matchmaking, wallet ledger, or match history.
 */
export const localDb = {
  getSchemaVersion(): number {
    const v = getPersistenceAdapter().getItem(DB_KEYS.SCHEMA_VERSION);
    return v ? Number(v) || 0 : 0;
  },

  isInitialized(): boolean {
    return Boolean(readJson<PlayerProfileRecord>(DB_KEYS.PLAYER_PROFILE));
  },

  isDurable(): boolean {
    return getPersistenceAdapter().isDurable;
  },

  getEngineName(): string {
    return getPersistenceAdapter().engineName;
  },

  /**
   * Called on first "Play as Guest" click: creates cleanly separated local tables
   * if not already initialized, preserving any existing local progress.
   */
  initForGuest(input: GuestInitInput): {
    profile: PlayerProfileRecord;
    stats: PlayerStatsRecord;
    wallet: LocalWalletRecord;
    session: AuthSessionRecord;
  } {
    const now = new Date().toISOString();
    const adapter = getPersistenceAdapter();
    adapter.setItem(DB_KEYS.SCHEMA_VERSION, String(DB_SCHEMA_VERSION));

    let profile = readJson<PlayerProfileRecord>(DB_KEYS.PLAYER_PROFILE);
    if (!profile) {
      const safeName = sanitizeDisplayName(input.displayName) ?? 'Player';
      const playerId = input.playerId?.trim() || generateLocalPlayerId();
      const avatarId =
        input.avatarId && ROYAL_AVATARS.some(a => a.id === input.avatarId)
          ? input.avatarId
          : ROYAL_AVATARS[0].id;

      profile = {
        player_id: playerId,
        firebase_uid: null,
        auth_provider: 'guest',
        username: input.username?.trim() || safeName.toLowerCase().replace(/[^a-z0-9]/g, ''),
        display_name: safeName,
        avatar_id: avatarId,
        status_text: '',
        country_code: (input.countryCode ?? 'IN').toUpperCase(),
        email: null,
        photo_url: null,
        created_at: now,
        updated_at: now,
      };
      writeJson(DB_KEYS.PLAYER_PROFILE, profile);
    } else if (input.playerId && profile.player_id !== input.playerId) {
      // Sync backend guest ID only when still unlinked guest
      if (profile.auth_provider === 'guest') {
        profile = { ...profile, player_id: input.playerId, updated_at: now };
        writeJson(DB_KEYS.PLAYER_PROFILE, profile);
      }
    }

    let stats = readJson<PlayerStatsRecord>(DB_KEYS.PLAYER_STATS);
    if (!stats) {
      stats = createEmptyStats(now);
      writeJson(DB_KEYS.PLAYER_STATS, stats);
    }

    let wallet = readJson<LocalWalletRecord>(DB_KEYS.LOCAL_WALLET);
    if (!wallet) {
      wallet = {
        coins: Math.max(0, Math.floor(input.starterCoins ?? 5000)),
        diamonds: Math.max(0, Math.floor(input.starterDiamonds ?? 50)),
        updated_at: now,
      };
      writeJson(DB_KEYS.LOCAL_WALLET, wallet);
    }

    if (!readJson<MatchHistoryRecord[]>(DB_KEYS.MATCH_HISTORY)) {
      writeJson<MatchHistoryRecord[]>(DB_KEYS.MATCH_HISTORY, []);
    }

    const session: AuthSessionRecord = {
      player_id: profile.player_id,
      firebase_uid: profile.firebase_uid,
      auth_provider: profile.auth_provider,
      is_guest: profile.auth_provider === 'guest',
      device_id: input.deviceId,
      last_login_at: now,
      linked_at: profile.auth_provider === 'guest' ? null : now,
    };
    writeJson(DB_KEYS.AUTH_SESSION, session);

    return { profile, stats, wallet, session };
  },

  // --------------------------------------------------------------------------
  // 1. PROFILE ONLY — lightweight single-table read/write
  // --------------------------------------------------------------------------
  profile: {
    get(): PlayerProfileRecord | null {
      return readJson<PlayerProfileRecord>(DB_KEYS.PLAYER_PROFILE);
    },

    updateStatus(rawStatus: string): PlayerProfileRecord | null {
      const current = readJson<PlayerProfileRecord>(DB_KEYS.PLAYER_PROFILE);
      if (!current) {
        return null;
      }
      const next: PlayerProfileRecord = {
        ...current,
        status_text: sanitizeStatusText(rawStatus),
        updated_at: new Date().toISOString(),
      };
      writeJson(DB_KEYS.PLAYER_PROFILE, next);
      return next;
    },

    updateDisplayName(rawName: string): PlayerProfileRecord | null {
      const current = readJson<PlayerProfileRecord>(DB_KEYS.PLAYER_PROFILE);
      const valid = sanitizeDisplayName(rawName);
      if (!current || !valid) {
        return null;
      }
      const next: PlayerProfileRecord = {
        ...current,
        display_name: valid,
        updated_at: new Date().toISOString(),
      };
      writeJson(DB_KEYS.PLAYER_PROFILE, next);
      return next;
    },

    updateAvatar(avatarId: string): PlayerProfileRecord | null {
      const current = readJson<PlayerProfileRecord>(DB_KEYS.PLAYER_PROFILE);
      if (!current || !ROYAL_AVATARS.some(a => a.id === avatarId)) {
        return null;
      }
      const next: PlayerProfileRecord = {
        ...current,
        avatar_id: avatarId,
        updated_at: new Date().toISOString(),
      };
      writeJson(DB_KEYS.PLAYER_PROFILE, next);
      return next;
    },

    linkFirebaseAccount(payload: FirebaseLinkPayload): PlayerProfileRecord | null {
      const current = readJson<PlayerProfileRecord>(DB_KEYS.PLAYER_PROFILE);
      if (!current) {
        return null;
      }
      const now = new Date().toISOString();
      const safeName = payload.displayName ? sanitizeDisplayName(payload.displayName) : null;
      const next: PlayerProfileRecord = {
        ...current,
        firebase_uid: payload.firebaseUid,
        auth_provider: payload.provider,
        email: payload.email,
        photo_url: payload.photoUrl ?? current.photo_url,
        display_name: safeName ?? current.display_name,
        updated_at: now,
      };
      writeJson(DB_KEYS.PLAYER_PROFILE, next);

      const session = readJson<AuthSessionRecord>(DB_KEYS.AUTH_SESSION);
      if (session) {
        writeJson<AuthSessionRecord>(DB_KEYS.AUTH_SESSION, {
          ...session,
          firebase_uid: payload.firebaseUid,
          auth_provider: payload.provider,
          is_guest: false,
          linked_at: now,
          last_login_at: now,
        });
      }
      return next;
    },
  },

  // --------------------------------------------------------------------------
  // 2. STATS ONLY — streaks, captures, kills, rating, XP/level
  // --------------------------------------------------------------------------
  stats: {
    get(): PlayerStatsRecord {
      return readJson<PlayerStatsRecord>(DB_KEYS.PLAYER_STATS) ?? createEmptyStats();
    },

    recordMatchOutcome(input: RecordMatchInput): PlayerStatsRecord {
      const now = new Date().toISOString();
      const cur = readJson<PlayerStatsRecord>(DB_KEYS.PLAYER_STATS) ?? createEmptyStats(now);

      const safeCaptures = Math.max(0, Math.floor(input.tokensCaptured));
      const safeKilled = Math.max(0, Math.floor(input.tokensKilled));
      const nextStreak = input.won ? cur.win_streak + 1 : 0;
      const nextBestStreak = Math.max(cur.best_win_streak, nextStreak);
      const xpGain =
        (input.won ? 60 : 20) +
        safeCaptures * 10 +
        (input.mode === 'tournament' && input.won ? 90 : 0);
      const nextXp = cur.xp + xpGain;
      const { level } = computeLevelProgress(nextXp);

      const draft: PlayerStatsRecord = {
        games_won: cur.games_won + (input.won ? 1 : 0),
        games_lost: cur.games_lost + (input.won ? 0 : 1),
        matches_played: cur.matches_played + 1,
        win_streak: nextStreak,
        best_win_streak: nextBestStreak,
        tokens_captured: cur.tokens_captured + safeCaptures,
        tokens_killed: cur.tokens_killed + safeKilled,
        tournaments_won:
          cur.tournaments_won + (input.mode === 'tournament' && input.won ? 1 : 0),
        xp: nextXp,
        level,
        performance_rating: 0,
        updated_at: now,
      };
      draft.performance_rating = computePerformanceRating(draft);
      writeJson(DB_KEYS.PLAYER_STATS, draft);

      // Append compact record into separated match_history table
      const existing = readJson<MatchHistoryRecord[]>(DB_KEYS.MATCH_HISTORY) ?? [];
      const entry: MatchHistoryRecord = {
        match_id: input.matchId,
        mode: input.mode,
        won: input.won,
        rank: Math.max(1, Math.floor(input.rank)),
        tokens_captured: safeCaptures,
        tokens_killed: safeKilled,
        prize_coins: Math.max(0, Math.floor(input.prizeCoins)),
        ended_at: now,
      };
      const updated = [entry, ...existing].slice(0, MAX_MATCH_HISTORY);
      writeJson(DB_KEYS.MATCH_HISTORY, updated);

      return draft;
    },
  },

  // --------------------------------------------------------------------------
  // 3. MATCH HISTORY ONLY
  // --------------------------------------------------------------------------
  matches: {
    list(limit = 20): MatchHistoryRecord[] {
      const rows = readJson<MatchHistoryRecord[]>(DB_KEYS.MATCH_HISTORY) ?? [];
      return rows.slice(0, Math.max(1, limit));
    },
  },

  // --------------------------------------------------------------------------
  // 4. LOCAL WALLET ONLY (isolated from online PostgreSQL ledger)
  // --------------------------------------------------------------------------
  wallet: {
    get(): LocalWalletRecord {
      return (
        readJson<LocalWalletRecord>(DB_KEYS.LOCAL_WALLET) ?? {
          coins: 5000,
          diamonds: 50,
          updated_at: new Date().toISOString(),
        }
      );
    },

    setCoins(coins: number): LocalWalletRecord {
      const cur = localDb.wallet.get();
      const next: LocalWalletRecord = {
        ...cur,
        coins: Math.max(0, Math.floor(coins)),
        updated_at: new Date().toISOString(),
      };
      writeJson(DB_KEYS.LOCAL_WALLET, next);
      return next;
    },

    addDiamonds(amount: number): LocalWalletRecord {
      const cur = localDb.wallet.get();
      const next: LocalWalletRecord = {
        ...cur,
        diamonds: Math.max(0, cur.diamonds + Math.floor(amount)),
        updated_at: new Date().toISOString(),
      };
      writeJson(DB_KEYS.LOCAL_WALLET, next);
      return next;
    },
  },

  // --------------------------------------------------------------------------
  // 5. AUTH SESSION ONLY (Firebase-ready metadata)
  // --------------------------------------------------------------------------
  session: {
    get(): AuthSessionRecord | null {
      return readJson<AuthSessionRecord>(DB_KEYS.AUTH_SESSION);
    },

    clear(): void {
      getPersistenceAdapter().removeItem(DB_KEYS.AUTH_SESSION);
    },
  },

  // --------------------------------------------------------------------------
  // 6. APP SETTINGS ONLY (language, audio, music, vibration, search privacy)
  // --------------------------------------------------------------------------
  settings: {
    get(): AppSettingsRecord {
      return readJson<AppSettingsRecord>(DB_KEYS.APP_SETTINGS) ?? createDefaultSettings();
    },

    update(partial: Partial<Omit<AppSettingsRecord, 'updated_at'>>): AppSettingsRecord {
      const cur = localDb.settings.get();
      const next: AppSettingsRecord = {
        ...cur,
        ...partial,
        search_privacy:
          partial.search_privacy === 'private'
            ? 'private'
            : partial.search_privacy === 'public'
              ? 'public'
              : cur.search_privacy,
        updated_at: new Date().toISOString(),
      };
      writeJson(DB_KEYS.APP_SETTINGS, next);
      return next;
    },
  },

  // --------------------------------------------------------------------------
  // 7. LUCKY 7 MINI-GAME HISTORY ONLY (latest 6..20 rolled totals)
  // --------------------------------------------------------------------------
  lucky7: {
    getHistory(): number[] {
      return readJson<number[]>(DB_KEYS.LUCKY7_HISTORY) ?? [];
    },

    pushTotal(total: number, limit = 6): number[] {
      const safe = Math.min(12, Math.max(2, Math.floor(total)));
      const next = [safe, ...(readJson<number[]>(DB_KEYS.LUCKY7_HISTORY) ?? [])].slice(0, Math.max(1, limit));
      writeJson(DB_KEYS.LUCKY7_HISTORY, next);
      return next;
    },
  },

  // --------------------------------------------------------------------------
  // 8. SPIN WHEEL STATE (hourly cooldown + lifetime stats)
  // --------------------------------------------------------------------------
  spin: {
    get(): SpinStateRecord {
      return (
        readJson<SpinStateRecord>(DB_KEYS.SPIN_STATE) ?? {
          next_free_spin_at: 0,
          total_spins: 0,
          total_won: 0,
          last_reward: 0,
        }
      );
    },

    recordSpin(rewardCoins: number, nextFreeSpinAt?: number): SpinStateRecord {
      const cur = localDb.spin.get();
      const safeReward = Math.max(0, Math.floor(rewardCoins));
      const next: SpinStateRecord = {
        next_free_spin_at: nextFreeSpinAt !== undefined ? Math.max(0, nextFreeSpinAt) : cur.next_free_spin_at,
        total_spins: cur.total_spins + 1,
        total_won: cur.total_won + safeReward,
        last_reward: safeReward,
      };
      writeJson(DB_KEYS.SPIN_STATE, next);
      return next;
    },
  },

  // --------------------------------------------------------------------------
  // 9. DAILY 3D GIFT BOX STATE (strict 24h cooldown + streak)
  // --------------------------------------------------------------------------
  dailyGift: {
    get(): DailyGiftStateRecord {
      return (
        readJson<DailyGiftStateRecord>(DB_KEYS.DAILY_GIFT_STATE) ?? {
          next_claim_at: 0,
          streak: 0,
          total_claimed: 0,
          last_coins: 0,
          last_diamonds: 0,
        }
      );
    },

    recordClaim(coins: number, diamonds: number, nextClaimAt: number): DailyGiftStateRecord {
      const cur = localDb.dailyGift.get();
      const next: DailyGiftStateRecord = {
        next_claim_at: Math.max(0, Math.floor(nextClaimAt)),
        streak: cur.streak + 1,
        total_claimed: cur.total_claimed + 1,
        last_coins: Math.max(0, Math.floor(coins)),
        last_diamonds: Math.max(0, Math.floor(diamonds)),
      };
      writeJson(DB_KEYS.DAILY_GIFT_STATE, next);
      return next;
    },
  },

  /** Full reset (for tests / explicit "Reset Local Data"). */
  resetAll(): void {
    const adapter = getPersistenceAdapter();
    Object.values(DB_KEYS).forEach(k => adapter.removeItem(k));
  },
};
