import {
  applyFivePlayerMove,
  applyFivePlayerRoll,
  chooseFivePlayerBotMove,
  createFivePlayerMatch,
  FIVE_P_HOME_PROGRESS,
  FIVE_P_SAFE_INDICES,
  FIVE_P_TRACK_LEN,
  fivePGlobalCell,
  fivePTokenCoord,
} from '../src/game/fivePlayerEngine';

function make5P(oneTokenOut = false, mode: 'classic' | 'quick' = 'classic') {
  return createFivePlayerMatch(
    [
      { seat: 0, color: 'blue', name: 'Player 1', isBot: false },
      { seat: 1, color: 'orange', name: 'Player 2', isBot: false },
      { seat: 2, color: 'green', name: 'Player 3', isBot: false },
      { seat: 3, color: 'red', name: 'Player 4', isBot: false },
      { seat: 4, color: 'yellow', name: 'Player 5', isBot: false },
    ],
    { mode, oneTokenOut },
  );
}

describe('fivePlayerEngine (5-player pentagon Ludo)', () => {
  it('creates 5 seats in clockwise order with 65-cell loop and 10 safe squares', () => {
    const m = make5P();
    expect(m.players).toHaveLength(5);
    expect(FIVE_P_TRACK_LEN).toBe(65);
    expect(FIVE_P_SAFE_INDICES.size).toBe(10);
    // Home coordinate sits dead-center
    expect(fivePTokenCoord(0, 0, FIVE_P_HOME_PROGRESS)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('cycles turns across all 5 players and supports oneTokenOut', () => {
    const m = make5P(true);
    expect(m.players.every(p => p.tokens[0] === 0)).toBe(true);
    applyFivePlayerRoll(m, 0, 2);
    applyFivePlayerMove(m, 0, 0);
    expect(m.currentSeat).toBe(1);
  });

  it('captures single opponent on non-safe square but protects double-pawn blockade', () => {
    const m = make5P();
    const p0 = m.players[0]; // blue
    const p1 = m.players[1]; // orange
    const targetCell = (fivePGlobalCell(1, 0) + 1) % FIVE_P_TRACK_LEN;
    expect(FIVE_P_SAFE_INDICES.has(targetCell)).toBe(false);

    // Find p0 progress that lands on targetCell
    let p0Prog = -1;
    for (let pr = 0; pr <= 63; pr++) {
      if (fivePGlobalCell(0, pr) === targetCell) {
        p0Prog = pr;
        break;
      }
    }
    expect(p0Prog).toBeGreaterThan(2);

    // Single orange pawn -> captured!
    p1.tokens = [1, -1, -1, -1];
    p0.tokens = [p0Prog - 2, -1, -1, -1];
    applyFivePlayerRoll(m, 0, 2);
    const hit = applyFivePlayerMove(m, 0, 0);
    expect(hit.captured).toHaveLength(1);
    expect(p1.tokens[0]).toBe(-1);

    // Double orange pawns -> protected safe pair!
    p1.tokens = [1, 1, -1, -1];
    p0.tokens = [p0Prog - 2, -1, -1, -1];
    m.currentSeat = 0;
    m.phase = 'awaiting_roll';
    applyFivePlayerRoll(m, 0, 2);
    const blocked = applyFivePlayerMove(m, 0, 0);
    expect(blocked.captured).toHaveLength(0);
    expect(p1.tokens[0]).toBe(1);
    expect(p1.tokens[1]).toBe(1);
  });

  it('bot prefers reaching center home pentagon', () => {
    const m = make5P();
    m.players[0].tokens = [10, FIVE_P_HOME_PROGRESS - 3, -1, -1];
    applyFivePlayerRoll(m, 0, 3);
    expect(chooseFivePlayerBotMove(m)).toBe(1);
  });
});
