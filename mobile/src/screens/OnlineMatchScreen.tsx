import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Image,
  Pressable,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../app/AppContext';
import { CaptureBurstPool, type CaptureBurstHandle } from '../components/CaptureBurstPool';
import { VictorySkyblasters } from '../components/VictorySkyblasters';
import { tokenToGridCoord } from '../game/boardLayout';
import { useTranslation } from '../i18n/I18nContext';
import { gameWS } from '../services/wsClient';
import type { ServerEnvelope } from '../types/protocol';
import { safeVibrate } from '../utils/haptics';

const HOME_BG = require('../assets/home/ludo_home_bg.webp');
const BOARD_PRO_CLASSIC = require('../assets/themes/board_pro_classic.webp');
const PIN_STAND_MAROON = require('../assets/themes/pin_stand_maroon.webp');
const RING_SELECT_DASHED = require('../assets/themes/ring_select_dashed.webp');
const TOP_COIN_SPARKLE = require('../assets/home/top_coin_sparkle.webp');
const TOP_DIAMOND_SPARKLE = require('../assets/home/top_gem_sparkle.webp');
const ICON_GLOBE = require('../assets/profile/icon_globe.webp');
const GIFT_BOX_MINI = require('../assets/gift/gift_box_home_3d.webp');
const VICTORY_CROWN = require('../assets/themes/victory_crown.webp');
const SCROLL_HEADER_PRO = require('../assets/themes/scroll_header_pro.webp');
const PANEL_ROYAL_BG = require('../assets/themes/panel_online_royal_bg.webp');
const ICON_WIN_HOME = require('../assets/themes/icon_win_home.webp');
const ICON_WIN_SHARE = require('../assets/themes/icon_win_share.webp');

const ONLINE_AVATARS: readonly number[] = [
  require('../assets/themes/avatar_online_0.webp'),
  require('../assets/themes/avatar_online_1.webp'),
  require('../assets/themes/avatar_online_2.webp'),
  require('../assets/themes/avatar_online_3.webp'),
  require('../assets/themes/avatar_online_4.webp'),
  require('../assets/themes/avatar_online_5.webp'),
];

type ColorKey = 'red' | 'green' | 'yellow' | 'blue';
const SEAT_COLOR: readonly ColorKey[] = ['red', 'green', 'yellow', 'blue'];
const SEAT_HEX: Record<ColorKey, string> = {
  red: '#E53935',
  green: '#22C55E',
  yellow: '#FACC15',
  blue: '#2196F3',
};

const PINS: Record<ColorKey, number> = {
  red: require('../assets/themes/token_pin_red.webp'),
  green: require('../assets/themes/token_pin_green.webp'),
  yellow: require('../assets/themes/token_pin_yellow.webp'),
  blue: require('../assets/themes/token_pin_blue.webp'),
};

const HAMMERS: Record<ColorKey, number> = {
  red: require('../assets/themes/token_hammer_red.webp'),
  green: require('../assets/themes/token_hammer_green.webp'),
  yellow: require('../assets/themes/token_hammer_yellow.webp'),
  blue: require('../assets/themes/token_hammer_blue.webp'),
};

const NINJAS: Record<ColorKey, number> = {
  red: require('../assets/themes/token_ninja_red.webp'),
  green: require('../assets/themes/token_ninja_green.webp'),
  yellow: require('../assets/themes/token_ninja_yellow.webp'),
  blue: require('../assets/themes/token_ninja_blue.webp'),
};

const MASCOTS: Record<ColorKey, number> = {
  red: require('../assets/themes/token_mascot_red.webp'),
  green: require('../assets/themes/token_mascot_green.webp'),
  yellow: require('../assets/themes/token_mascot_yellow.webp'),
  blue: require('../assets/themes/token_mascot_blue.webp'),
};

const WIND_RINGS: Record<ColorKey, number> = {
  red: require('../assets/themes/ring_wind_swirl_red.webp'),
  green: require('../assets/themes/ring_wind_swirl_green.webp'),
  yellow: require('../assets/themes/ring_wind_swirl_yellow.webp'),
  blue: require('../assets/themes/ring_wind_swirl_blue.webp'),
};

const HAMMER_RINGS: Record<ColorKey, number> = {
  red: require('../assets/themes/ring_hammer_thunder_red.webp'),
  green: require('../assets/themes/ring_hammer_thunder_green.webp'),
  yellow: require('../assets/themes/ring_hammer_thunder_yellow.webp'),
  blue: require('../assets/themes/ring_hammer_thunder_blue.webp'),
};

// Exact 5x5 GPU 3D tumbling dice sprite sheets matching OfflineMatchScreen
const ROLL_FRAMES = 25;
const ROLL_COLS = 5;
const LAND_FRAMES = 5;

function buildSteppedSheetRanges(cellSize: number) {
  const input: number[] = [];
  const outX: number[] = [];
  const outY: number[] = [];
  for (let i = 0; i < ROLL_FRAMES; i++) {
    const x = -(i % ROLL_COLS) * cellSize;
    const y = -Math.floor(i / ROLL_COLS) * cellSize;
    if (i === 0) {
      input.push(0);
      outX.push(x);
      outY.push(y);
    } else {
      input.push(i - 0.001, i);
      outX.push(outX[outX.length - 1], x);
      outY.push(outY[outY.length - 1], y);
    }
  }
  input.push(ROLL_FRAMES);
  outX.push(outX[outX.length - 1]);
  outY.push(outY[outY.length - 1]);
  return { input, outX, outY };
}

function buildLinearStripRanges(frames: number, cellSize: number) {
  const input: number[] = [];
  const outX: number[] = [];
  for (let i = 0; i < frames; i++) {
    const x = -i * cellSize;
    if (i === 0) {
      input.push(0);
      outX.push(x);
    } else {
      input.push(i - 0.001, i);
      outX.push(outX[outX.length - 1], x);
    }
  }
  input.push(frames);
  outX.push(outX[outX.length - 1]);
  return { input, outX };
}

const DIE_SHEETS: Record<ColorKey, number> = {
  red: require('../assets/themes/die_sheet_red.webp'),
  green: require('../assets/themes/die_sheet_green.webp'),
  yellow: require('../assets/themes/die_sheet_yellow.webp'),
  blue: require('../assets/themes/die_sheet_blue.webp'),
};

const DIE_LAND: Record<ColorKey, readonly number[]> = {
  red: [
    require('../assets/themes/die_land_red_1.webp'),
    require('../assets/themes/die_land_red_2.webp'),
    require('../assets/themes/die_land_red_3.webp'),
    require('../assets/themes/die_land_red_4.webp'),
    require('../assets/themes/die_land_red_5.webp'),
    require('../assets/themes/die_land_red_6.webp'),
  ],
  green: [
    require('../assets/themes/die_land_green_1.webp'),
    require('../assets/themes/die_land_green_2.webp'),
    require('../assets/themes/die_land_green_3.webp'),
    require('../assets/themes/die_land_green_4.webp'),
    require('../assets/themes/die_land_green_5.webp'),
    require('../assets/themes/die_land_green_6.webp'),
  ],
  yellow: [
    require('../assets/themes/die_land_yellow_1.webp'),
    require('../assets/themes/die_land_yellow_2.webp'),
    require('../assets/themes/die_land_yellow_3.webp'),
    require('../assets/themes/die_land_yellow_4.webp'),
    require('../assets/themes/die_land_yellow_5.webp'),
    require('../assets/themes/die_land_yellow_6.webp'),
  ],
  blue: [
    require('../assets/themes/die_land_blue_1.webp'),
    require('../assets/themes/die_land_blue_2.webp'),
    require('../assets/themes/die_land_blue_3.webp'),
    require('../assets/themes/die_land_blue_4.webp'),
    require('../assets/themes/die_land_blue_5.webp'),
    require('../assets/themes/die_land_blue_6.webp'),
  ],
};

const DIE_REST: Record<ColorKey, readonly number[]> = {
  red: [
    require('../assets/themes/die_3d_red_1.webp'),
    require('../assets/themes/die_3d_red_2.webp'),
    require('../assets/themes/die_3d_red_3.webp'),
    require('../assets/themes/die_3d_red_4.webp'),
    require('../assets/themes/die_3d_red_5.webp'),
    require('../assets/themes/die_3d_red_6.webp'),
  ],
  green: [
    require('../assets/themes/die_3d_green_1.webp'),
    require('../assets/themes/die_3d_green_2.webp'),
    require('../assets/themes/die_3d_green_3.webp'),
    require('../assets/themes/die_3d_green_4.webp'),
    require('../assets/themes/die_3d_green_5.webp'),
    require('../assets/themes/die_3d_green_6.webp'),
  ],
  yellow: [
    require('../assets/themes/die_3d_yellow_1.webp'),
    require('../assets/themes/die_3d_yellow_2.webp'),
    require('../assets/themes/die_3d_yellow_3.webp'),
    require('../assets/themes/die_3d_yellow_4.webp'),
    require('../assets/themes/die_3d_yellow_5.webp'),
    require('../assets/themes/die_3d_yellow_6.webp'),
  ],
  blue: [
    require('../assets/themes/die_3d_blue_1.webp'),
    require('../assets/themes/die_3d_blue_2.webp'),
    require('../assets/themes/die_3d_blue_3.webp'),
    require('../assets/themes/die_3d_blue_4.webp'),
    require('../assets/themes/die_3d_blue_5.webp'),
    require('../assets/themes/die_3d_blue_6.webp'),
  ],
};

// EXACT YARD_NESTS copied 1:1 from OfflineMatchScreen.tsx so pawns sit DEAD-CENTER on every yard circle!
const YARD_NESTS: Record<number, readonly [number, number][]> = {
  0: [[2, 2], [2, 4], [4, 2], [4, 4]],
  1: [[2, 11], [2, 13], [4, 11], [4, 13]],
  2: [[11, 11], [11, 13], [13, 11], [13, 13]],
  3: [[11, 2], [11, 4], [13, 2], [13, 4]],
};

function rotatePt(pt: { x: number; y: number }, boardPx: number, turns: number) {
  const t = ((turns % 4) + 4) % 4;
  if (t === 1) return { x: boardPx - pt.y, y: pt.x };
  if (t === 2) return { x: boardPx - pt.x, y: boardPx - pt.y };
  if (t === 3) return { x: pt.y, y: boardPx - pt.x };
  return pt;
}

function getCellCenter(seat: number, tokenId: number, progress: number, cellPx: number, boardTurns = 0) {
  let pt: { x: number; y: number };
  if (progress <= -1) {
    const nests = YARD_NESTS[seat] ?? YARD_NESTS[3];
    const [r, c] = nests[tokenId % nests.length];
    pt = { x: c * cellPx, y: r * cellPx };
  } else {
    const [r, c] = tokenToGridCoord(seat, tokenId, progress);
    pt = { x: (c + 0.5) * cellPx, y: (r + 0.5) * cellPx };
  }
  return rotatePt(pt, 15 * cellPx, boardTurns);
}

function buildStepPath(from: number, to: number): number[] {
  if (from <= -1) {
    return [0];
  }
  const steps: number[] = [];
  for (let p = from + 1; p <= to; p++) {
    steps.push(p);
  }
  return steps;
}

function buildReversePath(fromProgress: number): number[] {
  const steps: number[] = [];
  for (let p = fromProgress - 1; p >= 0; p--) {
    steps.push(p);
  }
  steps.push(-1);
  return steps;
}

const WheelRing = React.memo(function WheelRing({ size, footX, footY }: { size: number; footX: number; footY: number }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    spin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1450,
        easing: Easing.linear,
        isInteraction: false,
        useNativeDriver: true,
      }),
      { iterations: -1, resetBeforeIteration: true },
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        left: footX - size / 2,
        top: footY - size * 0.5,
        zIndex: 11,
        transform: [{ rotate }],
      }}>
      <Image source={RING_SELECT_DASHED} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} />
    </Animated.View>
  );
});

const AuraRing = React.memo(function AuraRing({ source, size, footX, footY }: { source: number; size: number; footX: number; footY: number }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 1500, easing: Easing.linear, isInteraction: false, useNativeDriver: true }),
      { iterations: -1, resetBeforeIteration: true },
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        left: footX - size / 2,
        top: footY - size * 0.5,
        zIndex: 11,
        transform: [{ rotate }],
      }}>
      <Image source={source} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} />
    </Animated.View>
  );
});

interface HopState {
  seat: number;
  tokenId: number;
  input: number[];
  outX: number[];
  outY: number[];
  outLift: number[];
  outScale: number[];
  prog: Animated.Value;
}

interface BurstBanner {
  id: number;
  x: number;
  y: number;
  color: string;
  label: string;
  kind: 'home' | 'capture';
}

const CelebrationBurst = React.memo(function CelebrationBurst({
  burst,
  onDone,
}: {
  burst: BurstBanner;
  onDone: () => void;
}) {
  const prog = useRef(new Animated.Value(0)).current;
  const sparks = useMemo(
    () =>
      Array.from({ length: burst.kind === 'home' ? 12 : 8 }).map((_, i, arr) => {
        const a = (Math.PI * 2 * i) / arr.length;
        const r = burst.kind === 'home' ? (i % 2 === 0 ? 58 : 42) : i % 2 === 0 ? 48 : 34;
        return {
          idx: i,
          dx: Math.cos(a) * r,
          dy: Math.sin(a) * r,
          color: i % 2 === 0 ? '#FFE066' : burst.color,
          size: i % 2 === 0 ? 9 : 7,
        };
      }),
    [burst.color, burst.kind],
  );

  useEffect(() => {
    prog.setValue(0);
    const anim = Animated.timing(prog, {
      toValue: 1,
      duration: burst.kind === 'home' ? 920 : 760,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => anim.stop();
  }, [prog, burst.kind, onDone]);

  const r1Scale = prog.interpolate({ inputRange: [0, 1], outputRange: [0.25, 2.5] });
  const r1Op = prog.interpolate({ inputRange: [0, 0.25, 1], outputRange: [1, 0.85, 0] });
  const r2Scale = prog.interpolate({ inputRange: [0, 1], outputRange: [0.15, 3.2] });
  const r2Op = prog.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.9, 0.55, 0] });
  const dotOp = prog.interpolate({ inputRange: [0, 0.14, 0.72, 1], outputRange: [0, 1, 0.9, 0] });
  const dotScale = prog.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.3, 1.3, 0.3] });
  const labelY = prog.interpolate({ inputRange: [0, 1], outputRange: [-6, -42] });
  const labelOp = prog.interpolate({ inputRange: [0, 0.18, 0.72, 1], outputRange: [0, 1, 1, 0] });
  const labelScale = prog.interpolate({ inputRange: [0, 0.22, 1], outputRange: [0.6, 1.08, 0.96] });

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: burst.x, top: burst.y, width: 0, height: 0, zIndex: 75 }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: 36,
          height: 36,
          marginLeft: -18,
          marginTop: -18,
          borderRadius: 18,
          borderWidth: 3,
          borderColor: '#FFFFFF',
          opacity: r1Op,
          transform: [{ scale: r1Scale }],
        }}
      />
      <Animated.View
        style={{
          position: 'absolute',
          width: 36,
          height: 36,
          marginLeft: -18,
          marginTop: -18,
          borderRadius: 18,
          borderWidth: 2.5,
          borderColor: '#FFE066',
          opacity: r2Op,
          transform: [{ scale: r2Scale }],
        }}
      />
      {sparks.map(s => (
        <Animated.View
          key={s.idx}
          style={{
            position: 'absolute',
            width: s.size,
            height: s.size,
            marginLeft: -s.size / 2,
            marginTop: -s.size / 2,
            borderRadius: s.size / 2,
            backgroundColor: s.color,
            borderWidth: 1,
            borderColor: '#FFFFFF',
            opacity: dotOp,
            transform: [
              { translateX: prog.interpolate({ inputRange: [0, 1], outputRange: [0, s.dx] }) },
              { translateY: prog.interpolate({ inputRange: [0, 1], outputRange: [0, s.dy] }) },
              { scale: dotScale },
            ],
          }}
        />
      ))}
      <Animated.View
        style={{
          position: 'absolute',
          left: -48,
          width: 96,
          alignItems: 'center',
          opacity: labelOp,
          transform: [{ translateY: labelY }, { scale: labelScale }],
        }}>
        <View
          style={{
            backgroundColor: burst.kind === 'home' ? 'rgba(22, 163, 74, 0.94)' : 'rgba(185, 28, 28, 0.94)',
            borderWidth: 1.5,
            borderColor: '#FFE87A',
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 3,
          }}>
          <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.5 }}>{burst.label}</Text>
        </View>
      </Animated.View>
    </View>
  );
});

/**
 * Authoritative Real-Time Online Match Screen:
 * - Uses OfflineMatchScreen's EXACT YARD_NESTS, board_pro_classic.webp, PIN_STAND_MAROON,
 *   rotating RING_SELECT_DASHED wheel rings, 5x5 GPU DIE_SHEETS + 5-frame DIE_LAND 3D dice,
 *   single monotonic native-driver hop spline, reverse capture walkback, CaptureBurstPool,
 *   and VictorySkyblasters!
 * - Zero local RNG, zero bots, zero client-side coin mutations — 100% driven by Go WS events!
 */
export function OnlineMatchScreen() {
  const {
    user,
    profile,
    offlineConfig,
    roomSnapshot,
    matchFound,
    matchEnded,
    balances,
    localDiamonds,
    wsStatus,
    rollDice,
    moveToken,
    leaveMatch,
    dismissMatchResult,
  } = useApp();
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const [menuOpen, setMenuOpen] = useState(false);
  const [buddyTipOpen, setBuddyTipOpen] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());
  const [rollPhase, setRollPhase] = useState<'idle' | 'tumble' | 'land'>('idle');
  const [shownDiceVal, setShownDiceVal] = useState(6);
  const [rollColor, setRollColor] = useState<ColorKey>('red');
  const [hopAnim, setHopAnim] = useState<HopState | null>(null);
  const [revAnim, setRevAnim] = useState<HopState | null>(null);
  const [missedBySeat, setMissedBySeat] = useState<Record<number, number>>({});
  const [eliminatedSeat, setEliminatedSeat] = useState<number | null>(null);
  const [fxBurst, setFxBurst] = useState<BurstBanner | null>(null);
  const burstIdRef = useRef(0);

  // Authoritative visual override while a token is mid-hop / mid-reverse
  const burstRef = useRef<CaptureBurstHandle | null>(null);
  const mountedRef = useRef(true);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const sheetFrame = useRef(new Animated.Value(0)).current;
  const landProgress = useRef(new Animated.Value(0)).current;
  const dieLift = useRef(new Animated.Value(0)).current;
  const dieScale = useRef(new Animated.Value(1)).current;
  const readyDieScale = useRef(new Animated.Value(1)).current;
  const activePinBobY = useRef(new Animated.Value(0)).current;
  const arrowBounceY = useRef(new Animated.Value(0)).current;
  const boardShakeX = useRef(new Animated.Value(0)).current;
  const winCardSlide = useRef(new Animated.Value(80)).current;
  const winCardOp = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach(clearTimeout);
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const myPlayer = useMemo(() => {
    if (!roomSnapshot || !user) return null;
    return roomSnapshot.players.find(p => p.user_id === user.id) ?? roomSnapshot.players[0] ?? null;
  }, [roomSnapshot, user]);

  const oppPlayer = useMemo(() => {
    if (!roomSnapshot || !myPlayer) return null;
    return roomSnapshot.players.find(p => p.seat !== myPlayer.seat) ?? null;
  }, [roomSnapshot, myPlayer]);

  const mySeat = myPlayer?.seat ?? 3;
  const oppSeat = oppPlayer?.seat ?? 1;
  const boardTurns = (3 - mySeat + 4) % 4;

  const activeSeat = roomSnapshot?.current_seat ?? mySeat;
  const isMyTurn = !!myPlayer && activeSeat === mySeat && !matchEnded;
  const canRoll = isMyTurn && roomSnapshot?.phase === 'awaiting_roll' && rollPhase === 'idle' && !hopAnim;
  const canMove = isMyTurn && roomSnapshot?.phase === 'awaiting_move' && rollPhase === 'idle' && !hopAnim;
  const legalMoves = useMemo(
    () => new Set(canMove ? roomSnapshot?.legal_moves ?? [] : []),
    [canMove, roomSnapshot?.legal_moves],
  );

  const useCornerDocks = (roomSnapshot?.players.length ?? 2) >= 3;

  // Exact OfflineMatchScreen board sizing (fits corner docks cleanly for 3P/4P OR Image 4 HUD for 2P!)
  const hudReserve = 148 + Math.max(insets.bottom, 8);
  const topReserve = Math.max(insets.top, 6) + 34;
  const boardPx = Math.floor(Math.min(screenW - 4, screenH - hudReserve - topReserve, 436));
  const cellPx = boardPx / 15;
  const pinSize = Math.round(cellPx * 1.24);
  const specialSize = Math.round(cellPx * 1.48);
  const standSize = cellPx * 0.86;
  const selSize = cellPx * 1.00;
  const dieWin = 50;

  const sheetRanges = useMemo(() => buildSteppedSheetRanges(dieWin), [dieWin]);
  const landRanges = useMemo(() => buildLinearStripRanges(LAND_FRAMES, dieWin), [dieWin]);
  const sheetX = useMemo(() => sheetFrame.interpolate({ inputRange: sheetRanges.input, outputRange: sheetRanges.outX }), [sheetFrame, sheetRanges]);
  const sheetY = useMemo(() => sheetFrame.interpolate({ inputRange: sheetRanges.input, outputRange: sheetRanges.outY }), [sheetFrame, sheetRanges]);
  const landX = useMemo(() => landProgress.interpolate({ inputRange: landRanges.input, outputRange: landRanges.outX }), [landProgress, landRanges]);

  // Smooth bobbing on movable pins + gentle breathing on ready die
  useEffect(() => {
    if (!canRoll) {
      readyDieScale.setValue(1);
      arrowBounceY.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(readyDieScale, { toValue: 1.08, duration: 480, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(readyDieScale, { toValue: 0.98, duration: 480, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const arrowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(arrowBounceY, { toValue: 5, duration: 420, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(arrowBounceY, { toValue: 0, duration: 420, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    arrowLoop.start();
    return () => {
      loop.stop();
      arrowLoop.stop();
    };
  }, [canRoll, readyDieScale, arrowBounceY]);

  useEffect(() => {
    if (legalMoves.size === 0) {
      activePinBobY.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(activePinBobY, { toValue: -4, duration: 360, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(activePinBobY, { toValue: 0, duration: 360, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [legalMoves.size, activePinBobY]);

  // Helper: play exact 3D GPU dice tumble + exact landing face tilt!
  const playDiceAnim = useCallback(
    (seat: number, value: number) => {
      const cKey = SEAT_COLOR[seat] ?? 'blue';
      setRollColor(cKey);
      setShownDiceVal(value);
      setRollPhase('tumble');
      sheetFrame.setValue(0);
      landProgress.setValue(0);
      dieLift.setValue(0);
      dieScale.setValue(1);
      safeVibrate(14);

      Animated.parallel([
        Animated.timing(sheetFrame, { toValue: ROLL_FRAMES - 1, duration: 340, easing: Easing.linear, useNativeDriver: true }),
        Animated.sequence([
          Animated.timing(dieLift, { toValue: -16, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(dieLift, { toValue: 0, duration: 170, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(dieScale, { toValue: 1.24, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(dieScale, { toValue: 1.0, duration: 170, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]),
      ]).start(({ finished }) => {
        if (!finished || !mountedRef.current) return;
        setRollPhase('land');
        Animated.timing(landProgress, {
          toValue: LAND_FRAMES - 1,
          duration: 210,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start(({ finished: f2 }) => {
          if (!f2 || !mountedRef.current) return;
          setRollPhase('idle');
        });
      });
    },
    [sheetFrame, landProgress, dieLift, dieScale],
  );

  // Animate bottom Royal Scroll Card smoothly when match ends!
  useEffect(() => {
    if (!matchEnded) {
      winCardSlide.setValue(80);
      winCardOp.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.spring(winCardSlide, { toValue: 0, friction: 7, tension: 68, useNativeDriver: true }),
      Animated.timing(winCardOp, { toValue: 1, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [matchEnded, winCardSlide, winCardOp]);

  const triggerBoardShake = useCallback(() => {
    boardShakeX.setValue(0);
    Animated.sequence([
      Animated.timing(boardShakeX, { toValue: 6, duration: 40, useNativeDriver: true }),
      Animated.timing(boardShakeX, { toValue: -6, duration: 45, useNativeDriver: true }),
      Animated.timing(boardShakeX, { toValue: 4, duration: 45, useNativeDriver: true }),
      Animated.timing(boardShakeX, { toValue: -3, duration: 40, useNativeDriver: true }),
      Animated.timing(boardShakeX, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]).start();
  }, [boardShakeX]);

  // Helper: single monotonic native-driver spline hop along cells!
  const playTokenHop = useCallback(
    (
      seat: number,
      tokenId: number,
      fromProg: number,
      toProg: number,
      captured: Array<{ seat: number; token_id: number }>,
      reachedHome: boolean,
    ) => {
      const steps = buildStepPath(fromProg, toProg);
      if (steps.length === 0) return;
      const startPt = getCellCenter(seat, tokenId, fromProg, cellPx, boardTurns);
      const pts = [startPt, ...steps.map(p => getCellCenter(seat, tokenId, p, cellPx, boardTurns))];

      const input: number[] = [];
      const outX: number[] = [];
      const outY: number[] = [];
      const outLift: number[] = [];
      const outScale: number[] = [];
      const samples = 6;
      const nHops = pts.length - 1;
      for (let h = 0; h < nHops; h++) {
        const a = pts[h];
        const b = pts[h + 1];
        for (let s = 0; s < samples; s++) {
          const u = s / samples;
          const t = (h + u) / nHops;
          input.push(t);
          outX.push(a.x + (b.x - a.x) * u);
          outY.push(a.y + (b.y - a.y) * u);
          const arc = Math.sin(u * Math.PI);
          outLift.push(-arc * cellPx * 0.62);
          outScale.push(1 + arc * 0.16);
        }
      }
      input.push(1);
      outX.push(pts[nHops].x);
      outY.push(pts[nHops].y);
      outLift.push(0);
      outScale.push(1);

      const prog = new Animated.Value(0);
      setHopAnim({ seat, tokenId, input, outX, outY, outLift, outScale, prog });
      Animated.timing(prog, {
        toValue: 1,
        duration: Math.max(220, nHops * 195),
        easing: Easing.linear,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!mountedRef.current) return;
        setHopAnim(null);
        if (finished && (reachedHome || toProg >= 56)) {
          const hit = pts[nHops];
          const pColorHex = SEAT_HEX[SEAT_COLOR[seat] ?? 'blue'];
          burstRef.current?.trigger(hit.x, hit.y);
          burstIdRef.current += 1;
          setFxBurst({ id: burstIdRef.current, x: hit.x, y: hit.y, color: pColorHex, label: 'HOME!', kind: 'home' });
          safeVibrate(35);
        }
        if (finished && captured.length > 0) {
          const hit = pts[nHops];
          const cap = captured[0];
          const capHex = SEAT_HEX[SEAT_COLOR[cap.seat] ?? 'red'];
          burstRef.current?.trigger(hit.x, hit.y);
          burstIdRef.current += 1;
          setFxBurst({ id: burstIdRef.current, x: hit.x, y: hit.y, color: capHex, label: 'CAPTURED!', kind: 'capture' });
          triggerBoardShake();
          safeVibrate(48);
          // Smooth slow reverse walkback for captured token!
          const revSteps = buildReversePath(toProg);
          const rStart = getCellCenter(cap.seat, cap.token_id, toProg, cellPx, boardTurns);
          const rPts = [rStart, ...revSteps.map(p => getCellCenter(cap.seat, cap.token_id, p, cellPx, boardTurns))];
          const rIn: number[] = [];
          const rX: number[] = [];
          const rY: number[] = [];
          const rL: number[] = [];
          const rS: number[] = [];
          for (let i = 0; i < rPts.length; i++) {
            rIn.push(i / Math.max(1, rPts.length - 1));
            rX.push(rPts[i].x);
            rY.push(rPts[i].y);
            rL.push(i === 0 || i === rPts.length - 1 ? 0 : -cellPx * 0.28);
            rS.push(0.96);
          }
          const rProg = new Animated.Value(0);
          setRevAnim({ seat: cap.seat, tokenId: cap.token_id, input: rIn, outX: rX, outY: rY, outLift: rL, outScale: rS, prog: rProg });
          Animated.timing(rProg, {
            toValue: 1,
            duration: Math.min(2000, Math.max(950, revSteps.length * 56)),
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }).start(() => {
            if (mountedRef.current) setRevAnim(null);
          });
        }
      });
    },
    [cellPx, boardTurns, triggerBoardShake],
  );

  // Subscribe directly to authoritative WS events strictly for smooth animations & live strike tracking!
  useEffect(() => {
    const unsub = gameWS.onEvent((env: ServerEnvelope<any>) => {
      if (env.type === 'DICE_ROLLED') {
        playDiceAnim(env.payload.seat, env.payload.value);
      } else if (env.type === 'TOKEN_MOVED') {
        const captured = (env.payload.captured ?? []) as Array<{ seat: number; token_id: number }>;
        const reachedHome = Boolean(env.payload.reached_home);
        playTokenHop(env.payload.seat, env.payload.token_id, env.payload.from_progress, env.payload.to_progress, captured, reachedHome);
      } else if (env.type === 'TURN_TIMEOUT') {
        const s = Number(env.payload.seat);
        const m = Number(env.payload.missed_turns ?? 1);
        setMissedBySeat(prev => ({ ...prev, [s]: m }));
        if (env.payload.forfeited) {
          setEliminatedSeat(s);
          safeVibrate(60);
        }
      }
    });
    return unsub;
  }, [playDiceAnim, playTokenHop]);

  // Keep shownDie synced when resting
  useEffect(() => {
    if (rollPhase === 'idle' && roomSnapshot?.pending_dice) {
      setShownDiceVal(Math.max(1, Math.min(6, roomSnapshot.pending_dice)));
      setRollColor(SEAT_COLOR[roomSnapshot.current_seat] ?? 'blue');
    }
  }, [rollPhase, roomSnapshot?.pending_dice, roomSnapshot?.current_seat]);

  const myColor = SEAT_COLOR[mySeat] ?? 'blue';
  const oppColor = SEAT_COLOR[oppSeat] ?? 'yellow';
  const activeColor = rollPhase !== 'idle' ? rollColor : SEAT_COLOR[activeSeat] ?? myColor;
  const secLeft = roomSnapshot?.turn_deadline_ms
    ? Math.max(0, Math.ceil((roomSnapshot.turn_deadline_ms - nowMs) / 1000))
    : 0;

  const onlineMeta = offlineConfig.onlineMeta;
  const myAvatarIdx = (onlineMeta?.playerAvatarIdx ?? 0) % ONLINE_AVATARS.length;
  const rawOppAvatarIdx = (onlineMeta?.opponentAvatarIdx ?? 1) % ONLINE_AVATARS.length;
  const oppAvatarIdx = rawOppAvatarIdx === myAvatarIdx ? (myAvatarIdx + 1) % ONLINE_AVATARS.length : rawOppAvatarIdx;

  const tokenStyle = offlineConfig.tokenStyle ?? 'classic';
  const getTokenImg = (seat: number) => {
    const c = SEAT_COLOR[seat] ?? 'blue';
    if (seat === mySeat && tokenStyle !== 'classic') {
      if (tokenStyle === 'hammer') return HAMMERS[c];
      if (tokenStyle === 'ninja') return NINJAS[c];
      if (tokenStyle === 'mascot') return MASCOTS[c];
    }
    return PINS[c];
  };

  // Group stationary pins identically to OfflineMatchScreen (masking hopping/reversing tokens)
  const groupedTokens = useMemo(() => {
    if (!roomSnapshot) return [];
    const groups = new Map<string, { seat: number; tokenId: number; progress: number; x: number; y: number }[]>();
    roomSnapshot.players.forEach(p => {
      p.tokens.forEach((prog, tokId) => {
        if (hopAnim && hopAnim.seat === p.seat && hopAnim.tokenId === tokId) return;
        if (revAnim && revAnim.seat === p.seat && revAnim.tokenId === tokId) return;
        const pt = getCellCenter(p.seat, tokId, prog, cellPx, boardTurns);
        const key = prog <= -1 ? `base_${p.seat}_${tokId}` : `${Math.round(pt.x)}_${Math.round(pt.y)}`;
        const arr = groups.get(key) ?? [];
        arr.push({ seat: p.seat, tokenId: tokId, progress: prog, x: pt.x, y: pt.y });
        groups.set(key, arr);
      });
    });
    return Array.from(groups.values());
  }, [roomSnapshot, hopAnim, revAnim, cellPx, boardTurns]);

  const myRanking = useMemo(() => {
    if (!matchEnded || !user) return null;
    return matchEnded.rankings.find(r => r.user_id === user.id) ?? null;
  }, [matchEnded, user]);

  const didWin = (myRanking?.rank ?? 2) === 1;
  const winnerSeat = matchEnded?.rankings?.[0]?.seat ?? mySeat;
  const winnerRSeat = (winnerSeat + boardTurns) % 4;
  const winnerYardPos =
    winnerRSeat === 0
      ? { left: 0, top: 0 }
      : winnerRSeat === 1
      ? { left: 9 * cellPx, top: 0 }
      : winnerRSeat === 2
      ? { left: 9 * cellPx, top: 9 * cellPx }
      : { left: 0, top: 9 * cellPx };
  const entryPaid = matchFound?.entry_fee ?? onlineMeta?.entryFee ?? 0;
  const scrollW = Math.min(screenW - 22, 368);
  const scrollH = Math.round(scrollW * (180 / 1080));

  const handleShare = () => {
    const payout = myRanking?.payout ?? 0;
    Share.share({
      message: didWin
        ? `I just won +${payout.toLocaleString()} Coins in LUDO सम्राट Online!`
        : `Just played a live match in LUDO सम्राट Online!`,
    }).catch(() => {});
  };

  const confirmLeave = () => {
    setMenuOpen(false);
    Alert.alert(
      lang === 'mr' ? 'मॅच सोडा?' : lang === 'hi' ? 'मैच छोड़ें?' : 'Leave Online Match?',
      lang === 'mr'
        ? 'मॅच सोडल्यास तुम्ही हाराल आणि प्रवेश कॉईन्स समोरच्या खेळाडूला जातील.'
        : lang === 'hi'
        ? 'मैच छोड़ने पर आप हार जाएंगे और कॉइन्स दूसरे खिलाड़ी को मिल जाएंगे।'
        : 'Leaving forfeits this match and settles the pot to your opponent.',
      [
        { text: 'Stay', style: 'cancel' },
        { text: 'Forfeit', style: 'destructive', onPress: leaveMatch },
      ],
    );
  };

  // Reusable per-home corner dice dock for 3P / 4P online matches (matches OfflineMatchScreen!)
  const renderCornerDock = (rSeat: number, pawnOnLeft: boolean) => {
    const seat = (rSeat - boardTurns + 4) % 4;
    const p = roomSnapshot?.players.find(pl => pl.seat === seat);
    if (!p) {
      return <View key={`cd-empty-${rSeat}`} style={styles.cornerSpacer} />;
    }
    const pColor = SEAT_COLOR[seat] ?? 'blue';
    const isMe = p.user_id === user?.id;
    const isTurn = seat === activeSeat && !matchEnded;
    const canTapSeat = isMe && isTurn && roomSnapshot?.phase === 'awaiting_roll' && rollPhase === 'idle' && !hopAnim;
    const isAnimatingHere = isTurn && rollPhase !== 'idle';
    const missed = missedBySeat[seat] ?? 0;
    const miniWin = 38;
    const miniScale = miniWin / dieWin;

    const isTeamMode =
      (matchFound?.mode ?? onlineMeta?.gameMode) === 'team_up_classic' ||
      (matchFound?.mode ?? onlineMeta?.gameMode) === 'team_up_quick';
    return (
      <View key={`cd-${seat}`} style={[styles.cornerDockWrap, !isTurn && styles.cornerDockIdle]}>
        <View style={[styles.cornerDockBar, isTurn && styles.cornerDockBarActive]}>
          {pawnOnLeft ? (
            <View style={styles.cornerPawnCol}>
              {isTeamMode ? (
                <Text style={[styles.teamTagTxt, seat % 2 === 0 ? styles.teamTag1 : styles.teamTag2]}>
                  {seat % 2 === 0 ? 'T1' : 'T2'}
                </Text>
              ) : null}
              <Image source={PINS[pColor]} resizeMode="contain" fadeDuration={0} style={styles.cornerPawnImg} />
              <View style={styles.dotsRow}>
                {[0, 1, 2].map(d => (
                  <View key={d} style={d >= 3 - missed ? styles.dotLost : styles.dotGreen} />
                ))}
              </View>
            </View>
          ) : null}

          <Pressable
            disabled={!canTapSeat}
            onPress={() => {
              safeVibrate(20);
              rollDice();
            }}
            hitSlop={8}
            style={[styles.cornerDieWell, canTapSeat && styles.cornerDieReady]}>
            <View style={{ width: miniWin, height: miniWin, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              {isAnimatingHere && rollPhase === 'tumble' ? (
                <View style={{ width: dieWin, height: dieWin, overflow: 'hidden', transform: [{ scale: miniScale }] }}>
                  <Animated.Image
                    source={DIE_SHEETS[activeColor]}
                    fadeDuration={0}
                    style={{
                      width: dieWin * ROLL_COLS,
                      height: dieWin * ROLL_COLS,
                      transform: [{ translateX: sheetX }, { translateY: sheetY }],
                    }}
                  />
                </View>
              ) : isAnimatingHere && rollPhase === 'land' ? (
                <View style={{ width: dieWin, height: dieWin, overflow: 'hidden', transform: [{ scale: miniScale }] }}>
                  <Animated.Image
                    source={DIE_LAND[activeColor][Math.max(0, Math.min(5, shownDiceVal - 1))]}
                    fadeDuration={0}
                    style={{
                      width: dieWin * LAND_FRAMES,
                      height: dieWin,
                      transform: [{ translateX: landX }],
                    }}
                  />
                </View>
              ) : (
                <Image
                  source={DIE_REST[pColor][Math.max(0, Math.min(5, (isTurn ? shownDiceVal : 6) - 1))]}
                  resizeMode="contain"
                  fadeDuration={0}
                  style={{ width: miniWin, height: miniWin }}
                />
              )}
            </View>
          </Pressable>

          {!pawnOnLeft ? (
            <View style={styles.cornerPawnCol}>
              {isTeamMode ? (
                <Text style={[styles.teamTagTxt, seat % 2 === 0 ? styles.teamTag1 : styles.teamTag2]}>
                  {seat % 2 === 0 ? 'T1' : 'T2'}
                </Text>
              ) : null}
              <Image source={PINS[pColor]} resizeMode="contain" fadeDuration={0} style={styles.cornerPawnImg} />
              <View style={styles.dotsRow}>
                {[0, 1, 2].map(d => (
                  <View key={d} style={d >= 3 - missed ? styles.dotLost : styles.dotGreen} />
                ))}
              </View>
            </View>
          ) : null}
        </View>
        {canTapSeat ? (
          <Animated.View pointerEvents="none" style={[styles.cornerArrowWrap, { transform: [{ translateY: arrowBounceY }] }]}>
            <View style={styles.cornerDownArrow} />
          </Animated.View>
        ) : null}
      </View>
    );
  };

  if (!roomSnapshot) {
    return (
      <View style={styles.waitRoot}>
        <Image source={HOME_BG} resizeMode="cover" fadeDuration={0} style={styles.fullFill} />
        <View style={styles.waitCard}>
          <Text style={styles.waitTitle}>Joining Server Room…</Text>
          <Text style={styles.waitSub}>Connection: {wsStatus}</Text>
          <Pressable onPress={leaveMatch} style={styles.waitCancelBtn}>
            <Text style={styles.waitCancelTxt}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Image pointerEvents="none" source={HOME_BG} resizeMode="cover" fadeDuration={0} style={styles.fullFill} />
      <View pointerEvents="none" style={styles.bgTint} />

      {/* Top Status Strip: Live Pot + Authoritative Turn Timer */}
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 6) }]}>
        <View style={styles.potBadge}>
          <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.potCoin} />
          <Text style={styles.potTxt}>
            POT{' '}
            {(
              matchFound?.pot_total ??
              (onlineMeta?.entryFee ?? 0) *
                ((matchFound?.mode ?? onlineMeta?.gameMode) === 'team_up_classic' ||
                (matchFound?.mode ?? onlineMeta?.gameMode) === 'team_up_quick'
                  ? 4
                  : (roomSnapshot?.players.length || 2))
            ).toLocaleString()}
          </Text>
        </View>
        {(matchFound?.mode ?? onlineMeta?.gameMode) === 'one_kill_win' ? (
          <View style={styles.oneKillBadge}>
            <Text style={styles.oneKillTxt}>1 KILL WINS</Text>
          </View>
        ) : (matchFound?.mode ?? onlineMeta?.gameMode) === 'quick' ? (
          <View style={styles.quickBadge}>
            <Text style={styles.quickTxt}>QUICK • 2 PAWNS</Text>
          </View>
        ) : (matchFound?.mode ?? onlineMeta?.gameMode) === 'team_up_classic' ||
          (matchFound?.mode ?? onlineMeta?.gameMode) === 'team_up_quick' ? (
          <View style={styles.teamModeBadge}>
            <Text style={styles.teamModeTxt}>TEAM UP • 2v2</Text>
          </View>
        ) : null}
        <View style={[styles.timerChip, isMyTurn && styles.timerChipMine, secLeft > 0 && secLeft <= 4 && styles.timerChipUrgent]}>
          <View style={[styles.connDot, { backgroundColor: secLeft > 0 && secLeft <= 4 ? '#EF4444' : wsStatus === 'connected' ? '#22C55E' : '#F59E0B' }]} />
          <Text style={[styles.timerChipTxt, secLeft > 0 && secLeft <= 4 && styles.timerChipTxtUrgent]}>
            {isMyTurn ? `Your Turn • ${secLeft}s` : `Opponent • ${secLeft}s`}
          </Text>
        </View>
      </View>

      {/* Center EXACT OfflineMatchScreen Classic 2D Board (with per-home corner dice for 3P/4P!) */}
      <View style={[styles.boardStage, matchEnded ? { justifyContent: 'flex-start', paddingTop: 6 } : { gap: useCornerDocks ? 10 : 0 }]}>
        {useCornerDocks && !matchEnded ? (
          <View style={[styles.cornerDockRow, { width: boardPx }]}>
            {renderCornerDock(0, true)}
            {renderCornerDock(1, false)}
          </View>
        ) : null}

        <Animated.View style={[styles.boardWrap, { width: boardPx, height: boardPx, transform: [{ translateX: boardShakeX }] }]}>
          <Image
            source={BOARD_PRO_CLASSIC}
            resizeMode="contain"
            fadeDuration={0}
            style={{ width: boardPx, height: boardPx, transform: [{ rotate: `${boardTurns * 90}deg` }] }}
          />

          {/* #1 Golden Crown Stamp inside Winning Player's Yard */}
          {matchEnded ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: winnerYardPos.left,
                top: winnerYardPos.top,
                width: 6 * cellPx,
                height: 6 * cellPx,
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 50,
              }}>
              <Image source={VICTORY_CROWN} resizeMode="contain" style={{ width: 4.3 * cellPx, height: 3.1 * cellPx }} />
            </View>
          ) : null}

          {/* Capture & Home Goal GPU Light Burst Pool */}
          <CaptureBurstPool ref={burstRef} cellPx={cellPx} />
          {fxBurst ? <CelebrationBurst key={fxBurst.id} burst={fxBurst} onDone={() => setFxBurst(null)} /> : null}

          {/* Exact Concentric Stand Rings + Rotating Wheel Rings + Properly Centered Pins */}
          {groupedTokens.map(group => {
            const count = group.length;
            return group.map((tok, gIdx) => {
              const pColor = SEAT_COLOR[tok.seat] ?? 'blue';
              const isMovable = tok.seat === mySeat && legalMoves.has(tok.tokenId);
              const fanSpread = count > 1 ? (gIdx - (count - 1) / 2) * (cellPx * 0.28) : 0;
              const footX = tok.x + fanSpread;
              const footY = tok.y;
              const isCustom = tok.seat === mySeat && tokenStyle !== 'classic';

              if (isCustom) {
                const drawSp = count > 1 ? specialSize * 0.88 : specialSize;
                return (
                  <React.Fragment key={`p-${tok.seat}-${tok.tokenId}`}>
                    {isMovable ? (
                      <AuraRing
                        source={tokenStyle === 'hammer' ? HAMMER_RINGS[pColor] : WIND_RINGS[pColor]}
                        size={cellPx * 1.42}
                        footX={footX}
                        footY={footY}
                      />
                    ) : null}
                    <Pressable
                      disabled={!isMovable}
                      onPress={() => {
                        safeVibrate(22);
                        moveToken(tok.tokenId);
                      }}
                      hitSlop={isMovable ? 12 : 0}
                      style={[
                        styles.pinPress,
                        {
                          left: footX - drawSp / 2,
                          top: footY - drawSp * 0.74,
                          width: drawSp,
                          height: drawSp,
                          zIndex: isMovable ? 45 + Math.round(footY) : 20 + Math.round(footY) + gIdx,
                        },
                      ]}>
                      <Image source={getTokenImg(tok.seat)} resizeMode="contain" fadeDuration={0} style={{ width: drawSp, height: drawSp }} />
                    </Pressable>
                  </React.Fragment>
                );
              }

              const drawSize = count > 1 ? pinSize * 0.88 : pinSize;
              return (
                <React.Fragment key={`p-${tok.seat}-${tok.tokenId}`}>
                  {isMovable ? <WheelRing size={selSize} footX={footX} footY={footY} /> : null}
                  <Image
                    pointerEvents="none"
                    source={PIN_STAND_MAROON}
                    resizeMode="contain"
                    fadeDuration={0}
                    style={{
                      position: 'absolute',
                      width: standSize,
                      height: standSize,
                      left: footX - standSize / 2,
                      top: footY - standSize * 0.5,
                      zIndex: 12,
                    }}
                  />
                  <Pressable
                    disabled={!isMovable}
                    onPress={() => {
                      safeVibrate(22);
                      moveToken(tok.tokenId);
                    }}
                    hitSlop={isMovable ? 12 : 0}
                    style={[
                      styles.pinPress,
                      {
                        left: footX - drawSize / 2,
                        top: footY - drawSize * 0.84,
                        width: drawSize,
                        height: drawSize,
                        zIndex: isMovable ? 45 + Math.round(footY) : 20 + Math.round(footY) + gIdx,
                      },
                    ]}>
                    <Animated.View style={isMovable ? { transform: [{ translateY: activePinBobY }] } : undefined}>
                      <Image source={PINS[pColor]} resizeMode="contain" fadeDuration={0} style={{ width: drawSize, height: drawSize }} />
                    </Animated.View>
                  </Pressable>
                </React.Fragment>
              );
            });
          })}

          {/* Smooth Native-Driver Hopping Pawn */}
          {hopAnim ? (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: pinSize,
                height: pinSize,
                zIndex: 60,
                transform: [
                  { translateX: hopAnim.prog.interpolate({ inputRange: hopAnim.input, outputRange: hopAnim.outX.map(x => x - pinSize / 2) }) },
                  { translateY: hopAnim.prog.interpolate({ inputRange: hopAnim.input, outputRange: hopAnim.outY.map((y, i) => y - pinSize * 0.84 + hopAnim.outLift[i]) }) },
                  { scale: hopAnim.prog.interpolate({ inputRange: hopAnim.input, outputRange: hopAnim.outScale }) },
                ],
              }}>
              <Image source={getTokenImg(hopAnim.seat)} resizeMode="contain" fadeDuration={0} style={{ width: pinSize, height: pinSize }} />
            </Animated.View>
          ) : null}

          {/* Smooth Reverse Capture Walkback Pawn */}
          {revAnim ? (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: pinSize,
                height: pinSize,
                zIndex: 55,
                transform: [
                  { translateX: revAnim.prog.interpolate({ inputRange: revAnim.input, outputRange: revAnim.outX.map(x => x - pinSize / 2) }) },
                  { translateY: revAnim.prog.interpolate({ inputRange: revAnim.input, outputRange: revAnim.outY.map((y, i) => y - pinSize * 0.84 + revAnim.outLift[i]) }) },
                  { scale: revAnim.prog.interpolate({ inputRange: revAnim.input, outputRange: revAnim.outScale }) },
                ],
              }}>
              <Image source={getTokenImg(revAnim.seat)} resizeMode="contain" fadeDuration={0} style={{ width: pinSize, height: pinSize }} />
            </Animated.View>
          ) : null}
        </Animated.View>

        {useCornerDocks && !matchEnded ? (
          <View style={[styles.cornerDockRow, { width: boardPx }]}>
            {renderCornerDock(3, true)}
            {renderCornerDock(2, false)}
          </View>
        ) : null}
      </View>

      {/* Corner ≡ Exit Button */}
      {!matchEnded ? (
        <Pressable
          onPress={() => setMenuOpen(v => !v)}
          hitSlop={10}
          style={[styles.menuBtn, { bottom: Math.max(insets.bottom, 8) + (useCornerDocks ? 10 : 144) }]}>
          <View style={styles.menuLine} />
          <View style={styles.menuLine} />
          <View style={styles.menuLine} />
        </Pressable>
      ) : null}

      {/* Exact Image 4 Bottom Player Profile & Stats HUD (ONLY for 2P online!) */}
      {!matchEnded && !useCornerDocks ? (
        <View style={[styles.hudOuter, { paddingBottom: Math.max(insets.bottom, 8) + 4 }]}>
          <View style={[styles.onlineHudWrap, { width: Math.min(screenW - 8, 424) }]}>
            {buddyTipOpen ? (
              <View style={styles.buddyBubble}>
                <Pressable onPress={() => setBuddyTipOpen(false)} hitSlop={8} style={styles.buddyCloseBtn}>
                  <Text style={styles.buddyCloseTxt}>✕</Text>
                </Pressable>
                <Text style={styles.buddyTxt}>
                  {lang === 'mr'
                    ? 'लाईव्ह मॅच • विजेत्याला सर्व पॉट मिळेल!'
                    : lang === 'hi'
                    ? 'लाइव मैच • विजेता को पूरा पॉट मिलेगा!'
                    : 'Live escrow match • Winner takes pot!'}
                </Text>
                <View style={styles.buddyTail} />
              </View>
            ) : null}

            <View style={styles.onlineAvatarsRow}>
              <View style={styles.avatarGroup}>
                <View style={styles.avatarWrap}>
                  <Pressable onPress={() => setBuddyTipOpen(true)} style={styles.chatDotsBtn}>
                    <Text style={styles.chatDotsTxt}>•••</Text>
                  </Pressable>
                  <View style={[styles.portrait, isMyTurn && styles.portraitActive]}>
                    <Image source={ONLINE_AVATARS[myAvatarIdx]} resizeMode="cover" fadeDuration={0} style={styles.portraitImg} />
                  </View>
                </View>
                <Image source={ICON_GLOBE} resizeMode="contain" fadeDuration={0} style={styles.globeImg} />
              </View>

              {/* Dead-center downward gold arrow shown ONLY when it's YOUR turn to roll! */}
              {canRoll ? (
                <Animated.View
                  pointerEvents="none"
                  style={[styles.arrowCenterOverlay, { transform: [{ translateY: arrowBounceY }] }]}>
                  <View style={styles.downArrow} />
                </Animated.View>
              ) : null}

              <View style={styles.avatarGroup}>
                <Image source={ICON_GLOBE} resizeMode="contain" fadeDuration={0} style={styles.globeImg} />
                <View style={styles.avatarWrap}>
                  <View style={styles.giftMiniBtn}>
                    <Image source={GIFT_BOX_MINI} resizeMode="contain" fadeDuration={0} style={styles.giftMiniImg} />
                  </View>
                  <View style={[styles.portrait, !isMyTurn && styles.portraitActive]}>
                    <Image source={ONLINE_AVATARS[oppAvatarIdx]} resizeMode="cover" fadeDuration={0} style={styles.portraitImg} />
                  </View>
                </View>
              </View>
            </View>

            <View style={styles.statsBar}>
              <View style={styles.statLeft}>
                <View style={styles.pinCol}>
                  <Image source={PINS[myColor]} resizeMode="contain" fadeDuration={0} style={styles.pinImg} />
                  <View style={styles.dotsRow}>
                    {[0, 1, 2].map(d => {
                      const missed = missedBySeat[mySeat] ?? 0;
                      const isLost = d >= 3 - missed;
                      return <View key={d} style={isLost ? styles.dotLost : styles.dotGreen} />;
                    })}
                  </View>
                </View>
                <View style={styles.textCol}>
                  <View style={styles.miniRow}>
                    <Image source={TOP_DIAMOND_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.miniIcon} />
                    <Text style={styles.miniVal}>{localDiamonds.toLocaleString()}</Text>
                  </View>
                  <Text numberOfLines={1} style={styles.nameTxt}>
                    {profile?.display_name ?? user?.display_name ?? 'You'}
                  </Text>
                  <View style={styles.miniRow}>
                    <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.miniIcon} />
                    <Text style={styles.miniVal}>{(balances?.total ?? 0).toLocaleString()}</Text>
                  </View>
                </View>
              </View>

              {/* Center Cream 3D Tumbling GPU Sprite-Sheet Die Tray */}
              <Pressable
                disabled={!canRoll}
                onPress={() => {
                  safeVibrate(20);
                  rollDice();
                }}
                hitSlop={10}
                style={[styles.dieWell, canRoll && styles.dieWellReady]}>
                <Animated.View
                  style={{
                    width: dieWin,
                    height: dieWin,
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'visible',
                    transform: [
                      { translateY: dieLift },
                      { scale: rollPhase !== 'idle' ? dieScale : readyDieScale },
                    ],
                  }}>
                  {rollPhase === 'tumble' ? (
                    <View style={{ width: dieWin, height: dieWin, overflow: 'hidden' }}>
                      <Animated.Image
                        source={DIE_SHEETS[activeColor]}
                        fadeDuration={0}
                        style={{
                          width: dieWin * ROLL_COLS,
                          height: dieWin * ROLL_COLS,
                          transform: [{ translateX: sheetX }, { translateY: sheetY }],
                        }}
                      />
                    </View>
                  ) : rollPhase === 'land' ? (
                    <View style={{ width: dieWin, height: dieWin, overflow: 'hidden' }}>
                      <Animated.Image
                        source={DIE_LAND[activeColor][Math.max(0, Math.min(5, shownDiceVal - 1))]}
                        fadeDuration={0}
                        style={{
                          width: dieWin * LAND_FRAMES,
                          height: dieWin,
                          transform: [{ translateX: landX }],
                        }}
                      />
                    </View>
                  ) : (
                    <Image
                      source={DIE_REST[activeColor][Math.max(0, Math.min(5, shownDiceVal - 1))]}
                      resizeMode="contain"
                      fadeDuration={0}
                      style={{ width: dieWin, height: dieWin }}
                    />
                  )}
                </Animated.View>
              </Pressable>

              <View style={styles.statRight}>
                <View style={[styles.textCol, { alignItems: 'flex-end' }]}>
                  <Text numberOfLines={1} style={styles.nameTxt}>
                    {onlineMeta?.opponentName ?? (oppPlayer?.is_bot ? 'Bot' : 'Opponent')}
                  </Text>
                  <View style={styles.miniRow}>
                    <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.miniIcon} />
                    <Text style={styles.miniVal}>
                      {(onlineMeta?.opponentCoins ?? matchFound?.entry_fee ?? 0).toLocaleString()}
                    </Text>
                  </View>
                </View>
                <View style={styles.pinCol}>
                  <Image source={PINS[oppColor]} resizeMode="contain" fadeDuration={0} style={styles.pinImg} />
                  <View style={styles.dotsRow}>
                    {[0, 1, 2].map(d => {
                      const missed = missedBySeat[oppSeat] ?? 0;
                      const isLost = d >= 3 - missed;
                      return <View key={d} style={isLost ? styles.dotLost : styles.dotGreen} />;
                    })}
                  </View>
                </View>
              </View>
            </View>
          </View>
        </View>
      ) : null}

      {menuOpen && !matchEnded ? (
        <Pressable style={styles.popoverOverlay} onPress={() => setMenuOpen(false)}>
          <View style={[styles.exitAnchor, { bottom: Math.max(insets.bottom, 8) + 182 }]}>
            <Pressable onPress={confirmLeave} style={styles.exitCard}>
              <Text style={styles.exitTxt}>↪ EXIT</Text>
            </Pressable>
          </View>
        </Pressable>
      ) : null}

      {matchEnded ? (
        <View pointerEvents="box-none" style={styles.winOverlayRoot}>
          <View pointerEvents="none" style={styles.winDim} />
          {didWin ? <VictorySkyblasters visible screenW={screenW} screenH={screenH} /> : null}

          <Animated.View
            style={[
              styles.scrollAnchor,
              {
                paddingBottom: Math.max(insets.bottom, 12) + 6,
                opacity: winCardOp,
                transform: [{ translateY: winCardSlide }],
              },
            ]}>
            {/* Full-Width Gold-Capped Royal Scroll Header Roller */}
            <View style={{ width: scrollW + 16, height: scrollH, alignItems: 'center', justifyContent: 'center', zIndex: 10, overflow: 'hidden' }}>
              <Image
                source={SCROLL_HEADER_PRO}
                resizeMode="contain"
                fadeDuration={0}
                style={{ position: 'absolute', left: 0, top: 0, width: scrollW + 16, height: scrollH }}
              />
              <Text style={styles.scrollTitle}>
                {eliminatedSeat === mySeat
                  ? 'ELIMINATED'
                  : eliminatedSeat !== null
                  ? 'OPPONENT ELIMINATED!'
                  : didWin && (matchFound?.mode ?? onlineMeta?.gameMode) === 'one_kill_win'
                  ? 'ONE KILL VICTORY!'
                  : didWin &&
                    ((matchFound?.mode ?? onlineMeta?.gameMode) === 'team_up_classic' ||
                      (matchFound?.mode ?? onlineMeta?.gameMode) === 'team_up_quick')
                  ? 'TEAM VICTORY!'
                  : didWin && (matchFound?.mode ?? onlineMeta?.gameMode) === 'quick'
                  ? 'QUICK VICTORY!'
                  : didWin
                  ? 'CONGRATULATIONS!'
                  : 'MATCH OVER'}
              </Text>
            </View>

            {/* Royal Radial Sapphire Card Body */}
            <View style={[styles.scrollBody, { width: scrollW }]}>
              <Image pointerEvents="none" source={PANEL_ROYAL_BG} resizeMode="stretch" fadeDuration={0} style={styles.fullFill} />

              {/* Ranked Match Settlement Table */}
              <View style={styles.rankTable}>
                {matchEnded.rankings.map(rk => {
                  const isMe = rk.user_id === user?.id;
                  const pColor = SEAT_COLOR[rk.seat] ?? 'blue';
                  const avIdx = isMe ? myAvatarIdx : oppAvatarIdx;
                  const pName = isMe
                    ? profile?.display_name ?? user?.display_name ?? 'You'
                    : onlineMeta?.opponentName ?? 'Opponent';
                  const wonCoins = rk.payout ?? 0;
                  return (
                    <View key={`${rk.seat}_${rk.user_id}`} style={[styles.rankRow, rk.rank === 1 && styles.rankRowWinner]}>
                      <View style={[styles.rankBadge, { backgroundColor: rk.rank === 1 ? '#F5B82E' : '#475569' }]}>
                        <Text style={[styles.rankNum, { color: rk.rank === 1 ? '#1E1B4B' : '#FFFFFF' }]}>#{rk.rank}</Text>
                      </View>
                      <Image source={ONLINE_AVATARS[avIdx]} resizeMode="cover" fadeDuration={0} style={styles.rankAvatar} />
                      <Image source={PINS[pColor]} resizeMode="contain" fadeDuration={0} style={styles.rankPin} />
                      <Text numberOfLines={1} style={styles.rankName}>
                        {pName}
                        {isMe ? ' (You)' : ''}
                      </Text>
                      <View style={[styles.rankCoinPill, wonCoins > 0 ? styles.rankCoinWin : styles.rankCoinLose]}>
                        <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.rankCoinIcon} />
                        <Text style={[styles.rankCoinTxt, wonCoins > 0 ? { color: '#FFE87A' } : { color: '#FCA5A5' }]}>
                          {wonCoins > 0 ? `+${wonCoins.toLocaleString()}` : entryPaid > 0 ? `-${entryPaid.toLocaleString()}` : '0'}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>

              {/* Updated Verified PostgreSQL Wallet Balance Pill */}
              <View style={styles.walletPill}>
                <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.walletIcon} />
                <Text style={styles.walletLbl}>Wallet Balance:</Text>
                <Text style={styles.walletVal}>{(balances?.total ?? 0).toLocaleString()}</Text>
              </View>

              {/* Sleek Compact Action Row */}
              <View style={styles.winBtnRow}>
                <Pressable onPress={handleShare} style={({ pressed }) => [styles.winActionBtn, styles.shareBtn, pressed && { opacity: 0.85 }]}>
                  <Image source={ICON_WIN_SHARE} resizeMode="contain" fadeDuration={0} style={styles.winActionIcon} />
                  <Text style={styles.winActionTxt}>SHARE</Text>
                </Pressable>
                <Pressable onPress={dismissMatchResult} style={({ pressed }) => [styles.winActionBtn, styles.homeBtn, pressed && { opacity: 0.85 }]}>
                  <Image source={ICON_WIN_HOME} resizeMode="contain" fadeDuration={0} style={styles.winActionIcon} />
                  <Text style={styles.homeBtnTxt}>LOBBY</Text>
                </Pressable>
              </View>
            </View>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#04122E', position: 'relative' },
  fullFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  bgTint: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(3, 12, 34, 0.42)' },

  waitRoot: { flex: 1, backgroundColor: '#04122E', alignItems: 'center', justifyContent: 'center' },
  waitCard: { backgroundColor: 'rgba(8, 36, 92, 0.92)', borderWidth: 2, borderColor: '#F6C846', borderRadius: 16, padding: 24, alignItems: 'center', gap: 10 },
  waitTitle: { color: '#FFE87A', fontSize: 18, fontWeight: '900' },
  waitSub: { color: '#CBD5E1', fontSize: 13, fontWeight: '700' },
  waitCancelBtn: { marginTop: 6, backgroundColor: '#991B1B', borderRadius: 999, paddingHorizontal: 22, paddingVertical: 8 },
  waitCancelTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },

  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingBottom: 4, zIndex: 20 },
  potBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(6, 36, 88, 0.85)', borderWidth: 1.5, borderColor: '#F6C846', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 },
  potCoin: { width: 17, height: 17 },
  potTxt: { color: '#FFE87A', fontSize: 12, fontWeight: '900' },
  oneKillBadge: {
    backgroundColor: 'rgba(153, 27, 27, 0.92)',
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
  },
  oneKillTxt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900', letterSpacing: 0.4 },
  quickBadge: {
    backgroundColor: 'rgba(21, 128, 61, 0.92)',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
  },
  quickTxt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900', letterSpacing: 0.4 },
  teamModeBadge: {
    backgroundColor: 'rgba(109, 40, 217, 0.92)',
    borderWidth: 1.5,
    borderColor: '#DDD6FE',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
  },
  teamModeTxt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900', letterSpacing: 0.4 },
  teamTagTxt: { fontSize: 9, fontWeight: '900', includeFontPadding: false, marginBottom: -1 },
  teamTag1: { color: '#FDE047' },
  teamTag2: { color: '#7DD3FC' },
  timerChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(15, 23, 42, 0.85)', borderWidth: 1.4, borderColor: '#64748B', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 },
  timerChipMine: { borderColor: '#22C55E' },
  timerChipUrgent: { borderColor: '#EF4444', backgroundColor: 'rgba(127, 29, 29, 0.92)' },
  connDot: { width: 8, height: 8, borderRadius: 4 },
  timerChipTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  timerChipTxtUrgent: { color: '#FECACA' },

  boardStage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  boardWrap: { position: 'relative', elevation: 12 },
  pinPress: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },

  menuBtn: {
    position: 'absolute',
    left: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(6, 34, 82, 0.88)',
    borderWidth: 1.6,
    borderColor: '#F6C846',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    zIndex: 35,
  },
  menuLine: { width: 12, height: 2, borderRadius: 1, backgroundColor: '#FFE066' },
  popoverOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 40 },
  exitAnchor: { position: 'absolute', left: 10 },
  exitCard: { backgroundColor: '#991B1B', borderWidth: 1.8, borderColor: '#F6C846', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8, elevation: 10 },
  exitTxt: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' },

  hudOuter: { width: '100%', alignItems: 'center', zIndex: 25 },
  onlineHudWrap: { alignItems: 'center', position: 'relative' },
  buddyBubble: { position: 'absolute', right: 6, top: -58, maxWidth: 186, backgroundColor: '#FFFFFF', borderRadius: 12, paddingVertical: 7, paddingHorizontal: 11, elevation: 10, zIndex: 40 },
  buddyCloseBtn: { position: 'absolute', right: -8, top: -9, width: 21, height: 21, borderRadius: 11, backgroundColor: '#DC2626', borderWidth: 1.8, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  buddyCloseTxt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900', includeFontPadding: false },
  buddyTxt: { color: '#1E293B', fontSize: 11, fontWeight: '800', textAlign: 'center', lineHeight: 14 },
  buddyTail: { position: 'absolute', right: 26, bottom: -7, width: 0, height: 0, borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#FFFFFF' },

  onlineAvatarsRow: { width: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 4 },
  avatarGroup: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  avatarWrap: { position: 'relative' },
  portrait: { width: 58, height: 58, borderRadius: 6, borderWidth: 2.4, borderColor: '#94A3B8', overflow: 'hidden', backgroundColor: '#1E293B', elevation: 6 },
  portraitActive: { borderColor: '#22C55E', borderWidth: 3, shadowColor: '#22C55E', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.75, shadowRadius: 6 },
  portraitImg: { width: '100%', height: '100%' },
  chatDotsBtn: { position: 'absolute', left: -10, top: -9, backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2, zIndex: 10 },
  chatDotsTxt: { color: '#0F172A', fontSize: 10, fontWeight: '900', includeFontPadding: false },
  giftMiniBtn: { position: 'absolute', left: -24, top: -6, width: 25, height: 25, zIndex: 10, alignItems: 'center', justifyContent: 'center' },
  giftMiniImg: { width: 23, height: 23 },
  globeImg: { width: 26, height: 26, marginBottom: 4 },
  arrowCenterOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 6,
    alignItems: 'center',
    zIndex: 12,
  },
  downArrow: { width: 0, height: 0, borderLeftWidth: 11, borderRightWidth: 11, borderTopWidth: 13, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#FACC15' },

  /* Per-home corner dice docks for 3P / 4P online matches (matches OfflineMatchScreen!) */
  cornerDockRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  cornerSpacer: { width: 108, height: 48 },
  cornerDockWrap: { position: 'relative', alignItems: 'center' },
  cornerDockIdle: { opacity: 0.62 },
  cornerDockBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0A3E8C',
    borderWidth: 2,
    borderColor: '#64748B',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
    elevation: 6,
  },
  cornerDockBarActive: {
    borderColor: '#22C55E',
    borderWidth: 2.5,
    shadowColor: '#22C55E',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.75,
    shadowRadius: 6,
  },
  cornerPawnCol: { alignItems: 'center', justifyContent: 'center', width: 28 },
  cornerPawnImg: { width: 26, height: 26 },
  cornerDieWell: {
    width: 44,
    height: 44,
    borderRadius: 9,
    backgroundColor: '#FBEAEA',
    borderWidth: 1.8,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerDieReady: { borderColor: '#FFE066', borderWidth: 2.4 },
  cornerArrowWrap: { position: 'absolute', top: -12, alignItems: 'center', zIndex: 15 },
  cornerDownArrow: { width: 0, height: 0, borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#FACC15' },

  statsBar: {
    width: '100%',
    height: 62,
    borderRadius: 12,
    backgroundColor: '#0A3E8C',
    borderWidth: 2,
    borderColor: '#F4C64E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    elevation: 10,
  },
  statLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  statRight: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5 },
  pinCol: { alignItems: 'center', justifyContent: 'center', width: 30 },
  pinImg: { width: 27, height: 27 },
  dotsRow: { flexDirection: 'row', gap: 3, marginTop: 2 },
  dotGreen: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22C55E' },
  dotLost: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#EF4444', opacity: 0.9 },
  textCol: { flex: 1, justifyContent: 'center' },
  nameTxt: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900', includeFontPadding: false },
  miniRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  miniIcon: { width: 13, height: 13 },
  miniVal: { color: '#FFE066', fontSize: 11, fontWeight: '900', includeFontPadding: false },
  dieWell: { width: 60, height: 60, borderRadius: 11, backgroundColor: '#FBEAEA', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginHorizontal: 6, elevation: 6, overflow: 'visible' },
  dieWellReady: { borderColor: '#FFE066', borderWidth: 2.8, shadowColor: '#FFE066', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.75, shadowRadius: 8 },

  yardCrownNum: {
    position: 'absolute',
    color: '#78350F',
    fontSize: 22,
    fontWeight: '900',
    marginTop: 8,
    textShadowColor: 'rgba(255, 240, 160, 0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  winOverlayRoot: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'flex-end', alignItems: 'center', zIndex: 60 },
  winDim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(2, 8, 22, 0.52)' },
  scrollAnchor: { width: '100%', alignItems: 'center', zIndex: 65 },
  scrollTitle: {
    color: '#FFE87A',
    fontSize: 18,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 0.9,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  scrollBody: {
    marginTop: -8,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderBottomWidth: 2.2,
    borderColor: '#F6C846',
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    paddingTop: 18,
    paddingBottom: 14,
    paddingHorizontal: 14,
    alignItems: 'center',
    overflow: 'hidden',
    elevation: 18,
  },
  rankTable: { width: '100%', gap: 8, marginBottom: 10 },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(4, 22, 58, 0.65)',
    borderWidth: 1.2,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 9,
  },
  rankRowWinner: {
    backgroundColor: 'rgba(24, 68, 148, 0.68)',
    borderColor: '#F6C846',
    borderWidth: 1.6,
  },
  rankBadge: { width: 28, height: 24, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  rankNum: { fontSize: 12.5, fontWeight: '900', includeFontPadding: false },
  rankAvatar: { width: 32, height: 32, borderRadius: 6, borderWidth: 1.5, borderColor: '#FFFFFF' },
  rankPin: { width: 22, height: 22 },
  rankName: { flex: 1, color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  rankCoinPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3.5, borderWidth: 1 },
  rankCoinWin: { backgroundColor: 'rgba(22, 101, 52, 0.65)', borderColor: '#4ADE80' },
  rankCoinLose: { backgroundColor: 'rgba(127, 29, 29, 0.65)', borderColor: '#F87171' },
  rankCoinIcon: { width: 14, height: 14 },
  rankCoinTxt: { fontSize: 12.5, fontWeight: '900', includeFontPadding: false },
  walletPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(3, 18, 48, 0.72)',
    borderWidth: 1.2,
    borderColor: 'rgba(246, 200, 70, 0.55)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
    marginBottom: 12,
  },
  walletIcon: { width: 16, height: 16 },
  walletLbl: { color: '#CBD5E1', fontSize: 12, fontWeight: '700' },
  walletVal: { color: '#FFE87A', fontSize: 13.5, fontWeight: '900' },
  winBtnRow: { flexDirection: 'row', gap: 12, width: '100%', justifyContent: 'center' },
  winActionBtn: {
    flex: 1,
    maxWidth: 148,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 1.8,
  },
  shareBtn: { backgroundColor: '#0E4998', borderColor: '#7DD3FC' },
  homeBtn: { backgroundColor: '#1260CC', borderColor: '#F6C846' },
  winActionIcon: { width: 22, height: 22 },
  winActionTxt: { color: '#E0F2FE', fontSize: 13, fontWeight: '900', letterSpacing: 0.6 },
  homeBtnTxt: { color: '#FFE87A', fontSize: 13, fontWeight: '900', letterSpacing: 0.6 },
});
