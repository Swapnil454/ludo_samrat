import {
  calculateLucky7Payout,
  classifyLucky7Total,
  evaluateLucky7Roll,
  LUCKY7_BET_STEPS,
  LUCKY7_OPTIONS,
  stepLucky7Bet,
} from '../src/game/lucky7Engine';

describe('lucky7Engine (rules & probability math)', () => {
  it('covers all 36 equally likely 2-dice combinations (15 / 6 / 15)', () => {
    const counts = { under: 0, seven: 0, over: 0 };
    for (let d1 = 1; d1 <= 6; d1++) {
      for (let d2 = 1; d2 <= 6; d2++) {
        counts[classifyLucky7Total(d1 + d2)] += 1;
      }
    }
    expect(counts.under).toBe(15);
    expect(counts.seven).toBe(6);
    expect(counts.over).toBe(15);
    expect(LUCKY7_OPTIONS.reduce((sum, o) => sum + o.winningCombos, 0)).toBe(36);
  });

  it('pays exact 2x for 2-6 / 8-12 and 3x for Lucky 7', () => {
    expect(calculateLucky7Payout(500, 'under')).toBe(1000);
    expect(calculateLucky7Payout(500, 'seven')).toBe(1500);
    expect(calculateLucky7Payout(500, 'over')).toBe(1000);
  });

  it('evaluates wins and losses accurately with net delta', () => {
    const win7 = evaluateLucky7Roll('seven', 500, 3, 4, 100);
    expect(win7.total).toBe(7);
    expect(win7.won).toBe(true);
    expect(win7.payout).toBe(1500);
    expect(win7.netDelta).toBe(1000);

    const loseUnder = evaluateLucky7Roll('under', 500, 4, 5, 200);
    expect(loseUnder.total).toBe(9);
    expect(loseUnder.won).toBe(false);
    expect(loseUnder.payout).toBe(0);
    expect(loseUnder.netDelta).toBe(-500);
  });

  it('steps bets cleanly within configured bounds', () => {
    expect(stepLucky7Bet(LUCKY7_BET_STEPS[0], 'dec')).toBe(LUCKY7_BET_STEPS[0]);
    expect(stepLucky7Bet(500, 'inc')).toBe(1000);
    expect(stepLucky7Bet(500, 'dec')).toBe(250);
    expect(stepLucky7Bet(LUCKY7_BET_STEPS[LUCKY7_BET_STEPS.length - 1], 'inc')).toBe(
      LUCKY7_BET_STEPS[LUCKY7_BET_STEPS.length - 1],
    );
  });
});
