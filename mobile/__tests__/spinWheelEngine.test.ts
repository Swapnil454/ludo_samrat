import {
  computeSpinTargetAngle,
  formatCountdownHHMMSS,
  getRemainingCooldownMs,
  getSliceIndexAtAngle,
  LUCKY_SPIN_SLICES,
  SPIN_COOLDOWN_MS,
  SPIN_SLICE_COUNT,
} from '../src/game/spinWheelEngine';

describe('spinWheelEngine', () => {
  test('8-slice dual-reward wheel includes both coins and diamonds', () => {
    expect(LUCKY_SPIN_SLICES).toHaveLength(SPIN_SLICE_COUNT);
    const coins = LUCKY_SPIN_SLICES.filter(s => s.type === 'coins').map(s => s.amount);
    const gems = LUCKY_SPIN_SLICES.filter(s => s.type === 'diamonds').map(s => s.amount);
    expect(coins).toHaveLength(4);
    expect(gems).toHaveLength(4);
    expect(Math.max(...coins)).toBe(750);
    expect(Math.max(...gems)).toBe(15);
  });

  test('computeSpinTargetAngle always lands strictly on the requested slice index', () => {
    let angle = 0;
    for (let i = 0; i < SPIN_SLICE_COUNT; i += 1) {
      const nextAngle = computeSpinTargetAngle(angle, i, 5, () => 0.1);
      expect(nextAngle - angle).toBeGreaterThan(5 * 360);
      expect(getSliceIndexAtAngle(nextAngle)).toBe(i);
      const nextAngleMaxJitter = computeSpinTargetAngle(angle, i, 5, () => 0.9);
      expect(getSliceIndexAtAngle(nextAngleMaxJitter)).toBe(i);
      angle = nextAngle;
    }
  });

  test('cooldown and HH:MM:SS countdown formatting are exact', () => {
    const now = 1_700_000_000_000;
    expect(getRemainingCooldownMs(now + SPIN_COOLDOWN_MS, now)).toBe(SPIN_COOLDOWN_MS);
    expect(getRemainingCooldownMs(now - 5000, now)).toBe(0);
    expect(formatCountdownHHMMSS(0)).toBe('00:00:00');
    expect(formatCountdownHHMMSS((59 * 60 + 49) * 1000)).toBe('00:59:49');
    expect(formatCountdownHHMMSS((2 * 3600 + 5 * 60 + 7) * 1000)).toBe('02:05:07');
  });
});
