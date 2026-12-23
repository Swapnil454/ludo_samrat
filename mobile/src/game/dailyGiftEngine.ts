/**
 * Pure, deterministic-testable Daily 3D Gift Box Engine
 *
 * Strictly 24-hour (1 day) cooldown between claims.
 * Awards isolated virtual coins (`localWallet`) & bonus blue diamonds (`localDb.wallet`).
 */

export const DAILY_GIFT_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 1 full day

export interface DailyGiftReward {
  day: number;
  coins: number;
  diamonds: number;
}

export const DAILY_GIFT_REWARDS: readonly DailyGiftReward[] = [
  { day: 1, coins: 500, diamonds: 5 },
  { day: 2, coins: 750, diamonds: 5 },
  { day: 3, coins: 1000, diamonds: 8 },
  { day: 4, coins: 1250, diamonds: 10 },
  { day: 5, coins: 1500, diamonds: 12 },
  { day: 6, coins: 1750, diamonds: 15 },
  { day: 7, coins: 2500, diamonds: 20 },
] as const;

export function getDailyGiftRewardForStreak(currentStreak: number): DailyGiftReward {
  const safeIdx = Math.max(0, Math.floor(currentStreak)) % DAILY_GIFT_REWARDS.length;
  return DAILY_GIFT_REWARDS[safeIdx];
}

export function getGiftRemainingMs(nextClaimAt: number, nowMs = Date.now()): number {
  return Math.max(0, Math.floor(nextClaimAt - nowMs));
}

export function isGiftClaimable(nextClaimAt: number, nowMs = Date.now()): boolean {
  return getGiftRemainingMs(nextClaimAt, nowMs) === 0;
}

export function formatGiftCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}
