import { localDb } from '../src/db/localDb';
import {
  computeLevelProgress,
  DB_KEYS,
  MAX_MATCH_HISTORY,
  MAX_STATUS_LENGTH,
  sanitizeDisplayName,
  sanitizeStatusText,
} from '../src/db/schema';
import { getPersistenceAdapter } from '../src/db/persistenceAdapter';

describe('localDb (separated schema & Firebase-ready)', () => {
  beforeEach(() => {
    localDb.resetAll();
  });

  it('creates strictly separated tables on first Play as Guest', () => {
    const init = localDb.initForGuest({
      displayName: 'Ace492',
      deviceId: 'dev_001',
      starterCoins: 5000,
      starterDiamonds: 50,
    });

    expect(init.profile.display_name).toBe('Ace492');
    expect(init.profile.auth_provider).toBe('guest');
    expect(init.profile.firebase_uid).toBeNull();
    expect(localDb.getSchemaVersion()).toBe(1);

    // Profile table contains ONLY profile fields (no stats / matches / coins)
    const rawProfile = JSON.parse(getPersistenceAdapter().getItem(DB_KEYS.PLAYER_PROFILE) ?? '{}');
    expect(rawProfile).not.toHaveProperty('games_won');
    expect(rawProfile).not.toHaveProperty('win_streak');
    expect(rawProfile).not.toHaveProperty('coins');
    expect(rawProfile).not.toHaveProperty('matches');
  });

  it('validates status text length and updates profile cleanly', () => {
    localDb.initForGuest({ displayName: 'Raj731', deviceId: 'dev_002' });
    const noisy = `  Ready,\n\tSet,\u0007 Ludo! ${'x'.repeat(120)}`;
    const updated = localDb.profile.updateStatus(noisy);

    expect(updated).not.toBeNull();
    expect(updated!.status_text.length).toBe(MAX_STATUS_LENGTH);
    expect(updated!.status_text.startsWith('Ready, Set, Ludo!')).toBe(true);
    expect(sanitizeStatusText('   Hello   World  ')).toBe('Hello World');
  });

  it('validates display names strictly', () => {
    expect(sanitizeDisplayName('A')).toBeNull();
    expect(sanitizeDisplayName('  ')).toBeNull();
    expect(sanitizeDisplayName('  RoyalSamrat  ')).toBe('RoyalSamrat');
    expect(sanitizeDisplayName('X'.repeat(40))?.length).toBe(20);
  });

  it('tracks wins, losses, streaks, best streak, XP, level, and rating', () => {
    localDb.initForGuest({ displayName: 'Dev123', deviceId: 'dev_003' });

    const s1 = localDb.stats.recordMatchOutcome({
      matchId: 'm1',
      mode: 'vs_computer',
      won: true,
      rank: 1,
      tokensCaptured: 3,
      tokensKilled: 1,
      prizeCoins: 900,
    });
    expect(s1.games_won).toBe(1);
    expect(s1.win_streak).toBe(1);
    expect(s1.best_win_streak).toBe(1);
    expect(s1.tokens_captured).toBe(3);
    expect(s1.tokens_killed).toBe(1);
    expect(s1.performance_rating).toBeGreaterThan(0);

    const s2 = localDb.stats.recordMatchOutcome({
      matchId: 'm2',
      mode: 'tournament',
      won: true,
      rank: 1,
      tokensCaptured: 2,
      tokensKilled: 0,
      prizeCoins: 2000,
    });
    expect(s2.games_won).toBe(2);
    expect(s2.win_streak).toBe(2);
    expect(s2.best_win_streak).toBe(2);
    expect(s2.tournaments_won).toBe(1);
    expect(computeLevelProgress(s2.xp).level).toBeGreaterThanOrEqual(2);

    const s3 = localDb.stats.recordMatchOutcome({
      matchId: 'm3',
      mode: 'vs_computer',
      won: false,
      rank: 3,
      tokensCaptured: 1,
      tokensKilled: 2,
      prizeCoins: 0,
    });
    expect(s3.games_lost).toBe(1);
    expect(s3.win_streak).toBe(0);
    expect(s3.best_win_streak).toBe(2);
    expect(localDb.matches.list(10)).toHaveLength(3);
  });

  it('links Firebase Google account without losing local stats or player_id', () => {
    const init = localDb.initForGuest({ displayName: 'Kai888', deviceId: 'dev_004' });
    localDb.stats.recordMatchOutcome({
      matchId: 'm_keep',
      mode: 'online',
      won: true,
      rank: 1,
      tokensCaptured: 4,
      tokensKilled: 0,
      prizeCoins: 500,
    });

    const linked = localDb.profile.linkFirebaseAccount({
      firebaseUid: 'fb_uid_abc123',
      provider: 'google',
      email: 'kai@example.com',
      displayName: 'Kai Google',
    });

    expect(linked?.player_id).toBe(init.profile.player_id);
    expect(linked?.firebase_uid).toBe('fb_uid_abc123');
    expect(linked?.auth_provider).toBe('google');
    expect(localDb.stats.get().games_won).toBe(1);
    expect(localDb.session.get()?.is_guest).toBe(false);
  });

  it('caps match history cleanly at MAX_MATCH_HISTORY', () => {
    localDb.initForGuest({ displayName: 'Max001', deviceId: 'dev_005' });
    for (let i = 0; i < MAX_MATCH_HISTORY + 15; i++) {
      localDb.stats.recordMatchOutcome({
        matchId: `m_${i}`,
        mode: 'vs_computer',
        won: i % 2 === 0,
        rank: 1,
        tokensCaptured: 0,
        tokensKilled: 0,
        prizeCoins: 0,
      });
    }
    expect(localDb.matches.list(200)).toHaveLength(MAX_MATCH_HISTORY);
    expect(localDb.matches.list(1)[0].match_id).toBe(`m_${MAX_MATCH_HISTORY + 14}`);
  });
});
