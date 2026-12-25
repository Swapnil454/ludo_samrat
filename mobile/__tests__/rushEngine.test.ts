import {
  applyRushMove,
  applyRushRoll,
  chooseRushBotMove,
  createRushMatch,
  getRushRankings,
  rushGlobalCell,
} from '../src/game/rushEngine';

function make4Players() {
  return createRushMatch([
    { seat: 0, name: 'Com 2', isBot: true },
    { seat: 1, name: 'Com 3', isBot: true },
    { seat: 2, name: 'Com 4', isBot: true },
    { seat: 3, name: 'You', isBot: false },
  ]);
}

describe('rushEngine (parallel 4-player Rush Mode)', () => {
  it('lets all 4 players roll independently in parallel', () => {
    const m = make4Players();
    const r0 = applyRushRoll(m, 0, 6);
    const r1 = applyRushRoll(m, 1, 6);
    const r2 = applyRushRoll(m, 2, 6);
    const r3 = applyRushRoll(m, 3, 6);

    expect(r0?.legalMoves).toEqual([0, 1, 2, 3]);
    expect(r1?.legalMoves).toEqual([0, 1, 2, 3]);
    expect(r2?.legalMoves).toEqual([0, 1, 2, 3]);
    expect(r3?.legalMoves).toEqual([0, 1, 2, 3]);
    expect(m.players.every(p => p.phase === 'awaiting_move')).toBe(true);
  });

  it('lets any roll (1..6) leave home without needing a 6 in Rush Mode', () => {
    const m = make4Players();
    const r = applyRushRoll(m, 3, 4);
    expect(r?.autoSkip).toBe(false);
    expect(r?.tripleSixPenalty).toBe(false);
    expect(r?.legalMoves).toEqual([0, 1, 2, 3]);
    expect(m.players.find(p => p.seat === 3)?.phase).toBe('awaiting_move');
    const mv = applyRushMove(m, 3, 0);
    expect(mv?.toProgress).toBe(0);
    expect(m.players.find(p => p.seat === 3)?.tokens[0]).toBe(0);
  });

  it('auto-skips rolls that overshoot home when all remaining tokens are near home', () => {
    const m = make4Players();
    const p3 = m.players.find(p => p.seat === 3)!;
    p3.tokens = [56, 56, 56, 54];
    const r = applyRushRoll(m, 3, 5);
    expect(r?.autoSkip).toBe(true);
    expect(r?.tripleSixPenalty).toBe(false);
    expect(p3.phase).toBe('awaiting_roll');
  });

  it('skips capturing opponent tokens that are currently in-flight mid-hop', () => {
    const m = make4Players();
    const red = m.players.find(p => p.seat === 0)!;
    const blue = m.players.find(p => p.seat === 3)!;
    red.tokens[0] = 3;
    const targetCell = rushGlobalCell(0, 3);
    let blueProg = -1;
    for (let p = 0; p <= 50; p++) {
      if (rushGlobalCell(3, p) === targetCell) {
        blueProg = p;
        break;
      }
    }
    blue.tokens[0] = blueProg - 2;
    applyRushRoll(m, 3, 2);
    const res = applyRushMove(m, 3, 0, new Set(['0_0']));
    expect(res?.captured).toEqual([]);
    expect(red.tokens[0]).toBe(3);
  });

  it('penalizes triple sixes and clears consecutive counter', () => {
    const m = make4Players();
    applyRushRoll(m, 0, 6);
    applyRushMove(m, 0, 0);
    applyRushRoll(m, 0, 6);
    applyRushMove(m, 0, 0);
    const r3 = applyRushRoll(m, 0, 6);
    expect(r3?.tripleSixPenalty).toBe(true);
    expect(r3?.autoSkip).toBe(true);
    expect(m.players.find(p => p.seat === 0)?.consecutiveSixes).toBe(0);
  });

  it('captures opponent tokens on non-safe squares across parallel players', () => {
    const m = make4Players();
    const red = m.players.find(p => p.seat === 0)!;
    const blue = m.players.find(p => p.seat === 3)!;
    red.tokens[0] = 3; // global cell 3 (not safe)
    const targetCell = rushGlobalCell(0, 3);
    // Find blue progress matching targetCell
    let blueProg = -1;
    for (let p = 0; p <= 50; p++) {
      if (rushGlobalCell(3, p) === targetCell) {
        blueProg = p;
        break;
      }
    }
    expect(blueProg).toBeGreaterThan(2);
    blue.tokens[0] = blueProg - 2;

    applyRushRoll(m, 3, 2);
    const res = applyRushMove(m, 3, 0);
    expect(res?.captured).toEqual([{ seat: 0, tokenId: 0, fromProgress: 3 }]);
    expect(red.tokens[0]).toBe(-1);
    expect(blue.phase).toBe('awaiting_roll');
  });

  it('keeps match running after #1 wins and finishes only when all 4 players reach home', () => {
    const m = make4Players();
    const finishSeat = (seat: number) => {
      const p = m.players.find(pl => pl.seat === seat)!;
      p.tokens = [56, 56, 56, 54];
      applyRushRoll(m, seat, 2);
      return applyRushMove(m, seat, 3);
    };

    const r1 = finishSeat(3);
    expect(r1?.matchFinished).toBe(false);
    expect(m.finished).toBe(false);
    expect(m.winnerSeat).toBe(3);
    expect(m.players.find(p => p.seat === 3)?.rank).toBe(1);

    const r2 = finishSeat(0);
    expect(r2?.matchFinished).toBe(false);
    expect(m.players.find(p => p.seat === 0)?.rank).toBe(2);

    const r3 = finishSeat(1);
    expect(r3?.matchFinished).toBe(false);
    expect(m.players.find(p => p.seat === 1)?.rank).toBe(3);

    const r4 = finishSeat(2);
    expect(r4?.matchFinished).toBe(true);
    expect(m.finished).toBe(true);
    expect(m.players.find(p => p.seat === 2)?.rank).toBe(4);

    const ranks = getRushRankings(m);
    expect(ranks.map(r => r.seat)).toEqual([3, 0, 1, 2]);
    expect(ranks.map(r => r.rank)).toEqual([1, 2, 3, 4]);
  });

  it('chooseRushBotMove prefers finishing home over ordinary move', () => {
    const m = make4Players();
    const red = m.players.find(p => p.seat === 0)!;
    red.tokens = [10, 52, -1, -1];
    applyRushRoll(m, 0, 4);
    expect(chooseRushBotMove(m, 0)).toBe(1);
  });

  it('protects stacked pair of opponent pawns on the same non-safe square from capture', () => {
    const m = make4Players();
    const red = m.players.find(p => p.seat === 0)!;
    const blue = m.players.find(p => p.seat === 3)!;
    red.tokens = [3, 3, -1, -1]; // double safe pair on global 3
    const targetCell = rushGlobalCell(0, 3);
    let blueProg = -1;
    for (let p = 0; p <= 50; p++) {
      if (rushGlobalCell(3, p) === targetCell) {
        blueProg = p;
        break;
      }
    }
    blue.tokens[0] = blueProg - 2;
    applyRushRoll(m, 3, 2);
    const res = applyRushMove(m, 3, 0);
    expect(res?.captured).toEqual([]);
    expect(red.tokens[0]).toBe(3);
    expect(red.tokens[1]).toBe(3);
  });
});
