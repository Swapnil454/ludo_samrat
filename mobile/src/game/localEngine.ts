import { SAFE_CELLS, SEAT_START_CELL } from './boardLayout';
import type { GameMode, GamePhase, PlayerState } from '../types/protocol';

export interface LocalRulesConfig {
  mode: GameMode;
  tokensPerPlayer: number;
  requireSixToExit: boolean;
  quickFirstWins: boolean;
  teamUp?: boolean;
}

export interface LocalSeatInput {
  seat: number;
  name: string;
  isBot: boolean;
  team?: 1 | 2;
}

export interface LocalPlayerState extends PlayerState {
  name: string;
  team?: 1 | 2;
}

export interface LocalMatchState {
  rules: LocalRulesConfig;
  players: LocalPlayerState[];
  currentSeat: number;
  phase: GamePhase;
  pendingDice: number;
  legalMoves: number[];
  consecutiveSixes: number;
  entryFee: number;
  potTotal: number;
  rakeBps: number;
}

export interface LocalRollResult {
  seat: number;
  value: number;
  legalMoves: number[];
  autoSkip: boolean;
  tripleSixPenalty: boolean;
  nextSeat: number;
}

export interface LocalCapturedToken {
  seat: number;
  tokenId: number;
  fromProgress: number;
}

export interface LocalMoveResult {
  seat: number;
  tokenId: number;
  fromProgress: number;
  toProgress: number;
  captured: LocalCapturedToken[];
  reachedHome: boolean;
  extraTurn: boolean;
  matchFinished: boolean;
  nextSeat: number;
}

export function globalCell(seat: number, progress: number): number {
  if (progress < 0 || progress > 50) {
    return -1;
  }
  return (SEAT_START_CELL[seat] + progress) % 52;
}

export function createLocalMatch(
  mode: GameMode,
  seats: LocalSeatInput[],
  entryFee = 0,
  rakeBps = 1000,
  options?: { teamUp?: boolean },
): LocalMatchState {
  const teamUp = Boolean(options?.teamUp);
  const rules: LocalRulesConfig =
    mode === 'quick'
      ? { mode: 'quick', tokensPerPlayer: 2, requireSixToExit: false, quickFirstWins: true, teamUp }
      : { mode: 'classic', tokensPerPlayer: 4, requireSixToExit: true, quickFirstWins: false, teamUp };

  const sorted = [...seats].sort((a, b) => a.seat - b.seat);
  const players: LocalPlayerState[] = sorted.map(s => ({
    seat: s.seat,
    user_id: `local_${s.seat}`,
    name: s.name,
    is_bot: s.isBot,
    team: s.team,
    status: 'active',
    rank: 0,
    tokens: Array(rules.tokensPerPlayer).fill(-1),
  }));

  return {
    rules,
    players,
    currentSeat: players[0].seat,
    phase: 'awaiting_roll',
    pendingDice: 0,
    legalMoves: [],
    consecutiveSixes: 0,
    entryFee,
    potTotal: entryFee * players.length,
    rakeBps,
  };
}

export function legalMovesFor(state: LocalMatchState, seat: number, diceValue: number): number[] {
  const p = state.players.find(pl => pl.seat === seat);
  if (!p || p.status !== 'active' || diceValue < 1 || diceValue > 6) {
    return [];
  }
  const moves: number[] = [];
  p.tokens.forEach((prog, tokenId) => {
    if (prog === 56) {
      return;
    }
    if (prog === -1) {
      if (!state.rules.requireSixToExit || diceValue === 6) {
        moves.push(tokenId);
      }
      return;
    }
    if (prog + diceValue <= 56) {
      moves.push(tokenId);
    }
  });
  return moves;
}

export function rollDieValue(): number {
  return Math.floor(Math.random() * 6) + 1;
}

export function applyLocalRoll(
  state: LocalMatchState,
  seat: number,
  diceValue: number,
): LocalRollResult {
  if (state.phase !== 'awaiting_roll' || state.currentSeat !== seat) {
    throw new Error('Invalid roll state');
  }

  let tripleSixPenalty = false;
  if (diceValue === 6) {
    state.consecutiveSixes += 1;
    if (state.consecutiveSixes >= 3) {
      tripleSixPenalty = true;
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

  const moves = legalMovesFor(state, seat, diceValue);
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

export function applyLocalMove(
  state: LocalMatchState,
  seat: number,
  tokenId: number,
): LocalMoveResult {
  if (state.phase !== 'awaiting_move' || state.currentSeat !== seat) {
    throw new Error('Invalid move state');
  }
  if (!state.legalMoves.includes(tokenId)) {
    throw new Error('Illegal token move');
  }
  const p = state.players.find(pl => pl.seat === seat)!;
  const dice = state.pendingDice;
  const from = p.tokens[tokenId];
  const to = from === -1 ? 0 : from + dice;
  p.tokens[tokenId] = to;

  const captured: LocalCapturedToken[] = [];
  const destCell = globalCell(seat, to);
  if (destCell >= 0 && !SAFE_CELLS.has(destCell)) {
    // Real Ludo rules:
    // 1. Teammates (same team number) can NEVER capture each other.
    // 2. When 2+ opponent pawns (same player or same team) occupy the same square,
    //    they form a safe pair/blockade and CANNOT be captured!
    const defenders = state.players.filter(
      opp => opp.seat !== seat && opp.status === 'active' && !areTeammates(p, opp),
    );
    const matchingTokens: Array<{ opp: LocalPlayerState; tokenId: number; oppProg: number }> = [];
    defenders.forEach(opp => {
      opp.tokens.forEach((oppProg, oppTokId) => {
        if (globalCell(opp.seat, oppProg) === destCell) {
          matchingTokens.push({ opp, tokenId: oppTokId, oppProg });
        }
      });
    });

    if (matchingTokens.length === 1) {
      const hit = matchingTokens[0];
      hit.opp.tokens[hit.tokenId] = -1;
      captured.push({ seat: hit.opp.seat, tokenId: hit.tokenId, fromProgress: hit.oppProg });
    }
  }

  const reachedHome = to === 56;
  if (p.tokens.every(t => t === 56)) {
    p.status = 'finished';
    p.rank = nextWinnerRank(state);
  }

  state.pendingDice = 0;
  state.legalMoves = [];

  if (checkMatchEnd(state)) {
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

  const extraTurn =
    p.status === 'active' && (dice === 6 || captured.length > 0 || reachedHome);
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

/** Smart heuristic AI: finish home > capture > exit base > safe cell > advance farthest. */
export function chooseBotMove(state: LocalMatchState): number {
  const p = state.players.find(pl => pl.seat === state.currentSeat)!;
  const dice = state.pendingDice;
  let bestTok = state.legalMoves[0];
  let bestScore = -1;

  for (const tokId of state.legalMoves) {
    const from = p.tokens[tokId];
    const to = from === -1 ? 0 : from + dice;
    let score = to;
    if (to === 56) {
      score += 1000;
    }
    if (from === -1) {
      score += 220;
    }
    const cell = globalCell(p.seat, to);
    if (cell >= 0) {
      if (SAFE_CELLS.has(cell)) {
        score += 60;
      } else if (wouldCapture(state, p.seat, cell)) {
        score += 550;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestTok = tokId;
    }
  }
  return bestTok;
}

export function getLocalRankings(state: LocalMatchState): Array<{
  seat: number;
  name: string;
  isBot: boolean;
  rank: number;
  payout: number;
}> {
  const rake = Math.floor((state.potTotal * state.rakeBps) / 10000);
  const prizePool = Math.max(0, state.potTotal - rake);
  return [...state.players]
    .sort((a, b) => a.rank - b.rank || a.seat - b.seat)
    .map(p => ({
      seat: p.seat,
      name: p.name,
      isBot: p.is_bot,
      rank: p.rank,
      payout: p.rank === 1 ? prizePool : 0,
    }));
}

export function cloneLocalState(state: LocalMatchState): LocalMatchState {
  return {
    ...state,
    rules: { ...state.rules },
    legalMoves: [...state.legalMoves],
    players: state.players.map(p => ({ ...p, tokens: [...p.tokens] })),
  };
}

function areTeammates(a: LocalPlayerState, b: LocalPlayerState): boolean {
  return Boolean(a.team && b.team && a.team === b.team);
}

function wouldCapture(state: LocalMatchState, seat: number, cell: number): boolean {
  const actor = state.players.find(pl => pl.seat === seat);
  if (!actor) {
    return false;
  }
  let count = 0;
  for (const opp of state.players) {
    if (opp.seat === seat || opp.status !== 'active' || areTeammates(actor, opp)) {
      continue;
    }
    for (const prog of opp.tokens) {
      if (globalCell(opp.seat, prog) === cell) {
        count += 1;
      }
    }
  }
  return count === 1;
}

function advanceTurn(state: LocalMatchState): void {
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

function nextWinnerRank(state: LocalMatchState): number {
  let max = 0;
  for (const p of state.players) {
    if (p.status === 'finished' && p.rank > max) {
      max = p.rank;
    }
  }
  return max + 1;
}

function checkMatchEnd(state: LocalMatchState): boolean {
  if (state.rules.teamUp) {
    const team1 = state.players.filter(p => p.team === 1);
    const team2 = state.players.filter(p => p.team === 2);
    const t1Done = team1.length > 0 && team1.every(p => p.status === 'finished');
    const t2Done = team2.length > 0 && team2.every(p => p.status === 'finished');
    if (t1Done || t2Done) {
      const winners = t1Done ? team1 : team2;
      const losers = t1Done ? team2 : team1;
      winners.forEach(p => {
        p.rank = 1;
        p.status = 'finished';
      });
      losers.forEach(p => {
        p.rank = 2;
      });
      return true;
    }
    return false;
  }

  const finished = state.players.filter(p => p.status === 'finished').length;
  const active = state.players.filter(p => p.status === 'active').length;
  if ((state.rules.quickFirstWins && finished >= 1) || active <= 1) {
    const remaining = state.players
      .filter(p => p.status === 'active')
      .sort((a, b) => sumProg(b.tokens) - sumProg(a.tokens));
    let rank = nextWinnerRank(state);
    remaining.forEach(p => {
      p.rank = rank++;
    });
    return true;
  }
  return false;
}

function sumProg(tokens: number[]): number {
  return tokens.reduce((acc, v) => acc + (v > 0 ? v : 0), 0);
}
