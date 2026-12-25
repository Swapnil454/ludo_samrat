import board6pCoords from './board6pCoords.json';

export const SIX_P_TRACK_LEN = 78;
export const SIX_P_HOME_LANE_LEN = 5;
export const SIX_P_HOME_PROGRESS = 82; // 0..76 outer track, 77..81 home lane, 82 center home

export const SIX_P_START_INDEX: Record<number, number> = {
  0: board6pCoords.startIndex['0'],
  1: board6pCoords.startIndex['1'],
  2: board6pCoords.startIndex['2'],
  3: board6pCoords.startIndex['3'],
  4: board6pCoords.startIndex['4'],
  5: board6pCoords.startIndex['5'],
};

export const SIX_P_SAFE_INDICES: ReadonlySet<number> = new Set(board6pCoords.safeIndices);

export type SixPlayerColor = 'blue' | 'yellow' | 'purple' | 'red' | 'green' | 'orange';

export interface SixPlayerSeatInput {
  seat: number; // 0=blue, 1=yellow, 2=purple, 3=red, 4=green, 5=orange
  color: SixPlayerColor;
  name: string;
  isBot: boolean;
}

export interface SixPlayerState {
  seat: number;
  color: SixPlayerColor;
  name: string;
  isBot: boolean;
  status: 'active' | 'finished';
  rank: number;
  tokens: number[]; // -1 = yard, 0..81 = track/lane, 82 = home
}

export interface SixPlayerMatchState {
  mode: 'classic' | 'quick';
  tokensPerPlayer: number;
  requireSixToExit: boolean;
  quickFirstWins: boolean;
  players: SixPlayerState[];
  currentSeat: number;
  phase: 'awaiting_roll' | 'awaiting_move' | 'finished';
  pendingDice: number;
  legalMoves: number[];
  consecutiveSixes: number;
}

export interface SixPlayerRollResult {
  seat: number;
  value: number;
  legalMoves: number[];
  autoSkip: boolean;
  tripleSixPenalty: boolean;
  nextSeat: number;
}

export interface SixPlayerCapturedToken {
  seat: number;
  tokenId: number;
  fromProgress: number;
}

export interface SixPlayerMoveResult {
  seat: number;
  tokenId: number;
  fromProgress: number;
  toProgress: number;
  captured: SixPlayerCapturedToken[];
  reachedHome: boolean;
  extraTurn: boolean;
  matchFinished: boolean;
  nextSeat: number;
}

export function sixPGlobalCell(seat: number, progress: number): number {
  if (progress < 0 || progress > 76) {
    return -1;
  }
  const start = SIX_P_START_INDEX[seat] ?? 0;
  return (start + progress) % SIX_P_TRACK_LEN;
}

export function sixPTokenCoord(
  seat: number,
  tokenId: number,
  progress: number,
): { x: number; y: number } {
  if (progress <= -1) {
    const nests = (board6pCoords.nests as Record<string, Array<{ x: number; y: number }>>)[String(seat)];
    return nests?.[tokenId % nests.length] ?? { x: 0.5, y: 0.5 };
  }
  if (progress >= SIX_P_HOME_PROGRESS) {
    return board6pCoords.center;
  }
  if (progress >= 77) {
    const lane = (board6pCoords.homeLanes as Record<string, Array<{ x: number; y: number }>>)[String(seat)];
    return lane?.[progress - 77] ?? board6pCoords.center;
  }
  const cellIdx = sixPGlobalCell(seat, progress);
  return board6pCoords.track[cellIdx] ?? board6pCoords.center;
}

export function createSixPlayerMatch(
  seats: SixPlayerSeatInput[],
  options?: { mode?: 'classic' | 'quick'; oneTokenOut?: boolean },
): SixPlayerMatchState {
  const mode = options?.mode ?? 'classic';
  const tokensPerPlayer = mode === 'quick' ? 2 : 4;
  const requireSixToExit = mode !== 'quick';
  const quickFirstWins = mode === 'quick';

  const players: SixPlayerState[] = seats.map(s => {
    const tokens = Array(tokensPerPlayer).fill(-1);
    if (options?.oneTokenOut && tokens.length > 0) {
      tokens[0] = 0;
    }
    return {
      seat: s.seat,
      color: s.color,
      name: s.name,
      isBot: s.isBot,
      status: 'active',
      rank: 0,
      tokens,
    };
  });

  return {
    mode,
    tokensPerPlayer,
    requireSixToExit,
    quickFirstWins,
    players,
    currentSeat: players[0]?.seat ?? 0,
    phase: 'awaiting_roll',
    pendingDice: 0,
    legalMoves: [],
    consecutiveSixes: 0,
  };
}

export function sixPLegalMovesFor(
  state: SixPlayerMatchState,
  seat: number,
  diceValue: number,
): number[] {
  const p = state.players.find(pl => pl.seat === seat);
  if (!p || p.status !== 'active' || diceValue < 1 || diceValue > 6) {
    return [];
  }
  const moves: number[] = [];
  p.tokens.forEach((prog, tokenId) => {
    if (prog === SIX_P_HOME_PROGRESS) {
      return;
    }
    if (prog === -1) {
      if (!state.requireSixToExit || diceValue === 6) {
        moves.push(tokenId);
      }
      return;
    }
    if (prog + diceValue <= SIX_P_HOME_PROGRESS) {
      moves.push(tokenId);
    }
  });
  return moves;
}

export function applySixPlayerRoll(
  state: SixPlayerMatchState,
  seat: number,
  diceValue: number,
): SixPlayerRollResult {
  if (state.phase !== 'awaiting_roll' || state.currentSeat !== seat) {
    throw new Error('Invalid 6P roll state');
  }

  if (diceValue === 6) {
    state.consecutiveSixes += 1;
    if (state.consecutiveSixes >= 3) {
      state.consecutiveSixes = 0;
      state.pendingDice = 0;
      state.legalMoves = [];
      advanceTurn(state);
      return {
        seat,
        value: diceValue,
        legalMoves: [],
        autoSkip: true,
        tripleSixPenalty: true,
        nextSeat: state.currentSeat,
      };
    }
  } else {
    state.consecutiveSixes = 0;
  }

  const moves = sixPLegalMovesFor(state, seat, diceValue);
  if (moves.length === 0) {
    state.pendingDice = 0;
    state.legalMoves = [];
    state.consecutiveSixes = 0;
    advanceTurn(state);
    return {
      seat,
      value: diceValue,
      legalMoves: [],
      autoSkip: true,
      tripleSixPenalty: false,
      nextSeat: state.currentSeat,
    };
  }

  state.pendingDice = diceValue;
  state.legalMoves = moves;
  state.phase = 'awaiting_move';
  return {
    seat,
    value: diceValue,
    legalMoves: [...moves],
    autoSkip: false,
    tripleSixPenalty: false,
    nextSeat: state.currentSeat,
  };
}

export function applySixPlayerMove(
  state: SixPlayerMatchState,
  seat: number,
  tokenId: number,
): SixPlayerMoveResult {
  if (state.phase !== 'awaiting_move' || state.currentSeat !== seat) {
    throw new Error('Invalid 6P move state');
  }
  if (!state.legalMoves.includes(tokenId)) {
    throw new Error('Illegal 6P token move');
  }
  const p = state.players.find(pl => pl.seat === seat)!;
  const dice = state.pendingDice;
  const from = p.tokens[tokenId];
  const to = from === -1 ? 0 : from + dice;
  p.tokens[tokenId] = to;

  const captured: SixPlayerCapturedToken[] = [];
  const destCell = sixPGlobalCell(seat, to);
  if (destCell >= 0 && !SIX_P_SAFE_INDICES.has(destCell)) {
    // Real Ludo double-pawn safe blockade rule
    const matching: Array<{ opp: SixPlayerState; tokenId: number; oppProg: number }> = [];
    state.players.forEach(opp => {
      if (opp.seat === seat || opp.status !== 'active') {
        return;
      }
      opp.tokens.forEach((oppProg, oppTokId) => {
        if (sixPGlobalCell(opp.seat, oppProg) === destCell) {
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

  const reachedHome = to === SIX_P_HOME_PROGRESS;
  if (p.tokens.every(t => t === SIX_P_HOME_PROGRESS)) {
    p.status = 'finished';
    p.rank = nextRank(state);
  }

  state.pendingDice = 0;
  state.legalMoves = [];

  const finishedCount = state.players.filter(pl => pl.status === 'finished').length;
  const activeCount = state.players.filter(pl => pl.status === 'active').length;
  if ((state.quickFirstWins && finishedCount >= 1) || activeCount <= 1) {
    const remaining = state.players
      .filter(pl => pl.status === 'active')
      .sort((a, b) => sumProg(b.tokens) - sumProg(a.tokens));
    let r = nextRank(state);
    remaining.forEach(pl => {
      pl.rank = r++;
    });
    state.phase = 'finished';
    return {
      seat,
      tokenId,
      fromProgress: from,
      toProgress: to,
      captured,
      reachedHome,
      extraTurn: false,
      matchFinished: true,
      nextSeat: state.currentSeat,
    };
  }

  const extraTurn = p.status === 'active' && (dice === 6 || captured.length > 0 || reachedHome);
  if (extraTurn) {
    state.phase = 'awaiting_roll';
  } else {
    state.consecutiveSixes = 0;
    advanceTurn(state);
  }

  return {
    seat,
    tokenId,
    fromProgress: from,
    toProgress: to,
    captured,
    reachedHome,
    extraTurn,
    matchFinished: false,
    nextSeat: state.currentSeat,
  };
}

export function chooseSixPlayerBotMove(state: SixPlayerMatchState): number {
  const p = state.players.find(pl => pl.seat === state.currentSeat)!;
  const dice = state.pendingDice;
  let bestTok = state.legalMoves[0];
  let bestScore = -1;

  for (const tokId of state.legalMoves) {
    const from = p.tokens[tokId];
    const to = from === -1 ? 0 : from + dice;
    let score = to;
    if (to === SIX_P_HOME_PROGRESS) {
      score += 1000;
    }
    if (from === -1) {
      score += 240;
    }
    const cell = sixPGlobalCell(p.seat, to);
    if (cell >= 0) {
      if (SIX_P_SAFE_INDICES.has(cell)) {
        score += 70;
      } else {
        let count = 0;
        for (const opp of state.players) {
          if (opp.seat === p.seat || opp.status !== 'active') continue;
          for (const prog of opp.tokens) {
            if (sixPGlobalCell(opp.seat, prog) === cell) count += 1;
          }
        }
        if (count === 1) {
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

export function getSixPlayerRankings(state: SixPlayerMatchState) {
  return [...state.players]
    .sort((a, b) => (a.rank || 99) - (b.rank || 99) || sumProg(b.tokens) - sumProg(a.tokens))
    .map((p, idx) => ({
      seat: p.seat,
      color: p.color,
      name: p.name,
      isBot: p.isBot,
      rank: p.rank > 0 ? p.rank : idx + 1,
    }));
}

export function cloneSixPlayerState(state: SixPlayerMatchState): SixPlayerMatchState {
  return {
    ...state,
    legalMoves: [...state.legalMoves],
    players: state.players.map(p => ({ ...p, tokens: [...p.tokens] })),
  };
}

function advanceTurn(state: SixPlayerMatchState): void {
  const idx = state.players.findIndex(p => p.seat === state.currentSeat);
  for (let step = 1; step <= state.players.length; step++) {
    const next = state.players[(idx + step) % state.players.length];
    if (next.status === 'active') {
      state.currentSeat = next.seat;
      state.phase = 'awaiting_roll';
      return;
    }
  }
  state.phase = 'finished';
}

function nextRank(state: SixPlayerMatchState): number {
  let max = 0;
  for (const p of state.players) {
    if (p.status === 'finished' && p.rank > max) max = p.rank;
  }
  return max + 1;
}

function sumProg(tokens: number[]): number {
  return tokens.reduce((acc, v) => acc + (v > 0 ? v : 0), 0);
}
