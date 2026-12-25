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

  test('team up prevents friendly capture and wins when both teammates finish home', () => {
    const st = createLocalMatch(
      'classic',
      [
        { seat: 3, name: 'Player 1', isBot: false, team: 1 },
        { seat: 0, name: 'Player 2', isBot: false, team: 2 },
        { seat: 1, name: 'Player 3', isBot: false, team: 1 },
        { seat: 2, name: 'Player 4', isBot: false, team: 2 },
      ],
      0,
      0,
      { teamUp: true },
    );
    const p1 = st.players.find(p => p.seat === 3)!;
    const p3 = st.players.find(p => p.seat === 1)!;
    // Seat 1 starts at 13 -> progress 3 = global 16 (non-safe)
    p3.tokens = [3, -1, -1, -1];
    // Seat 3 starts at 39 -> progress 29 = (39 + 29) % 52 = 16
    p1.tokens = [26, -1, -1, -1];
    st.currentSeat = 3;
    applyLocalRoll(st, 3, 3);
    const mvFriendly = applyLocalMove(st, 3, 0);
    expect(mvFriendly.captured).toHaveLength(0);
    expect(p3.tokens[0]).toBe(3);

    // Finishing both teammates on Team 1 wins immediately!
    p1.tokens = [56, 56, 56, 56];
    p1.status = 'finished';
    p3.tokens = [56, 56, 56, 54];
    st.currentSeat = 1;
    st.phase = 'awaiting_roll';
    applyLocalRoll(st, 1, 2);
    const mvWin = applyLocalMove(st, 1, 3);
    expect(mvWin.matchFinished).toBe(true);
    expect(p1.rank).toBe(1);
    expect(p3.rank).toBe(1);
  });

  test('two pawns on same non-safe square form a safe blockade and cannot be captured', () => {
    const st = createLocalMatch('classic', [
      { seat: 0, name: 'P1', isBot: false },
      { seat: 1, name: 'P2', isBot: false },
    ]);
    // Put BOTH P2 pawns on global cell 16 (progress 3)
    st.players[1].tokens = [3, 3, -1, -1];
    st.players[0].tokens = [12, -1, -1, -1]; // +4 = 16
    applyLocalRoll(st, 0, 4);
    expect(chooseBotMove(st)).toBe(0);
    const mv = applyLocalMove(st, 0, 0);
    expect(mv.captured).toHaveLength(0);
    expect(st.players[1].tokens[0]).toBe(3);
    expect(st.players[1].tokens[1]).toBe(3);
  });
});
