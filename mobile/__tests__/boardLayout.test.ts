import {
  OUTER_LOOP_COORDS,
  SEAT_START_CELL,
  tokenToGridCoord,
} from '../src/game/boardLayout';

describe('canonical 15x15 Ludo board layout', () => {
  test('outer loop has 52 unique cells inside 0..14', () => {
    expect(OUTER_LOOP_COORDS).toHaveLength(52);
    const seen = new Set<string>();
    for (const [r, c] of OUTER_LOOP_COORDS) {
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(15);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThan(15);
      const key = `${r},${c}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  test('each seat maps base, start, home lane, and home finish cleanly', () => {
    for (let seat = 0; seat < 4; seat++) {
      const base = tokenToGridCoord(seat, 0, -1);
      expect(base[0]).toBeGreaterThanOrEqual(0);
      const start = tokenToGridCoord(seat, 0, 0);
      expect(start).toEqual(OUTER_LOOP_COORDS[SEAT_START_CELL[seat]]);
      const laneEnd = tokenToGridCoord(seat, 0, 55);
      expect(laneEnd).toBeDefined();
      const home = tokenToGridCoord(seat, 0, 56);
      expect(home).toBeDefined();
    }
  });
});
