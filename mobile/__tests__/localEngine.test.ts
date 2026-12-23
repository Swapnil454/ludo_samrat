import {
  applyLocalMove,
  applyLocalRoll,
  chooseBotMove,
  createLocalMatch,
  getLocalRankings,
} from '../src/game/localEngine';

describe('offline local Ludo engine (vs Computer & Pass & Play)', () => {
  test('classic mode requires 6 to exit and grants extra turn', () => {
    const st = createLocalMatch(
      'classic',
      [
        { seat: 0, name: 'You', isBot: false },
        { seat: 2, name: 'Computer', isBot: true },
      ],
      100,
    );
    expect(st.potTotal).toBe(200);

    const r1 = applyLocalRoll(st, 0, 3);
    expect(r1.autoSkip).toBe(true);
    expect(st.currentSeat).toBe(2);

    const r2 = applyLocalRoll(st, 2, 6);
    expect(r2.legalMoves).toHaveLength(4);
    const mv = applyLocalMove(st, 2, 0);
    expect(mv.toProgress).toBe(0);
    expect(mv.extraTurn).toBe(true);
    expect(st.currentSeat).toBe(2);
  });

  test('capture sends opponent back to base and bot AI prefers capturing/home', () => {
    const st = createLocalMatch('classic', [
      { seat: 0, name: 'Bot', isBot: true },
      { seat: 1, name: 'Friend', isBot: false },
    ]);
    st.players[0].tokens = [10, 53, -1, -1];
    st.players[1].tokens = [1, -1, -1, -1]; // global 14

    applyLocalRoll(st, 0, 3); // token 1 hits home (56)
    expect(chooseBotMove(st)).toBe(1);

    st.phase = 'awaiting_roll';
    st.players[0].tokens[1] = 53; // overshoot on 4
    applyLocalRoll(st, 0, 4); // token 0 captures at global 14
    expect(chooseBotMove(st)).toBe(0);
    const mv = applyLocalMove(st, 0, 0);
    expect(mv.captured).toHaveLength(1);
    expect(st.players[1].tokens[0]).toBe(-1);
  });

  test('quick match awards winner prize pot with 10% rake', () => {
    const st = createLocalMatch(
      'quick',
      [
        { seat: 0, name: 'P1', isBot: false },
        { seat: 1, name: 'P2', isBot: false },
        { seat: 2, name: 'P3', isBot: true },
        { seat: 3, name: 'P4', isBot: true },
      ],
      250,
      1000,
    );
    st.players[0].tokens = [56, 54];
    applyLocalRoll(st, 0, 2);
    const mv = applyLocalMove(st, 0, 1);
    expect(mv.matchFinished).toBe(true);
    const ranks = getLocalRankings(st);
    expect(ranks[0].seat).toBe(0);
    expect(ranks[0].payout).toBe(900); // 1000 pot - 10% rake
  });
});
