/**
 * Pure, deterministic-testable Lucky 7 Mini-Game Engine
 *
 * Rules (Classic Two-Dice Lucky 7 — 36 equally likely outcomes, sum 2..12):
 *  - 'under'  ("2 To 6") : wins when total <= 6  (15/36 = 41.67%) -> pays 2x (total returned)
 *  - 'seven'  ("7")      : wins when total === 7 ( 6/36 = 16.67%) -> pays 3x (total returned)
 *  - 'over'   ("8 To 12"): wins when total >= 8  (15/36 = 41.67%) -> pays 2x (total returned)
 */

export type Lucky7Pick = 'under' | 'seven' | 'over';

export interface Lucky7OptionMeta {
  pick: Lucky7Pick;
  label: string;
  multiplier: number;
  winningCombos: number;
  probabilityPct: string;
}

export const LUCKY7_BET_STEPS: readonly number[] = [100, 250, 500, 1000, 2500, 5000];
export const LUCKY7_DEFAULT_BET = 500;
export const LUCKY7_HISTORY_LIMIT = 6;

export const LUCKY7_OPTIONS: readonly Lucky7OptionMeta[] = [
  { pick: 'under', label: '2 To 6', multiplier: 2, winningCombos: 15, probabilityPct: '41.67%' },
  { pick: 'seven', label: '7', multiplier: 3, winningCombos: 6, probabilityPct: '16.67%' },
  { pick: 'over', label: '8 To 12', multiplier: 2, winningCombos: 15, probabilityPct: '41.67%' },
] as const;

export interface Lucky7RollResult {
  die1: number;
  die2: number;
  total: number;
  pick: Lucky7Pick;
  bet: number;
  multiplier: number;
  outcome: Lucky7Pick;
  won: boolean;
  /** Total coins credited back (0 on loss; bet * multiplier on win). */
  payout: number;
  /** Net coin change (payout - bet). */
  netDelta: number;
  rolledAt: number;
}

export function classifyLucky7Total(total: number): Lucky7Pick {
  if (total < 7) {
    return 'under';
  }
  if (total === 7) {
    return 'seven';
  }
  return 'over';
}

export function getLucky7Multiplier(pick: Lucky7Pick): number {
  return pick === 'seven' ? 3 : 2;
}

export function calculateLucky7Payout(bet: number, pick: Lucky7Pick): number {
  const safeBet = Math.max(0, Math.floor(bet));
  return safeBet * getLucky7Multiplier(pick);
}

/** Fair uniform roll of a single 6-sided die in [1..6]. */
export function rollFairDie(rng: () => number = Math.random): number {
  return Math.min(6, Math.max(1, Math.floor(rng() * 6) + 1));
}

export function evaluateLucky7Roll(
  pick: Lucky7Pick,
  bet: number,
  die1: number,
  die2: number,
  rolledAt = Date.now(),
): Lucky7RollResult {
  const safeD1 = Math.min(6, Math.max(1, Math.floor(die1)));
  const safeD2 = Math.min(6, Math.max(1, Math.floor(die2)));
  const safeBet = Math.max(0, Math.floor(bet));
  const total = safeD1 + safeD2;
  const outcome = classifyLucky7Total(total);
  const multiplier = getLucky7Multiplier(pick);
  const won = outcome === pick;
  const payout = won ? safeBet * multiplier : 0;
  return {
    die1: safeD1,
    die2: safeD2,
    total,
    pick,
    bet: safeBet,
    multiplier,
    outcome,
    won,
    payout,
    netDelta: payout - safeBet,
    rolledAt,
  };
}

export function stepLucky7Bet(current: number, direction: 'inc' | 'dec'): number {
  const idx = LUCKY7_BET_STEPS.indexOf(current);
  if (idx === -1) {
    return LUCKY7_DEFAULT_BET;
  }
  if (direction === 'inc') {
    return LUCKY7_BET_STEPS[Math.min(LUCKY7_BET_STEPS.length - 1, idx + 1)];
  }
  return LUCKY7_BET_STEPS[Math.max(0, idx - 1)];
}
