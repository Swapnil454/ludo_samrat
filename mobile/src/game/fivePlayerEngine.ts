import board5pCoords from './board5pCoords.json';

export const FIVE_P_TRACK_LEN = 65;
export const FIVE_P_HOME_LANE_LEN = 5;
export const FIVE_P_HOME_PROGRESS = 69; // 0..63 outer track, 64..68 home lane, 69 center home

export const FIVE_P_START_INDEX: Record<number, number> = {
  0: board5pCoords.startIndex['0'],
  1: board5pCoords.startIndex['1'],
  2: board5pCoords.startIndex['2'],
  3: board5pCoords.startIndex['3'],
  4: board5pCoords.startIndex['4'],
};

export const FIVE_P_SAFE_INDICES: ReadonlySet<number> = new Set(board5pCoords.safeIndices);

export type FivePlayerColor = 'blue' | 'orange' | 'green' | 'red' | 'yellow';

export interface FivePlayerSeatInput {
  seat: number; // 0=blue, 1=orange, 2=green, 3=red, 4=yellow
  color: FivePlayerColor;
  name: string;
  isBot: boolean;
}

export interface FivePlayerState {
  seat: number;
  color: FivePlayerColor;
  name: string;
  isBot: boolean;
  status: 'active' | 'finished';
  rank: number;
  tokens: number[]; // -1 = yard, 0..68 = track/lane, 69 = home
}

export interface FivePlayerMatchState {
  mode: 'classic' | 'quick';
  tokensPerPlayer: number;
  requireSixToExit: boolean;
  quickFirstWins: boolean;
  players: FivePlayerState[];
  currentSeat: number;
  phase: 'awaiting_roll' | 'awaiting_move' | 'finished';
  pendingDice: number;
  legalMoves: number[];
  consecutiveSixes: number;
}

export interface FivePlayerRollResult {
  seat: number;
  value: number;
  legalMoves: number[];
  autoSkip: boolean;
  tripleSixPenalty: boolean;
  nextSeat: number;
}

export interface FivePlayerCapturedToken {
  seat: number;
  tokenId: number;
  fromProgress: number;
}

export interface FivePlayerMoveResult {
  seat: number;
  tokenId: number;
  fromProgress: number;
  toProgress: number;
  captured: FivePlayerCapturedToken[];
  reachedHome: boolean;
  extraTurn: boolean;
  matchFinished: boolean;
  nextSeat: number;
}

export function fivePGlobalCell(seat: number, progress: number): number {
  if (progress < 0 || progress > 63) {
    return -1;
  }
  const start = FIVE_P_START_INDEX[seat] ?? 0;
  return (start + progress) % FIVE_P_TRACK_LEN;
}

export function fivePTokenCoord(
  seat: number,
  tokenId: number,
  progress: number,
): { x: number; y: number } {
  if (progress <= -1) {
    const nests = (board5pCoords.nests as Record<string, Array<{ x: number; y: number }>>)[String(seat)];
    return nests?.[tokenId % nests.length] ?? { x: 0.5, y: 0.5 };
  }
  if (progress >= FIVE_P_HOME_PROGRESS) {
    return board5pCoords.center;
  }
  if (progress >= 64) {
    const lane = (board5pCoords.homeLanes as Record<string, Array<{ x: number; y: number }>>)[String(seat)];
    return lane?.[progress - 64] ?? board5pCoords.center;
  }
  const cellIdx = fivePGlobalCell(seat, progress);
  return board5pCoords.track[cellIdx] ?? board5pCoords.center;
}

export function createFivePlayerMatch(
  seats: FivePlayerSeatInput[],
  options?: { mode?: 'classic' | 'quick'; oneTokenOut?: boolean },
): FivePlayerMatchState {
  const mode = options?.mode ?? 'classic';
  const tokensPerPlayer = mode === 'quick' ? 2 : 4;
  const requireSixToExit = mode !== 'quick';
  const quickFirstWins = mode === 'quick';

  const players: FivePlayerState[] = seats.map(s => {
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

export function fivePLegalMovesFor(
  state: FivePlayerMatchState,
  seat: number,
  diceValue: number,
): number[] {
  const p = state.players.find(pl => pl.seat === seat);
  if (!p || p.status !== 'active' || diceValue < 1 || diceValue > 6) {
    return [];
  }
  const moves: number[] = [];
  p.tokens.forEach((prog, tokenId) => {
    if (prog === FIVE_P_HOME_PROGRESS) {
      return;
    }
    if (prog === -1) {
      if (!state.requireSixToExit || diceValue === 6) {
        moves.push(tokenId);
      }
      return;
    }
    if (prog + diceValue <= FIVE_P_HOME_PROGRESS) {
      moves.push(tokenId);
    }
  });
  return moves;
}

export function applyFivePlayerRoll(
  state: FivePlayerMatchState,
  seat: number,
  diceValue: number,
): FivePlayerRollResult {
  if (state.phase !== 'awaiting_roll' || state.currentSeat !== seat) {
    throw new Error('Invalid 5P roll state');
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

  const moves = fivePLegalMovesFor(state, seat, diceValue);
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

export function applyFivePlayerMove(
  state: FivePlayerMatchState,
  seat: number,
  tokenId: number,
): FivePlayerMoveResult {
  if (state.phase !== 'awaiting_move' || state.currentSeat !== seat) {
    throw new Error('Invalid 5P move state');
  }
  if (!state.legalMoves.includes(tokenId)) {
    throw new Error('Illegal 5P token move');
  }
  const p = state.players.find(pl => pl.seat === seat)!;
  const dice = state.pendingDice;
  const from = p.tokens[tokenId];
  const to = from === -1 ? 0 : from + dice;
  p.tokens[tokenId] = to;

  const captured: FivePlayerCapturedToken[] = [];
  const destCell = fivePGlobalCell(seat, to);
  if (destCell >= 0 && !FIVE_P_SAFE_INDICES.has(destCell)) {
    // Real Ludo double-pawn safe blockade rule
    const matching: Array<{ opp: FivePlayerState; tokenId: number; oppProg: number }> = [];
    state.players.forEach(opp => {
      if (opp.seat === seat || opp.status !== 'active') {
        return;
      }
      opp.tokens.forEach((oppProg, oppTokId) => {
        if (fivePGlobalCell(opp.seat, oppProg) === destCell) {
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

  const reachedHome = to === FIVE_P_HOME_PROGRESS;
  if (p.tokens.every(t => t === FIVE_P_HOME_PROGRESS)) {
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

export function chooseFivePlayerBotMove(state: FivePlayerMatchState): number {
  const p = state.players.find(pl => pl.seat === state.currentSeat)!;
  const dice = state.pendingDice;
  let bestTok = state.legalMoves[0];
  let bestScore = -1;

  for (const tokId of state.legalMoves) {
    const from = p.tokens[tokId];
    const to = from === -1 ? 0 : from + dice;
    let score = to;
    if (to === FIVE_P_HOME_PROGRESS) {
      score += 1000;
    }
    if (from === -1) {
      score += 240;
    }
    const cell = fivePGlobalCell(p.seat, to);
    if (cell >= 0) {
      if (FIVE_P_SAFE_INDICES.has(cell)) {
        score += 70;
      } else {
        let count = 0;
        for (const opp of state.players) {
          if (opp.seat === p.seat || opp.status !== 'active') continue;
          for (const prog of opp.tokens) {
            if (fivePGlobalCell(opp.seat, prog) === cell) count += 1;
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

export function getFivePlayerRankings(state: FivePlayerMatchState) {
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

export function cloneFivePlayerState(state: FivePlayerMatchState): FivePlayerMatchState {
  return {
    ...state,
    legalMoves: [...state.legalMoves],
    players: state.players.map(p => ({ ...p, tokens: [...p.tokens] })),
  };
}

function advanceTurn(state: FivePlayerMatchState): void {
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

function nextRank(state: FivePlayerMatchState): number {
  let max = 0;
  for (const p of state.players) {
    if (p.status === 'finished' && p.rank > max) max = p.rank;
  }
  return max + 1;
}

function sumProg(tokens: number[]): number {
  return tokens.reduce((acc, v) => acc + (v > 0 ? v : 0), 0);
}
