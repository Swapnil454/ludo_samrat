import { SAFE_CELLS, SEAT_START_CELL } from './boardLayout';

export type RushSeatPhase = 'awaiting_roll' | 'awaiting_move' | 'finished';

export interface RushPlayerState {
  seat: number;
  name: string;
  isBot: boolean;
  phase: RushSeatPhase;
  tokens: number[]; // length 4: -1 = yard, 0..55 = track/home lane, 56 = home
  pendingDice: number;
  legalMoves: number[];
  consecutiveSixes: number;
  rank: number;
}

export interface RushMatchState {
  players: RushPlayerState[];
  finished: boolean;
  winnerSeat: number | null;
}

export interface RushRollResult {
  seat: number;
  value: number;
  legalMoves: number[];
  autoSkip: boolean;
  tripleSixPenalty: boolean;
}

export interface RushCapturedToken {
  seat: number;
  tokenId: number;
  fromProgress: number;
}

export interface RushMoveResult {
  seat: number;
  tokenId: number;
  fromProgress: number;
  toProgress: number;
  captured: RushCapturedToken[];
  reachedHome: boolean;
  matchFinished: boolean;
}

export function rushGlobalCell(seat: number, progress: number): number {
  if (progress < 0 || progress > 50) {
    return -1;
  }
  return (SEAT_START_CELL[seat] + progress) % 52;
}

export function createRushMatch(
  seats: Array<{ seat: number; name: string; isBot: boolean }>,
): RushMatchState {
  const sorted = [...seats].sort((a, b) => a.seat - b.seat);
  return {
    players: sorted.map(s => ({
      seat: s.seat,
      name: s.name,
      isBot: s.isBot,
      phase: 'awaiting_roll',
      tokens: [-1, -1, -1, -1],
      pendingDice: 0,
      legalMoves: [],
      consecutiveSixes: 0,
      rank: 0,
    })),
    finished: false,
    winnerSeat: null,
  };
}

export function rushLegalMovesFor(player: RushPlayerState, diceValue: number): number[] {
  if (player.phase === 'finished' || diceValue < 1 || diceValue > 6) {
    return [];
  }
  const moves: number[] = [];
  player.tokens.forEach((prog, tokenId) => {
    if (prog === 56) {
      return;
    }
    if (prog === -1) {
      // Rush Mode: NO 6 needed to leave home — any roll (1..6) can exit onto start square!
      moves.push(tokenId);
      return;
    }
    if (prog + diceValue <= 56) {
      moves.push(tokenId);
    }
  });
  return moves;
}

export function applyRushRoll(
  state: RushMatchState,
  seat: number,
  diceValue: number,
): RushRollResult | null {
  if (state.finished) {
    return null;
  }
  const p = state.players.find(pl => pl.seat === seat);
  if (!p || p.phase !== 'awaiting_roll') {
    return null;
  }

  if (diceValue === 6) {
    p.consecutiveSixes += 1;
    if (p.consecutiveSixes >= 3) {
      p.consecutiveSixes = 0;
      p.pendingDice = 0;
      p.legalMoves = [];
      p.phase = 'awaiting_roll';
      return {
        seat,
        value: diceValue,
        legalMoves: [],
        autoSkip: true,
        tripleSixPenalty: true,
      };
    }
  } else {
    p.consecutiveSixes = 0;
  }

  const moves = rushLegalMovesFor(p, diceValue);
  if (moves.length === 0) {
    p.pendingDice = 0;
    p.legalMoves = [];
    p.phase = 'awaiting_roll';
    return {
      seat,
      value: diceValue,
      legalMoves: [],
      autoSkip: true,
      tripleSixPenalty: false,
    };
  }

  p.pendingDice = diceValue;
  p.legalMoves = moves;
  p.phase = 'awaiting_move';
  return {
    seat,
    value: diceValue,
    legalMoves: [...moves],
    autoSkip: false,
    tripleSixPenalty: false,
  };
}

export function applyRushMove(
  state: RushMatchState,
  seat: number,
  tokenId: number,
  inFlightKeys?: ReadonlySet<string>,
): RushMoveResult | null {
  if (state.finished) {
    return null;
  }
  const p = state.players.find(pl => pl.seat === seat);
  if (!p || p.phase !== 'awaiting_move' || !p.legalMoves.includes(tokenId)) {
    return null;
  }

  const dice = p.pendingDice;
  const from = p.tokens[tokenId];
  const to = from === -1 ? 0 : from + dice;
  p.tokens[tokenId] = to;

  const captured: RushCapturedToken[] = [];
  const destCell = rushGlobalCell(seat, to);
  if (destCell >= 0 && !SAFE_CELLS.has(destCell)) {
    // Real Ludo rule: 2+ opponent pawns on the same square form a safe pair & cannot be captured!
    const matching: Array<{ opp: RushPlayerState; tokenId: number; oppProg: number }> = [];
    state.players.forEach(opp => {
      if (opp.seat === seat || opp.phase === 'finished') {
        return;
      }
      opp.tokens.forEach((oppProg, oppTokId) => {
        if (inFlightKeys?.has(`${opp.seat}_${oppTokId}`)) {
          return;
        }
        if (rushGlobalCell(opp.seat, oppProg) === destCell) {
          matching.push({ opp, tokenId: oppTokId, oppProg });
        }
      });
    });
    if (matching.length === 1) {
      const hit = matching[0];
      hit.opp.tokens[hit.tokenId] = -1;
      captured.push({ seat: hit.opp.seat, tokenId: hit.tokenId, fromProgress: hit.oppProg });
    }
  }

  const reachedHome = to === 56;
  p.pendingDice = 0;
  p.legalMoves = [];

  if (p.tokens.every(t => t === 56)) {
    p.phase = 'finished';
    const maxRank = state.players.reduce((m, pl) => Math.max(m, pl.rank), 0);
    p.rank = maxRank + 1;
    if (state.winnerSeat === null) {
      state.winnerSeat = seat;
    }

    const stillActive = state.players.filter(pl => pl.phase !== 'finished').length;
    if (stillActive === 0) {
      state.finished = true;
      return {
        seat,
        tokenId,
        fromProgress: from,
        toProgress: to,
        captured,
        reachedHome,
        matchFinished: true,
      };
    }

    // Keep parallel match running smoothly until ALL 4 players reach home!
    return {
      seat,
      tokenId,
      fromProgress: from,
      toProgress: to,
      captured,
      reachedHome,
      matchFinished: false,
    };
  }

  // In parallel Rush mode, this player is ALWAYS immediately ready to roll again!
  p.phase = 'awaiting_roll';
  return {
    seat,
    tokenId,
    fromProgress: from,
    toProgress: to,
    captured,
    reachedHome,
    matchFinished: false,
  };
}

export function chooseRushBotMove(state: RushMatchState, seat: number): number | null {
  const p = state.players.find(pl => pl.seat === seat);
  if (!p || p.phase !== 'awaiting_move' || p.legalMoves.length === 0) {
    return null;
  }
  const dice = p.pendingDice;
  let bestTok = p.legalMoves[0];
  let bestScore = -1;

  for (const tokId of p.legalMoves) {
    const from = p.tokens[tokId];
    const to = from === -1 ? 0 : from + dice;
    let score = to;
    if (to === 56) {
      score += 1000;
    }
    if (from === -1) {
      score += 240;
    }
    const cell = rushGlobalCell(seat, to);
    if (cell >= 0) {
      if (SAFE_CELLS.has(cell)) {
        score += 70;
      } else {
        let oppCountOnCell = 0;
        for (const opp of state.players) {
          if (opp.seat === seat || opp.phase === 'finished') {
            continue;
          }
          for (const prog of opp.tokens) {
            if (rushGlobalCell(opp.seat, prog) === cell) {
              oppCountOnCell += 1;
            }
          }
        }
        if (oppCountOnCell === 1) {
          score += 560;
        }
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestTok = tokId;
    }
  }
  return bestTok;
}

export function getRushRankings(state: RushMatchState): Array<{
  seat: number;
  name: string;
  isBot: boolean;
  rank: number;
}> {
  return [...state.players]
    .sort((a, b) => (a.rank || 99) - (b.rank || 99) || sumProg(b.tokens) - sumProg(a.tokens))
    .map((p, idx) => ({
      seat: p.seat,
      name: p.name,
      isBot: p.isBot,
      rank: p.rank > 0 ? p.rank : idx + 1,
    }));
}

function sumProg(tokens: number[]): number {
  return tokens.reduce((acc, v) => acc + (v > 0 ? v : 0), 0);
}
