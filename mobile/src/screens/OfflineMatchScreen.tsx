import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../app/AppContext';
import { VictorySkyblasters } from '../components/VictorySkyblasters';
import { tokenToGridCoord } from '../game/boardLayout';
import {
  applyLocalMove,
  applyLocalRoll,
  chooseBotMove,
  cloneLocalState,
  createLocalMatch,
  getLocalRankings,
  rollDieValue,
  type LocalMatchState,
} from '../game/localEngine';
import { useTranslation } from '../i18n/I18nContext';
import { safeVibrate } from '../utils/haptics';

const HOME_BG = require('../assets/home/ludo_home_bg.webp');
const THEME_NATURE_BG = require('../assets/themes/theme_nature.webp');
const BOARD_PRO_CLASSIC = require('../assets/themes/board_pro_classic.webp');
const DOCK_CONSOLE_PRO = require('../assets/themes/dock_console_pro.webp');
const PIN_STAND_MAROON = require('../assets/themes/pin_stand_maroon.webp');
const RING_SELECT_DASHED = require('../assets/themes/ring_select_dashed.webp');
const VICTORY_CROWN = require('../assets/themes/victory_crown.webp');
const FW_GLOW = require('../assets/themes/fw_glow.webp');

const PIN_RED = require('../assets/themes/token_pin_red.webp');
const PIN_GREEN = require('../assets/themes/token_pin_green.webp');
const PIN_YELLOW = require('../assets/themes/token_pin_yellow.webp');
const PIN_BLUE = require('../assets/themes/token_pin_blue.webp');

type ColorKey = 'red' | 'green' | 'yellow' | 'blue';

// 4 single-texture 5x5 GPU sprite sheets (25 continuous smooth rounded 3D cube tumbling frames each!)
const ROLL_FRAMES = 25;
const ROLL_COLS = 5;

function buildSteppedSheetRanges(cellSize: number): {
  input: number[];
  outX: number[];
  outY: number[];
} {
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

const DIE_SHEETS: Record<ColorKey, number> = {
  red: require('../assets/themes/die_sheet_red.webp'),
  green: require('../assets/themes/die_sheet_green.webp'),
  yellow: require('../assets/themes/die_sheet_yellow.webp'),
  blue: require('../assets/themes/die_sheet_blue.webp'),
};

// 5-frame horizontal 3D landing strips per face (1..6) so the die ALWAYS tilts straight onto
// the exact rolled number — zero mismatch between rolling animation and final value!
const LAND_FRAMES = 5;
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

function buildLandStripRanges(cellSize: number): { input: number[]; outX: number[] } {
  const input: number[] = [];
  const outX: number[] = [];
  for (let i = 0; i < LAND_FRAMES; i++) {
    const x = -i * cellSize;
    if (i === 0) {
      input.push(0);
      outX.push(x);
    } else {
      input.push(i - 0.001, i);
      outX.push(outX[outX.length - 1], x);
    }
  }
  input.push(LAND_FRAMES);
  outX.push(outX[outX.length - 1]);
  return { input, outX };
}

// Isolated self-driven spinning wheel ring component so Android/Fabric NEVER freezes rotation
// across board re-renders, dice rolls, or turn swaps!
const WheelRing = React.memo(function WheelRing({
  size,
  footX,
  footY,
}: {
  size: number;
  footX: number;
  footY: number;
}) {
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
    return () => {
      loop.stop();
    };
  }, [spin]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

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
      <Image source={RING_SELECT_DASHED} resizeMode="contain" style={{ width: size, height: size }} />
    </Animated.View>
  );
});

// Dead-centered crisp resting 3D cube faces matching the sprite sheets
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

// Exact dock_console_pro.webp ratio (2160 x 432 => 5 : 1)
const DOCK_ASPECT = 216 / 1080;

const SEAT_META: Record<number, { key: ColorKey; pin: number }> = {
  0: { key: 'red', pin: PIN_RED },
  1: { key: 'green', pin: PIN_GREEN },
  2: { key: 'yellow', pin: PIN_YELLOW },
  3: { key: 'blue', pin: PIN_BLUE },
};

const COLOR_TO_SEAT: Record<ColorKey, number> = { red: 0, green: 1, yellow: 2, blue: 3 };
const OPPOSITE_SEAT: Record<number, number> = { 0: 2, 1: 3, 2: 0, 3: 1 };

const YARD_NESTS: Record<number, readonly [number, number][]> = {
  0: [[2, 2], [2, 4], [4, 2], [4, 4]],
  1: [[2, 11], [2, 13], [4, 11], [4, 13]],
  2: [[11, 11], [11, 13], [13, 11], [13, 13]],
  3: [[11, 2], [11, 4], [13, 2], [13, 4]],
};

const RANK_COLORS = ['#FFD54F', '#E2E8F0', '#F59E0B', '#94A3B8'];

function getCellCenter(seat: number, tokenId: number, progress: number, cellPx: number): { x: number; y: number } {
  if (progress <= -1) {
    const nests = YARD_NESTS[seat] ?? YARD_NESTS[3];
    const [r, c] = nests[tokenId % nests.length];
    return { x: c * cellPx, y: r * cellPx };
  }
  const [r, c] = tokenToGridCoord(seat, tokenId, progress);
  return { x: (c + 0.5) * cellPx, y: (r + 0.5) * cellPx };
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

interface HopAnimState {
  seat: number;
  tokenId: number;
  x: Animated.AnimatedInterpolation<number>;
  y: Animated.AnimatedInterpolation<number>;
  lift: Animated.AnimatedInterpolation<number>;
  shadowScale: Animated.AnimatedInterpolation<number>;
  scale: Animated.AnimatedInterpolation<number>;
}

interface ReverseAnimItem {
  key: string;
  seat: number;
  tokenId: number;
  x: Animated.AnimatedInterpolation<number>;
  y: Animated.AnimatedInterpolation<number>;
  lift: Animated.AnimatedInterpolation<number>;
}

interface HomeBurstState {
  key: string;
  x: number;
  y: number;
  color: string;
}

const SEAT_HEX: Record<number, string> = {
  0: '#FF4D4F',
  1: '#22C55E',
  2: '#FACC15',
  3: '#38BDF8',
};

const HOME_SPARK_COUNT = 12;

// Lightweight pure native-driver celebration burst when a pawn reaches its home triangle!
const HomeCelebration = React.memo(function HomeCelebration({
  burst,
  onDone,
}: {
  burst: HomeBurstState;
  onDone: () => void;
}) {
  const prog = useRef(new Animated.Value(0)).current;
  const sparks = useMemo(
    () =>
      Array.from({ length: HOME_SPARK_COUNT }, (_, i) => {
        const a = (i * Math.PI * 2) / HOME_SPARK_COUNT;
        const r = i % 2 === 0 ? 52 : 36;
        return {
          idx: i,
          dx: Math.cos(a) * r,
          dy: Math.sin(a) * r,
          color: i % 2 === 0 ? '#FFE066' : burst.color,
          size: i % 2 === 0 ? 8 : 6,
        };
      }),
    [burst.color],
  );

  useEffect(() => {
    prog.setValue(0);
    const anim = Animated.timing(prog, {
      toValue: 1,
      duration: 720,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) {
        onDone();
      }
    });
    return () => anim.stop();
  }, [prog, onDone]);

  const ring1Scale = prog.interpolate({ inputRange: [0, 1], outputRange: [0.25, 2.3] });
  const ring1Op = prog.interpolate({ inputRange: [0, 0.25, 1], outputRange: [1, 0.85, 0] });
  const ring2Scale = prog.interpolate({ inputRange: [0, 1], outputRange: [0.15, 3.0] });
  const ring2Op = prog.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.9, 0.55, 0] });
  const dotOp = prog.interpolate({ inputRange: [0, 0.15, 0.72, 1], outputRange: [0, 1, 0.9, 0] });
  const dotScale = prog.interpolate({ inputRange: [0, 0.22, 1], outputRange: [0.3, 1.25, 0.35] });

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: burst.x,
        top: burst.y,
        width: 0,
        height: 0,
        zIndex: 75,
      }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: 34,
          height: 34,
          marginLeft: -17,
          marginTop: -17,
          borderRadius: 17,
          borderWidth: 3,
          borderColor: '#FFFFFF',
          opacity: ring1Op,
          transform: [{ scale: ring1Scale }],
        }}
      />
      <Animated.View
        style={{
          position: 'absolute',
          width: 34,
          height: 34,
          marginLeft: -17,
          marginTop: -17,
          borderRadius: 17,
          borderWidth: 2.5,
          borderColor: '#FFE066',
          opacity: ring2Op,
          transform: [{ scale: ring2Scale }],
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
    </View>
  );
});

function buildReversePath(fromProgress: number): number[] {
  const steps: number[] = [];
  for (let p = fromProgress - 1; p >= 0; p--) {
    steps.push(p);
  }
  steps.push(-1); // final return into home yard socket
  return steps;
}

export function OfflineMatchScreen() {
  const { offlineConfig, setScreen, recordMatchStats } = useApp();
  const { lang, settings } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        you: 'आपण',
        comFull: 'कॉम्प्युटर',
        comShort: 'कॉम',
        pPrefix: 'प्लेयर',
        paused: 'गेम थांबला आहे',
        resume: 'पुढे खेळा',
        restart: 'पुन्हा सुरू करा',
        home: 'होम',
        winner: 'विजेता!',
        congrats: 'अभिनंदन!',
        championSub: 'मॅच जिंकली',
        playAgain: 'पुन्हा खेळा',
        tripleSix: 'सलग तीन ६! टर्न रद्द',
        noMoves: 'चाल उपलब्ध नाही',
        bonusTurn: 'पुन्हा रोल करा!',
        captured: 'कॅप्चर!',
        homeGoal: 'घर गाठले!',
      };
    }
    if (lang === 'hi') {
      return {
        you: 'आप',
        comFull: 'कंप्यूटर',
        comShort: 'कंप्यूटर',
        pPrefix: 'खिलाड़ी',
        paused: 'गेम रुका है',
        resume: 'जारी रखें',
        restart: 'फिर से शुरू करें',
        home: 'होम',
        winner: 'विजेता!',
        congrats: 'बधाई हो!',
        championSub: 'मैच जीते',
        playAgain: 'फिर खेलें',
        tripleSix: 'लगातार तीन 6! टर्न रद्द',
        noMoves: 'कोई चाल नहीं',
        bonusTurn: 'फिर से रोल करें!',
        captured: 'कैप्चर!',
        homeGoal: 'घर पहुँचे!',
      };
    }
    return {
      you: 'You',
      comFull: 'Computer',
      comShort: 'Com',
      pPrefix: 'Player',
      paused: 'GAME PAUSED',
      resume: 'RESUME',
      restart: 'RESTART',
      home: 'HOME',
      winner: 'VICTORY!',
      congrats: 'CONGRATULATIONS!',
      championSub: 'MATCH CHAMPION',
      playAgain: 'PLAY AGAIN',
      tripleSix: 'Three 6s! Turn skipped',
      noMoves: 'No valid moves',
      bonusTurn: 'Bonus roll!',
      captured: 'CAPTURED!',
      homeGoal: 'HOME!',
    };
  }, [lang]);

  const humanSeat = COLOR_TO_SEAT[offlineConfig.playerColor] ?? 3;
  const oppSeat = OPPOSITE_SEAT[humanSeat] ?? 1;
  const isPassPlay = offlineConfig.playType === 'pass_and_play';

  const buildInitialMatch = useCallback((): LocalMatchState => {
    const seats =
      offlineConfig.playerCount === 2
        ? [
            { seat: humanSeat, name: labels.you, isBot: false },
            { seat: oppSeat, name: isPassPlay ? `${labels.pPrefix} 2` : labels.comFull, isBot: !isPassPlay },
          ]
        : [humanSeat, (humanSeat + 1) % 4, (humanSeat + 2) % 4, (humanSeat + 3) % 4].map((s, idx) => ({
            seat: s,
            name: idx === 0 ? labels.you : isPassPlay ? `${labels.pPrefix} ${idx + 1}` : `Bot ${idx}`,
            isBot: !isPassPlay && idx !== 0,
          }));
    const match = createLocalMatch('classic', seats, 0, 0);
    match.currentSeat = humanSeat;
    return match;
  }, [offlineConfig.playerCount, humanSeat, oppSeat, isPassPlay, labels.you, labels.comFull, labels.pPrefix]);

  const [match, setMatch] = useState<LocalMatchState>(() => buildInitialMatch());
  const [diceDisplay, setDiceDisplay] = useState<number>(6);
  const [rollPhase, setRollPhase] = useState<'idle' | 'tumble' | 'land'>('idle');
  const [landValue, setLandValue] = useState<number>(6);
  const [skipHold, setSkipHold] = useState(false);
  const rolling = rollPhase !== 'idle' || skipHold;
  const [moving, setMoving] = useState(false);
  const [hopInfo, setHopInfo] = useState<HopAnimState | null>(null);
  const [reversingList, setReversingList] = useState<ReverseAnimItem[]>([]);
  const [homeBurst, setHomeBurst] = useState<HomeBurstState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [captureFlash, setCaptureFlash] = useState<{ x: number; y: number } | null>(null);
  const [showWinCard, setShowWinCard] = useState(false);
  const celebScale = useRef(new Animated.Value(0.6)).current;
  const celebOp = useRef(new Animated.Value(0)).current;
  const winCardScale = useRef(new Animated.Value(0.8)).current;
  const winCardOp = useRef(new Animated.Value(0)).current;

  const matchRef = useRef<LocalMatchState>(match);
  matchRef.current = match;
  const mountedRef = useRef(true);
  const statsRecordedRef = useRef(false);
  const capturesRef = useRef(0);
  const killedRef = useRef(0);

  // Pure native-driver GPU animated values (120 FPS, ZERO JS re-renders during animations!)
  const idlePulse = useRef(new Animated.Value(0)).current;
  const pinBob = useRef(new Animated.Value(0)).current;
  const rollProgress = useRef(new Animated.Value(0)).current;
  const landProgress = useRef(new Animated.Value(0)).current;
  const dieLift = useRef(new Animated.Value(0)).current;
  const dieScale = useRef(new Animated.Value(1)).current;
  const dieShadowScale = useRef(new Animated.Value(1)).current;
  const dieShadowOp = useRef(new Animated.Value(0.24)).current;
  const flashScale = useRef(new Animated.Value(0)).current;
  const flashOp = useRef(new Animated.Value(0)).current;
  const clearHomeBurst = useCallback(() => setHomeBurst(null), []);

  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const activeMoveAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  const clearAsync = useCallback(() => {
    timersRef.current.forEach(tId => clearTimeout(tId));
    timersRef.current = [];
    if (activeMoveAnimRef.current) {
      activeMoveAnimRef.current.stop();
      activeMoveAnimRef.current = null;
    }
  }, []);

  const flashToast = useCallback((msg: string, ms = 1150) => {
    setToast(msg);
    const id = setTimeout(() => setToast(null), ms);
    timersRef.current.push(id);
  }, []);

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(idlePulse, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(idlePulse, { toValue: 0, duration: 600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pinBob, { toValue: 1, duration: 480, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pinBob, { toValue: 0, duration: 480, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    pulseLoop.start();
    bobLoop.start();
    return () => {
      pulseLoop.stop();
      bobLoop.stop();
    };
  }, [idlePulse, pinBob]);

  useEffect(() => {
    mountedRef.current = true;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setMenuOpen(o => !o);
      return true;
    });
    return () => {
      mountedRef.current = false;
      sub.remove();
      clearAsync();
    };
  }, [clearAsync]);

  // Responsive board & seamless dock console sizing (BIGGER crisp 3D die filling the tray!)
  const usableH = screenH - insets.top - insets.bottom;
  const boardPx = Math.floor(Math.min(screenW - 20, usableH * 0.58, 408));
  const cellPx = boardPx / 15;
  const pinSize = Math.round(cellPx * 1.48);

  const dockW = Math.min(screenW - 6, 460);
  const dockH = Math.round(dockW * DOCK_ASPECT);
  const dockPadBottom = Math.max(insets.bottom, 8) + 4;
  // Center blush-pink tray inside dock_console_pro.webp is [890..1270] / 2160 x [48..384] / 432
  const trayW = Math.round(dockW * (380 / 2160));
  const trayH = Math.round(dockH * (336 / 432));
  const dieFrame = Math.min(trayW, trayH);
  // Sprite canvases have generous margin so angled 3D cube corners NEVER clip when zooming!
  // dieLandWin matches dieRestSize exactly so frame 4 of die_land -> die_3d rest is 100% seamless!
  const dieSheetWin = Math.round(dieFrame * 1.24);
  const dieRestSize = Math.round(dieFrame * 1.20);
  const sheetRanges = useMemo(() => buildSteppedSheetRanges(dieSheetWin), [dieSheetWin]);
  const landRanges = useMemo(() => buildLandStripRanges(dieRestSize), [dieRestSize]);
  const sheetX = useMemo(
    () => rollProgress.interpolate({ inputRange: sheetRanges.input, outputRange: sheetRanges.outX }),
    [rollProgress, sheetRanges],
  );
  const sheetY = useMemo(
    () => rollProgress.interpolate({ inputRange: sheetRanges.input, outputRange: sheetRanges.outY }),
    [rollProgress, sheetRanges],
  );
  const landX = useMemo(
    () => landProgress.interpolate({ inputRange: landRanges.input, outputRange: landRanges.outX }),
    [landProgress, landRanges],
  );

  // Record finished match stats once & run 3.4s full-screen firework celebration before Victory card!
  useEffect(() => {
    if (match.phase !== 'finished') {
      setShowWinCard(false);
      return;
    }
    if (!statsRecordedRef.current) {
      statsRecordedRef.current = true;
      const rankings = getLocalRankings(match);
      const me = rankings.find(r => r.seat === humanSeat);
      recordMatchStats({
        matchId: `comp_${Date.now()}`,
        mode: isPassPlay ? 'pass_and_play' : 'vs_computer',
        won: (me?.rank ?? 2) === 1,
        rank: me?.rank ?? rankings.length,
        tokensCaptured: capturesRef.current,
        tokensKilled: killedRef.current,
        prizeCoins: 0,
      });
    }

    setShowWinCard(false);
    celebScale.setValue(0.55);
    celebOp.setValue(0);
    winCardScale.setValue(0.82);
    winCardOp.setValue(0);

    Animated.parallel([
      Animated.spring(celebScale, { toValue: 1, tension: 110, friction: 8, useNativeDriver: true }),
      Animated.timing(celebOp, { toValue: 1, duration: 420, useNativeDriver: true }),
    ]).start();

    const revealTimer = setTimeout(() => {
      if (!mountedRef.current) {
        return;
      }
      setShowWinCard(true);
      Animated.parallel([
        Animated.spring(winCardScale, { toValue: 1, tension: 120, friction: 9, useNativeDriver: true }),
        Animated.timing(winCardOp, { toValue: 1, duration: 360, useNativeDriver: true }),
      ]).start();
    }, 3400);

    return () => clearTimeout(revealTimer);
  }, [match.phase, match, humanSeat, isPassPlay, recordMatchStats, celebScale, celebOp, winCardScale, winCardOp]);

  const executeMove = useCallback(
    (tokenId: number) => {
      const cur = matchRef.current;
      if (moving || rolling || cur.phase !== 'awaiting_move') {
        return;
      }
      if (!cur.legalMoves.includes(tokenId)) {
        return;
      }
      const seat = cur.currentSeat;
      const player = cur.players.find(p => p.seat === seat);
      if (!player) {
        return;
      }

      const from = player.tokens[tokenId];
      const to = from === -1 ? 0 : from + cur.pendingDice;
      const steps = buildStepPath(from, to);

      // Build ONE continuous native-thread parabolic sin-sampled spline (0 JS bridge stalls, zero apex snap!)
      const startPt = getCellCenter(seat, tokenId, from, cellPx);
      const pts = [startPt, ...steps.map(prog => getCellCenter(seat, tokenId, prog, cellPx))];
      const stepCount = steps.length;
      const jumpPeak = Math.max(9, cellPx * 0.44);

      const linInput: number[] = [];
      const outX: number[] = [];
      const outY: number[] = [];
      for (let i = 0; i <= stepCount; i++) {
        linInput.push(i);
        outX.push(pts[i].x);
        outY.push(pts[i].y);
      }

      const ARC_SAMPLES = 6;
      const arcInput: number[] = [0];
      const liftOut: number[] = [0];
      const shadowOut: number[] = [1];
      const scaleOut: number[] = [1];
      for (let i = 0; i < stepCount; i++) {
        for (let k = 1; k <= ARC_SAMPLES; k++) {
          const frac = k / ARC_SAMPLES;
          const arc = Math.sin(frac * Math.PI);
          arcInput.push(i + frac);
          liftOut.push(-jumpPeak * arc);
          shadowOut.push(1 - 0.36 * arc);
          scaleOut.push(1 + 0.11 * arc);
        }
      }

      const hopT = new Animated.Value(0);
      setMoving(true);
      setHopInfo({
        seat,
        tokenId,
        x: hopT.interpolate({ inputRange: linInput, outputRange: outX }),
        y: hopT.interpolate({ inputRange: linInput, outputRange: outY }),
        lift: hopT.interpolate({ inputRange: arcInput, outputRange: liftOut }),
        shadowScale: hopT.interpolate({ inputRange: arcInput, outputRange: shadowOut }),
        scale: hopT.interpolate({ inputRange: arcInput, outputRange: scaleOut }),
      });

      const hopAnim = Animated.timing(hopT, {
        toValue: stepCount,
        duration: Math.max(165, stepCount * 155),
        easing: stepCount === 1 ? Easing.inOut(Easing.sin) : Easing.linear,
        useNativeDriver: true,
      });
      activeMoveAnimRef.current = hopAnim;
      hopAnim.start(({ finished }) => {
        activeMoveAnimRef.current = null;
        if (!finished || !mountedRef.current) {
          return;
        }
        const next = cloneLocalState(matchRef.current);
        const res = applyLocalMove(next, seat, tokenId);

        if (res.captured.length > 0) {
          if (seat === humanSeat) {
            capturesRef.current += res.captured.length;
          }
          if (res.captured.some(c => c.seat === humanSeat)) {
            killedRef.current += res.captured.filter(c => c.seat === humanSeat).length;
          }

          // 1. Show hit shockwave, buzz, and leave attacker seated on the capture square
          const hitPt = getCellCenter(seat, tokenId, res.toProgress, cellPx);
          setCaptureFlash(hitPt);
          flashScale.setValue(0.32);
          flashOp.setValue(1);
          Animated.parallel([
            Animated.timing(flashScale, { toValue: 2.5, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
            Animated.timing(flashOp, { toValue: 0, duration: 420, useNativeDriver: true }),
          ]).start(() => {
            if (mountedRef.current) {
              setCaptureFlash(null);
            }
          });
          flashToast(labels.captured, 1250);
          safeVibrate(58, settings.vibration_enabled);

          // 2. Build ONE continuous distance-proportional native-thread spline per captured pin!
          //    (ZERO JS bridge round-trips across all 50+ squares -> buttery 120 FPS reverse!)
          const revAnimSpecs = res.captured.map(cap => {
            const p0 = getCellCenter(cap.seat, cap.tokenId, cap.fromProgress, cellPx);
            const revSteps = buildReversePath(cap.fromProgress);
            const rPts = [p0, ...revSteps.map(prog => getCellCenter(cap.seat, cap.tokenId, prog, cellPx))];
            const distIn: number[] = [0];
            const rx: number[] = [rPts[0].x];
            const ry: number[] = [rPts[0].y];
            let totalDist = 0;
            for (let i = 1; i < rPts.length; i++) {
              const dx = rPts[i].x - rPts[i - 1].x;
              const dy = rPts[i].y - rPts[i - 1].y;
              totalDist += Math.max(0.5, Math.sqrt(dx * dx + dy * dy));
              distIn.push(totalDist);
              rx.push(rPts[i].x);
              ry.push(rPts[i].y);
            }

            const revT = new Animated.Value(0);
            const liftPeak = Math.max(6, cellPx * 0.26);
            const duration = Math.max(540, Math.min(980, Math.round((totalDist / cellPx) * 30)));
            const revLiftIn: number[] = [];
            const revLiftOut: number[] = [];
            for (let k = 0; k <= 6; k++) {
              const f = k / 6;
              revLiftIn.push(totalDist * f);
              revLiftOut.push(-liftPeak * Math.sin(f * Math.PI));
            }
            return {
              item: {
                key: `${cap.seat}_${cap.tokenId}`,
                seat: cap.seat,
                tokenId: cap.tokenId,
                x: revT.interpolate({ inputRange: distIn, outputRange: rx }),
                y: revT.interpolate({ inputRange: distIn, outputRange: ry }),
                lift: revT.interpolate({ inputRange: revLiftIn, outputRange: revLiftOut }),
              } as ReverseAnimItem,
              anim: Animated.timing(revT, {
                toValue: totalDist,
                duration,
                easing: Easing.inOut(Easing.sin),
                useNativeDriver: true,
              }),
            };
          });

          setHopInfo(null);
          setReversingList(revAnimSpecs.map(s => s.item));
          setMatch(next);

          // Brief dramatic hit-stop pause (95ms), then silky reverse glide all the way back to yard!
          const hitDelay = setTimeout(() => {
            if (!mountedRef.current) {
              return;
            }
            const revGroup = Animated.parallel(revAnimSpecs.map(s => s.anim));
            activeMoveAnimRef.current = revGroup;
            revGroup.start(({ finished: revDone }) => {
              activeMoveAnimRef.current = null;
              if (!revDone || !mountedRef.current) {
                return;
              }
              setReversingList([]);
              setMoving(false);
              if (res.extraTurn && !next.players.find(p => p.seat === seat)?.is_bot) {
                flashToast(labels.bonusTurn, 850);
              }
            });
          }, 95);
          timersRef.current.push(hitDelay);
          return;
        }

        if (res.reachedHome) {
          const hitPt = getCellCenter(seat, tokenId, res.toProgress, cellPx);
          setHomeBurst({
            key: `hb_${seat}_${tokenId}_${Date.now()}`,
            x: hitPt.x,
            y: hitPt.y,
            color: SEAT_HEX[seat] ?? '#FFE066',
          });
          flashToast(labels.homeGoal, 1300);
          safeVibrate(46, settings.vibration_enabled);
        } else if (res.extraTurn && !next.players.find(p => p.seat === seat)?.is_bot) {
          flashToast(labels.bonusTurn, 850);
          safeVibrate(16, settings.vibration_enabled);
        } else {
          safeVibrate(14, settings.vibration_enabled);
        }

        setHopInfo(null);
        setMoving(false);
        setMatch(next);
      });
    },
    [
      moving,
      rolling,
      cellPx,
      humanSeat,
      flashScale,
      flashOp,
      flashToast,
      labels.captured,
      labels.homeGoal,
      labels.bonusTurn,
      settings.vibration_enabled,
    ],
  );

  // 2-Phase Native-Thread 3D Dice Roll (ZERO mismatch ever!):
  //   Phase 1 (0 -> 430ms): Zoom-IN up out of tray while tumbling fast in rounded 3D
  //   Phase 2 (430 -> 750ms): Zoom-OUT down into tray tilting straight onto EXACT rolled number (1..6)!
  const executeRoll = useCallback(() => {
    const cur = matchRef.current;
    if (rolling || moving || cur.phase !== 'awaiting_roll') {
      return;
    }

    const finalValue = rollDieValue();
    setLandValue(finalValue);
    setDiceDisplay(finalValue);
    setRollPhase('tumble');
    safeVibrate(18, settings.vibration_enabled);

    rollProgress.setValue(0);
    landProgress.setValue(0);
    dieLift.setValue(0);
    dieScale.setValue(1);
    dieShadowScale.setValue(1);
    dieShadowOp.setValue(0.24);

    // Phase 1: Slightly shorter crisp zoom-in & continuous rounded 3D tumble (0 -> 310ms)
    // so the die settles onto its EXACT rolled face slightly earlier & feels smoother!
    Animated.parallel([
      Animated.timing(rollProgress, {
        toValue: ROLL_FRAMES - 0.01,
        duration: 310,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
      Animated.timing(dieLift, {
        toValue: -22,
        duration: 310,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(dieScale, {
        toValue: 1.44,
        duration: 310,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(dieShadowScale, {
        toValue: 0.64,
        duration: 310,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(dieShadowOp, {
        toValue: 0.10,
        duration: 310,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (!finished || !mountedRef.current) {
        return;
      }

      // Phase 2: Earlier, calmer tilt straight onto the EXACT rolled face while zooming down (380ms)!
      setRollPhase('land');
      Animated.parallel([
        Animated.timing(landProgress, {
          toValue: LAND_FRAMES - 0.01,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(dieLift, {
          toValue: 0,
          duration: 380,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(dieScale, {
          toValue: 1,
          duration: 380,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(dieShadowScale, {
          toValue: 1,
          duration: 380,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(dieShadowOp, {
          toValue: 0.24,
          duration: 380,
          useNativeDriver: true,
        }),
      ]).start(({ finished: landDone }) => {
        if (!landDone || !mountedRef.current) {
          return;
        }
        const next = cloneLocalState(matchRef.current);
        const res = applyLocalRoll(next, next.currentSeat, finalValue);

        // Lock exact rolled face visibly before switching die color on auto-skip / triple-6!
        if (res.tripleSixPenalty || res.autoSkip) {
          setRollPhase('idle');
          setSkipHold(true);
          flashToast(res.tripleSixPenalty ? labels.tripleSix : labels.noMoves, 1150);
          const holdId = setTimeout(() => {
            if (!mountedRef.current) {
              return;
            }
            setSkipHold(false);
            setMatch(next);
          }, 680);
          timersRef.current.push(holdId);
          return;
        }

        setRollPhase('idle');
        setMatch(next);

        const curPlayer = next.players.find(p => p.seat === next.currentSeat);
        if (curPlayer && !curPlayer.is_bot && res.legalMoves.length === 1) {
          const autoId = res.legalMoves[0];
          const tId = setTimeout(() => executeMove(autoId), 420);
          timersRef.current.push(tId);
        }
      });
    });
  }, [
    rolling,
    moving,
    rollProgress,
    landProgress,
    dieLift,
    dieScale,
    dieShadowScale,
    dieShadowOp,
    settings.vibration_enabled,
    flashToast,
    labels.tripleSix,
    labels.noMoves,
    executeMove,
  ]);

  // Bot AI automatic turn driver
  useEffect(() => {
    if (menuOpen || match.phase === 'finished' || rolling || moving) {
      return;
    }
    const activePlayer = match.players.find(p => p.seat === match.currentSeat);
    if (!activePlayer?.is_bot) {
      return;
    }
    if (match.phase === 'awaiting_roll') {
      const id = setTimeout(() => executeRoll(), 520);
      timersRef.current.push(id);
      return () => clearTimeout(id);
    }
    if (match.phase === 'awaiting_move' && match.legalMoves.length > 0) {
      const pick = chooseBotMove(match) ?? match.legalMoves[0];
      const id = setTimeout(() => executeMove(pick), 500);
      timersRef.current.push(id);
      return () => clearTimeout(id);
    }
  }, [match, menuOpen, rolling, moving, executeRoll, executeMove]);

  const handleRestart = () => {
    clearAsync();
    statsRecordedRef.current = false;
    capturesRef.current = 0;
    killedRef.current = 0;
    setMatch(buildInitialMatch());
    setDiceDisplay(6);
    setLandValue(6);
    setRollPhase('idle');
    setSkipHold(false);
    setMoving(false);
    setHopInfo(null);
    setReversingList([]);
    setHomeBurst(null);
    setShowWinCard(false);
    setMenuOpen(false);
  };

  // Mask out any token currently hopping or reversing back from a capture!
  const reversingKeys = useMemo(() => new Set(reversingList.map(r => r.key)), [reversingList]);

  // Group stationary pins neatly with zero ×N stack tags
  const groupedTokens = useMemo(() => {
    const groups = new Map<string, { seat: number; tokenId: number; progress: number; x: number; y: number }[]>();
    match.players.forEach(p => {
      p.tokens.forEach((prog, tokId) => {
        if (hopInfo && hopInfo.seat === p.seat && hopInfo.tokenId === tokId) {
          return;
        }
        if (reversingKeys.has(`${p.seat}_${tokId}`)) {
          return;
        }
        const pt = getCellCenter(p.seat, tokId, prog, cellPx);
        const key = prog <= -1 ? `base_${p.seat}_${tokId}` : `${Math.round(pt.x)}_${Math.round(pt.y)}`;
        const arr = groups.get(key) ?? [];
        arr.push({ seat: p.seat, tokenId: tokId, progress: prog, x: pt.x, y: pt.y });
        groups.set(key, arr);
      });
    });
    return Array.from(groups.values());
  }, [match.players, hopInfo, reversingKeys, cellPx]);

  const activeSeat = match.currentSeat;
  const activeMeta = SEAT_META[activeSeat] ?? SEAT_META[3];
  const activePlayer = match.players.find(p => p.seat === activeSeat);
  const canHumanRoll = !activePlayer?.is_bot && match.phase === 'awaiting_roll' && !rolling && !moving;

  const readyDieScale = idlePulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const activePinBobY = pinBob.interpolate({ inputRange: [0, 1], outputRange: [0, -3.5] });
  const activeDockRingOp = idlePulse.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] });

  const leftPlayer = match.players.find(p => p.seat === humanSeat) ?? match.players[0];
  const rightPlayer = match.players.find(p => p.seat === oppSeat) ?? match.players[1] ?? match.players[0];
  const leftMeta = SEAT_META[leftPlayer.seat];
  const rightMeta = SEAT_META[rightPlayer.seat];
  const isRightTurn = activeSeat !== leftPlayer.seat;
  const rightShownPlayer =
    match.players.length > 2 && isRightTurn ? activePlayer ?? rightPlayer : rightPlayer;
  const rightShownMeta = SEAT_META[rightShownPlayer.seat] ?? rightMeta;
  const rightLabel =
    match.players.length > 2 && isRightTurn && rightShownPlayer.seat !== rightPlayer.seat
      ? rightShownPlayer.name
      : isPassPlay
        ? rightPlayer.name
        : labels.comShort;

  const bgSource = offlineConfig.themeId === 'nature' ? THEME_NATURE_BG : HOME_BG;
  const bgTint =
    offlineConfig.themeId === 'royal'
      ? 'rgba(52, 14, 86, 0.48)'
      : offlineConfig.themeId === 'emerald'
        ? 'rgba(6, 56, 38, 0.48)'
        : offlineConfig.themeId === 'nature'
          ? 'rgba(6, 26, 16, 0.44)'
          : 'rgba(4, 18, 48, 0.22)';

  const shownDiceVal =
    match.phase === 'awaiting_move' && match.pendingDice > 0 ? match.pendingDice : diceDisplay;

  const rankings = match.phase === 'finished' ? getLocalRankings(match) : [];
  const winnerSeat = rankings[0]?.seat ?? humanSeat;
  const winnerMeta = SEAT_META[winnerSeat] ?? SEAT_META[3];

  return (
    <View style={styles.root}>
      {/* Previous Dark Patterned Ludo Wallpaper */}
      <Image pointerEvents="none" source={bgSource} resizeMode="cover" style={styles.fullBg} />
      <View pointerEvents="none" style={[styles.fullBg, { backgroundColor: bgTint }]} />

      {/* Center 2x Anti-Aliased Classic 15x15 Board */}
      <View style={[styles.boardArea, { paddingTop: Math.max(insets.top, 8) }]}>
        <View style={[styles.boardWrap, { width: boardPx, height: boardPx }]}>
          <Image source={BOARD_PRO_CLASSIC} resizeMode="contain" style={styles.boardImg} />

          {/* Clean White Yard Player Names */}
          {[
            { seat: 0, left: 0, top: cellPx * 0.12, width: 6 * cellPx },
            { seat: 1, left: 9 * cellPx, top: cellPx * 0.12, width: 6 * cellPx },
            { seat: 3, left: 0, top: 14.22 * cellPx, width: 6 * cellPx },
            { seat: 2, left: 9 * cellPx, top: 14.22 * cellPx, width: 6 * cellPx },
          ].map(({ seat, left, top, width }) => {
            const p = match.players.find(pl => pl.seat === seat);
            if (!p) {
              return null;
            }
            return (
              <View key={`yl-${seat}`} pointerEvents="none" style={[styles.yardLabelWrap, { left, top, width }]}>
                <Text numberOfLines={1} style={styles.yardLabelTxt}>
                  {p.name}
                </Text>
              </View>
            );
          })}

          {/* Capture / Home Shockwave */}
          {captureFlash ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.captureRing,
                {
                  left: captureFlash.x - 18,
                  top: captureFlash.y - 18,
                  opacity: flashOp,
                  transform: [{ scale: flashScale }],
                },
              ]}
            />
          ) : null}

          {/* Razor-Sharp Pin Stack: Dashed Rotating Ring (when movable) + Universal Maroon Stand Ring + Glossy Pin */}
          {groupedTokens.map(group => {
            const count = group.length;
            return group.map((tok, gIdx) => {
              const meta = SEAT_META[tok.seat];
              const tokPlayer = match.players.find(p => p.seat === tok.seat);
              const isActiveTurnLegal =
                !moving &&
                !rolling &&
                match.phase === 'awaiting_move' &&
                tok.seat === match.currentSeat &&
                match.legalMoves.includes(tok.tokenId);
              const isTappable = isActiveTurnLegal && !tokPlayer?.is_bot;

              const fanSpread = count > 1 ? (gIdx - (count - 1) / 2) * (cellPx * 0.28) : 0;
              const drawSize = count > 1 ? pinSize * 0.88 : pinSize;
              const footX = tok.x + fanSpread;
              const footY = tok.y;
              const standSize = cellPx * 0.86;
              const selSize = cellPx * 1.00;

              return (
                <React.Fragment key={`p-${tok.seat}-${tok.tokenId}`}>
                  {isActiveTurnLegal ? (
                    <WheelRing size={selSize} footX={footX} footY={footY} />
                  ) : null}

                  {/* Anti-aliased pre-rendered solid maroon stand ring (EXACT concentric center!) */}
                  <Image
                    pointerEvents="none"
                    source={PIN_STAND_MAROON}
                    resizeMode="contain"
                    style={{
                      position: 'absolute',
                      width: standSize,
                      height: standSize,
                      left: footX - standSize / 2,
                      top: footY - standSize * 0.50,
                      zIndex: 12,
                    }}
                  />

                  <Pressable
                    disabled={!isTappable}
                    onPress={() => executeMove(tok.tokenId)}
                    hitSlop={isTappable ? 12 : 0}
                    style={[
                      styles.pinPress,
                      {
                        left: footX - drawSize / 2,
                        top: footY - drawSize * 0.84,
                        width: drawSize,
                        height: drawSize,
                        zIndex: isActiveTurnLegal ? 45 + Math.round(footY) : 20 + Math.round(footY) + gIdx,
                      },
                    ]}>
                    <Animated.View
                      style={
                        isActiveTurnLegal
                          ? { transform: [{ translateY: activePinBobY }] }
                          : undefined
                      }>
                      <Image source={meta.pin} resizeMode="contain" style={{ width: drawSize, height: drawSize }} />
                    </Animated.View>
                  </Pressable>
                </React.Fragment>
              );
            });
          })}

          {/* Single-Spline Smooth Native-Thread Hopping Pin + Ground Shadow + Stand Ring */}
          {hopInfo ? (
            <>
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: cellPx * 0.86,
                  height: cellPx * 0.86,
                  marginLeft: -(cellPx * 0.43),
                  marginTop: -(cellPx * 0.43),
                  zIndex: 66,
                  transform: [
                    { translateX: hopInfo.x },
                    { translateY: hopInfo.y },
                    { scale: hopInfo.shadowScale },
                  ],
                }}>
                <Image
                  source={PIN_STAND_MAROON}
                  resizeMode="contain"
                  style={{ width: cellPx * 0.86, height: cellPx * 0.86, opacity: 0.72 }}
                />
              </Animated.View>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.hopPin,
                  {
                    width: pinSize,
                    height: pinSize,
                    marginLeft: -pinSize / 2,
                    marginTop: -pinSize * 0.84,
                    transform: [
                      { translateX: hopInfo.x },
                      { translateY: Animated.add(hopInfo.y, hopInfo.lift) },
                      { scale: hopInfo.scale },
                    ],
                  },
                ]}>
                <Image source={SEAT_META[hopInfo.seat].pin} resizeMode="contain" style={{ width: pinSize, height: pinSize }} />
              </Animated.View>
            </>
          ) : null}

          {/* Home-Goal Sparkle Celebration Burst */}
          {homeBurst ? <HomeCelebration key={homeBurst.key} burst={homeBurst} onDone={clearHomeBurst} /> : null}

          {/* Captured Opponent Pin(s) Reversing Back Smoothly Along the Entire Track to Yard! */}
          {reversingList.map(rev => (
            <React.Fragment key={`rev-${rev.key}`}>
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: cellPx * 0.80,
                  height: cellPx * 0.80,
                  marginLeft: -(cellPx * 0.40),
                  marginTop: -(cellPx * 0.40),
                  zIndex: 62,
                  transform: [{ translateX: rev.x }, { translateY: rev.y }],
                }}>
                <Image
                  source={PIN_STAND_MAROON}
                  resizeMode="contain"
                  style={{ width: cellPx * 0.80, height: cellPx * 0.80, opacity: 0.85 }}
                />
              </Animated.View>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.hopPin,
                  {
                    width: pinSize,
                    height: pinSize,
                    marginLeft: -pinSize / 2,
                    marginTop: -pinSize * 0.84,
                    zIndex: 68,
                    transform: [
                      { translateX: rev.x },
                      { translateY: Animated.add(rev.y, rev.lift) },
                      { scale: 1.04 },
                    ],
                  },
                ]}>
                <Image source={SEAT_META[rev.seat].pin} resizeMode="contain" style={{ width: pinSize, height: pinSize }} />
              </Animated.View>
            </React.Fragment>
          ))}
        </View>

        {toast ? (
          <View style={styles.toastWrap}>
            <Text style={styles.toastTxt}>{toast}</Text>
          </View>
        ) : null}
      </View>

      {/* Compact Gold Menu Button Above Left Wing of Dock */}
      <Pressable
        onPress={() => setMenuOpen(true)}
        hitSlop={12}
        accessibilityLabel="Game menu"
        style={({ pressed }) => [
          styles.menuBtn,
          { bottom: dockPadBottom + dockH + 10 },
          pressed && styles.pressed,
        ]}>
        <View style={styles.menuLine} />
        <View style={styles.menuLine} />
        <View style={styles.menuLine} />
      </Pressable>

      {/* Seamless Single-Texture Stepped Bottom Console Dock (dock_console_pro.webp) */}
      <View style={[styles.dockWrap, { paddingBottom: dockPadBottom }]}>
        <View style={{ width: dockW, height: dockH, position: 'relative' }}>
          {/* Single razor-sharp 2x AA console background image */}
          <Image pointerEvents="none" source={DOCK_CONSOLE_PRO} resizeMode="contain" style={styles.dockBgImg} />

          {/* Left Active Pin (bigger & properly centered on turn!) + Recessed Dark-Navy Name Well */}
          <Pressable
            disabled={!canHumanRoll || isRightTurn}
            onPress={executeRoll}
            hitSlop={8}
            style={[
              styles.dockWingPin,
              { left: dockW * 0.022, top: dockH * 0.14, width: dockW * 0.108, height: dockH * 0.72 },
            ]}>
            {!isRightTurn ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.activeHaloCircle,
                  {
                    width: Math.round(dockH * 0.62),
                    height: Math.round(dockH * 0.62),
                    opacity: activeDockRingOp,
                  },
                ]}
              />
            ) : null}
            <Image
              source={leftMeta.pin}
              resizeMode="contain"
              style={[
                styles.dockPinImg,
                !isRightTurn ? styles.dockPinActive : styles.dockPinIdle,
              ]}
            />
          </Pressable>
          <View
            pointerEvents="none"
            style={[
              styles.dockNameSlot,
              { left: dockW * 0.130, top: dockH * 0.24, width: dockW * 0.256, height: dockH * 0.52 },
            ]}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.dockName}>
              {leftPlayer.name}
            </Text>
          </View>

          {/* Right Recessed Dark-Navy Name Well + Active Pin (bigger & properly centered on turn!) */}
          <View
            pointerEvents="none"
            style={[
              styles.dockNameSlot,
              { left: dockW * 0.614, top: dockH * 0.24, width: dockW * 0.256, height: dockH * 0.52 },
            ]}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.dockName}>
              {rightLabel}
            </Text>
          </View>
          <View
            pointerEvents="none"
            style={[
              styles.dockWingPin,
              { right: dockW * 0.022, top: dockH * 0.14, width: dockW * 0.108, height: dockH * 0.72 },
            ]}>
            {isRightTurn ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.activeHaloCircle,
                  {
                    width: Math.round(dockH * 0.62),
                    height: Math.round(dockH * 0.62),
                    opacity: activeDockRingOp,
                  },
                ]}
              />
            ) : null}
            <Image
              source={rightShownMeta.pin}
              resizeMode="contain"
              style={[
                styles.dockPinImg,
                isRightTurn ? styles.dockPinActive : styles.dockPinIdle,
              ]}
            />
          </View>

          {/* Center 120 FPS BIG GPU Sprite-Sheet 3D Tumbling Die */}
          <Pressable
            disabled={!canHumanRoll}
            onPress={executeRoll}
            hitSlop={10}
            style={[
              styles.centerDieHitbox,
              {
                left: (dockW - trayW) / 2,
                top: (dockH - trayH) / 2,
                width: trayW,
                height: trayH,
              },
            ]}>
            {/* Subtle grounded 3D contact shadow inside tray (shrinks & softens on zoom-in!) */}
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                bottom: Math.round(trayH * 0.14),
                width: Math.round(dieFrame * 0.64),
                height: Math.round(dieFrame * 0.18),
                borderRadius: 999,
                backgroundColor: '#3B0F1A',
                opacity: dieShadowOp,
                transform: [{ scale: dieShadowScale }],
              }}
            />
            <Animated.View
              style={{
                width: dieSheetWin,
                height: dieSheetWin,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'visible',
                transform: [
                  { translateY: dieLift },
                  { scale: rollPhase !== 'idle' ? dieScale : canHumanRoll ? readyDieScale : 1 },
                ],
              }}>
              {rollPhase === 'tumble' ? (
                <View style={{ width: dieSheetWin, height: dieSheetWin, overflow: 'hidden' }}>
                  <Animated.Image
                    source={DIE_SHEETS[activeMeta.key]}
                    fadeDuration={0}
                    style={{
                      width: dieSheetWin * ROLL_COLS,
                      height: dieSheetWin * ROLL_COLS,
                      transform: [{ translateX: sheetX }, { translateY: sheetY }],
                    }}
                  />
                </View>
              ) : rollPhase === 'land' ? (
                <View style={{ width: dieRestSize, height: dieRestSize, overflow: 'hidden' }}>
                  <Animated.Image
                    source={DIE_LAND[activeMeta.key][Math.max(0, Math.min(5, landValue - 1))]}
                    fadeDuration={0}
                    style={{
                      width: dieRestSize * LAND_FRAMES,
                      height: dieRestSize,
                      transform: [{ translateX: landX }],
                    }}
                  />
                </View>
              ) : (
                <Image
                  source={DIE_REST[activeMeta.key][Math.max(0, Math.min(5, shownDiceVal - 1))]}
                  resizeMode="contain"
                  fadeDuration={0}
                  style={{ width: dieRestSize, height: dieRestSize }}
                />
              )}
            </Animated.View>
          </Pressable>
        </View>
      </View>

      {/* Pause / Exit Menu Modal */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.dialogTitle}>{labels.paused}</Text>
            <Pressable onPress={() => setMenuOpen(false)} style={[styles.dialogBtn, styles.dialogBtnBlue]}>
              <Text style={styles.dialogBtnTxt}>{labels.resume}</Text>
            </Pressable>
            <Pressable onPress={handleRestart} style={[styles.dialogBtn, styles.dialogBtnGold]}>
              <Text style={[styles.dialogBtnTxt, { color: '#3B1700' }]}>{labels.restart}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                clearAsync();
                setMenuOpen(false);
                setScreen('lobby');
              }}
              style={[styles.dialogBtn, styles.dialogBtnRed]}>
              <Text style={styles.dialogBtnTxt}>{labels.home}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Full-Screen Realistic Skyblasters Celebration (3.4s) -> Royal Golden Victory Card */}
      <Modal visible={match.phase === 'finished'} transparent animationType="fade">
        <View style={[styles.modalBackdrop, { backgroundColor: 'rgba(2, 8, 22, 0.80)' }]}>
          <VictorySkyblasters
            visible={match.phase === 'finished'}
            screenW={screenW}
            screenH={screenH}
          />

          {!showWinCard ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.celebStage,
                { opacity: celebOp, transform: [{ scale: celebScale }] },
              ]}>
              <Image source={FW_GLOW} resizeMode="contain" style={styles.celebGlow} />
              <Image source={VICTORY_CROWN} resizeMode="contain" style={styles.celebCrown} />
              <Text style={styles.celebTitle}>{labels.congrats}</Text>
              <View style={styles.celebWinnerPill}>
                <Image source={winnerMeta.pin} resizeMode="contain" style={styles.celebPin} />
                <Text style={styles.celebWinnerName}>{rankings[0]?.name ?? labels.you}</Text>
              </View>
            </Animated.View>
          ) : (
            <Animated.View
              style={[
                styles.victoryShell,
                { opacity: winCardOp, transform: [{ scale: winCardScale }] },
              ]}>
              {/* Floating 3D Royal Golden Crown overlapping top arch with warm bloom */}
              <View pointerEvents="none" style={styles.victoryCrownAnchor}>
                <Image source={FW_GLOW} resizeMode="contain" style={styles.cardCrownGlow} />
                <Image source={VICTORY_CROWN} resizeMode="contain" style={styles.cardCrownImg} />
              </View>

              <View style={styles.victoryCardOuter}>
                <View style={styles.victoryCardInner}>
                  {/* Subtle top glass sheen bar */}
                  <View pointerEvents="none" style={styles.victorySheen} />

                  {/* Stylish Gold Ribbon Headline */}
                  <View style={styles.congratsBanner}>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.congratsBannerTxt}>
                      {labels.congrats}
                    </Text>
                  </View>

                  <Text style={styles.championSubTxt}>
                    ★ {rankings[0]?.name ?? labels.you} — {labels.championSub} ★
                  </Text>

                  {/* Winner Medallion Pedestal */}
                  <View style={styles.winnerMedallion}>
                    <Image source={FW_GLOW} resizeMode="contain" style={styles.medallionGlow} />
                    <Image source={winnerMeta.pin} resizeMode="contain" style={styles.medallionPin} />
                  </View>

                  <View style={styles.goldDivider} />

                  {/* Sleek Rankings Podium */}
                  <View style={styles.rankList}>
                    {rankings.map(r => {
                      const isFirst = r.rank === 1;
                      return (
                        <View
                          key={r.seat}
                          style={[styles.rankRow, isFirst && styles.rankRowWinner]}>
                          <View style={[styles.rankBadge, isFirst && styles.rankBadgeWinner]}>
                            <Text
                              style={[
                                styles.rankNum,
                                { color: isFirst ? '#3B1700' : RANK_COLORS[r.rank - 1] ?? '#CBD5E1' },
                              ]}>
                              #{r.rank}
                            </Text>
                          </View>
                          <Image source={SEAT_META[r.seat].pin} resizeMode="contain" style={styles.rankPin} />
                          <Text numberOfLines={1} style={[styles.rankName, isFirst && styles.rankNameWinner]}>
                            {r.name}
                          </Text>
                          {isFirst ? (
                            <Image source={VICTORY_CROWN} resizeMode="contain" style={styles.miniRowCrown} />
                          ) : null}
                        </View>
                      );
                    })}
                  </View>

                  {/* Sleek Compact Side-by-Side Pill Buttons (uniform borders, ZERO half-border!) */}
                  <View style={styles.victoryBtnRow}>
                    <Pressable
                      onPress={handleRestart}
                      style={({ pressed }) => [styles.proBtnGold, pressed && styles.pressed]}>
                      <View pointerEvents="none" style={styles.proBtnSheen} />
                      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.proBtnGoldTxt}>
                        {labels.playAgain}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        clearAsync();
                        setScreen('lobby');
                      }}
                      style={({ pressed }) => [styles.proBtnBlue, pressed && styles.pressed]}>
                      <View pointerEvents="none" style={styles.proBtnSheenBlue} />
                      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.proBtnBlueTxt}>
                        {labels.home}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </Animated.View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A254E' },
  fullBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  pressed: { transform: [{ scale: 0.94 }], opacity: 0.92 },

  boardArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  boardWrap: { position: 'relative', elevation: 12 },
  boardImg: { width: '100%', height: '100%' },

  yardLabelWrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  yardLabelTxt: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  captureRing: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    zIndex: 60,
  },
  pinPress: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hopPin: { position: 'absolute', left: 0, top: 0, zIndex: 70 },

  toastWrap: {
    position: 'absolute',
    top: 20,
    backgroundColor: 'rgba(6, 26, 66, 0.94)',
    borderWidth: 1.5,
    borderColor: '#F5D247',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 5,
    elevation: 16,
    zIndex: 80,
  },
  toastTxt: { color: '#FFE37A', fontSize: 12.5, fontWeight: '900', letterSpacing: 0.3 },

  menuBtn: {
    position: 'absolute',
    left: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#0A3E86',
    borderWidth: 1.8,
    borderColor: '#F5D247',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2.8,
    elevation: 8,
    zIndex: 30,
  },
  menuLine: { width: 12, height: 2, borderRadius: 1, backgroundColor: '#FFE066' },

  dockWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 25,
  },
  dockBgImg: { width: '100%', height: '100%' },
  dockWingPin: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dockPinImg: { width: '100%', height: '100%', zIndex: 2 },
  dockPinActive: {
    transform: [{ scale: 1.18 }, { translateY: -2 }],
  },
  dockPinIdle: {
    transform: [{ scale: 0.88 }],
    opacity: 0.85,
  },
  activeHaloCircle: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    zIndex: 1,
  },
  dockNameSlot: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  dockName: {
    color: '#F8D14E',
    fontSize: 18.5,
    fontWeight: '900',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.88)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 2,
  },
  centerDieHitbox: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    zIndex: 50,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 10, 26, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 304,
    backgroundColor: '#0A3E86',
    borderWidth: 2,
    borderColor: '#F5D247',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 10,
    elevation: 12,
  },
  dialogTitle: { color: '#FFE066', fontSize: 21, fontWeight: '900', marginBottom: 4 },
  dialogBtn: {
    width: '100%',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#F5D247',
    paddingVertical: 10,
    alignItems: 'center',
  },
  dialogBtnBlue: { backgroundColor: '#1260CC' },
  dialogBtnGold: { backgroundColor: '#F5B82E' },
  dialogBtnRed: { backgroundColor: '#B91C1C' },
  dialogBtnTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', letterSpacing: 0.6 },

  // Stage 1: Full-screen floating fireworks celebration splash (3.4s)
  celebStage: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
    paddingHorizontal: 24,
  },
  celebGlow: {
    position: 'absolute',
    width: 290,
    height: 290,
    tintColor: '#FFD54F',
    opacity: 0.45,
  },
  celebCrown: {
    width: 144,
    height: 102,
    marginBottom: 8,
  },
  celebTitle: {
    color: '#FFE680',
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: 1.6,
    textAlign: 'center',
    textShadowColor: 'rgba(180, 95, 0, 0.95)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 10,
  },
  celebWinnerPill: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(9, 37, 97, 0.88)',
    borderWidth: 2,
    borderColor: '#F5C842',
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 7,
    elevation: 10,
  },
  celebPin: { width: 26, height: 26 },
  celebWinnerName: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.4,
  },

  // Stage 2: Redesigned Flagship Royal Golden Victory Card (compact, sleek, uniform borders!)
  victoryShell: {
    width: '100%',
    maxWidth: 296,
    alignItems: 'center',
    zIndex: 6,
    paddingTop: 46,
  },
  victoryCrownAnchor: {
    position: 'absolute',
    top: -12,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardCrownGlow: {
    position: 'absolute',
    width: 156,
    height: 156,
    tintColor: '#FFD54F',
    opacity: 0.45,
  },
  cardCrownImg: {
    width: 108,
    height: 76,
  },
  victoryCardOuter: {
    width: '100%',
    borderRadius: 22,
    padding: 3,
    backgroundColor: '#F5C842',
    borderWidth: 1.5,
    borderColor: '#9A6700',
    elevation: 18,
  },
  victoryCardInner: {
    width: '100%',
    borderRadius: 19,
    backgroundColor: '#0A2E72',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 240, 175, 0.5)',
    paddingTop: 34,
    paddingBottom: 15,
    paddingHorizontal: 15,
    alignItems: 'center',
    overflow: 'hidden',
  },
  victorySheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 66,
    backgroundColor: 'rgba(92, 168, 255, 0.14)',
  },
  congratsBanner: {
    width: '100%',
    borderRadius: 11,
    backgroundColor: '#1246A0',
    borderWidth: 1.5,
    borderColor: '#FFE066',
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignItems: 'center',
    elevation: 4,
  },
  congratsBannerTxt: {
    color: '#FFE680',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.1,
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  championSubTxt: {
    color: '#DCEBFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: 6,
    textTransform: 'uppercase',
  },
  winnerMedallion: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginTop: 9,
    backgroundColor: '#071F50',
    borderWidth: 2,
    borderColor: '#F6CE4B',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  medallionGlow: {
    position: 'absolute',
    width: 84,
    height: 84,
    tintColor: '#FFD54F',
    opacity: 0.34,
  },
  medallionPin: {
    width: 44,
    height: 44,
  },
  goldDivider: {
    width: '84%',
    height: 1.2,
    backgroundColor: 'rgba(245, 200, 66, 0.36)',
    marginVertical: 10,
  },
  rankList: { width: '100%', gap: 6, marginBottom: 12 },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(5, 22, 58, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(130, 178, 240, 0.24)',
    borderRadius: 11,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  rankRowWinner: {
    backgroundColor: 'rgba(245, 196, 56, 0.18)',
    borderColor: '#F6CE4B',
    borderWidth: 1.5,
  },
  rankBadge: {
    width: 28,
    height: 22,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeWinner: {
    backgroundColor: '#F6CE4B',
  },
  rankNum: { fontSize: 12.5, fontWeight: '900' },
  rankPin: { width: 22, height: 22 },
  rankName: { flex: 1, color: '#E2ECFF', fontSize: 13.5, fontWeight: '800' },
  rankNameWinner: { color: '#FFE888', fontWeight: '900' },
  miniRowCrown: { width: 22, height: 15 },
  victoryBtnRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 9,
  },
  proBtnGold: {
    flex: 1,
    borderRadius: 999,
    backgroundColor: '#F5B82E',
    borderWidth: 1.8,
    borderColor: '#FFF0A0',
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    elevation: 5,
  },
  proBtnSheen: {
    position: 'absolute',
    top: 2,
    left: 12,
    right: 12,
    height: 9,
    borderRadius: 99,
    backgroundColor: 'rgba(255, 255, 255, 0.30)',
  },
  proBtnGoldTxt: {
    color: '#3B1700',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  proBtnBlue: {
    flex: 1,
    borderRadius: 999,
    backgroundColor: '#1260CC',
    borderWidth: 1.8,
    borderColor: '#F5C842',
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    elevation: 5,
  },
  proBtnSheenBlue: {
    position: 'absolute',
    top: 2,
    left: 12,
    right: 12,
    height: 9,
    borderRadius: 99,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  proBtnBlueTxt: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
