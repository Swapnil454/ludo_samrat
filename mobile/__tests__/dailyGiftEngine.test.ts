import {
  DAILY_GIFT_COOLDOWN_MS,
  DAILY_GIFT_REWARDS,
  formatGiftCountdown,
  getDailyGiftRewardForStreak,
  getGiftRemainingMs,
  isGiftClaimable,
} from '../src/game/dailyGiftEngine';

describe('dailyGiftEngine', () => {
  test('strictly enforces 24-hour cooldown between daily gift box claims', () => {
    const now = 1_700_000_000_000;
    expect(isGiftClaimable(0, now)).toBe(true);
    expect(isGiftClaimable(now - 1000, now)).toBe(true);
    expect(isGiftClaimable(now + 1000, now)).toBe(false);
    expect(getGiftRemainingMs(now + DAILY_GIFT_COOLDOWN_MS, now)).toBe(DAILY_GIFT_COOLDOWN_MS);
  });

  test('cycles escalating 7-day rewards with positive coins and diamonds', () => {
    expect(DAILY_GIFT_REWARDS).toHaveLength(7);
    expect(getDailyGiftRewardForStreak(0).coins).toBe(500);
    expect(getDailyGiftRewardForStreak(6).coins).toBe(2500);
    expect(getDailyGiftRewardForStreak(7).day).toBe(1);
    DAILY_GIFT_REWARDS.forEach(r => {
      expect(r.coins).toBeGreaterThan(0);
      expect(r.diamonds).toBeGreaterThan(0);
    });
  });

  test('formats 24-hour countdown as HH:MM:SS', () => {
    expect(formatGiftCountdown(0)).toBe('00:00:00');
    expect(formatGiftCountdown(DAILY_GIFT_COOLDOWN_MS)).toBe('24:00:00');
    expect(formatGiftCountdown((23 * 3600 + 59 * 60 + 5) * 1000)).toBe('23:59:05');
  });
});
