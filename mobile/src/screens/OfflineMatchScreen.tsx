import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useApp } from '../app/AppContext';
import {
  HOME_LANE_COORDS,
  OUTER_LOOP_COORDS,
  SAFE_CELLS,
  SEAT_START_CELL,
  tokenToGridCoord,
} from '../game/boardLayout';
import {
  applyLocalMove,
  applyLocalRoll,
  chooseBotMove,
  cloneLocalState,
  createLocalMatch,
  getLocalRankings,
  rollDieValue,
  type LocalMatchState,
  type LocalSeatInput,
} from '../game/localEngine';
import { localWallet } from '../game/localWallet';
import { SEAT_COLORS, type GameMode } from '../types/protocol';
import { COLORS, RADIUS, seatHex, SPACING } from '../ui/theme';
import { isUnityViewRegistered, UnityBoardSurface } from '../unity/UnityBoardSurface';
import { unityEventBus } from '../unity/unityEventBus';

type OfflinePlayType = 'computer' | 'pass_and_play';

const GRID_SIZE = 15;
const BOARD_PX = Math.min(Dimensions.get('window').width - SPACING.md * 2, 390);
const CELL_PX = BOARD_PX / GRID_SIZE;
const POT_OPTIONS = [0, 100, 250, 500, 1000, 2500] as const;

const BOARD_META = (() => {
  const outer = new Map<string, number>();
  OUTER_LOOP_COORDS.forEach(([r, c], idx) => outer.set(`${r},${c}`, idx));
  const homeLane = new Map<string, number>();
  Object.entries(HOME_LANE_COORDS).forEach(([seatStr, coords]) => {
    const seat = Number(seatStr);
    coords.forEach(([r, c]) => homeLane.set(`${r},${c}`, seat));
  });
  const startCells = new Map<number, number>();
  SEAT_START_CELL.forEach((cellIdx, seat) => startCells.set(cellIdx, seat));
  return { outer, homeLane, startCells };
})();

function toUnitySnapshot(match: LocalMatchState, matchId: string): Record<string, unknown> {
  return {
    match_id: matchId,
    mode: match.rules.mode,
    currency: 'COIN',
    entry_fee: match.entryFee,
    pot_total: match.potTotal,
    current_seat: match.currentSeat,
    phase: match.phase,
    pending_dice: match.pendingDice,
    legal_moves: match.legalMoves,
    turn_deadline_ms: 0,
    server_seed_hash: 'local_offline',
    last_seq: 1,
    players: match.players.map(p => ({
      seat: p.seat,
      user_id: p.user_id,
      is_bot: p.is_bot,
      status: p.status,
      rank: p.rank,
      tokens: p.tokens,
    })),
  };
}

export function OfflineMatchScreen() {
  const { user, loadout, setScreen, openAddCoins, recordMatchStats } = useApp();
  const unityAvailable = useMemo(() => isUnityViewRegistered(), []);

  // Setup state
  const [playType, setPlayType] = useState<OfflinePlayType>('computer');
  const [mode, setMode] = useState<GameMode>('classic');
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(4);
  const [entryFee, setEntryFee] = useState<number>(250);
  const [localCoins, setLocalCoins] = useState(localWallet.getBalance());
  const [banner, setBanner] = useState<string | null>(null);

  // Active match state
  const [match, setMatch] = useState<LocalMatchState | null>(null);
  const [matchSeqId, setMatchSeqId] = useState<string>('offline-0');
  const [lastDice, setLastDice] = useState<number>(0);
  const [unityReady, setUnityReady] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [force2D, setForce2D] = useState(false);
  const [animBusy, setAnimBusy] = useState(false);

  const matchRef = useRef<LocalMatchState | null>(null);
  matchRef.current = match;
  const botTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchCountRef = useRef(0);
  const myCapturesRef = useRef(0);
  const myKilledRef = useRef(0);

  useEffect(() => localWallet.subscribe(setLocalCoins), []);

  const clearTimers = useCallback(() => {
    if (botTimerRef.current) {
      clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (seqTimerRef.current) {
      clearTimeout(seqTimerRef.current);
      seqTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const currentPlayer = useMemo(
    () => match?.players.find(p => p.seat === match.currentSeat) ?? null,
    [match],
  );

  const show3D = unityAvailable && !force2D;

  const exitMatchToSetup = useCallback(() => {
    clearTimers();
    setAnimBusy(false);
    setMatch(null);
    setBanner(null);
  }, [clearTimers]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (matchRef.current && matchRef.current.phase !== 'finished') {
        Alert.alert('Exit Offline Match', 'Return to offline setup? Entry coins stay in this match pot.', [
          { text: 'Keep Playing', style: 'cancel' },
          { text: 'Exit', style: 'destructive', onPress: exitMatchToSetup },
        ]);
        return true;
      }
      if (matchRef.current) {
        exitMatchToSetup();
        return true;
      }
      setScreen(user ? 'lobby' : 'auth');
      return true;
    });
    return () => sub.remove();
  }, [exitMatchToSetup, setScreen, user]);

  const settleLocalPot = useCallback(
    (finishedState: LocalMatchState) => {
      const ranks = getLocalRankings(finishedState);
      const winner = ranks[0];
      let prizeWon = 0;
      if (finishedState.potTotal > 0 && winner && (!winner.isBot || playType === 'pass_and_play')) {
        localWallet.creditPrize(winner.payout);
        prizeWon = winner.payout;
      }
      // Record real gameplay stats into separated local DB `player_stats` + `match_history`
      const seat0Rank = ranks.find(r => r.seat === 0);
      const won = seat0Rank?.rank === 1;
      recordMatchStats({
        matchId: matchSeqId,
        mode: playType === 'computer' ? 'vs_computer' : 'pass_and_play',
        won,
        rank: seat0Rank?.rank ?? ranks.length,
        tokensCaptured: myCapturesRef.current,
        tokensKilled: myKilledRef.current,
        prizeCoins: won ? prizeWon : 0,
      });
    },
    [matchSeqId, playType, recordMatchStats],
  );

  const emitTurnUpdate = useCallback((state: LocalMatchState) => {
    unityEventBus.emit('SET_TURN', {
      seat: state.currentSeat,
      phase: state.phase,
      legal_moves: state.legalMoves,
      turn_deadline_ms: 0,
      server_ts_ms: Date.now(),
    });
  }, []);

  const executeRoll = useCallback(
    (expectedSeat: number) => {
      const prev = matchRef.current;
      if (!prev || prev.phase !== 'awaiting_roll' || prev.currentSeat !== expectedSeat || animBusy) {
        return;
      }
      const cp = prev.players.find(p => p.seat === expectedSeat);
      const next = cloneLocalState(prev);
      const val = rollDieValue();
      const res = applyLocalRoll(next, expectedSeat, val);

      setLastDice(val);
      setMatch(next);

      if (res.tripleSixPenalty) {
        setBanner(`${cp?.name ?? 'Player'}: Triple 6! Turn forfeited.`);
      } else if (res.autoSkip) {
        setBanner(`${cp?.name ?? 'Player'} rolled ${val} — no legal moves`);
      } else if (val === 6) {
        setBanner(`${cp?.name ?? 'Player'} rolled 6! 🔥 FIRE BOOST ready!`);
      } else {
        setBanner(`${cp?.name ?? 'Player'} rolled ${val}`);
      }

      if (show3D) {
        setAnimBusy(true);
        unityEventBus.emit('PLAY_DICE_ROLL', {
          seat: expectedSeat,
          value: val,
          legal_moves: res.legalMoves,
          auto_skip: res.autoSkip,
          triple_six_penalty: res.tripleSixPenalty,
        });
        seqTimerRef.current = setTimeout(() => {
          setAnimBusy(false);
          if (res.autoSkip) {
            emitTurnUpdate(next);
          }
        }, val === 6 ? 1250 : 950);
      }
    },
    [animBusy, emitTurnUpdate, show3D],
  );

  const executeMove = useCallback(
    (expectedSeat: number, tokenId: number) => {
      const prev = matchRef.current;
      if (
        !prev ||
        prev.phase !== 'awaiting_move' ||
        prev.currentSeat !== expectedSeat ||
        !prev.legalMoves.includes(tokenId) ||
        animBusy
      ) {
        return;
      }
      const cp = prev.players.find(p => p.seat === expectedSeat);
      const rolledVal = prev.pendingDice;
      const next = cloneLocalState(prev);
      const mv = applyLocalMove(next, expectedSeat, tokenId);

      if (mv.captured.length > 0) {
        if (expectedSeat === 0) {
          myCapturesRef.current += mv.captured.length;
        }
        const lostMine = mv.captured.filter(c => c.seat === 0).length;
        if (lostMine > 0) {
          myKilledRef.current += lostMine;
        }
        setBanner(`${cp?.name ?? 'Player'} CAPTURED a pawn! Extra turn!`);
      } else if (mv.reachedHome) {
        setBanner(`${cp?.name ?? 'Player'} reached HOME! Extra turn!`);
      } else if (mv.extraTurn) {
        setBanner(`${cp?.name ?? 'Player'} gets an EXTRA TURN!`);
      } else {
        setBanner(null);
      }

      setMatch(next);

      if (mv.matchFinished) {
        settleLocalPot(next);
      }

      if (show3D) {
        setAnimBusy(true);
        unityEventBus.emit('PLAY_TOKEN_MOVE', {
          seat: mv.seat,
          token_id: mv.tokenId,
          from_progress: mv.fromProgress,
          to_progress: mv.toProgress,
          captured: mv.captured.map(c => ({
            seat: c.seat,
            token_id: c.tokenId,
            from_progress: c.fromProgress,
          })),
          reached_home: mv.reachedHome,
          extra_turn: mv.extraTurn,
        });

        const delayMs = rolledVal === 6 ? 1200 : mv.captured.length > 0 ? 1150 : 850;
        seqTimerRef.current = setTimeout(() => {
          setAnimBusy(false);
          if (mv.matchFinished) {
            const ranks = getLocalRankings(next);
            unityEventBus.emit('SHOW_MATCH_RESULT', {
              currency: 'COIN',
              reason: 'completed',
              rankings: ranks.map(r => ({
                seat: r.seat,
                user_id: `local_${r.seat}`,
                rank: r.rank,
                payout: r.payout,
              })),
            });
          } else {
            emitTurnUpdate(next);
          }
        }, delayMs);
      }
    },
    [animBusy, emitTurnUpdate, settleLocalPot, show3D],
  );

  // Auto-drive smart AI bots
  useEffect(() => {
    if (!match || match.phase === 'finished' || !currentPlayer?.is_bot || animBusy) {
      return;
    }
    if (botTimerRef.current) {
      clearTimeout(botTimerRef.current);
    }
    botTimerRef.current = setTimeout(() => {
      const cur = matchRef.current;
      if (!cur || cur.phase === 'finished') {
        return;
      }
      const cp = cur.players.find(p => p.seat === cur.currentSeat);
      if (!cp?.is_bot) {
        return;
      }
      if (cur.phase === 'awaiting_roll') {
        executeRoll(cur.currentSeat);
      } else if (cur.phase === 'awaiting_move') {
        const tok = chooseBotMove(cur);
        executeMove(cur.currentSeat, tok);
      }
    }, match.phase === 'awaiting_roll' ? 680 : 520);

    return () => {
      if (botTimerRef.current) {
        clearTimeout(botTimerRef.current);
      }
    };
  }, [match, currentPlayer, animBusy, executeRoll, executeMove]);

  const startOfflineMatch = () => {
    if (entryFee > 0 && localWallet.getBalance() < entryFee) {
      openAddCoins('local');
      return;
    }
    if (entryFee > 0 && !localWallet.lockEntry(entryFee)) {
      openAddCoins('local');
      return;
    }

    clearTimers();
    const seats: LocalSeatInput[] = [];
    const seatOrder = playerCount === 2 ? [0, 2] : playerCount === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    seatOrder.forEach((seat, idx) => {
      if (playType === 'computer') {
        seats.push({
          seat,
          name: idx === 0 ? user?.display_name ?? 'You' : `Bot ${idx}`,
          isBot: idx !== 0,
        });
      } else {
        seats.push({
          seat,
          name: idx === 0 ? user?.display_name ?? 'Player 1' : `Player ${idx + 1}`,
          isBot: false,
        });
      }
    });

    const created = createLocalMatch(mode, seats, entryFee, 1000);
    matchCountRef.current += 1;
    const nextId = `offline-${matchCountRef.current}-${Date.now()}`;
    setLastDice(0);
    setAnimBusy(false);
    setBanner(playType === 'computer' ? 'Vs Computer • Match Live!' : 'Pass & Play • Match Live!');
    myCapturesRef.current = 0;
    myKilledRef.current = 0;
    setMatchSeqId(nextId);
    setMatch(created);
  };

  const initPayload = useMemo(() => {
    if (!match) {
      return null;
    }
    return {
      my_seat: 0,
      mode: match.rules.mode,
      theme_id: loadout.board_id,
      dice_skin_id: loadout.dice_id,
      token_skin_id: loadout.token_id,
      sfx_enabled: sfxEnabled,
      haptics_enabled: true,
      snapshot: toUnitySnapshot(match, matchSeqId),
    };
    // Only build initial payload per match ID so Unity does NOT recreate tokens on every turn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchSeqId, Boolean(match)]);

  const handleUnityTapRoll = useCallback(() => {
    const cur = matchRef.current;
    if (!cur || cur.phase !== 'awaiting_roll') {
      return;
    }
    const cp = cur.players.find(p => p.seat === cur.currentSeat);
    if (cp?.is_bot) {
      return;
    }
    executeRoll(cur.currentSeat);
  }, [executeRoll]);

  const handleUnityTapToken = useCallback(
    (tokenId: number) => {
      const cur = matchRef.current;
      if (!cur || cur.phase !== 'awaiting_move') {
        return;
      }
      const cp = cur.players.find(p => p.seat === cur.currentSeat);
      if (cp?.is_bot) {
        return;
      }
      executeMove(cur.currentSeat, tokenId);
    },
    [executeMove],
  );

  // ---- Royal Setup Screen ----
  if (!match) {
    const potPreview = entryFee * playerCount;
    const prizePreview = potPreview - Math.floor((potPreview * 1000) / 10000);
    const shortCoins = entryFee > 0 && localCoins < entryFee;

    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <Pressable
            onPress={() => setScreen(user ? 'lobby' : 'auth')}
            style={styles.headerBtn}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>OFFLINE ARENA</Text>
            <Text style={styles.headerSub}>
              {unityAvailable ? '3D UNITY BOARD READY' : 'CLASSIC 2D BOARD'}
            </Text>
          </View>
          <Pressable style={styles.coinPill} onPress={() => openAddCoins('local')}>
            <Text style={styles.coinPillText}>🪙 {localCoins.toLocaleString()}</Text>
            <View style={styles.plusBadge}>
              <Text style={styles.plusText}>+</Text>
            </View>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.setupScroll}>
          {/* Mode Cards */}
          <Text style={styles.sectionLabel}>CHOOSE GAME MODE</Text>
          <View style={styles.modeGrid}>
            <Pressable
              onPress={() => setPlayType('computer')}
              style={[
                styles.modeCard,
                playType === 'computer' && styles.modeCardActiveEmerald,
              ]}>
              <Text style={styles.modeIcon}>🤖</Text>
              <Text style={styles.modeTitle}>Vs Computer</Text>
              <Text style={styles.modeDesc}>Smart AI bots in 3D</Text>
            </Pressable>
            <Pressable
              onPress={() => setPlayType('pass_and_play')}
              style={[
                styles.modeCard,
                playType === 'pass_and_play' && styles.modeCardActiveViolet,
              ]}>
              <Text style={styles.modeIcon}>📱</Text>
              <Text style={styles.modeTitle}>Pass &amp; Play</Text>
              <Text style={styles.modeDesc}>Friends on one phone</Text>
            </Pressable>
          </View>

          {/* Rules */}
          <Text style={styles.sectionLabel}>RULESET</Text>
          <View style={styles.segRow}>
            <Pressable
              style={[styles.segBtn, mode === 'classic' && styles.segActive]}
              onPress={() => setMode('classic')}>
              <Text style={[styles.segText, mode === 'classic' && styles.segTextActive]}>
                👑 Classic (4 Pawns)
              </Text>
            </Pressable>
            <Pressable
              style={[styles.segBtn, mode === 'quick' && styles.segActive]}
              onPress={() => setMode('quick')}>
              <Text style={[styles.segText, mode === 'quick' && styles.segTextActive]}>
                ⚡ Quick (2 Pawns)
              </Text>
            </Pressable>
          </View>

          {/* Players */}
          <Text style={styles.sectionLabel}>PLAYERS</Text>
          <View style={styles.segRow}>
            {([2, 3, 4] as const).map(n => (
              <Pressable
                key={n}
                style={[styles.segBtn, playerCount === n && styles.segActive]}
                onPress={() => setPlayerCount(n)}>
                <Text style={[styles.segText, playerCount === n && styles.segTextActive]}>
                  {n} Players
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Pot Selection */}
          <Text style={styles.sectionLabel}>ENTRY FEE &amp; PRIZE POT</Text>
          <View style={styles.potGrid}>
            {POT_OPTIONS.map(fee => {
              const selected = entryFee === fee;
              return (
                <Pressable
                  key={fee}
                  style={[styles.potChip, selected && styles.potChipActive]}
                  onPress={() => setEntryFee(fee)}>
                  <Text style={[styles.potChipText, selected && styles.potChipTextActive]}>
                    {fee === 0 ? 'FREE' : `🪙 ${fee}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Royal Trophy Summary Card */}
          <View style={styles.trophyCard}>
            <Text style={styles.trophyEmoji}>🏆</Text>
            <Text style={styles.trophyLabel}>PRIZE POOL</Text>
            <Text style={styles.trophyAmount}>{potPreview.toLocaleString()} COINS</Text>
            <Text style={styles.trophySub}>
              Winner takes {prizePreview.toLocaleString()} Coins{' '}
              {entryFee > 0 ? '(10% table fee)' : '• Free Practice'}
            </Text>

            {shortCoins || localCoins === 0 ? (
              <Pressable style={styles.addCoinsInlineBtn} onPress={() => openAddCoins('local')}>
                <Text style={styles.addCoinsInlineText}>+ Add Local Coins to Play</Text>
              </Pressable>
            ) : null}
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.playCta,
              shortCoins && styles.playCtaWarn,
              pressed && styles.pressed,
            ]}
            onPress={startOfflineMatch}>
            <Text style={styles.playCtaText}>
              {shortCoins ? '+ ADD COINS TO ENTER' : '🎲  PLAY MATCH NOW'}
            </Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  // ---- Active Match (Unity 3D primary + optional 2D toggle) ----
  const canRoll = match.phase === 'awaiting_roll' && !currentPlayer?.is_bot && !animBusy;
  const canMove = match.phase === 'awaiting_move' && !currentPlayer?.is_bot && !animBusy;
  const rankings = match.phase === 'finished' ? getLocalRankings(match) : [];

  const winnerModal = (
    <Modal visible={match.phase === 'finished'} transparent animationType="fade">
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTrophy}>👑</Text>
          <Text style={styles.modalTitle}>Match Complete!</Text>
          <Text style={styles.modalPot}>Prize Pot: {match.potTotal.toLocaleString()} COIN</Text>
          <View style={styles.rankList}>
            {rankings.map(rk => (
              <View
                key={rk.seat}
                style={[styles.rankRow, rk.rank === 1 && styles.rankRowWinner]}>
                <View style={styles.rankLeft}>
                  <View style={[styles.rankDot, { backgroundColor: seatHex(rk.seat) }]} />
                  <Text style={styles.rankText}>
                    #{rk.rank} {rk.name}
                  </Text>
                </View>
                <Text style={[styles.payoutText, rk.payout === 0 && styles.payoutZero]}>
                  {rk.payout > 0 ? `+${rk.payout.toLocaleString()}` : '—'}
                </Text>
              </View>
            ))}
          </View>
          <Pressable style={styles.playCta} onPress={startOfflineMatch}>
            <Text style={styles.playCtaText}>🔁 Play Again</Text>
          </Pressable>
          <Pressable style={styles.ghostBtn} onPress={exitMatchToSetup}>
            <Text style={styles.ghostBtnText}>Change Mode / Pot</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );

  // ---- Real Embedded Unity 3D Mode ----
  if (show3D) {
    return (
      <View style={styles.root}>
        <UnityBoardSurface
          initPayload={initPayload}
          initKey={matchSeqId}
          sfxEnabled={sfxEnabled}
          onReady={() => setUnityReady(true)}
          onTapRollDice={handleUnityTapRoll}
          onTapToken={handleUnityTapToken}
        />

        {/* Ludo King–Style Royal Floating HUD over live 3D Unity Board */}
        <View pointerEvents="box-none" style={styles.hud}>
          <View style={styles.hudTop}>
            <Pressable
              style={styles.hudPill}
              onPress={() =>
                Alert.alert('Exit Match', 'Return to offline setup?', [
                  { text: 'Stay', style: 'cancel' },
                  { text: 'Exit', style: 'destructive', onPress: exitMatchToSetup },
                ])
              }>
              <Text style={styles.hudPillText}>← Exit</Text>
            </Pressable>

            <View style={styles.potRibbon}>
              <Text style={styles.potRibbonText}>
                🏆 POT {match.potTotal.toLocaleString()}
              </Text>
            </View>

            <View style={styles.hudRightRow}>
              <Pressable style={styles.hudPill} onPress={() => setSfxEnabled(s => !s)}>
                <Text style={styles.hudPillText}>{sfxEnabled ? '🔊' : '🔇'}</Text>
              </Pressable>
              <Pressable style={styles.hudPill} onPress={() => setForce2D(true)}>
                <Text style={styles.hudPillText}>2D</Text>
              </Pressable>
            </View>
          </View>

          {!unityReady ? (
            <View style={styles.bootPill}>
              <Text style={styles.bootPillText}>Loading Royal 3D Arena...</Text>
            </View>
          ) : banner ? (
            <View style={styles.eventBanner}>
              <Text style={styles.eventBannerText}>{banner}</Text>
            </View>
          ) : null}

          <View style={styles.bottomDock}>
            {/* Turn Banner */}
            <View style={styles.turnBanner}>
              <View
                style={[
                  styles.seatBadge,
                  { backgroundColor: seatHex(match.currentSeat) },
                ]}>
                <Text style={styles.seatBadgeText}>
                  {SEAT_COLORS[match.currentSeat]?.[0] ?? 'R'}
                </Text>
              </View>
              <View style={styles.turnInfo}>
                <Text style={styles.turnMain} numberOfLines={1}>
                  {currentPlayer?.name} ({SEAT_COLORS[match.currentSeat]})
                </Text>
                <Text style={styles.turnSub}>
                  {currentPlayer?.is_bot
                    ? 'AI thinking...'
                    : canRoll
                    ? 'Tap 3D die or ROLL button'
                    : canMove
                    ? `Rolled ${match.pendingDice}${match.pendingDice === 6 ? ' 🔥' : ''} — pick a pawn!`
                    : animBusy
                    ? 'Rolling...'
                    : 'Waiting...'}
                </Text>
              </View>
              <Pressable style={styles.coinMini} onPress={() => openAddCoins('local')}>
                <Text style={styles.coinMiniText}>🪙 {localCoins}</Text>
              </Pressable>
            </View>

            {/* Quick Legal Pawn Picker (enables crisp Pass & Play + 1-tap play on small screens!) */}
            {canMove ? (
              <View style={styles.pawnPickerRow}>
                {match.legalMoves.map(tokId => (
                  <Pressable
                    key={tokId}
                    onPress={() => executeMove(match.currentSeat, tokId)}
                    style={[
                      styles.pawnChip,
                      {
                        backgroundColor: seatHex(match.currentSeat),
                        borderColor: match.pendingDice === 6 ? COLORS.goldBright : '#FFF',
                      },
                    ]}>
                    <Text style={styles.pawnChipText}>
                      {match.pendingDice === 6 ? '🔥 ' : ''}Pawn {tokId + 1}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {/* Primary Roll Button */}
            <Pressable
              disabled={!canRoll}
              onPress={() => executeRoll(match.currentSeat)}
              style={({ pressed }) => [
                styles.rollBtn,
                canRoll ? styles.rollBtnReady : styles.rollBtnWait,
                pressed && canRoll && styles.pressed,
              ]}>
              <Text style={[styles.rollBtnValue, !canRoll && styles.rollBtnTextMuted]}>
                {lastDice > 0 ? `🎲 ${lastDice}` : '🎲 ROLL'}
              </Text>
              <Text style={[styles.rollBtnHint, !canRoll && styles.rollBtnTextMuted]}>
                {currentPlayer?.is_bot
                  ? 'Bot Turn'
                  : canRoll
                  ? 'Tap to Roll'
                  : canMove
                  ? 'Move a Pawn'
                  : 'Rolling...'}
              </Text>
            </Pressable>
          </View>
        </View>

        {winnerModal}
      </View>
    );
  }

  // ---- Optional 2D Fallback Board ----
  return (
    <View style={styles.boardRoot}>
      <View style={styles.topBar2D}>
        <Pressable onPress={exitMatchToSetup} style={styles.hudPill}>
          <Text style={styles.hudPillText}>← Exit</Text>
        </Pressable>
        <View style={styles.potRibbon}>
          <Text style={styles.potRibbonText}>🏆 POT {match.potTotal.toLocaleString()}</Text>
        </View>
        {unityAvailable ? (
          <Pressable style={styles.hudPill} onPress={() => setForce2D(false)}>
            <Text style={styles.hudPillText}>3D</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.coinMini} onPress={() => openAddCoins('local')}>
            <Text style={styles.coinMiniText}>🪙 {localCoins}</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.turnBar2D}>
        <View style={[styles.seatBadge, { backgroundColor: seatHex(match.currentSeat) }]}>
          <Text style={styles.seatBadgeText}>{SEAT_COLORS[match.currentSeat]?.[0]}</Text>
        </View>
        <Text style={styles.turnMain}>
          {currentPlayer?.name} ({SEAT_COLORS[match.currentSeat]})
          {currentPlayer?.is_bot ? ' • thinking...' : canRoll ? ' • Roll Dice' : ' • Tap Pawn'}
        </Text>
      </View>

      {banner ? <Text style={styles.bannerText2D}>{banner}</Text> : null}

      <View style={[styles.board, { width: BOARD_PX, height: BOARD_PX }]}>
        <View style={[styles.yard, { top: 0, left: 0, backgroundColor: COLORS.seatRed }]} />
        <View style={[styles.yard, { top: 0, right: 0, backgroundColor: COLORS.seatGreen }]} />
        <View style={[styles.yard, { bottom: 0, right: 0, backgroundColor: COLORS.seatYellow }]} />
        <View style={[styles.yard, { bottom: 0, left: 0, backgroundColor: COLORS.seatBlue }]} />
        <View style={[styles.yardInner, { top: CELL_PX, left: CELL_PX }]} />
        <View style={[styles.yardInner, { top: CELL_PX, right: CELL_PX }]} />
        <View style={[styles.yardInner, { bottom: CELL_PX, right: CELL_PX }]} />
        <View style={[styles.yardInner, { bottom: CELL_PX, left: CELL_PX }]} />
        <View
          style={[
            styles.centerHome,
            { left: CELL_PX * 6, top: CELL_PX * 6, width: CELL_PX * 3, height: CELL_PX * 3 },
          ]}>
          <Text style={styles.centerText}>👑</Text>
          <Text style={styles.centerSub}>HOME</Text>
        </View>

        {Array.from({ length: GRID_SIZE }).map((_, r) =>
          Array.from({ length: GRID_SIZE }).map((__, c) => {
            const key = `${r},${c}`;
            const outerIdx = BOARD_META.outer.get(key);
            const laneSeat = BOARD_META.homeLane.get(key);
            if (outerIdx === undefined && laneSeat === undefined) {
              return null;
            }
            const startSeat = outerIdx !== undefined ? BOARD_META.startCells.get(outerIdx) : undefined;
            const isSafe = outerIdx !== undefined && SAFE_CELLS.has(outerIdx);
            const bg =
              laneSeat !== undefined
                ? seatHex(laneSeat)
                : startSeat !== undefined
                ? seatHex(startSeat)
                : COLORS.boardCell;
            return (
              <View
                key={key}
                style={[
                  styles.cell,
                  { left: c * CELL_PX, top: r * CELL_PX, width: CELL_PX, height: CELL_PX, backgroundColor: bg },
                ]}>
                {isSafe && startSeat === undefined ? <Text style={styles.starText}>★</Text> : null}
              </View>
            );
          }),
        )}

        {match.players.map(player =>
          player.tokens.map((prog, tokId) => {
            const [r, c] = tokenToGridCoord(player.seat, tokId, prog);
            const isLegal =
              canMove && player.seat === match.currentSeat && match.legalMoves.includes(tokId);
            const size = CELL_PX * 0.8;
            const off = (CELL_PX - size) / 2;
            const jitter = (tokId % 2 === 0 ? -1 : 1) * (prog >= 0 && prog < 56 ? 2 : 0);

            return (
              <Pressable
                key={`${player.seat}-${tokId}`}
                disabled={!isLegal}
                onPress={() => executeMove(match.currentSeat, tokId)}
                style={[
                  styles.token,
                  {
                    left: c * CELL_PX + off + jitter,
                    top: r * CELL_PX + off + jitter,
                    width: size,
                    height: size,
                    borderRadius: size / 2,
                    backgroundColor: seatHex(player.seat),
                    borderColor: isLegal ? COLORS.goldBright : COLORS.bg,
                    borderWidth: isLegal ? 3 : 1.5,
                    zIndex: isLegal ? 20 : 10,
                    transform: [{ scale: isLegal ? 1.2 : 1 }],
                  },
                ]}>
                <Text style={styles.tokenText}>{tokId + 1}</Text>
              </Pressable>
            );
          }),
        )}
      </View>

      <Pressable
        disabled={!canRoll}
        onPress={() => executeRoll(match.currentSeat)}
        style={[
          styles.rollBtn,
          styles.rollBtn2D,
          canRoll ? styles.rollBtnReady : styles.rollBtnWait,
        ]}>
        <Text style={[styles.rollBtnValue, !canRoll && styles.rollBtnTextMuted]}>
          {lastDice > 0 ? `🎲 ${lastDice}` : '🎲 ROLL'}
        </Text>
        <Text style={[styles.rollBtnHint, !canRoll && styles.rollBtnTextMuted]}>
          {currentPlayer?.is_bot ? 'Bot rolling...' : canRoll ? 'Tap to roll' : 'Tap glowing pawn'}
        </Text>
      </Pressable>

      {winnerModal}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgDeep },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerBtn: { paddingVertical: 6, paddingRight: 8 },
  backText: { color: COLORS.gold, fontWeight: '800', fontSize: 14 },
  headerCenter: { alignItems: 'center' },
  headerTitle: { color: COLORS.text, fontWeight: '900', fontSize: 16, letterSpacing: 1 },
  headerSub: { color: COLORS.success, fontWeight: '800', fontSize: 9, letterSpacing: 1.2, marginTop: 1 },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgDeep,
    borderColor: COLORS.goldDark,
    borderWidth: 1.5,
    borderRadius: RADIUS.pill,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 4,
  },
  coinPillText: { color: COLORS.gold, fontWeight: '900', fontSize: 13 },
  plusBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusText: { color: COLORS.bgDeep, fontWeight: '900', fontSize: 15, lineHeight: 17 },
  setupScroll: { padding: SPACING.md, gap: SPACING.sm, paddingBottom: SPACING.xl },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 6,
  },
  modeGrid: { flexDirection: 'row', gap: 10 },
  modeCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1.5,
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    alignItems: 'center',
    gap: 4,
  },
  modeCardActiveEmerald: { backgroundColor: 'rgba(24,168,115,0.2)', borderColor: COLORS.success },
  modeCardActiveViolet: { backgroundColor: 'rgba(124,58,237,0.22)', borderColor: '#A78BFA' },
  modeIcon: { fontSize: 32 },
  modeTitle: { color: COLORS.text, fontWeight: '900', fontSize: 15 },
  modeDesc: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  segRow: { flexDirection: 'row', gap: 8 },
  segBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  segActive: { backgroundColor: COLORS.goldGlow, borderColor: COLORS.gold },
  segText: { color: COLORS.text, fontSize: 13, fontWeight: '800' },
  segTextActive: { color: COLORS.goldBright },
  potGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  potChip: {
    width: '31%',
    flexGrow: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  potChipActive: { backgroundColor: COLORS.gold, borderColor: COLORS.goldBright },
  potChipText: { color: COLORS.text, fontWeight: '800', fontSize: 13 },
  potChipTextActive: { color: COLORS.bgDeep, fontWeight: '900' },
  trophyCard: {
    marginTop: 8,
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.gold,
    borderWidth: 1.5,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 3,
  },
  trophyEmoji: { fontSize: 34 },
  trophyLabel: { color: COLORS.gold, fontSize: 11, fontWeight: '900', letterSpacing: 1.5 },
  trophyAmount: { color: COLORS.text, fontSize: 28, fontWeight: '900' },
  trophySub: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  addCoinsInlineBtn: {
    marginTop: 10,
    backgroundColor: COLORS.royalEmerald,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  addCoinsInlineText: { color: '#FFF', fontWeight: '900', fontSize: 12 },
  playCta: {
    marginTop: 10,
    backgroundColor: COLORS.gold,
    paddingVertical: 16,
    borderRadius: RADIUS.xl,
    borderWidth: 2,
    borderColor: COLORS.goldBright,
    alignItems: 'center',
    elevation: 6,
  },
  playCtaWarn: { backgroundColor: COLORS.royalEmerald, borderColor: COLORS.success },
  playCtaText: { color: COLORS.bgDeep, fontSize: 16, fontWeight: '900', letterSpacing: 0.8 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },

  // Live Unity HUD
  hud: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-between',
    padding: SPACING.md,
  },
  hudTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hudRightRow: { flexDirection: 'row', gap: 6 },
  hudPill: {
    backgroundColor: COLORS.surfaceGlass,
    borderColor: COLORS.goldDark,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  hudPillText: { color: COLORS.text, fontWeight: '800', fontSize: 12 },
  potRibbon: {
    backgroundColor: 'rgba(17, 30, 60, 0.94)',
    borderColor: COLORS.gold,
    borderWidth: 1.5,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  potRibbonText: { color: COLORS.goldBright, fontWeight: '900', fontSize: 13, letterSpacing: 0.6 },
  bootPill: {
    alignSelf: 'center',
    backgroundColor: COLORS.surfaceGlass,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    borderColor: COLORS.gold,
    borderWidth: 1.5,
  },
  bootPillText: { color: COLORS.gold, fontWeight: '900', fontSize: 13 },
  eventBanner: {
    alignSelf: 'center',
    backgroundColor: 'rgba(8, 16, 36, 0.86)',
    borderColor: COLORS.gold,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  eventBannerText: { color: COLORS.goldBright, fontWeight: '900', fontSize: 12 },
  bottomDock: { gap: 8 },
  turnBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceGlass,
    borderColor: COLORS.goldDark,
    borderWidth: 1.5,
    borderRadius: RADIUS.lg,
    padding: 10,
    gap: 10,
  },
  seatBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  seatBadgeText: { color: '#FFF', fontWeight: '900', fontSize: 15 },
  turnInfo: { flex: 1 },
  turnMain: { color: COLORS.text, fontWeight: '900', fontSize: 14 },
  turnSub: { color: COLORS.gold, fontWeight: '700', fontSize: 11, marginTop: 1 },
  coinMini: {
    backgroundColor: COLORS.bgDeep,
    borderColor: COLORS.goldDark,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  coinMiniText: { color: COLORS.gold, fontWeight: '900', fontSize: 12 },
  pawnPickerRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, flexWrap: 'wrap' },
  pawnChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    elevation: 4,
  },
  pawnChipText: { color: '#FFF', fontWeight: '900', fontSize: 12 },
  rollBtn: {
    alignSelf: 'center',
    width: 220,
    paddingVertical: 13,
    borderRadius: RADIUS.xl,
    alignItems: 'center',
    borderWidth: 2,
    elevation: 8,
  },
  rollBtn2D: { marginTop: SPACING.md },
  rollBtnReady: { backgroundColor: COLORS.gold, borderColor: COLORS.goldBright },
  rollBtnWait: { backgroundColor: COLORS.surfaceGlass, borderColor: COLORS.border },
  rollBtnValue: { color: COLORS.bgDeep, fontSize: 22, fontWeight: '900' },
  rollBtnHint: { color: COLORS.bgDeep, fontSize: 11, fontWeight: '800', opacity: 0.85 },
  rollBtnTextMuted: { color: COLORS.textMuted },

  // 2D fallback styles
  boardRoot: { flex: 1, backgroundColor: COLORS.bgDeep, alignItems: 'center', paddingTop: SPACING.sm },
  topBar2D: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    marginBottom: 8,
  },
  turnBar2D: {
    width: '100%',
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bannerText2D: { color: COLORS.goldBright, fontWeight: '900', fontSize: 13, marginBottom: 6 },
  board: {
    backgroundColor: COLORS.boardWood,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 3,
    borderColor: COLORS.goldDark,
    elevation: 10,
  },
  yard: { position: 'absolute', width: CELL_PX * 6, height: CELL_PX * 6 },
  yardInner: {
    position: 'absolute',
    width: CELL_PX * 4,
    height: CELL_PX * 4,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: 10,
  },
  centerHome: {
    position: 'absolute',
    backgroundColor: COLORS.boardCenter,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.gold,
  },
  centerText: { fontSize: 18 },
  centerSub: { color: COLORS.gold, fontWeight: '900', fontSize: 9, letterSpacing: 1 },
  cell: {
    position: 'absolute',
    borderWidth: 0.5,
    borderColor: 'rgba(15,23,42,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  starText: { color: '#334155', fontSize: 11, fontWeight: '900' },
  token: { position: 'absolute', justifyContent: 'center', alignItems: 'center', elevation: 5 },
  tokenText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },

  // Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.gold,
    borderWidth: 2,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  modalTrophy: { fontSize: 44, textAlign: 'center' },
  modalTitle: { color: COLORS.goldBright, fontSize: 24, fontWeight: '900', textAlign: 'center' },
  modalPot: { color: COLORS.textMuted, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  rankList: { gap: 8, marginVertical: 6 },
  rankRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.bgDeep,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rankRowWinner: { borderColor: COLORS.gold, backgroundColor: COLORS.goldGlow },
  rankLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rankDot: { width: 12, height: 12, borderRadius: 6 },
  rankText: { color: COLORS.text, fontWeight: '800', fontSize: 14 },
  payoutText: { color: COLORS.success, fontWeight: '900', fontSize: 14 },
  payoutZero: { color: COLORS.textMuted },
  ghostBtn: {
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  ghostBtnText: { color: COLORS.textMuted, fontWeight: '800' },
});
