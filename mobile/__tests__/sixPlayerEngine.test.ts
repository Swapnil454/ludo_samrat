import {
  applySixPlayerMove,
  applySixPlayerRoll,
  chooseSixPlayerBotMove,
  createSixPlayerMatch,
  SIX_P_HOME_PROGRESS,
  SIX_P_SAFE_INDICES,
  SIX_P_TRACK_LEN,
  sixPGlobalCell,
  sixPTokenCoord,
} from '../src/game/sixPlayerEngine';

function make6P(oneTokenOut = false, mode: 'classic' | 'quick' = 'classic') {
  return createSixPlayerMatch(
    [
      { seat: 0, color: 'blue', name: 'Player 1', isBot: false },
      { seat: 1, color: 'yellow', name: 'Player 2', isBot: false },
      { seat: 2, color: 'purple', name: 'Player 3', isBot: false },
      { seat: 3, color: 'red', name: 'Player 4', isBot: false },
      { seat: 4, color: 'green', name: 'Player 5', isBot: false },
      { seat: 5, color: 'orange', name: 'Player 6', isBot: false },
    ],
    { mode, oneTokenOut },
  );
}

describe('sixPlayerEngine (6-player hexagon Ludo)', () => {
  it('creates 6 seats with 78-cell loop and 12 safe squares', () => {
    const m = make6P();
    expect(m.players).toHaveLength(6);
    expect(SIX_P_TRACK_LEN).toBe(78);
    expect(SIX_P_SAFE_INDICES.size).toBe(12);
    expect(sixPTokenCoord(0, 0, SIX_P_HOME_PROGRESS)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('cycles turns across all 6 players and supports oneTokenOut', () => {
    const m = make6P(true);
    expect(m.players.every(p => p.tokens[0] === 0)).toBe(true);
    applySixPlayerRoll(m, 0, 2);
    applySixPlayerMove(m, 0, 0);
    expect(m.currentSeat).toBe(1);
  });

  it('captures single opponent on non-safe square and protects double-pawn blockade', () => {
    const m = make6P();
    const p0 = m.players[0]; // blue
    const p1 = m.players[1]; // yellow
    const targetCell = (sixPGlobalCell(1, 0) + 1) % SIX_P_TRACK_LEN;
    expect(SIX_P_SAFE_INDICES.has(targetCell)).toBe(false);

    let p0Prog = -1;
    for (let pr = 0; pr <= 76; pr++) {
      if (sixPGlobalCell(0, pr) === targetCell) {
        p0Prog = pr;
        break;
      }
    }
    expect(p0Prog).toBeGreaterThan(2);

    p1.tokens = [1, -1, -1, -1];
    p0.tokens = [p0Prog - 2, -1, -1, -1];
    applySixPlayerRoll(m, 0, 2);
    const hit = applySixPlayerMove(m, 0, 0);
    expect(hit.captured).toHaveLength(1);
    expect(p1.tokens[0]).toBe(-1);

    p1.tokens = [1, 1, -1, -1];
    p0.tokens = [p0Prog - 2, -1, -1, -1];
    m.currentSeat = 0;
    m.phase = 'awaiting_roll';
    applySixPlayerRoll(m, 0, 2);
    const blocked = applySixPlayerMove(m, 0, 0);
    expect(blocked.captured).toHaveLength(0);
    expect(p1.tokens[0]).toBe(1);
    expect(p1.tokens[1]).toBe(1);
  });

  it('bot prefers reaching center home hexagon', () => {
    const m = make6P();
    m.players[0].tokens = [10, SIX_P_HOME_PROGRESS - 3, -1, -1];
    applySixPlayerRoll(m, 0, 3);
    expect(chooseSixPlayerBotMove(m)).toBe(1);
  });
});
