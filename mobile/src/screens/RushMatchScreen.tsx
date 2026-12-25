import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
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
import {
  applyRushMove,
  applyRushRoll,
  chooseRushBotMove,
  createRushMatch,
  getRushRankings,
  type RushMatchState,
} from '../game/rushEngine';
import { useTranslation } from '../i18n/I18nContext';
import { safeVibrate } from '../utils/haptics';

const HOME_BG = require('../assets/home/ludo_home_bg.webp');
const BG_NATURE_GRASS = require('../assets/themes/bg_nature_grass.webp');
const BOARD_PRO_CLASSIC = require('../assets/themes/board_pro_classic.webp');
const BOARD_NATURE = require('../assets/themes/board_nature.webp');
const YARD_PULSE_SQUARE = require('../assets/themes/yard_pulse_square.webp');
const YARD_PULSE_CIRCLE = require('../assets/themes/yard_pulse_circle.webp');
const PIN_STAND_MAROON = require('../assets/themes/pin_stand_maroon.webp');
const RING_SELECT_DASHED = require('../assets/themes/ring_select_dashed.webp');
const VICTORY_CROWN = require('../assets/themes/victory_crown.webp');
const SCROLL_HEADER_PRO = require('../assets/themes/scroll_header_pro.webp');
const ICON_WIN_BACK = require('../assets/themes/icon_win_back.webp');
const ICON_WIN_HOME = require('../assets/themes/icon_win_home.webp');
const ICON_WIN_SHARE = require('../assets/themes/icon_win_share.webp');
const ICON_WIN_REPLAY = require('../assets/themes/icon_win_replay.webp');
const TOP_COIN_SPARKLE = require('../assets/home/top_coin_sparkle.webp');

type ColorKey = 'red' | 'green' | 'yellow' | 'blue';
type TokenStyle = 'classic' | 'hammer' | 'ninja' | 'mascot';

const PIN_MAP: Record<ColorKey, number> = {
  red: require('../assets/themes/token_pin_red.webp'),
  green: require('../assets/themes/token_pin_green.webp'),
  yellow: require('../assets/themes/token_pin_yellow.webp'),
  blue: require('../assets/themes/token_pin_blue.webp'),
};

const BUG_MAP: Record<ColorKey, number> = {
  red: require('../assets/themes/bug_red.webp'),
  green: require('../assets/themes/bug_green.webp'),
  yellow: require('../assets/themes/bug_yellow.webp'),
  blue: require('../assets/themes/bug_blue.webp'),
};
const BUG_WING_LEFT = require('../assets/themes/bug_wing_left.webp');
const BUG_WING_RIGHT = require('../assets/themes/bug_wing_right.webp');

const HAMMER_MAP: Record<ColorKey, number> = {
  red: require('../assets/themes/token_hammer_red.webp'),
  green: require('../assets/themes/token_hammer_green.webp'),
  yellow: require('../assets/themes/token_hammer_yellow.webp'),
  blue: require('../assets/themes/token_hammer_blue.webp'),
};
const NINJA_MAP: Record<ColorKey, number> = {
  red: require('../assets/themes/token_ninja_red.webp'),
  green: require('../assets/themes/token_ninja_green.webp'),
  yellow: require('../assets/themes/token_ninja_yellow.webp'),
  blue: require('../assets/themes/token_ninja_blue.webp'),
};
const MASCOT_MAP: Record<ColorKey, number> = {
  red: require('../assets/themes/token_mascot_red.webp'),
  green: require('../assets/themes/token_mascot_green.webp'),
  yellow: require('../assets/themes/token_mascot_yellow.webp'),
  blue: require('../assets/themes/token_mascot_blue.webp'),
};

const WIND_SWIRL_RINGS: Record<ColorKey, number> = {
  red: require('../assets/themes/ring_wind_swirl_red.webp'),
  green: require('../assets/themes/ring_wind_swirl_green.webp'),
  yellow: require('../assets/themes/ring_wind_swirl_yellow.webp'),
  blue: require('../assets/themes/ring_wind_swirl_blue.webp'),
};
const HAMMER_THUNDER_RINGS: Record<ColorKey, number> = {
  red: require('../assets/themes/ring_hammer_thunder_red.webp'),
  green: require('../assets/themes/ring_hammer_thunder_green.webp'),
  yellow: require('../assets/themes/ring_hammer_thunder_yellow.webp'),
  blue: require('../assets/themes/ring_hammer_thunder_blue.webp'),
};

const ROLL_FRAMES = 25;
const ROLL_COLS = 5;
const LAND_FRAMES = 5;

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

const SEAT_COLOR: Record<number, ColorKey> = { 0: 'red', 1: 'green', 2: 'yellow', 3: 'blue' };
const COLOR_TO_SEAT: Record<ColorKey, number> = { red: 0, green: 1, yellow: 2, blue: 3 };
const YARD_NESTS: Record<number, readonly [number, number][]> = {
  0: [[2, 2], [2, 4], [4, 2], [4, 4]],
  1: [[2, 11], [2, 13], [4, 11], [4, 13]],
  2: [[11, 11], [11, 13], [13, 11], [13, 13]],
  3: [[11, 2], [11, 4], [13, 2], [13, 4]],
};

const ALL_PAWN_SLOTS: ReadonlyArray<{ seat: number; tokenId: number; key: string }> = [0, 1, 2, 3].flatMap(seat =>
  [0, 1, 2, 3].map(tokenId => ({ seat, tokenId, key: `${seat}_${tokenId}` })),
);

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

/** Compress collinear board steps into corner waypoints for silky native reverse-back glides. */
function compressWaypoints(pts: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  if (pts.length <= 2) {
    return pts;
  }
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const dx1 = b.x - a.x;
    const dy1 = b.y - a.y;
    const dx2 = c.x - b.x;
    const dy2 = c.y - b.y;
    const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
    if (cross > 0.5) {
      out.push(b);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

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

function buildLandRanges(cellSize: number) {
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

const DIE_WIN = 46;
const CACHED_SHEET_RANGES = buildSteppedSheetRanges(DIE_WIN);
const CACHED_LAND_RANGES = buildLandRanges(DIE_WIN);

// Continuous silky endless native loop alternating uniformly light <-> slightly dark on all 4 yards
const YardBorderPulse = React.memo(function YardBorderPulse({
  left,
  top,
  size,
  isNature,
  delayMs,
}: {
  left: number;
  top: number;
  size: number;
  isNature: boolean;
  delayMs: number;
}) {
  const breath = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    const timer = setTimeout(() => {
      breath.setValue(0);
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(breath, {
            toValue: 1,
            duration: 950,
            easing: Easing.inOut(Easing.sin),
            isInteraction: false,
            useNativeDriver: true,
          }),
          Animated.timing(breath, {
            toValue: 0,
            duration: 950,
            easing: Easing.inOut(Easing.sin),
            isInteraction: false,
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
    }, delayMs);
    return () => {
      clearTimeout(timer);
      loop?.stop();
    };
  }, [breath, delayMs]);

  const lightOp = breath.interpolate({ inputRange: [0, 1], outputRange: [0.02, 0.28] });
  const maskSource = isNature ? YARD_PULSE_CIRCLE : YARD_PULSE_SQUARE;

  return (
    <Animated.View
      pointerEvents="none"
      renderToHardwareTextureAndroid
      style={{
        position: 'absolute',
        left,
        top,
        width: size,
        height: size,
        zIndex: 4,
        opacity: lightOp,
      }}>
      <Image source={maskSource} resizeMode="stretch" fadeDuration={0} style={{ width: size, height: size }} />
    </Animated.View>
  );
});

const StaticBoardLayer = React.memo(function StaticBoardLayer({
  isNature,
  cellPx,
  boardTurns,
  name0,
  name1,
  name2,
  name3,
}: {
  isNature: boolean;
  cellPx: number;
  boardTurns: number;
  name0: string;
  name1: string;
  name2: string;
  name3: string;
}) {
  const yardSize = 6 * cellPx;
  const seatNames = [name0, name1, name2, name3];
  const labels = [0, 1, 2, 3].map(seat => {
    const rSeat = (seat + boardTurns) % 4;
    return {
      seat,
      left: rSeat === 0 || rSeat === 3 ? 0 : 9 * cellPx,
      top: rSeat === 0 || rSeat === 1 ? cellPx * 0.12 : 14.22 * cellPx,
      name: seatNames[seat],
    };
  });
  return (
    <>
      <Image
        source={isNature ? BOARD_NATURE : BOARD_PRO_CLASSIC}
        resizeMode="contain"
        fadeDuration={0}
        style={[styles.boardImg, { transform: [{ rotate: `${boardTurns * 90}deg` }] }]}
      />
      <YardBorderPulse left={0} top={0} size={yardSize} isNature={isNature} delayMs={0} />
      <YardBorderPulse left={9 * cellPx} top={0} size={yardSize} isNature={isNature} delayMs={240} />
      <YardBorderPulse left={0} top={9 * cellPx} size={yardSize} isNature={isNature} delayMs={480} />
      <YardBorderPulse left={9 * cellPx} top={9 * cellPx} size={yardSize} isNature={isNature} delayMs={720} />
      {labels.map(y => (
        <View key={`yl-${y.seat}`} pointerEvents="none" style={[styles.yardLabelWrap, { left: y.left, top: y.top, width: yardSize }]}>
          <Text numberOfLines={1} style={styles.yardLabelTxt}>
            {y.name}
          </Text>
        </View>
      ))}
    </>
  );
});

const SpinWheelRing = React.memo(function SpinWheelRing({
  size,
  source,
  anchorY,
  duration = 1200,
}: {
  size: number;
  source: number;
  anchorY: number;
  duration?: number;
}) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    spin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        isInteraction: false,
        useNativeDriver: true,
      }),
      { iterations: -1, resetBeforeIteration: true },
    );
    loop.start();
    return () => loop.stop();
  }, [spin, duration]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View
      pointerEvents="none"
      renderToHardwareTextureAndroid
      style={{
        position: 'absolute',
        width: size,
        height: size,
        left: -size / 2,
        top: anchorY - size * 0.5,
        zIndex: -1,
        transform: [{ rotate }],
      }}>
      <Image source={source} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} />
    </Animated.View>
  );
});

const FlyingBug = React.memo(function FlyingBug({
  source,
  size,
  flying,
}: {
  source: number;
  size: number;
  flying: boolean;
}) {
  const flap = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!flying) {
      flap.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(flap, { toValue: 1, duration: 100, easing: Easing.inOut(Easing.sin), isInteraction: false, useNativeDriver: true }),
        Animated.timing(flap, { toValue: 0, duration: 100, easing: Easing.inOut(Easing.sin), isInteraction: false, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [flying, flap]);
  const wingW = size * 0.88;
  const wingH = size * 0.68;
  const leftRot = flap.interpolate({ inputRange: [0, 1], outputRange: ['-26deg', '18deg'] });
  const rightRot = flap.interpolate({ inputRange: [0, 1], outputRange: ['26deg', '-18deg'] });
  const hoverY = flap.interpolate({ inputRange: [0, 1], outputRange: [0, -3.5] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'visible',
        transform: [{ translateY: hoverY }],
      }}>
      {flying ? (
        <>
          <Animated.Image
            source={BUG_WING_LEFT}
            resizeMode="contain"
            fadeDuration={0}
            style={{ position: 'absolute', width: wingW, height: wingH, left: -wingW * 0.56, top: size * 0.04, transform: [{ rotate: leftRot }] }}
          />
          <Animated.Image
            source={BUG_WING_RIGHT}
            resizeMode="contain"
            fadeDuration={0}
            style={{ position: 'absolute', width: wingW, height: wingH, right: -wingW * 0.56, top: size * 0.04, transform: [{ rotate: rightRot }] }}
          />
        </>
      ) : null}
      <Image source={source} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} />
    </Animated.View>
  );
});

const SpecialPawnArt = React.memo(function SpecialPawnArt({
  source,
  size,
  kind,
  active,
}: {
  source: number;
  size: number;
  kind: 'hammer' | 'ninja' | 'mascot';
  active: boolean;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) {
      anim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: kind === 'hammer' ? 310 : 360, easing: Easing.inOut(Easing.sin), isInteraction: false, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0, duration: kind === 'hammer' ? 310 : 360, easing: Easing.inOut(Easing.sin), isInteraction: false, useNativeDriver: true }),
      ]),
      { iterations: -1, resetBeforeIteration: true },
    );
    loop.start();
    return () => loop.stop();
  }, [active, kind, anim]);
  const rot = anim.interpolate({ inputRange: [0, 1], outputRange: kind === 'hammer' ? ['-9deg', '8deg'] : ['-5deg', '5deg'] });
  const ty = anim.interpolate({ inputRange: [0, 1], outputRange: [0, kind === 'ninja' ? -5 : -3.5] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ translateY: ty }, { rotate: rot }],
      }}>
      <Image source={source} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} />
    </Animated.View>
  );
});

interface PawnNodeHandle {
  resetTo: (x: number, y: number) => void;
  nudgeTo: (x: number, y: number) => void;
  hopPath: (pts: Array<{ x: number; y: number }>, peak: number, msPerTile: number, onDone: () => void) => void;
  reversePath: (pts: Array<{ x: number; y: number }>, peak: number, duration: number, onDone: () => void) => void;
}

interface PawnNodeProps {
  seat: number;
  tokenId: number;
  initialX: number;
  initialY: number;
  isLegal: boolean;
  canTap: boolean;
  isStacked: boolean;
  isNature: boolean;
  seatStyle: TokenStyle;
  imgSource: number;
  cellPx: number;
  pinSize: number;
  bugSize: number;
  specialSize: number;
  rowOrder: number;
  onMove: (seat: number, tokenId: number) => void;
}

// PERSISTENT GPU-DRIVEN PAWN: Mounted ONCE for the entire match!
// ZERO mount/unmount, ZERO fade flash, ZERO hardware texture churn, ZERO snap-back!
const PawnNode = React.memo(
  forwardRef<PawnNodeHandle, PawnNodeProps>(function PawnNode(
    {
      seat,
      tokenId,
      initialX,
      initialY,
      isLegal,
      canTap,
      isStacked,
      isNature,
      seatStyle,
      imgSource,
      cellPx,
      pinSize,
      bugSize,
      specialSize,
      rowOrder,
      onMove,
    },
    ref,
  ) {
    const ck = SEAT_COLOR[seat];
    const [moving, setMoving] = useState(false);
    const groundOp = useRef(new Animated.Value(1)).current;
    const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);
    const lastTargetRef = useRef({ x: initialX, y: initialY });
    const mountedRef = useRef(true);
    const useMovingState = isNature || seatStyle !== 'classic';

    // Single monotonic native driver (0 -> 1): ZERO Animated.sequence JS roundtrips,
    // mathematically IMPOSSIBLE for X/Y/lift/scale to desync, pause, or jump backward!
    type MotionSpec = {
      id: number;
      prog: Animated.Value;
      duration: number;
      easing: (t: number) => number;
      x: Animated.AnimatedInterpolation<number> | Animated.Value;
      ty: Animated.AnimatedAddition | Animated.AnimatedInterpolation<number> | Animated.Value;
      scale: Animated.AnimatedInterpolation<number> | Animated.Value;
      kind: 'idle' | 'nudge' | 'hop' | 'reverse';
      onDone?: () => void;
    };

    const specIdRef = useRef(1);
    const makeIdleSpec = useCallback((x: number, y: number): MotionSpec => ({
      id: specIdRef.current++,
      prog: new Animated.Value(1),
      duration: 0,
      easing: Easing.linear,
      x: new Animated.Value(x),
      ty: new Animated.Value(y),
      scale: new Animated.Value(1),
      kind: 'idle',
    }), []);

    const [motion, setMotion] = useState<MotionSpec>(() => makeIdleSpec(initialX, initialY));

    // Start the single native-driver animation AFTER React commits the new interpolations to Fabric!
    useEffect(() => {
      if (motion.kind === 'idle' || motion.duration <= 0) {
        return;
      }
      const isMove = motion.kind === 'hop' || motion.kind === 'reverse';
      if (isMove) {
        groundOp.setValue(0);
        if (useMovingState) {
          setMoving(true);
        }
      }
      const anim = Animated.timing(motion.prog, {
        toValue: 1,
        duration: motion.duration,
        easing: motion.easing,
        isInteraction: false,
        useNativeDriver: true,
      });
      activeAnimRef.current = anim;
      anim.start(() => {
        if (!mountedRef.current || activeAnimRef.current !== anim) {
          return;
        }
        activeAnimRef.current = null;
        if (isMove) {
          groundOp.setValue(1);
          if (useMovingState) {
            setMoving(false);
          }
        }
        motion.onDone?.();
      });
      return () => {
        if (activeAnimRef.current === anim) {
          anim.stop();
          activeAnimRef.current = null;
        }
      };
    }, [motion, groundOp, useMovingState]);

    useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        activeAnimRef.current?.stop();
      };
    }, []);

    const handlePress = useCallback(() => onMove(seat, tokenId), [onMove, seat, tokenId]);

    useImperativeHandle(
      ref,
      () => ({
        resetTo: (x: number, y: number) => {
          activeAnimRef.current?.stop();
          activeAnimRef.current = null;
          lastTargetRef.current = { x, y };
          groundOp.setValue(1);
          if (useMovingState) {
            setMoving(false);
          }
          setMotion(makeIdleSpec(x, y));
        },
        nudgeTo: (x: number, y: number) => {
          if (activeAnimRef.current !== null) {
            return;
          }
          const from = lastTargetRef.current;
          if (Math.abs(from.x - x) < 0.6 && Math.abs(from.y - y) < 0.6) {
            return;
          }
          lastTargetRef.current = { x, y };
          const prog = new Animated.Value(0);
          setMotion({
            id: specIdRef.current++,
            prog,
            duration: 110,
            easing: Easing.out(Easing.quad),
            x: prog.interpolate({ inputRange: [0, 1], outputRange: [from.x, x] }),
            ty: prog.interpolate({ inputRange: [0, 1], outputRange: [from.y, y] }),
            scale: new Animated.Value(1),
            kind: 'nudge',
          });
        },
        hopPath: (rawPts, peak, msPerTile, onDone) => {
          if (rawPts.length < 2) {
            onDone();
            return;
          }
          activeAnimRef.current?.stop();
          activeAnimRef.current = null;

          // Anchor start strictly at the pawn's exact current on-screen coordinates (zero jump!)
          const pts = [{ x: lastTargetRef.current.x, y: lastTargetRef.current.y }, ...rawPts.slice(1)];
          const n = pts.length - 1;
          const endPt = pts[n];
          lastTargetRef.current = endPt;

          const inLin: number[] = [];
          const outX: number[] = [];
          const outY: number[] = [];
          for (let i = 0; i <= n; i++) {
            inLin.push(i / n);
            outX.push(pts[i].x);
            outY.push(pts[i].y);
          }

          // Smooth 8-sample sine parabola per tile driven by the SAME single prog value
          const arcIn: number[] = [0];
          const arcLift: number[] = [0];
          const samplesPerTile = 8;
          for (let i = 0; i < n; i++) {
            for (let k = 1; k <= samplesPerTile; k++) {
              const f = k / samplesPerTile;
              arcIn.push((i + f) / n);
              arcLift.push(-peak * Math.sin(f * Math.PI));
            }
          }

          const prog = new Animated.Value(0);
          const py = prog.interpolate({ inputRange: inLin, outputRange: outY });
          const lift = prog.interpolate({ inputRange: arcIn, outputRange: arcLift });
          setMotion({
            id: specIdRef.current++,
            prog,
            duration: Math.max(140, n * msPerTile),
            easing: n === 1 ? Easing.inOut(Easing.sin) : Easing.linear,
            x: prog.interpolate({ inputRange: inLin, outputRange: outX }),
            ty: Animated.add(py, lift),
            scale: prog.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.09, 1] }),
            kind: 'hop',
            onDone,
          });
        },
        reversePath: (rawPts, peak, totalDur, onDone) => {
          if (rawPts.length < 2) {
            onDone();
            return;
          }
          activeAnimRef.current?.stop();
          activeAnimRef.current = null;

          const startAnchored = [{ x: lastTargetRef.current.x, y: lastTargetRef.current.y }, ...rawPts.slice(1)];
          const corners = compressWaypoints(startAnchored);
          const endPt = corners[corners.length - 1];
          lastTargetRef.current = endPt;

          const dists: number[] = [0];
          const outX: number[] = [corners[0].x];
          const outY: number[] = [corners[0].y];
          let totalDist = 0;
          for (let i = 1; i < corners.length; i++) {
            totalDist += Math.max(0.5, Math.hypot(corners[i].x - corners[i - 1].x, corners[i].y - corners[i - 1].y));
            dists.push(totalDist);
            outX.push(corners[i].x);
            outY.push(corners[i].y);
          }
          const inDist = dists.map(d => (totalDist > 0 ? d / totalDist : 1));
          const liftIn = [0, 0.25, 0.5, 0.75, 1];
          const liftOut = [0, -peak * 0.71, -peak, -peak * 0.71, 0];

          const prog = new Animated.Value(0);
          const py = prog.interpolate({ inputRange: inDist, outputRange: outY });
          const lift = prog.interpolate({ inputRange: liftIn, outputRange: liftOut });
          setMotion({
            id: specIdRef.current++,
            prog,
            duration: totalDur,
            easing: Easing.inOut(Easing.cubic),
            x: prog.interpolate({ inputRange: inDist, outputRange: outX }),
            ty: Animated.add(py, lift),
            scale: prog.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.07, 1] }),
            kind: 'reverse',
            onDone,
          });
        },
      }),
      [makeIdleSpec, groundOp, useMovingState],
    );

    const drawSz =
      seatStyle !== 'classic'
        ? isStacked && !moving
          ? specialSize * 0.88
          : specialSize
        : isNature
          ? isStacked && !moving
            ? bugSize * 0.84
            : bugSize
          : isStacked && !moving
            ? pinSize * 0.88
            : pinSize;

    const anchorY = seatStyle !== 'classic' ? drawSz * 0.74 : isNature ? drawSz * 0.50 : drawSz * 0.84;
    const isWind = seatStyle === 'ninja' || seatStyle === 'mascot';
    const standSize = cellPx * 0.86;
    const zIndex = moving ? 80 : isLegal ? 55 + rowOrder : 20 + rowOrder;

    return (
      <Animated.View
        pointerEvents={canTap && !moving ? 'box-none' : 'none'}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: drawSz,
          height: drawSz,
          marginLeft: -drawSz / 2,
          marginTop: -anchorY,
          zIndex,
          overflow: 'visible',
          transform: [{ translateX: motion.x }, { translateY: motion.ty }, { scale: motion.scale }],
        }}>
        {/* Static Stand / Select Ring stays mounted and fades cleanly with groundOp (ZERO unmount stutter!) */}
        {seatStyle !== 'classic' && isLegal ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: drawSz / 2, top: 0, opacity: groundOp }}>
            <SpinWheelRing
              size={isWind ? cellPx * 1.44 : cellPx * 1.38}
              source={isWind ? WIND_SWIRL_RINGS[ck] : HAMMER_THUNDER_RINGS[ck]}
              anchorY={anchorY}
              duration={isWind ? 880 : 1550}
            />
          </Animated.View>
        ) : null}

        {seatStyle === 'classic' && isNature ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              width: drawSz * 0.72,
              height: drawSz * 0.28,
              borderRadius: 999,
              backgroundColor: 'rgba(28, 18, 6, 0.34)',
              left: drawSz * 0.14,
              top: anchorY + drawSz * 0.26,
              opacity: groundOp,
            }}
          />
        ) : null}

        {seatStyle === 'classic' && !isNature ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: drawSz, height: drawSz, opacity: groundOp }}>
            {isLegal ? (
              <View pointerEvents="none" style={{ position: 'absolute', left: drawSz / 2, top: 0 }}>
                <SpinWheelRing size={cellPx} source={RING_SELECT_DASHED} anchorY={anchorY} duration={1400} />
              </View>
            ) : null}
            <Image
              pointerEvents="none"
              source={PIN_STAND_MAROON}
              resizeMode="contain"
              fadeDuration={0}
              style={{
                position: 'absolute',
                width: standSize,
                height: standSize,
                left: (drawSz - standSize) / 2,
                top: anchorY - standSize * 0.50,
              }}
            />
          </Animated.View>
        ) : null}

        <Pressable
          disabled={!canTap || moving}
          onPress={handlePress}
          hitSlop={canTap && !moving ? 14 : 0}
          style={styles.fillPress}>
          {seatStyle !== 'classic' ? (
            <SpecialPawnArt source={imgSource} size={drawSz} kind={seatStyle} active={moving || isLegal} />
          ) : isNature ? (
            <FlyingBug source={BUG_MAP[ck]} size={drawSz} flying={moving || canTap} />
          ) : (
            <Image source={PIN_MAP[ck]} resizeMode="contain" fadeDuration={0} style={{ width: drawSz, height: drawSz }} />
          )}
        </Pressable>
      </Animated.View>
    );
  }),
);

interface SeatDockHandle {
  triggerRoll: (finalVal: number, onDone: () => void) => void;
  reset: (val: number) => void;
}

interface SeatDockProps {
  seat: number;
  pawnOnLeft: boolean;
  pawnSource: number;
  initialDiceVal: number;
  canRoll: boolean;
  isHuman: boolean;
  isNature: boolean;
  onRollSeat: (seat: number) => void;
  showArrow: boolean;
}

// 100% self-contained ref-driven mini-dock: ZERO parent re-renders while dice tumbles & lands!
const SeatMiniDock = React.memo(
  forwardRef<SeatDockHandle, SeatDockProps>(function SeatMiniDock(
    { seat, pawnOnLeft, pawnSource, initialDiceVal, canRoll, isHuman, isNature, onRollSeat, showArrow },
    ref,
  ) {
    const colorKey = SEAT_COLOR[seat];
    const [diceVal, setDiceVal] = useState(initialDiceVal);
    const [rollPhase, setRollPhase] = useState<'idle' | 'tumble' | 'land'>('idle');
    const rollT = useRef(new Animated.Value(0)).current;
    const landT = useRef(new Animated.Value(0)).current;
    const dieScale = useRef(new Animated.Value(1)).current;
    const sheetOp = useRef(new Animated.Value(0)).current;
    const landOp = useRef(new Animated.Value(0)).current;
    const restOp = useRef(new Animated.Value(1)).current;
    const arrowNudge = useRef(new Animated.Value(0)).current;
    const activeRollRef = useRef<Animated.CompositeAnimation | null>(null);
    const mountedRef = useRef(true);

    const dieWin = DIE_WIN;
    const sheetRanges = CACHED_SHEET_RANGES;
    const landRanges = CACHED_LAND_RANGES;

    useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        activeRollRef.current?.stop();
      };
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        reset: (val: number) => {
          activeRollRef.current?.stop();
          activeRollRef.current = null;
          rollT.setValue(0);
          landT.setValue(0);
          dieScale.setValue(1);
          sheetOp.setValue(0);
          landOp.setValue(0);
          restOp.setValue(1);
          setDiceVal(val);
          setRollPhase('idle');
        },
        triggerRoll: (finalVal: number, onDone: () => void) => {
          activeRollRef.current?.stop();
          setDiceVal(finalVal);
          setRollPhase('tumble');
          rollT.setValue(0);
          landT.setValue(0);
          dieScale.setValue(1);
          sheetOp.setValue(1);
          landOp.setValue(0);
          restOp.setValue(0);

          const tumble = Animated.parallel([
            Animated.timing(rollT, { toValue: ROLL_FRAMES - 0.01, duration: 410, easing: Easing.linear, isInteraction: false, useNativeDriver: true }),
            Animated.timing(dieScale, { toValue: 1.28, duration: 410, easing: Easing.out(Easing.cubic), isInteraction: false, useNativeDriver: true }),
          ]);
          activeRollRef.current = tumble;
          tumble.start(() => {
            if (!mountedRef.current || activeRollRef.current !== tumble) return;
            sheetOp.setValue(0);
            landOp.setValue(1);
            const land = Animated.parallel([
              Animated.timing(landT, { toValue: LAND_FRAMES - 0.01, duration: 370, easing: Easing.out(Easing.cubic), isInteraction: false, useNativeDriver: true }),
              Animated.timing(dieScale, { toValue: 1, duration: 370, easing: Easing.inOut(Easing.cubic), isInteraction: false, useNativeDriver: true }),
            ]);
            activeRollRef.current = land;
            land.start(() => {
              if (!mountedRef.current || activeRollRef.current !== land) return;
              activeRollRef.current = null;
              landOp.setValue(0);
              restOp.setValue(1);
              setRollPhase('idle');
              onDone();
            });
          });
        },
      }),
      [rollT, landT, dieScale, sheetOp, landOp, restOp],
    );

    useEffect(() => {
      if (!showArrow) {
        arrowNudge.setValue(0);
        return;
      }
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(arrowNudge, { toValue: 1, duration: 360, easing: Easing.inOut(Easing.sin), isInteraction: false, useNativeDriver: true }),
          Animated.timing(arrowNudge, { toValue: 0, duration: 360, easing: Easing.inOut(Easing.sin), isInteraction: false, useNativeDriver: true }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }, [showArrow, arrowNudge]);

    const sheetX = useMemo(() => rollT.interpolate({ inputRange: sheetRanges.input, outputRange: sheetRanges.outX }), [rollT, sheetRanges]);
    const sheetY = useMemo(() => rollT.interpolate({ inputRange: sheetRanges.input, outputRange: sheetRanges.outY }), [rollT, sheetRanges]);
    const landX = useMemo(() => landT.interpolate({ inputRange: landRanges.input, outputRange: landRanges.outX }), [landT, landRanges]);
    const arrowX = arrowNudge.interpolate({ inputRange: [0, 1], outputRange: [0, pawnOnLeft ? -7 : 7] });

    const pawnNode = (
      <View style={styles.miniPawnSlot}>
        <Image source={pawnSource} resizeMode="contain" fadeDuration={0} style={styles.miniPawnImg} />
      </View>
    );

    const trayNode = (
      <Pressable
        disabled={!isHuman || !canRoll || rollPhase !== 'idle'}
        onPress={() => onRollSeat(seat)}
        hitSlop={10}
        style={[
          styles.miniTray,
          isNature && styles.miniTrayNature,
          canRoll && isHuman && styles.miniTrayReady,
        ]}>
        <Animated.View style={{ width: dieWin, height: dieWin, overflow: 'hidden', transform: [{ scale: dieScale }] }}>
          {/* Permanently mounted sprite sheet: decoded ONCE at match start, ZERO roll-start stutter! */}
          <Animated.View
            pointerEvents="none"
            style={{ position: 'absolute', left: 0, top: 0, width: dieWin, height: dieWin, overflow: 'hidden', opacity: sheetOp }}>
            <Animated.Image
              source={DIE_SHEETS[colorKey]}
              fadeDuration={0}
              style={{ width: dieWin * ROLL_COLS, height: dieWin * ROLL_COLS, transform: [{ translateX: sheetX }, { translateY: sheetY }] }}
            />
          </Animated.View>
          {/* Landing strip mounts DURING tumble (opacity 0) so GPU decodes it in parallel before land phase! */}
          {rollPhase !== 'idle' ? (
            <Animated.View
              pointerEvents="none"
              style={{ position: 'absolute', left: 0, top: 0, width: dieWin, height: dieWin, overflow: 'hidden', opacity: landOp }}>
              <Animated.Image
                source={DIE_LAND[colorKey][Math.max(0, Math.min(5, diceVal - 1))]}
                fadeDuration={0}
                style={{ width: dieWin * LAND_FRAMES, height: dieWin, transform: [{ translateX: landX }] }}
              />
            </Animated.View>
          ) : null}
          {/* Resting 3D face stays mounted permanently */}
          <Animated.View
            pointerEvents="none"
            style={{ position: 'absolute', left: 0, top: 0, width: dieWin, height: dieWin, opacity: restOp }}>
            <Image
              source={DIE_REST[colorKey][Math.max(0, Math.min(5, diceVal - 1))]}
              resizeMode="contain"
              fadeDuration={0}
              style={{ width: dieWin, height: dieWin }}
            />
          </Animated.View>
        </Animated.View>
      </Pressable>
    );

    return (
      <View style={styles.miniDockOuter}>
        <View style={[styles.miniDockBar, isNature && styles.miniDockBarNature]}>
          {pawnOnLeft ? (
            <>
              {pawnNode}
              {trayNode}
            </>
          ) : (
            <>
              {trayNode}
              {pawnNode}
            </>
          )}
        </View>

        {showArrow ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.arrowPointer,
              pawnOnLeft ? { right: -30 } : { left: -30 },
              { transform: [{ translateX: arrowX }] },
            ]}>
            <Text style={styles.arrowTxt}>{pawnOnLeft ? '◀' : '▶'}</Text>
          </Animated.View>
        ) : null}
      </View>
    );
  }),
);

export function RushMatchScreen() {
  const { offlineConfig, setScreen, goBack, recordMatchStats, stats } = useApp();
  const { lang, settings } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        you: 'आपण',
        comPrefix: 'कॉम्प्युटर',
        rushBadge: 'रश मोड',
        exit: 'बाहेर पडा',
        congrats: 'अभिनंदन!',
        lostLbl: 'पराभूत',
        wonBadge: 'विजेता',
        winHeader: 'WIN',
        loseHeader: 'LOSE',
      };
    }
    if (lang === 'hi') {
      return {
        you: 'आप',
        comPrefix: 'कंप्यूटर',
        rushBadge: 'रश मोड',
        exit: 'बाहर निकलें',
        congrats: 'बधाई हो!',
        lostLbl: 'हार',
        wonBadge: 'विजेता',
        winHeader: 'WIN',
        loseHeader: 'LOSE',
      };
    }
    return {
      you: 'You',
      comPrefix: 'Com',
      rushBadge: 'RUSH MODE',
      exit: 'EXIT',
      congrats: 'Congratulations!',
      lostLbl: 'Lost',
      wonBadge: 'WIN',
      winHeader: 'WIN',
      loseHeader: 'LOSE',
    };
  }, [lang]);

  const humanSeat = COLOR_TO_SEAT[offlineConfig.playerColor] ?? 3;
  const boardTurns = (3 - humanSeat + 4) % 4; // Chosen color always sits in lower-left home!
  const isNature = offlineConfig.themeId === 'nature';

  const makeInitialState = useCallback((): RushMatchState => {
    const seats = [0, 1, 2, 3].map((seat, idx) => ({
      seat,
      name: seat === humanSeat ? labels.you : `${labels.comPrefix} ${idx + 1}`,
      isBot: seat !== humanSeat,
    }));
    return createRushMatch(seats);
  }, [humanSeat, labels.you, labels.comPrefix]);

  const [match, setMatch] = useState<RushMatchState>(() => makeInitialState());
  const [menuOpen, setMenuOpen] = useState(false);

  const matchRef = useRef<RushMatchState>(match);
  matchRef.current = match;
  const matchGenRef = useRef(0);
  const busySeatsRef = useRef<Record<number, boolean>>({ 0: false, 1: false, 2: false, 3: false });
  const inFlightKeysRef = useRef<Set<string>>(new Set());
  const reversingKeysRef = useRef<Set<string>>(new Set());
  const pawnRefs = useRef<Record<string, PawnNodeHandle | null>>({});
  const burstRef = useRef<CaptureBurstHandle | null>(null);
  const dockRefs = useRef<Record<number, SeatDockHandle | null>>({ 0: null, 1: null, 2: null, 3: null });

  const pawnRefSetters = useMemo(() => {
    const map: Record<string, (el: PawnNodeHandle | null) => void> = {};
    ALL_PAWN_SLOTS.forEach(s => {
      map[s.key] = (el: PawnNodeHandle | null) => {
        pawnRefs.current[s.key] = el;
      };
    });
    return map;
  }, []);

  const dockRefSetters = useMemo(
    () => ({
      0: (el: SeatDockHandle | null) => { dockRefs.current[0] = el; },
      1: (el: SeatDockHandle | null) => { dockRefs.current[1] = el; },
      2: (el: SeatDockHandle | null) => { dockRefs.current[2] = el; },
      3: (el: SeatDockHandle | null) => { dockRefs.current[3] = el; },
    }),
    [],
  );

  const mountedRef = useRef(true);
  const pausedRef = useRef(false);
  pausedRef.current = menuOpen;
  const statsDoneRef = useRef(false);
  const capturesRef = useRef(0);
  const killedRef = useRef(0);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const botTimerRefs = useRef<Record<number, ReturnType<typeof setTimeout> | null>>({
    0: null,
    1: null,
    2: null,
    3: null,
  });
  const winCardSlide = useRef(new Animated.Value(70)).current;
  const winCardOp = useRef(new Animated.Value(0)).current;

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      if (mountedRef.current) {
        fn();
      }
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach(id => clearTimeout(id));
    timersRef.current.clear();
    ([0, 1, 2, 3] as const).forEach(s => {
      const bt = botTimerRefs.current[s];
      if (bt) {
        clearTimeout(bt);
        botTimerRefs.current[s] = null;
      }
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pausedRef.current) {
        setMenuOpen(false);
        return true;
      }
      clearAllTimers();
      return goBack();
    });
    return () => {
      mountedRef.current = false;
      sub.remove();
      clearAllTimers();
    };
  }, [clearAllTimers, goBack]);

  // Responsive board & 4 corner mini-docks geometry
  const usableH = screenH - insets.top - insets.bottom;
  const boardPx = Math.floor(Math.min(screenW - 14, usableH * 0.56, 398));
  const cellPx = boardPx / 15;
  const pinSize = Math.round(cellPx * 1.44);
  const bugSize = Math.round(cellPx * 0.92);
  const specialSize = Math.round(cellPx * 1.36);

  const getSeatStyle = useCallback(
    (seat: number): TokenStyle => (seat === humanSeat ? offlineConfig.tokenStyle : 'classic'),
    [humanSeat, offlineConfig.tokenStyle],
  );
  const getSeatImg = useCallback(
    (seat: number): number => {
      const ck = SEAT_COLOR[seat];
      const st = getSeatStyle(seat);
      if (st === 'hammer') return HAMMER_MAP[ck];
      if (st === 'ninja') return NINJA_MAP[ck];
      if (st === 'mascot') return MASCOT_MAP[ck];
      return isNature ? BUG_MAP[ck] : PIN_MAP[ck];
    },
    [getSeatStyle, isNature],
  );

  // Compute exact stationary fan coordinates for every token
  const tokenLayout = useMemo(() => {
    const groups = new Map<string, Array<{ seat: number; tokenId: number; x: number; y: number }>>();
    match.players.forEach(p => {
      p.tokens.forEach((prog, tokenId) => {
        const pt = getCellCenter(p.seat, tokenId, prog, cellPx, boardTurns);
        const gk = prog <= -1 ? `b_${p.seat}_${tokenId}` : `${Math.round(pt.x)}_${Math.round(pt.y)}`;
        const arr = groups.get(gk) ?? [];
        arr.push({ seat: p.seat, tokenId, x: pt.x, y: pt.y });
        groups.set(gk, arr);
      });
    });

    const out: Record<string, { x: number; y: number; stacked: boolean; rowOrder: number }> = {};
    groups.forEach(arr => {
      const stacked = arr.length > 1;
      arr.forEach((item, idx) => {
        const fan = stacked ? (idx - (arr.length - 1) / 2) * (cellPx * 0.28) : 0;
        const x = item.x + fan;
        const y = item.y;
        out[`${item.seat}_${item.tokenId}`] = { x, y, stacked, rowOrder: Math.round(y / cellPx) * 4 + idx };
      });
    });
    return out;
  }, [match.players, cellPx, boardTurns]);

  // Smoothly nudge stationary pawns only when their fanned square position changes
  useEffect(() => {
    ALL_PAWN_SLOTS.forEach(slot => {
      if (inFlightKeysRef.current.has(slot.key) || reversingKeysRef.current.has(slot.key)) {
        return;
      }
      const pos = tokenLayout[slot.key];
      if (pos) {
        pawnRefs.current[slot.key]?.nudgeTo(pos.x, pos.y);
      }
    });
  }, [tokenLayout]);

  // Record finished match stats once & slide up bottom Royal Scroll Card
  useEffect(() => {
    if (!match.finished) {
      return;
    }
    clearAllTimers();
    if (!statsDoneRef.current) {
      statsDoneRef.current = true;
      const ranks = getRushRankings(match);
      const me = ranks.find(r => r.seat === humanSeat);
      recordMatchStats({
        matchId: `rush_${Date.now()}`,
        mode: 'vs_computer',
        won: (me?.rank ?? 2) === 1,
        rank: me?.rank ?? ranks.length,
        tokensCaptured: capturesRef.current,
        tokensKilled: killedRef.current,
        prizeCoins: 0,
      });
    }
    winCardSlide.setValue(72);
    winCardOp.setValue(0);
    schedule(() => {
      Animated.parallel([
        Animated.spring(winCardSlide, { toValue: 0, tension: 95, friction: 10, useNativeDriver: true }),
        Animated.timing(winCardOp, { toValue: 1, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]).start();
    }, 450);
  }, [match.finished, match, humanSeat, recordMatchStats, clearAllTimers, winCardSlide, winCardOp, schedule]);

  // ZERO-REMOUNT imperative pawn move (0 parent re-renders while hopping!)
  const executeSeatMove = useCallback(
    (seat: number, tokenId: number) => {
      const cur = matchRef.current;
      const key = `${seat}_${tokenId}`;
      if (
        cur.finished ||
        pausedRef.current ||
        busySeatsRef.current[seat] ||
        inFlightKeysRef.current.has(key) ||
        reversingKeysRef.current.has(key)
      ) {
        return;
      }
      const p = cur.players.find(pl => pl.seat === seat);
      if (!p || p.phase !== 'awaiting_move' || !p.legalMoves.includes(tokenId)) {
        return;
      }
      const pawn = pawnRefs.current[key];
      if (!pawn) {
        return;
      }

      busySeatsRef.current[seat] = true;
      inFlightKeysRef.current.add(key);
      const gen = matchGenRef.current;

      const from = p.tokens[tokenId];
      const to = from === -1 ? 0 : from + p.pendingDice;
      const steps: number[] = from <= -1 ? [0] : Array.from({ length: to - from }, (_, i) => from + i + 1);
      const pts = [
        getCellCenter(seat, tokenId, from, cellPx, boardTurns),
        ...steps.map(pr => getCellCenter(seat, tokenId, pr, cellPx, boardTurns)),
      ];
      const peak = Math.max(8, cellPx * 0.44);
      const msPerTile = steps.length === 1 ? 315 : 275;

      pawn.hopPath(pts, peak, msPerTile, () => {
        if (!mountedRef.current || gen !== matchGenRef.current) {
          return;
        }
        inFlightKeysRef.current.delete(key);

        // Atomic commit directly against live matchRef.current (in-flight opponent pawns protected!)
        const latest = matchRef.current;
        const nextState: RushMatchState = {
          ...latest,
          players: latest.players.map(pl => ({
            ...pl,
            tokens: [...pl.tokens],
            legalMoves: [...pl.legalMoves],
          })),
        };
        const res = applyRushMove(nextState, seat, tokenId, inFlightKeysRef.current);
        matchRef.current = nextState;
        busySeatsRef.current[seat] = false;

        if (!res) {
          setMatch(nextState);
          return;
        }

        if (res.captured.length > 0) {
          if (seat === humanSeat) {
            capturesRef.current += res.captured.length;
            safeVibrate(48, settings.vibration_enabled);
          }
          if (res.captured.some(c => c.seat === humanSeat)) {
            killedRef.current += res.captured.filter(c => c.seat === humanSeat).length;
          }

          // Smooth persistent reverse-back directly on captured PawnNode (0 parent re-renders!)
          res.captured.forEach(cap => {
            const capPt = getCellCenter(cap.seat, cap.tokenId, cap.fromProgress, cellPx, boardTurns);
            burstRef.current?.trigger(capPt.x, capPt.y);

            const cKey = `${cap.seat}_${cap.tokenId}`;
            const cPawn = pawnRefs.current[cKey];
            if (!cPawn) {
              return;
            }
            const revSteps: number[] = [];
            for (let pr = cap.fromProgress - 1; pr >= 0; pr--) revSteps.push(pr);
            revSteps.push(-1);
            const rPts = [
              capPt,
              ...revSteps.map(pr => getCellCenter(cap.seat, cap.tokenId, pr, cellPx, boardTurns)),
            ];
            let td = 0;
            for (let i = 1; i < rPts.length; i++) {
              td += Math.hypot(rPts[i].x - rPts[i - 1].x, rPts[i].y - rPts[i - 1].y);
            }
            const dur = Math.max(1250, Math.min(2300, Math.round((td / cellPx) * 72)));
            reversingKeysRef.current.add(cKey);
            cPawn.reversePath(rPts, Math.max(9, cellPx * 0.36), dur, () => {
              reversingKeysRef.current.delete(cKey);
            });
          });
        } else if (res.reachedHome && seat === humanSeat) {
          safeVibrate(38, settings.vibration_enabled);
        }

        setMatch(nextState);
      });
    },
    [cellPx, boardTurns, humanSeat, settings.vibration_enabled],
  );

  // ZERO-REMOUNT imperative 3D dice roll (0 parent re-renders while dice tumbles & lands!)
  const executeSeatRoll = useCallback(
    (seat: number) => {
      const cur = matchRef.current;
      if (cur.finished || pausedRef.current || busySeatsRef.current[seat]) {
        return;
      }
      const p = cur.players.find(pl => pl.seat === seat);
      if (!p || p.phase !== 'awaiting_roll') {
        return;
      }
      const dock = dockRefs.current[seat];
      if (!dock) {
        return;
      }
      busySeatsRef.current[seat] = true;
      const gen = matchGenRef.current;
      const val = Math.floor(Math.random() * 6) + 1;
      if (seat === humanSeat) {
        safeVibrate(14, settings.vibration_enabled);
      }

      dock.triggerRoll(val, () => {
        if (!mountedRef.current || gen !== matchGenRef.current) {
          return;
        }
        const latest = matchRef.current;
        const nextState: RushMatchState = {
          ...latest,
          players: latest.players.map(pl => ({
            ...pl,
            tokens: [...pl.tokens],
            legalMoves: [...pl.legalMoves],
          })),
        };
        const res = applyRushRoll(nextState, seat, val);
        matchRef.current = nextState;
        busySeatsRef.current[seat] = false;
        setMatch(nextState);

        if (res && !res.autoSkip && seat === humanSeat && res.legalMoves.length === 1) {
          const autoTok = res.legalMoves[0];
          if (!reversingKeysRef.current.has(`${seat}_${autoTok}`)) {
            schedule(() => executeSeatMove(seat, autoTok), 320);
          }
        }
      });
    },
    [humanSeat, settings.vibration_enabled, schedule, executeSeatMove],
  );

  // Independent per-seat bot scheduler: NEVER cancels other bots when human or another seat acts!
  const kickBotSeatRef = useRef<(seat: number) => void>(() => {});
  const scheduleBotSeat = useCallback((seat: number, delay: number, fn: () => void) => {
    const prev = botTimerRefs.current[seat];
    if (prev) {
      clearTimeout(prev);
      botTimerRefs.current[seat] = null;
    }
    botTimerRefs.current[seat] = setTimeout(() => {
      botTimerRefs.current[seat] = null;
      if (mountedRef.current && !pausedRef.current && !matchRef.current.finished) {
        fn();
      }
    }, delay);
  }, []);

  useEffect(() => {
    kickBotSeatRef.current = (seat: number) => {
      const cur = matchRef.current;
      if (cur.finished || pausedRef.current || busySeatsRef.current[seat]) {
        return;
      }
      const p = cur.players.find(pl => pl.seat === seat);
      if (!p || !p.isBot || p.phase === 'finished') {
        return;
      }
      const humanDone = cur.players.find(pl => pl.seat === humanSeat)?.phase === 'finished';
      if (p.phase === 'awaiting_roll') {
        const delay = humanDone
          ? 560 + Math.floor(Math.random() * 260)
          : 1150 + Math.floor(Math.random() * 600);
        scheduleBotSeat(seat, delay, () => executeSeatRoll(seat));
      } else if (p.phase === 'awaiting_move' && p.legalMoves.length > 0) {
        const availableMoves = p.legalMoves.filter(tok => !reversingKeysRef.current.has(`${seat}_${tok}`));
        if (availableMoves.length === 0) {
          scheduleBotSeat(seat, 300, () => kickBotSeatRef.current(seat));
          return;
        }
        const rawPick = chooseRushBotMove(cur, seat);
        const pick = rawPick !== null && availableMoves.includes(rawPick) ? rawPick : availableMoves[0];
        const delay = humanDone ? 380 : 640 + Math.floor(Math.random() * 300);
        scheduleBotSeat(seat, delay, () => executeSeatMove(seat, pick));
      }
    };
  }, [humanSeat, scheduleBotSeat, executeSeatRoll, executeSeatMove]);

  useEffect(() => {
    if (menuOpen || match.finished) {
      ([0, 1, 2, 3] as const).forEach(s => {
        const bt = botTimerRefs.current[s];
        if (bt) {
          clearTimeout(bt);
          botTimerRefs.current[s] = null;
        }
      });
      return;
    }
    matchRef.current.players.forEach(p => {
      if (p.isBot && p.phase !== 'finished' && !busySeatsRef.current[p.seat] && !botTimerRefs.current[p.seat]) {
        kickBotSeatRef.current(p.seat);
      }
    });
  }, [match, menuOpen]);

  const handleRestart = () => {
    matchGenRef.current += 1;
    clearAllTimers();
    statsDoneRef.current = false;
    capturesRef.current = 0;
    killedRef.current = 0;
    busySeatsRef.current = { 0: false, 1: false, 2: false, 3: false };
    inFlightKeysRef.current.clear();
    reversingKeysRef.current.clear();
    burstRef.current?.reset();

    ALL_PAWN_SLOTS.forEach(slot => {
      const nest = getCellCenter(slot.seat, slot.tokenId, -1, cellPx, boardTurns);
      pawnRefs.current[slot.key]?.resetTo(nest.x, nest.y);
    });
    dockRefs.current[0]?.reset(6);
    dockRefs.current[1]?.reset(4);
    dockRefs.current[2]?.reset(3);
    dockRefs.current[3]?.reset(1);

    setMatch(makeInitialState());
    setMenuOpen(false);
  };

  const playerBySeat = useMemo(() => {
    const rec: Record<number, RushMatchState['players'][number]> = {};
    match.players.forEach(p => {
      rec[p.seat] = p;
    });
    return rec;
  }, [match.players]);

  const humanP = playerBySeat[humanSeat];
  const rankings = match.finished ? getRushRankings(match) : [];

  const scrollW = Math.min(screenW - 14, 384);
  const scrollH = Math.round(scrollW * (180 / 1080));

  const renderDock = (seat: number, pawnOnLeft: boolean) => {
    const p = playerBySeat[seat];
    if (!p) {
      return null;
    }
    const isH = seat === humanSeat;
    const canRoll = p.phase === 'awaiting_roll' && !busySeatsRef.current[seat] && !match.finished;
    return (
      <SeatMiniDock
        ref={dockRefSetters[seat as 0 | 1 | 2 | 3]}
        seat={seat}
        pawnOnLeft={pawnOnLeft}
        pawnSource={getSeatImg(seat)}
        initialDiceVal={seat === 0 ? 6 : seat === 1 ? 4 : seat === 2 ? 3 : 1}
        canRoll={canRoll}
        isHuman={isH}
        isNature={isNature}
        onRollSeat={executeSeatRoll}
        showArrow={isH && canRoll}
      />
    );
  };

  const bgSource = isNature ? BG_NATURE_GRASS : HOME_BG;
  const bgTint = isNature
    ? 'rgba(0, 16, 4, 0.06)'
    : offlineConfig.themeId === 'royal'
      ? 'rgba(52, 14, 86, 0.48)'
      : offlineConfig.themeId === 'emerald'
        ? 'rgba(6, 56, 38, 0.48)'
        : 'rgba(4, 18, 48, 0.22)';

  return (
    <View style={styles.root}>
      <Image pointerEvents="none" source={bgSource} resizeMode="cover" fadeDuration={0} style={styles.fullBg} />
      <View pointerEvents="none" style={[styles.fullBg, { backgroundColor: bgTint }]} />

      <View
        style={[
          styles.arena,
          match.finished
            ? { justifyContent: 'flex-start', paddingTop: Math.max(insets.top, 8) + 4 }
            : { paddingTop: Math.max(insets.top, 8), paddingBottom: Math.max(insets.bottom, 10) },
        ]}>
        {/* Top 2 Independent Parallel Mini-Docks aligned to rotated yards */}
        {!match.finished ? (
          <View style={[styles.dockRow, { width: boardPx }]}>
            {renderDock((0 - boardTurns + 4) % 4, true)}
            {renderDock((1 - boardTurns + 4) % 4, false)}
          </View>
        ) : null}

        {/* 15x15 Board with Persistent 16-Pawn GPU-Driven Pool */}
        <View style={[styles.boardWrap, { width: boardPx, height: boardPx }]}>
          <StaticBoardLayer
            isNature={isNature}
            cellPx={cellPx}
            boardTurns={boardTurns}
            name0={playerBySeat[0]?.name ?? ''}
            name1={playerBySeat[1]?.name ?? ''}
            name2={playerBySeat[2]?.name ?? ''}
            name3={playerBySeat[3]?.name ?? ''}
          />

          {/* Live #1 / #2 / #3 Crown Badges inside rotated Finished Yards */}
          {match.players
            .filter(pl => pl.phase === 'finished' && pl.rank > 0)
            .map(pl => {
              const rSeat = (pl.seat + boardTurns) % 4;
              const yp =
                rSeat === 0
                  ? { left: 0, top: 0 }
                  : rSeat === 1
                    ? { left: 9 * cellPx, top: 0 }
                    : rSeat === 2
                      ? { left: 9 * cellPx, top: 9 * cellPx }
                      : { left: 0, top: 9 * cellPx };
              return (
                <View
                  key={`fin-${pl.seat}`}
                  pointerEvents="none"
                  style={[
                    styles.yardCrownOverlay,
                    { left: yp.left, top: yp.top, width: 6 * cellPx, height: 6 * cellPx },
                  ]}>
                  <Image
                    source={VICTORY_CROWN}
                    resizeMode="contain"
                    fadeDuration={0}
                    style={{ width: 4.1 * cellPx, height: 2.9 * cellPx, opacity: pl.rank === 1 ? 1 : 0.85 }}
                  />
                  <Text style={styles.yardCrownNum}>{pl.rank}</Text>
                </View>
              );
            })}

          {/* All 16 Persistent Pawns: mounted ONCE, animated imperatively on the UI thread! */}
          {ALL_PAWN_SLOTS.map(slot => {
            const p = playerBySeat[slot.seat];
            const lay = tokenLayout[slot.key];
            const isLegal =
              !match.finished &&
              !busySeatsRef.current[slot.seat] &&
              p.phase === 'awaiting_move' &&
              p.legalMoves.includes(slot.tokenId) &&
              !reversingKeysRef.current.has(slot.key);
            const canTap = isLegal && slot.seat === humanSeat;
            return (
              <PawnNode
                key={slot.key}
                ref={pawnRefSetters[slot.key]}
                seat={slot.seat}
                tokenId={slot.tokenId}
                initialX={lay.x}
                initialY={lay.y}
                isLegal={canTap}
                canTap={canTap}
                isStacked={lay.stacked}
                isNature={isNature}
                seatStyle={getSeatStyle(slot.seat)}
                imgSource={getSeatImg(slot.seat)}
                cellPx={cellPx}
                pinSize={pinSize}
                bugSize={bugSize}
                specialSize={specialSize}
                rowOrder={lay.rowOrder}
                onMove={executeSeatMove}
              />
            );
          })}

          {/* Reusable 3-slot zero-lag GPU light burst pool for captures */}
          <CaptureBurstPool ref={burstRef} cellPx={cellPx} />
        </View>

        {/* Bottom 2 Independent Parallel Mini-Docks aligned to rotated yards */}
        {!match.finished ? (
          <View style={[styles.dockRow, { width: boardPx }]}>
            {renderDock((3 - boardTurns + 4) % 4, true)}
            {renderDock((2 - boardTurns + 4) % 4, false)}
          </View>
        ) : null}
      </View>

      {/* Bottom-left floating gold menu icon */}
      {!match.finished ? (
        <Pressable
          onPress={() => setMenuOpen(true)}
          hitSlop={12}
          style={({ pressed }) => [
            styles.menuBtn,
            { bottom: Math.max(insets.bottom, 12) + 8 },
            pressed && styles.pressed,
          ]}>
          <View style={styles.menuLine} />
          <View style={styles.menuLine} />
          <View style={styles.menuLine} />
        </Pressable>
      ) : null}

      {/* Compact Rush Indicator Badge (top center) */}
      {!match.finished && humanP ? (
        <View pointerEvents="none" style={[styles.rushBadge, { top: Math.max(insets.top, 8) + 2 }]}>
          <Text style={styles.rushBadgeTxt}>⚡ {labels.rushBadge}</Text>
        </View>
      ) : null}

      {/* Small Bottom-Left Corner Exit Popover (same-window overlay -> pixel-exact above ≡ button!) */}
      {menuOpen && !match.finished ? (
        <Pressable style={styles.popoverOverlay} onPress={() => setMenuOpen(false)}>
          <View style={[styles.cornerExitAnchor, { bottom: Math.max(insets.bottom, 12) + 8 + 38 }]}>
            <View style={styles.cornerExitCard}>
              <Pressable
                onPress={() => {
                  clearAllTimers();
                  setMenuOpen(false);
                  setScreen('lobby');
                }}
                style={({ pressed }) => [styles.exitBtn, pressed && styles.pressed]}>
                <Text style={styles.exitBtnIcon}>↪</Text>
                <Text style={styles.exitBtnTxt}>{labels.exit}</Text>
              </Pressable>
            </View>
            <View style={styles.cornerExitTail} />
          </View>
        </Pressable>
      ) : null}

      {/* TOP Fireworks Celebration + BOTTOM Exact Royal Blue & Gold Scroll Card */}
      {match.finished ? (
        <View pointerEvents="box-none" style={styles.winOverlayRoot}>
          <View pointerEvents="none" style={styles.winDimScrim} />
          <VictorySkyblasters visible screenW={screenW} screenH={screenH} />

          <Animated.View
            style={[
              styles.scrollCardAnchor,
              { paddingBottom: Math.max(insets.bottom, 10) + 6, opacity: winCardOp, transform: [{ translateY: winCardSlide }] },
            ]}>
            <View style={{ width: scrollW, height: scrollH, alignItems: 'center', justifyContent: 'center', zIndex: 5 }}>
              <Image pointerEvents="none" source={SCROLL_HEADER_PRO} resizeMode="stretch" fadeDuration={0} style={{ width: scrollW, height: scrollH }} />
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.scrollTitleTxt, { maxWidth: Math.round(scrollW * 0.72) }]}>
                {labels.congrats}
              </Text>
            </View>
            <View style={[styles.scrollBody, { width: Math.round(scrollW * 0.818), marginTop: -Math.round(scrollH * 0.22) }]}>
              <View style={styles.scrollBodyInner}>
                <View style={styles.scrollRanks}>
                  {rankings.map(r => {
                    const isFirst = r.rank === 1;
                    return (
                      <View key={r.seat} style={styles.scrollRankLine}>
                        <View style={styles.scrollCrownSlot}>
                          {isFirst ? (
                            <View style={styles.scrollMiniCrownWrap}>
                              <Image source={VICTORY_CROWN} resizeMode="contain" fadeDuration={0} style={styles.scrollMiniCrown} />
                              <Text style={styles.scrollMiniCrownNum}>1</Text>
                            </View>
                          ) : null}
                        </View>
                        <View style={[styles.scrollRowBar, isFirst ? styles.scrollRowGold : styles.scrollRowDark]}>
                          <Image source={getSeatImg(r.seat)} resizeMode="contain" fadeDuration={0} style={styles.scrollRowPin} />
                          <Text numberOfLines={1} style={[styles.scrollRowName, isFirst ? styles.scrollRowNameGold : styles.scrollRowNameDark]}>
                            {r.name}
                          </Text>
                          {isFirst ? (
                            <View style={styles.scrollRewardWrap}>
                              <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.scrollCoinIcon} />
                              <Text style={styles.scrollWonTxt}>{labels.wonBadge}</Text>
                            </View>
                          ) : (
                            <Text style={styles.scrollLostTxt}>{labels.lostLbl}</Text>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>

                <View style={styles.scoreTable}>
                  <View style={styles.scoreHeaderRow}>
                    <View style={[styles.scoreCell, styles.scoreCellDiv]}>
                      <Text style={styles.scoreHeaderTxt}>{labels.winHeader}</Text>
                    </View>
                    <View style={styles.scoreCell}>
                      <Text style={styles.scoreHeaderTxt}>{labels.loseHeader}</Text>
                    </View>
                  </View>
                  <View style={styles.scoreValRow}>
                    <View style={[styles.scoreCell, styles.scoreCellDiv]}>
                      <Text style={styles.scoreValTxt}>{stats.games_won}</Text>
                    </View>
                    <View style={styles.scoreCell}>
                      <Text style={styles.scoreValTxt}>{stats.games_lost}</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.scrollBtnRow}>
                  <Pressable onPress={() => { clearAllTimers(); setScreen('lobby'); }} style={({ pressed }) => [styles.scrollIconBtn, pressed && styles.pressed]}>
                    <Image source={ICON_WIN_BACK} resizeMode="contain" fadeDuration={0} style={styles.scrollBtnIcon} />
                  </Pressable>
                  <Pressable onPress={() => { clearAllTimers(); setScreen('lobby'); }} style={({ pressed }) => [styles.scrollIconBtn, pressed && styles.pressed]}>
                    <Image source={ICON_WIN_HOME} resizeMode="contain" fadeDuration={0} style={styles.scrollBtnIcon} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      Share.share({
                        message: `${rankings[0]?.name ?? labels.you} won Rush Mode in LUDO सम्राट!`,
                      }).catch(() => {});
                    }}
                    style={({ pressed }) => [styles.scrollIconBtn, pressed && styles.pressed]}>
                    <Image source={ICON_WIN_SHARE} resizeMode="contain" fadeDuration={0} style={styles.scrollBtnIcon} />
                  </Pressable>
                  <Pressable onPress={handleRestart} style={({ pressed }) => [styles.scrollReplayBtn, pressed && styles.pressed]}>
                    <Image source={ICON_WIN_REPLAY} resizeMode="contain" fadeDuration={0} style={styles.scrollReplayIcon} />
                  </Pressable>
                </View>
              </View>
            </View>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A254E' },
  fullBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  fillPress: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.94 }], opacity: 0.9 },

  arena: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  dockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  miniDockOuter: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniDockBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B53B8',
    borderWidth: 2,
    borderColor: '#F5C842',
    borderRadius: 12,
    paddingHorizontal: 4,
    paddingVertical: 3,
    gap: 5,
    elevation: 8,
  },
  miniDockBarNature: {
    backgroundColor: '#3E2411',
    borderColor: '#E8BC42',
  },
  miniPawnSlot: {
    width: 34,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPawnImg: { width: 32, height: 34 },
  miniTray: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#F5D6DA',
    borderWidth: 1.8,
    borderColor: '#7A4248',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  miniTrayNature: {
    backgroundColor: '#F5E8C6',
    borderColor: '#6E461E',
  },
  miniTrayReady: {
    borderColor: '#FFE066',
    borderWidth: 2.2,
  },
  arrowPointer: {
    position: 'absolute',
    zIndex: 20,
  },
  arrowTxt: {
    color: '#FFC824',
    fontSize: 24,
    fontWeight: '900',
    textShadowColor: '#5A1E00',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },

  boardWrap: { position: 'relative' },
  boardImg: { width: '100%', height: '100%' },
  yardLabelWrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  yardLabelTxt: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  yardCrownOverlay: { position: 'absolute', alignItems: 'center', justifyContent: 'center', zIndex: 85 },
  yardCrownNum: {
    position: 'absolute',
    color: '#FFF8D6',
    fontSize: 28,
    fontWeight: '900',
    top: '39%',
    textShadowColor: '#2B1100',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 5,
  },

  rushBadge: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(6, 26, 66, 0.88)',
    borderWidth: 1.5,
    borderColor: '#F5C842',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 3,
    zIndex: 40,
  },
  rushBadgeTxt: { color: '#FFE066', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },

  menuBtn: {
    position: 'absolute',
    left: 12,
    width: 30,
    height: 30,
    borderRadius: 15,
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

  popoverOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 8, 22, 0.24)',
    zIndex: 60,
  },
  cornerExitAnchor: {
    position: 'absolute',
    left: 12,
    alignItems: 'flex-start',
  },
  cornerExitCard: {
    backgroundColor: '#0A3E86',
    borderWidth: 2,
    borderColor: '#F5D247',
    borderRadius: 12,
    padding: 4.5,
    elevation: 14,
  },
  cornerExitTail: {
    width: 10,
    height: 10,
    marginLeft: 10,
    marginTop: -6,
    backgroundColor: '#0A3E86',
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: '#F5D247',
    transform: [{ rotate: '45deg' }],
    zIndex: -1,
  },
  exitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#B91C1C',
    borderWidth: 1.4,
    borderColor: '#FFE066',
    borderRadius: 8,
    paddingVertical: 5.5,
    paddingHorizontal: 14,
  },
  exitBtnIcon: { color: '#FFE066', fontSize: 13, fontWeight: '900', includeFontPadding: false },
  exitBtnTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '900', letterSpacing: 0.7, includeFontPadding: false },

  winOverlayRoot: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 90, justifyContent: 'flex-end', alignItems: 'center' },
  winDimScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(2, 8, 22, 0.42)' },
  scrollCardAnchor: { width: '100%', alignItems: 'center', zIndex: 10 },
  scrollTitleTxt: {
    position: 'absolute',
    color: '#FFE34D',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 0.6,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.92)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
    includeFontPadding: false,
  },
  scrollBody: {
    backgroundColor: '#072A6A',
    borderLeftWidth: 2.5,
    borderRightWidth: 2.5,
    borderBottomWidth: 2.5,
    borderColor: '#F5C842',
    borderBottomLeftRadius: 15,
    borderBottomRightRadius: 15,
    padding: 3,
    elevation: 18,
  },
  scrollBodyInner: {
    width: '100%',
    borderBottomLeftRadius: 11.5,
    borderBottomRightRadius: 11.5,
    backgroundColor: '#08327A',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(130, 188, 255, 0.28)',
    paddingTop: 18,
    paddingBottom: 11,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 10,
  },
  scrollRanks: { width: '100%', gap: 6 },
  scrollRankLine: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  scrollCrownSlot: { width: 32, alignItems: 'center', justifyContent: 'center' },
  scrollMiniCrownWrap: { width: 32, height: 22, alignItems: 'center', justifyContent: 'center' },
  scrollMiniCrown: { width: 32, height: 22 },
  scrollMiniCrownNum: { position: 'absolute', color: '#3B1700', fontSize: 10, fontWeight: '900', top: 6 },
  scrollRowBar: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, gap: 7 },
  scrollRowGold: { backgroundColor: '#FFD224', borderWidth: 1.5, borderColor: '#FFF3A0' },
  scrollRowDark: { backgroundColor: '#041C48', borderWidth: 1, borderColor: 'rgba(130, 178, 240, 0.25)' },
  scrollRowPin: { width: 20, height: 20 },
  scrollRowName: { flex: 1, fontSize: 13.5, fontWeight: '900' },
  scrollRowNameGold: { color: '#3B1700' },
  scrollRowNameDark: { color: '#E2ECFF' },
  scrollRewardWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  scrollCoinIcon: { width: 17, height: 17 },
  scrollWonTxt: { color: '#3B1700', fontSize: 12.5, fontWeight: '900' },
  scrollLostTxt: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  scoreTable: { width: '100%', borderRadius: 6, borderWidth: 1.6, borderColor: '#F5C842', overflow: 'hidden' },
  scoreHeaderRow: { flexDirection: 'row', backgroundColor: '#820B0E', borderBottomWidth: 1.4, borderBottomColor: '#F5C842' },
  scoreValRow: { flexDirection: 'row', backgroundColor: '#560508' },
  scoreCell: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  scoreCellDiv: { borderRightWidth: 1.4, borderRightColor: '#F5C842' },
  scoreHeaderTxt: { color: '#FFE066', fontSize: 12.5, fontWeight: '900', letterSpacing: 0.8 },
  scoreValTxt: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  scrollBtnRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  scrollIconBtn: { flex: 1, height: 38, borderRadius: 9, backgroundColor: '#1E7AD8', borderWidth: 1.8, borderColor: '#7CC6FF', alignItems: 'center', justifyContent: 'center' },
  scrollBtnIcon: { width: 22, height: 22 },
  scrollReplayBtn: { flex: 1.75, height: 38, borderRadius: 9, backgroundColor: '#36C91B', borderWidth: 1.8, borderColor: '#A8FF8E', alignItems: 'center', justifyContent: 'center' },
  scrollReplayIcon: { width: 26, height: 26 },
});
