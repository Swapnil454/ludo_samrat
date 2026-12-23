import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Dimensions,
  Modal,
  Pressable,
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
import { ALLOWED_EMOTES, SEAT_COLORS } from '../types/protocol';
import { COLORS, RADIUS, seatHex, SPACING } from '../ui/theme';

const GRID_SIZE = 15;
const BOARD_PX = Math.min(Dimensions.get('window').width - SPACING.md * 2, 390);
const CELL_PX = BOARD_PX / GRID_SIZE;

function buildBoardLookup() {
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
}

const BOARD_META = buildBoardLookup();

export function DebugBoardScreen() {
  const {
    user,
    roomSnapshot,
    matchFound,
    matchEnded,
    wsStatus,
    lastEmote,
    rollDice,
    moveToken,
    sendEmote,
    leaveMatch,
    dismissMatchResult,
  } = useApp();

  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const mySeat = useMemo(() => {
    if (!roomSnapshot || !user) {
      return -1;
    }
    return roomSnapshot.players.find(p => p.user_id === user.id)?.seat ?? -1;
  }, [roomSnapshot, user]);

  const isMyTurn = Boolean(roomSnapshot && roomSnapshot.current_seat === mySeat);
  const canRoll = Boolean(isMyTurn && roomSnapshot?.phase === 'awaiting_roll');
  const canMove = Boolean(isMyTurn && roomSnapshot?.phase === 'awaiting_move');
  const secondsLeft = roomSnapshot?.turn_deadline_ms
    ? Math.max(0, Math.ceil((roomSnapshot.turn_deadline_ms - nowMs) / 1000))
    : 0;

  const confirmLeave = () => {
    Alert.alert('Leave Match', 'Leaving an active match counts as a forfeit. Leave now?', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Forfeit', style: 'destructive', onPress: leaveMatch },
    ]);
  };

  if (!roomSnapshot) {
    return (
      <View style={styles.loadingRoot}>
        <Text style={styles.loadingTitle}>Syncing Match State...</Text>
        <Text style={styles.loadingSub}>
          Pot: {matchFound?.pot_total ?? 0} {matchFound?.currency ?? 'COIN'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* Top Match Bar */}
      <View style={styles.topBar}>
        <Pressable onPress={confirmLeave} style={styles.leaveBtn}>
          <Text style={styles.leaveText}>← Leave</Text>
        </Pressable>
        <View style={styles.potPill}>
          <Text style={styles.potText}>
            🏆 POT {roomSnapshot.pot_total} {roomSnapshot.currency}
          </Text>
        </View>
        <Text style={styles.timerText}>{secondsLeft}s</Text>
      </View>

      {wsStatus !== 'connected' ? (
        <View style={styles.reconnBanner}>
          <Text style={styles.reconnText}>Connection {wsStatus}... auto-rejoining</Text>
        </View>
      ) : null}

      {/* Turn Indicator */}
      <View style={styles.turnBar}>
        <View
          style={[
            styles.turnDot,
            { backgroundColor: seatHex(roomSnapshot.current_seat) },
          ]}
        />
        <Text style={styles.turnText}>
          {isMyTurn
            ? canRoll
              ? 'YOUR TURN — Roll Dice'
              : 'YOUR TURN — Tap a glowing token'
            : `${SEAT_COLORS[roomSnapshot.current_seat]}'s turn`}
        </Text>
        {lastEmote ? (
          <View style={styles.emotePop}>
            <Text style={styles.emotePopText}>
              {SEAT_COLORS[lastEmote.seat]}:{' '}
              {ALLOWED_EMOTES.find(e => e.id === lastEmote.emoteId)?.label ?? lastEmote.emoteId}
            </Text>
          </View>
        ) : null}
      </View>

      {/* 15x15 Canonical 2D Debug Board (Replaced by Unity 3D in Batch 6) */}
      <View style={[styles.board, { width: BOARD_PX, height: BOARD_PX }]}>
        {/* Colored Home Yards */}
        <View style={[styles.yard, { top: 0, left: 0, backgroundColor: COLORS.seatRed }]} />
        <View style={[styles.yard, { top: 0, right: 0, backgroundColor: COLORS.seatGreen }]} />
        <View style={[styles.yard, { bottom: 0, right: 0, backgroundColor: COLORS.seatYellow }]} />
        <View style={[styles.yard, { bottom: 0, left: 0, backgroundColor: COLORS.seatBlue }]} />

        {/* Inner White Yard Boxes */}
        <View style={[styles.yardInner, { top: CELL_PX, left: CELL_PX }]} />
        <View style={[styles.yardInner, { top: CELL_PX, right: CELL_PX }]} />
        <View style={[styles.yardInner, { bottom: CELL_PX, right: CELL_PX }]} />
        <View style={[styles.yardInner, { bottom: CELL_PX, left: CELL_PX }]} />

        {/* Center Home Triangle Box */}
        <View
          style={[
            styles.centerHome,
            {
              left: CELL_PX * 6,
              top: CELL_PX * 6,
              width: CELL_PX * 3,
              height: CELL_PX * 3,
            },
          ]}>
          <Text style={styles.centerText}>HOME</Text>
        </View>

        {/* Path Cells */}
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
                  {
                    left: c * CELL_PX,
                    top: r * CELL_PX,
                    width: CELL_PX,
                    height: CELL_PX,
                    backgroundColor: bg,
                  },
                ]}>
                {isSafe && startSeat === undefined ? (
                  <Text style={styles.starText}>★</Text>
                ) : null}
              </View>
            );
          }),
        )}

        {/* Tokens */}
        {roomSnapshot.players.map(player =>
          player.tokens.map((prog, tokId) => {
            const [r, c] = tokenToGridCoord(player.seat, tokId, prog);
            const isLegal =
              canMove &&
              player.seat === mySeat &&
              roomSnapshot.legal_moves.includes(tokId);
            const tokenSize = CELL_PX * 0.78;
            const offset = (CELL_PX - tokenSize) / 2;
            const jitter = (tokId % 2 === 0 ? -1 : 1) * (prog >= 0 && prog < 56 ? 2 : 0);

            return (
              <Pressable
                key={`${player.seat}-${tokId}`}
                disabled={!isLegal}
                onPress={() => moveToken(tokId)}
                style={[
                  styles.token,
                  {
                    left: c * CELL_PX + offset + jitter,
                    top: r * CELL_PX + offset + jitter,
                    width: tokenSize,
                    height: tokenSize,
                    borderRadius: tokenSize / 2,
                    backgroundColor: seatHex(player.seat),
                    borderColor: isLegal ? '#FFFFFF' : '#0B1220',
                    borderWidth: isLegal ? 3 : 1.5,
                    zIndex: isLegal ? 20 : 10,
                    transform: [{ scale: isLegal ? 1.18 : 1 }],
                  },
                ]}>
                <Text style={styles.tokenText}>{tokId + 1}</Text>
              </Pressable>
            );
          }),
        )}
      </View>

      {/* Dice & Emote Controls */}
      <View style={styles.controls}>
        <Pressable
          disabled={!canRoll}
          onPress={rollDice}
          style={[styles.diceBtn, canRoll ? styles.diceActive : styles.diceDisabled]}>
          <Text style={styles.diceValue}>
            {roomSnapshot.pending_dice > 0 ? `🎲 ${roomSnapshot.pending_dice}` : '🎲 ROLL'}
          </Text>
          <Text style={styles.diceHint}>
            {canRoll ? 'Tap to roll' : canMove ? 'Choose token' : 'Wait turn'}
          </Text>
        </Pressable>

        <View style={styles.emoteBar}>
          {ALLOWED_EMOTES.slice(0, 5).map(em => (
            <Pressable
              key={em.id}
              onPress={() => sendEmote(em.id)}
              style={styles.emoteBtn}>
              <Text style={styles.emoteBtnText}>{em.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Debug Info Footer */}
      <Text style={styles.debugFoot}>
        2D Debug Client (Unity 3D replaces this view in Batch 6) • Seed Commit:{' '}
        {roomSnapshot.server_seed_hash.slice(0, 12)}…
      </Text>

      {/* Match Ended Modal */}
      <Modal visible={Boolean(matchEnded)} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Match Finished</Text>
            <Text style={styles.modalSub}>Reason: {matchEnded?.reason}</Text>

            <View style={styles.rankList}>
              {matchEnded?.rankings.map(rk => (
                <View key={rk.seat} style={styles.rankRow}>
                  <Text style={styles.rankText}>
                    #{rk.rank} {SEAT_COLORS[rk.seat]}
                    {rk.user_id === user?.id ? ' (YOU)' : ''}
                  </Text>
                  <Text style={styles.payoutText}>
                    {rk.payout > 0 ? `+${rk.payout} ${roomSnapshot.currency}` : '—'}
                  </Text>
                </View>
              ))}
            </View>

            <Text style={styles.seedReveal}>
              Revealed Seed: {matchEnded?.server_seed.slice(0, 18)}…
            </Text>

            <Pressable style={styles.doneBtn} onPress={dismissMatchResult}>
              <Text style={styles.doneBtnText}>Back to Lobby</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg, alignItems: 'center', paddingTop: SPACING.sm },
  loadingRoot: {
    flex: 1,
    backgroundColor: COLORS.bg,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  loadingTitle: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  loadingSub: { color: COLORS.gold, fontSize: 14, fontWeight: '700' },
  topBar: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.xs,
  },
  leaveBtn: { paddingVertical: 6, paddingHorizontal: 10 },
  leaveText: { color: COLORS.textMuted, fontWeight: '700', fontSize: 13 },
  potPill: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.goldDark,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  potText: { color: COLORS.gold, fontWeight: '800', fontSize: 12 },
  timerText: { color: COLORS.text, fontWeight: '900', fontSize: 15, width: 42, textAlign: 'right' },
  reconnBanner: {
    width: '100%',
    backgroundColor: COLORS.warning,
    paddingVertical: 4,
    alignItems: 'center',
  },
  reconnText: { color: COLORS.bg, fontWeight: '800', fontSize: 11 },
  turnBar: {
    width: '100%',
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  turnDot: { width: 12, height: 12, borderRadius: 6 },
  turnText: { color: COLORS.text, fontWeight: '800', fontSize: 14, flex: 1 },
  emotePop: {
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  emotePopText: { color: COLORS.gold, fontSize: 12, fontWeight: '700' },
  board: {
    backgroundColor: COLORS.boardWood,
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 2,
    borderColor: COLORS.border,
  },
  yard: {
    position: 'absolute',
    width: CELL_PX * 6,
    height: CELL_PX * 6,
  },
  yardInner: {
    position: 'absolute',
    width: CELL_PX * 4,
    height: CELL_PX * 4,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 8,
  },
  centerHome: {
    position: 'absolute',
    backgroundColor: COLORS.boardCenter,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.gold,
  },
  centerText: { color: COLORS.gold, fontWeight: '900', fontSize: 11, letterSpacing: 1 },
  cell: {
    position: 'absolute',
    borderWidth: 0.5,
    borderColor: 'rgba(15,23,42,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  starText: { color: '#334155', fontSize: 10, fontWeight: '800' },
  token: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
  },
  tokenText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },
  controls: {
    width: '100%',
    paddingHorizontal: SPACING.md,
    marginTop: SPACING.md,
    gap: SPACING.sm,
    alignItems: 'center',
  },
  diceBtn: {
    width: 190,
    paddingVertical: 14,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    borderWidth: 2,
  },
  diceActive: { backgroundColor: COLORS.gold, borderColor: '#FFF' },
  diceDisabled: { backgroundColor: COLORS.surface, borderColor: COLORS.border },
  diceValue: { color: COLORS.bg, fontSize: 22, fontWeight: '900' },
  diceHint: { color: COLORS.bg, fontSize: 11, fontWeight: '700', opacity: 0.8 },
  emoteBar: { flexDirection: 'row', gap: 8 },
  emoteBtn: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  emoteBtnText: { fontSize: 18 },
  debugFoot: {
    color: COLORS.textMuted,
    fontSize: 10,
    marginTop: SPACING.sm,
    textAlign: 'center',
    paddingHorizontal: SPACING.md,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.gold,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  modalTitle: { color: COLORS.gold, fontSize: 24, fontWeight: '900', textAlign: 'center' },
  modalSub: { color: COLORS.textMuted, fontSize: 12, textAlign: 'center', textTransform: 'uppercase' },
  rankList: { gap: 8 },
  rankRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceElevated,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
  },
  rankText: { color: COLORS.text, fontWeight: '800', fontSize: 14 },
  payoutText: { color: COLORS.success, fontWeight: '800', fontSize: 14 },
  seedReveal: { color: COLORS.textMuted, fontSize: 11, textAlign: 'center' },
  doneBtn: {
    backgroundColor: COLORS.gold,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  doneBtnText: { color: COLORS.bg, fontWeight: '900', fontSize: 15 },
});
