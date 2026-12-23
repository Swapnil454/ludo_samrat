import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  BackHandler,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useApp } from '../app/AppContext';
import { DebugBoardScreen } from '../screens/DebugBoardScreen';
import { ALLOWED_EMOTES, SEAT_COLORS } from '../types/protocol';
import { COLORS, RADIUS, seatHex, SPACING } from '../ui/theme';
import { isUnityViewRegistered, UnityBoardSurface } from './UnityBoardSurface';

/**
 * Online Authoritative Match View:
 * - Renders FULL-SCREEN embedded Unity 3D board (detected via UIManager RNUnityView!)
 * - Floats a crisp Ludo King–style royal HUD above the 3D scene
 * - Falls back to 2D DebugBoardScreen only if RNUnityView isn't compiled in binary
 */
export function UnityMatchView() {
  const unityAvailable = useMemo(() => isUnityViewRegistered(), []);
  const {
    user,
    roomSnapshot,
    matchEnded,
    wsStatus,
    loadout,
    rollDice,
    moveToken,
    sendEmote,
    leaveMatch,
    dismissMatchResult,
  } = useApp();

  const [unityReady, setUnityReady] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const [force2D, setForce2D] = useState(false);

  const mySeat = useMemo(() => {
    if (!roomSnapshot || !user) {
      return -1;
    }
    return roomSnapshot.players.find(p => p.user_id === user.id)?.seat ?? -1;
  }, [roomSnapshot, user]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      Alert.alert('Leave Match', 'Leaving an active match counts as a forfeit. Leave now?', [
        { text: 'Stay', style: 'cancel' },
        { text: 'Forfeit', style: 'destructive', onPress: leaveMatch },
      ]);
      return true;
    });
    return () => sub.remove();
  }, [leaveMatch]);

  const initPayload = useMemo(() => {
    if (!roomSnapshot || mySeat < 0) {
      return null;
    }
    return {
      my_seat: mySeat,
      mode: roomSnapshot.mode,
      theme_id: loadout.board_id,
      dice_skin_id: loadout.dice_id,
      token_skin_id: loadout.token_id,
      sfx_enabled: sfxEnabled,
      haptics_enabled: true,
      snapshot: roomSnapshot,
    };
  }, [roomSnapshot, mySeat, loadout, sfxEnabled]);

  if (!unityAvailable || force2D) {
    return <DebugBoardScreen />;
  }

  const isMyTurn = Boolean(roomSnapshot && roomSnapshot.current_seat === mySeat);
  const canRoll = Boolean(isMyTurn && roomSnapshot?.phase === 'awaiting_roll');
  const secondsLeft = roomSnapshot?.turn_deadline_ms
    ? Math.max(0, Math.ceil((roomSnapshot.turn_deadline_ms - nowMs) / 1000))
    : 0;

  return (
    <View style={styles.root}>
      <UnityBoardSurface
        initPayload={initPayload}
        initKey={roomSnapshot?.match_id ?? 'none'}
        sfxEnabled={sfxEnabled}
        onReady={() => setUnityReady(true)}
        onTapRollDice={rollDice}
        onTapToken={moveToken}
      />

      {/* Ludo King–Style Royal Floating HUD */}
      <View pointerEvents="box-none" style={styles.hud}>
        <View style={styles.topBar}>
          <Pressable
            style={styles.iconPill}
            onPress={() =>
              Alert.alert('Leave Match', 'Forfeit and return to lobby?', [
                { text: 'Stay', style: 'cancel' },
                { text: 'Forfeit', style: 'destructive', onPress: leaveMatch },
              ])
            }>
            <Text style={styles.iconPillText}>← Exit</Text>
          </Pressable>

          <View style={styles.potRibbon}>
            <Text style={styles.potText}>
              🏆 POT {roomSnapshot?.pot_total ?? 0} {roomSnapshot?.currency ?? 'COIN'}
            </Text>
          </View>

          <View style={styles.rightRow}>
            <Pressable style={styles.iconPill} onPress={() => setSfxEnabled(s => !s)}>
              <Text style={styles.iconPillText}>{sfxEnabled ? '🔊' : '🔇'}</Text>
            </Pressable>
            <Pressable style={styles.iconPill} onPress={() => setForce2D(true)}>
              <Text style={styles.iconPillText}>2D</Text>
            </Pressable>
          </View>
        </View>

        {!unityReady ? (
          <View style={styles.bootPill}>
            <Text style={styles.bootText}>Loading Royal 3D Arena...</Text>
          </View>
        ) : null}

        {wsStatus !== 'connected' ? (
          <View style={styles.reconnPill}>
            <Text style={styles.reconnText}>Reconnecting ({wsStatus})...</Text>
          </View>
        ) : null}

        <View style={styles.bottomDock}>
          <View style={styles.turnBanner}>
            <View
              style={[
                styles.seatBadge,
                { backgroundColor: seatHex(roomSnapshot?.current_seat ?? 0) },
              ]}>
              <Text style={styles.seatBadgeText}>
                {SEAT_COLORS[roomSnapshot?.current_seat ?? 0]?.[0] ?? 'R'}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.turnMain}>
                {isMyTurn
                  ? canRoll
                    ? 'YOUR TURN — Tap 3D Die or Roll!'
                    : 'YOUR TURN — Tap Glowing Pawn!'
                  : `${SEAT_COLORS[roomSnapshot?.current_seat ?? 0]}'s Turn`}
              </Text>
              <Text style={styles.turnSub}>
                {roomSnapshot?.pending_dice
                  ? `Rolled ${roomSnapshot.pending_dice}${roomSnapshot.pending_dice === 6 ? ' 🔥 FIRE BOOST!' : ''}`
                  : 'Server-authoritative fair dice'}
              </Text>
            </View>
            <View style={styles.timerBox}>
              <Text style={styles.timerText}>{secondsLeft}s</Text>
            </View>
          </View>

          <View style={styles.controlsRow}>
            <Pressable
              disabled={!canRoll}
              onPress={rollDice}
              style={[styles.diceBtn, canRoll ? styles.diceReady : styles.diceWait]}>
              <Text style={styles.diceBtnText}>🎲 ROLL</Text>
            </Pressable>

            <View style={styles.emoteBar}>
              {ALLOWED_EMOTES.slice(0, 4).map(em => (
                <Pressable key={em.id} style={styles.emoteBtn} onPress={() => sendEmote(em.id)}>
                  <Text style={styles.emoteText}>{em.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </View>

      <Modal visible={Boolean(matchEnded)} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.trophy}>🏆</Text>
            <Text style={styles.modalTitle}>Match Finished</Text>
            <View style={styles.rankList}>
              {matchEnded?.rankings.map(rk => (
                <View key={rk.seat} style={styles.rankRow}>
                  <Text style={styles.rankText}>
                    #{rk.rank} {SEAT_COLORS[rk.seat]}
                    {rk.user_id === user?.id ? ' (YOU)' : ''}
                  </Text>
                  <Text style={styles.payoutText}>
                    {rk.payout > 0 ? `+${rk.payout} ${roomSnapshot?.currency}` : '—'}
                  </Text>
                </View>
              ))}
            </View>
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
  root: { flex: 1, backgroundColor: COLORS.bg },
  hud: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-between',
    padding: SPACING.md,
  },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rightRow: { flexDirection: 'row', gap: 6 },
  iconPill: {
    backgroundColor: 'rgba(11,18,32,0.82)',
    borderColor: 'rgba(245,185,66,0.4)',
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  iconPillText: { color: COLORS.text, fontWeight: '800', fontSize: 12 },
  potRibbon: {
    backgroundColor: 'rgba(20,30,51,0.92)',
    borderColor: COLORS.gold,
    borderWidth: 1.5,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  potText: { color: COLORS.gold, fontWeight: '900', fontSize: 13, letterSpacing: 0.6 },
  bootPill: { alignSelf: 'center', backgroundColor: 'rgba(11,18,32,0.9)', paddingHorizontal: 18, paddingVertical: 10, borderRadius: RADIUS.pill, borderColor: COLORS.gold, borderWidth: 1 },
  bootText: { color: COLORS.gold, fontWeight: '800' },
  reconnPill: { alignSelf: 'center', backgroundColor: COLORS.warning, paddingHorizontal: 14, paddingVertical: 5, borderRadius: RADIUS.pill },
  reconnText: { color: COLORS.bg, fontWeight: '800', fontSize: 11 },
  bottomDock: { gap: 10 },
  turnBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(11,18,32,0.88)',
    borderColor: 'rgba(245,185,66,0.45)',
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 10,
    gap: 10,
  },
  seatBadge: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#FFF' },
  seatBadgeText: { color: '#FFF', fontWeight: '900', fontSize: 15 },
  turnMain: { color: COLORS.text, fontWeight: '900', fontSize: 13 },
  turnSub: { color: COLORS.gold, fontWeight: '700', fontSize: 11, marginTop: 1 },
  timerBox: { backgroundColor: COLORS.surfaceElevated, paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.sm },
  timerText: { color: COLORS.gold, fontWeight: '900', fontSize: 14 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  diceBtn: { paddingHorizontal: 28, paddingVertical: 14, borderRadius: RADIUS.lg, borderWidth: 2 },
  diceReady: { backgroundColor: COLORS.gold, borderColor: '#FFF' },
  diceWait: { backgroundColor: 'rgba(20,30,51,0.82)', borderColor: COLORS.border },
  diceBtnText: { color: COLORS.bg, fontWeight: '900', fontSize: 16 },
  emoteBar: { flexDirection: 'row', gap: 6 },
  emoteBtn: { backgroundColor: 'rgba(11,18,32,0.82)', borderColor: COLORS.border, borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 9 },
  emoteText: { fontSize: 18 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.82)', justifyContent: 'center', alignItems: 'center', padding: SPACING.lg },
  modalCard: { width: '100%', maxWidth: 340, backgroundColor: COLORS.surface, borderColor: COLORS.gold, borderWidth: 1.5, borderRadius: 24, padding: SPACING.lg, gap: SPACING.md },
  trophy: { fontSize: 44, textAlign: 'center' },
  modalTitle: { color: COLORS.gold, fontSize: 24, fontWeight: '900', textAlign: 'center' },
  rankList: { gap: 8 },
  rankRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: COLORS.surfaceElevated, padding: SPACING.sm, borderRadius: RADIUS.sm },
  rankText: { color: COLORS.text, fontWeight: '800', fontSize: 14 },
  payoutText: { color: COLORS.success, fontWeight: '800', fontSize: 14 },
  doneBtn: { backgroundColor: COLORS.gold, paddingVertical: 14, borderRadius: RADIUS.md, alignItems: 'center' },
  doneBtnText: { color: COLORS.bg, fontWeight: '900', fontSize: 15 },
});
