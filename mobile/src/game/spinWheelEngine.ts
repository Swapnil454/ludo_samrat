/**
 * Pure, deterministic-testable Lucky Spin Engine (8-Slice Dual-Reward Wheel)
 *
 * Matches exact 8-slice clockwise geometry of `lucky_disc_v2.webp` (45° per wedge):
 *   0 (12:00) : 8  Diamonds (green jackpot slice!)
 *   1         : 250 Coins
 *   2         : 12 Diamonds
 *   3         : 500 Coins
 *   4         : 15 Diamonds
 *   5         : 750 Coins
 *   6         : 5  Diamonds
 *   7         : 100 Coins
 *
 * Strictly uses isolated virtual coins (`localWallet`) & diamonds (`localDb.wallet`).
 */

export type SpinRewardType = 'coins' | 'diamonds';

export interface SpinSliceReward {
  type: SpinRewardType;
  amount: number;
}

export const SPIN_SLICE_COUNT = 8;
export const SPIN_SLICE_DEG = 360 / SPIN_SLICE_COUNT; // 45°
export const SPIN_COOLDOWN_MS = 60 * 60 * 1000; // 60 minutes
export const SPIN_EXTRA_GEM_COST = 10;

/** Clockwise from 12:00 (slice 0 sits centered directly under the 12:00 pointer). */
export const LUCKY_SPIN_SLICES: readonly SpinSliceReward[] = [
  { type: 'diamonds', amount: 8 },
  { type: 'coins', amount: 250 },
  { type: 'diamonds', amount: 12 },
  { type: 'coins', amount: 500 },
  { type: 'diamonds', amount: 15 },
  { type: 'coins', amount: 750 },
  { type: 'diamonds', amount: 5 },
  { type: 'coins', amount: 100 },
] as const;

export function pickWheelSliceIndex(rng: () => number = Math.random): number {
  return Math.min(SPIN_SLICE_COUNT - 1, Math.max(0, Math.floor(rng() * SPIN_SLICE_COUNT)));
}

/**
 * Since slice `i` on `lucky_disc_v2.webp` is centered at `i * 45°` clockwise from 12:00,
 * rotating the disc clockwise by `(360 - i * 45°) % 360` places slice `i` dead-center
 * under the fixed 12:00 pointer.
 */
export function getTargetModAngle(sliceIndex: number): number {
  const safeIdx = ((Math.floor(sliceIndex) % SPIN_SLICE_COUNT) + SPIN_SLICE_COUNT) % SPIN_SLICE_COUNT;
  return (360 - safeIdx * SPIN_SLICE_DEG + 360) % 360;
}

/** Cumulative clockwise angle guaranteeing `fullSpins` rotations and landing inside slice `sliceIndex`. */
export function computeSpinTargetAngle(
  currentAngle: number,
  sliceIndex: number,
  fullSpins = 6,
  jitterRng: () => number = () => 0.5,
): number {
  const targetMod = getTargetModAngle(sliceIndex);
  const safeJitter = (Math.min(1, Math.max(0, jitterRng())) - 0.5) * 18; // strictly inside ±9° of 45° wedge center
  const curMod = ((currentAngle % 360) + 360) % 360;
  let deltaMod = (targetMod + safeJitter - curMod + 360) % 360;
  if (deltaMod < 90) {
    deltaMod += 360;
  }
  return currentAngle + Math.max(3, Math.floor(fullSpins)) * 360 + deltaMod;
}

/** Reverse-check which slice sits under the fixed 12:00 pointer for any rotation angle. */
export function getSliceIndexAtAngle(angleDeg: number): number {
  const mod = ((angleDeg % 360) + 360) % 360;
  const discDegAtTop = (360 - mod) % 360;
  return Math.floor(((discDegAtTop + SPIN_SLICE_DEG * 0.5) % 360) / SPIN_SLICE_DEG) % SPIN_SLICE_COUNT;
}

export function getRemainingCooldownMs(nextFreeSpinAt: number, nowMs = Date.now()): number {
  return Math.max(0, Math.floor(nextFreeSpinAt - nowMs));
}

export function formatCountdownHHMMSS(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}
