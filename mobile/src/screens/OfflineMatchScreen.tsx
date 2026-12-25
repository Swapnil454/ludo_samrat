import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { localDb } from '../db/localDb';
import { safeVibrate } from '../utils/haptics';

const HOME_BG = require('../assets/home/ludo_home_bg.webp');
const BG_NATURE_GRASS = require('../assets/themes/bg_nature_grass.webp');
const BOARD_PRO_CLASSIC = require('../assets/themes/board_pro_classic.webp');
const BOARD_NATURE = require('../assets/themes/board_nature.webp');
const WOOD_STUMP_DISC = require('../assets/themes/wood_stump_disc.webp');
const DOCK_CONSOLE_PRO = require('../assets/themes/dock_console_pro.webp');
const PIN_STAND_MAROON = require('../assets/themes/pin_stand_maroon.webp');
const RING_SELECT_DASHED = require('../assets/themes/ring_select_dashed.webp');
const VICTORY_CROWN = require('../assets/themes/victory_crown.webp');
const SCROLL_HEADER_PRO = require('../assets/themes/scroll_header_pro.webp');
const ICON_WIN_BACK = require('../assets/themes/icon_win_back.webp');
const ICON_WIN_HOME = require('../assets/themes/icon_win_home.webp');
const ICON_WIN_SHARE = require('../assets/themes/icon_win_share.webp');
const ICON_WIN_REPLAY = require('../assets/themes/icon_win_replay.webp');
const TOP_COIN_SPARKLE = require('../assets/home/top_coin_sparkle.webp');
const TOP_DIAMOND_SPARKLE = require('../assets/home/top_gem_sparkle.webp');
const ICON_GLOBE = require('../assets/profile/icon_globe.webp');
const GIFT_BOX_MINI = require('../assets/gift/gift_box_home_3d.webp');
const ONLINE_AVATARS: readonly number[] = [
  require('../assets/themes/avatar_online_0.webp'),
  require('../assets/themes/avatar_online_1.webp'),
  require('../assets/themes/avatar_online_2.webp'),
  require('../assets/themes/avatar_online_3.webp'),
  require('../assets/themes/avatar_online_4.webp'),
  require('../assets/themes/avatar_online_5.webp'),
];

const PIN_RED = require('../assets/themes/token_pin_red.webp');
const PIN_GREEN = require('../assets/themes/token_pin_green.webp');
const PIN_YELLOW = require('../assets/themes/token_pin_yellow.webp');
const PIN_BLUE = require('../assets/themes/token_pin_blue.webp');

const BUG_RED = require('../assets/themes/bug_red.webp');
const BUG_GREEN = require('../assets/themes/bug_green.webp');
const BUG_YELLOW = require('../assets/themes/bug_yellow.webp');
const BUG_BLUE = require('../assets/themes/bug_blue.webp');
const BUG_WING_LEFT = require('../assets/themes/bug_wing_left.webp');
const BUG_WING_RIGHT = require('../assets/themes/bug_wing_right.webp');

const HAMMER_RED = require('../assets/themes/token_hammer_red.webp');
const HAMMER_GREEN = require('../assets/themes/token_hammer_green.webp');
const HAMMER_YELLOW = require('../assets/themes/token_hammer_yellow.webp');
const HAMMER_BLUE = require('../assets/themes/token_hammer_blue.webp');

const NINJA_RED = require('../assets/themes/token_ninja_red.webp');
const NINJA_GREEN = require('../assets/themes/token_ninja_green.webp');
const NINJA_YELLOW = require('../assets/themes/token_ninja_yellow.webp');
const NINJA_BLUE = require('../assets/themes/token_ninja_blue.webp');

const MASCOT_RED = require('../assets/themes/token_mascot_red.webp');
const MASCOT_GREEN = require('../assets/themes/token_mascot_green.webp');
const MASCOT_YELLOW = require('../assets/themes/token_mascot_yellow.webp');
const MASCOT_BLUE = require('../assets/themes/token_mascot_blue.webp');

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

const SEAT_META: Record<
  number,
  { key: ColorKey; pin: number; bug: number; hammer: number; ninja: number; mascot: number }
> = {
  0: { key: 'red', pin: PIN_RED, bug: BUG_RED, hammer: HAMMER_RED, ninja: NINJA_RED, mascot: MASCOT_RED },
  1: { key: 'green', pin: PIN_GREEN, bug: BUG_GREEN, hammer: HAMMER_GREEN, ninja: NINJA_GREEN, mascot: MASCOT_GREEN },
  2: { key: 'yellow', pin: PIN_YELLOW, bug: BUG_YELLOW, hammer: HAMMER_YELLOW, ninja: NINJA_YELLOW, mascot: MASCOT_YELLOW },
  3: { key: 'blue', pin: PIN_BLUE, bug: BUG_BLUE, hammer: HAMMER_BLUE, ninja: NINJA_BLUE, mascot: MASCOT_BLUE },
};

// Spinning circular wind vortex base aura for active Wind Ninja (3rd) & Cool Mascot (4th) pawns!
const WindSwirlRing = React.memo(function WindSwirlRing({
  size,
  footX,
  footY,
  colorKey,
}: {
  size: number;
  footX: number;
  footY: number;
  colorKey: ColorKey;
}) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    spin.setValue(0);
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 880,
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
      <Image source={WIND_SWIRL_RINGS[colorKey]} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} />
    </Animated.View>
  );
});

// Electric pulsing & rotating thunder shockwave aura for active Hammer (2nd) pawns!
const HammerThunderRing = React.memo(function HammerThunderRing({
  size,
  footX,
  footY,
  colorKey,
}: {
  size: number;
  footX: number;
  footY: number;
  colorKey: ColorKey;
}) {
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    spin.setValue(0);
    pulse.setValue(0);
    const sLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1600,
        easing: Easing.linear,
        isInteraction: false,
        useNativeDriver: true,
      }),
      { iterations: -1, resetBeforeIteration: true },
    );
    const pLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 360, easing: Easing.out(Easing.quad), isInteraction: false, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 360, easing: Easing.in(Easing.quad), isInteraction: false, useNativeDriver: true }),
      ]),
      { iterations: -1, resetBeforeIteration: true },
    );
    sLoop.start();
    pLoop.start();
    return () => {
      sLoop.stop();
      pLoop.stop();
    };
  }, [spin, pulse]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.1] });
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
        transform: [{ rotate }, { scale }],
      }}>
      <Image source={HAMMER_THUNDER_RINGS[colorKey]} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} />
    </Animated.View>
  );
});

// Active animation personality per special token style (Hammer power-slam, Wind cyclone hover, Mascot cool sway!)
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
    const dur = kind === 'hammer' ? 340 : 420;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: dur, easing: Easing.inOut(Easing.sin), isInteraction: false, useNativeDriver: true }),
        Animated.timing(anim, { toValue: 0, duration: dur, easing: Easing.inOut(Easing.sin), isInteraction: false, useNativeDriver: true }),
      ]),
      { iterations: -1, resetBeforeIteration: true },
    );
    loop.start();
    return () => loop.stop();
  }, [active, kind, anim]);

  const rot = anim.interpolate({
    inputRange: [0, 1],
    outputRange: kind === 'hammer' ? ['-9deg', '8deg'] : ['-5deg', '5deg'],
  });
  const ty = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, kind === 'ninja' ? -5.5 : -4],
  });
  const sc = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, active ? (kind === 'hammer' ? 1.09 : 1.06) : 1],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ translateY: ty }, { rotate: rot }, { scale: sc }],
      }}>
      <Image source={source} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} />
    </Animated.View>
  );
});

// Cute Nature Bug Pawn with isolated native-thread flapping translucent insect wings when active/moving!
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
        Animated.timing(flap, {
          toValue: 1,
          duration: 85,
          easing: Easing.inOut(Easing.sin),
          isInteraction: false,
          useNativeDriver: true,
        }),
        Animated.timing(flap, {
          toValue: 0,
          duration: 85,
          easing: Easing.inOut(Easing.sin),
          isInteraction: false,
          useNativeDriver: true,
        }),
      ]),
      { iterations: -1, resetBeforeIteration: true },
    );
    loop.start();
    return () => {
      loop.stop();
    };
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
            style={{
              position: 'absolute',
              width: wingW,
              height: wingH,
              left: -wingW * 0.56,
              top: size * 0.04,
              transform: [{ rotate: leftRot }],
            }}
          />
          <Animated.Image
            source={BUG_WING_RIGHT}
            resizeMode="contain"
            fadeDuration={0}
            style={{
              position: 'absolute',
              width: wingW,
              height: wingH,
              right: -wingW * 0.56,
              top: size * 0.04,
              transform: [{ rotate: rightRot }],
            }}
          />
        </>
      ) : null}
      <Image source={source} resizeMode="contain" fadeDuration={0} style={{ width: size, height: size }} />
    </Animated.View>
  );
});

const COLOR_TO_SEAT: Record<ColorKey, number> = { red: 0, green: 1, yellow: 2, blue: 3 };
const OPPOSITE_SEAT: Record<number, number> = { 0: 2, 1: 3, 2: 0, 3: 1 };

const YARD_NESTS: Record<number, readonly [number, number][]> = {
  0: [[2, 2], [2, 4], [4, 2], [4, 4]],
  1: [[2, 11], [2, 13], [4, 11], [4, 13]],
  2: [[11, 11], [11, 13], [13, 11], [13, 13]],
  3: [[11, 2], [11, 4], [13, 2], [13, 4]],
};

const RANK_COLORS = ['#FFD54F', '#E2E8F0', '#F59E0B', '#94A3B8'];

function rotatePt(pt: { x: number; y: number }, boardPx: number, turns: number): { x: number; y: number } {
  const t = ((turns % 4) + 4) % 4;
  if (t === 1) return { x: boardPx - pt.y, y: pt.x };
  if (t === 2) return { x: boardPx - pt.x, y: boardPx - pt.y };
  if (t === 3) return { x: pt.y, y: boardPx - pt.x };
  return pt;
}

function getCellCenter(
  seat: number,
  tokenId: number,
  progress: number,
  cellPx: number,
  boardTurns = 0,
): { x: number; y: number } {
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
  const { offlineConfig, setOfflineConfig, setScreen, goBack, recordMatchStats, stats, profile, user, localDiamonds, balances } = useApp();
  const onlineMeta = offlineConfig.onlineMeta;
  const [buddyTipOpen, setBuddyTipOpen] = useState(true);
  const myCoinsDisplay = balances?.total ?? localDb.wallet.get().coins;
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
        exit: 'बाहेर पडा',
        winner: 'विजेता!',
        congrats: 'अभिनंदन!',
        championSub: 'मॅच जिंकली',
        playAgain: 'पुन्हा खेळा',
        lostLbl: 'पराभूत',
        winHeader: 'WIN',
        loseHeader: 'LOSE',
        wonBadge: 'विजेता',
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
        exit: 'बाहर निकलें',
        winner: 'विजेता!',
        congrats: 'बधाई हो!',
        championSub: 'मैच जीते',
        playAgain: 'फिर खेलें',
        lostLbl: 'हार',
        winHeader: 'WIN',
        loseHeader: 'LOSE',
        wonBadge: 'विजेता',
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
      exit: 'EXIT',
      winner: 'VICTORY!',
      congrats: 'Congratulations!',
      championSub: 'MATCH CHAMPION',
      playAgain: 'PLAY AGAIN',
      lostLbl: 'Lost',
      winHeader: 'WIN',
      loseHeader: 'LOSE',
      wonBadge: 'WIN',
      tripleSix: 'Three 6s! Turn skipped',
      noMoves: 'No valid moves',
      bonusTurn: 'Bonus roll!',
      captured: 'CAPTURED!',
      homeGoal: 'HOME!',
    };
  }, [lang]);

  const humanSeat = COLOR_TO_SEAT[offlineConfig.playerColor] ?? 3;
  const boardTurns = (3 - humanSeat + 4) % 4; // Always rotates Player 1 / chosen color into lower-left home!
  const oppSeat = OPPOSITE_SEAT[humanSeat] ?? 1;
  const isPassPlay = offlineConfig.playType === 'pass_and_play';

  const isTeamUp = isPassPlay && offlineConfig.pnpGameMode === 'team_up';

  const buildInitialMatch = useCallback((): LocalMatchState => {
    const seats =
      isPassPlay && offlineConfig.customSeats && offlineConfig.customSeats.length >= 2
        ? offlineConfig.customSeats.map((cs, idx) => ({
            seat: cs.color === 'orange' || cs.color === 'purple' ? 3 : COLOR_TO_SEAT[cs.color] ?? 3,
            name: cs.name,
            isBot: cs.isBot,
            // Team Up: Player 1 & 3 -> Team 1, Player 2 & 4 -> Team 2
            team: isTeamUp ? ((idx % 2 === 0 ? 1 : 2) as 1 | 2) : undefined,
          }))
        : offlineConfig.playerCount === 2
          ? [
              { seat: humanSeat, name: labels.you, isBot: false },
              { seat: oppSeat, name: isPassPlay ? `${labels.pPrefix} 2` : labels.comFull, isBot: !isPassPlay },
            ]
          : [humanSeat, (humanSeat + 1) % 4, (humanSeat + 2) % 4, (humanSeat + 3) % 4].map((s, idx) => ({
              seat: s,
              name: idx === 0 ? labels.you : isPassPlay ? `${labels.pPrefix} ${idx + 1}` : `Bot ${idx}`,
              isBot: !isPassPlay && idx !== 0,
              team: isTeamUp ? ((idx % 2 === 0 ? 1 : 2) as 1 | 2) : undefined,
            }));
    const ruleMode = isPassPlay && offlineConfig.pnpGameMode === 'quick' ? 'quick' : 'classic';
    const match = createLocalMatch(ruleMode, seats, 0, 0, { teamUp: isTeamUp });
    if (isPassPlay && offlineConfig.oneTokenOut) {
      match.players.forEach(p => {
        if (p.tokens.length > 0) {
          p.tokens[0] = 0;
        }
      });
    }
    match.currentSeat = seats[0]?.seat ?? humanSeat;
    return match;
  }, [
    offlineConfig.playerCount,
    offlineConfig.customSeats,
    offlineConfig.pnpGameMode,
    offlineConfig.oneTokenOut,
    humanSeat,
    oppSeat,
    isPassPlay,
    isTeamUp,
    labels.you,
    labels.comFull,
    labels.pPrefix,
  ]);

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
  const winCardSlide = useRef(new Animated.Value(70)).current;
  const winCardOp = useRef(new Animated.Value(0)).current;
  const burstRef = useRef<CaptureBurstHandle | null>(null);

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

  const menuOpenRef = useRef(false);
  menuOpenRef.current = menuOpen;

  useEffect(() => {
    mountedRef.current = true;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menuOpenRef.current) {
        setMenuOpen(false);
        return true;
      }
      clearAsync();
      return goBack();
    });
    return () => {
      mountedRef.current = false;
      sub.remove();
      clearAsync();
    };
  }, [clearAsync, goBack]);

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

  // Record finished match stats once & slide up bottom Royal Scroll Card beneath top fireworks!
  useEffect(() => {
    if (match.phase !== 'finished') {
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

    winCardSlide.setValue(72);
    winCardOp.setValue(0);
    const t = setTimeout(() => {
      if (!mountedRef.current) {
        return;
      }
      Animated.parallel([
        Animated.spring(winCardSlide, {
          toValue: 0,
          tension: 95,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(winCardOp, {
          toValue: 1,
          duration: 360,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }, 550);

    return () => clearTimeout(t);
  }, [match.phase, match, humanSeat, isPassPlay, recordMatchStats, winCardSlide, winCardOp]);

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
      const startPt = getCellCenter(seat, tokenId, from, cellPx, boardTurns);
      const pts = [startPt, ...steps.map(prog => getCellCenter(seat, tokenId, prog, cellPx, boardTurns))];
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

          // 1. Trigger silky zero-lag GPU light burst, buzz, and leave attacker seated on the capture square
          const hitPt = getCellCenter(seat, tokenId, res.toProgress, cellPx, boardTurns);
          burstRef.current?.trigger(hitPt.x, hitPt.y);
          flashToast(labels.captured, 1250);
          safeVibrate(58, settings.vibration_enabled);

          // 2. Build ONE continuous distance-proportional native-thread spline per captured pin!
          //    (ZERO JS bridge round-trips across all 50+ squares -> buttery 120 FPS reverse!)
          const revAnimSpecs = res.captured.map(cap => {
            const p0 = getCellCenter(cap.seat, cap.tokenId, cap.fromProgress, cellPx, boardTurns);
            const revSteps = buildReversePath(cap.fromProgress);
            const rPts = [p0, ...revSteps.map(prog => getCellCenter(cap.seat, cap.tokenId, prog, cellPx, boardTurns))];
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
            const duration = Math.max(1150, Math.min(2200, Math.round((totalDist / cellPx) * 68)));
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
          const hitPt = getCellCenter(seat, tokenId, res.toProgress, cellPx, boardTurns);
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
      boardTurns,
      humanSeat,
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
    burstRef.current?.reset();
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
        const pt = getCellCenter(p.seat, tokId, prog, cellPx, boardTurns);
        const key = prog <= -1 ? `base_${p.seat}_${tokId}` : `${Math.round(pt.x)}_${Math.round(pt.y)}`;
        const arr = groups.get(key) ?? [];
        arr.push({ seat: p.seat, tokenId: tokId, progress: prog, x: pt.x, y: pt.y });
        groups.set(key, arr);
      });
    });
    return Array.from(groups.values());
  }, [match.players, hopInfo, reversingKeys, cellPx, boardTurns]);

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

  const isNature = offlineConfig.themeId === 'nature';
  const useCornerDocks = !onlineMeta && (isPassPlay || match.players.length > 2);
  const onlineHudH = onlineMeta ? 136 : 0;
  const menuBottom = onlineMeta
    ? dockPadBottom + onlineHudH + 8
    : useCornerDocks
      ? Math.max(insets.bottom, 12) + 8
      : dockPadBottom + dockH + 10;
  const miniDieWin = 44;
  const miniScaleRatio = miniDieWin / Math.max(1, dieSheetWin);

  const renderCornerDock = (rSeat: number, pawnOnLeft: boolean) => {
    const seat = (rSeat - boardTurns + 4) % 4;
    const p = match.players.find(pl => pl.seat === seat);
    if (!p) {
      return <View key={`cd-empty-${rSeat}`} style={styles.cornerSpacer} />;
    }
    const pMeta = SEAT_META[seat] ?? SEAT_META[3];
    const isTurn = seat === activeSeat;
    const canTapRoll = isTurn && canHumanRoll;
    return (
      <View
        key={`cd-${seat}`}
        style={[
          styles.cornerDockOuter,
          !isTurn && styles.cornerDockIdle,
        ]}>
        <View
          style={[
            styles.cornerDockBar,
            isNature && styles.cornerDockBarNature,
            isTurn && styles.cornerDockBarActive,
          ]}>
          {pawnOnLeft ? (
            <View style={styles.cornerPawnSlot}>
              <Image source={getSeatPawnImage(seat)} resizeMode="contain" fadeDuration={0} style={styles.cornerPawnImg} />
            </View>
          ) : null}

          <Pressable
            disabled={!canTapRoll}
            onPress={executeRoll}
            hitSlop={10}
            style={[
              styles.cornerTray,
              isNature && styles.cornerTrayNature,
              canTapRoll && styles.cornerTrayReady,
            ]}>
            {isTurn ? (
              <View style={{ width: miniDieWin, height: miniDieWin, alignItems: 'center', justifyContent: 'center', overflow: 'visible' }}>
                <View style={{ transform: [{ scale: miniScaleRatio }] }}>
                  <Animated.View
                    style={{
                      width: dieSheetWin,
                      height: dieSheetWin,
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'visible',
                      transform: [
                        { translateY: dieLift },
                        { scale: rollPhase !== 'idle' ? dieScale : canTapRoll ? readyDieScale : 1 },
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
                </View>
              </View>
            ) : (
              <Image
                source={DIE_REST[pMeta.key][0]}
                resizeMode="contain"
                fadeDuration={0}
                style={{ width: miniDieWin - 4, height: miniDieWin - 4, opacity: 0.42 }}
              />
            )}
          </Pressable>

          {!pawnOnLeft ? (
            <View style={styles.cornerPawnSlot}>
              <Image source={getSeatPawnImage(seat)} resizeMode="contain" fadeDuration={0} style={styles.cornerPawnImg} />
            </View>
          ) : null}
        </View>

        {canTapRoll ? (
          <View
            pointerEvents="none"
            style={[
              styles.cornerArrow,
              pawnOnLeft ? { right: -26 } : { left: -26 },
            ]}>
            <Text style={styles.cornerArrowTxt}>{pawnOnLeft ? '◀' : '▶'}</Text>
          </View>
        ) : null}
      </View>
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
  const bugSize = Math.round(cellPx * 0.94);
  const specialSize = Math.round(cellPx * 1.38);
  const getSeatTokenStyle = (seat: number): 'classic' | 'hammer' | 'ninja' | 'mascot' =>
    isPassPlay || seat === humanSeat ? offlineConfig.tokenStyle : 'classic';
  const getSeatPawnImage = (seat: number): number => {
    const m = SEAT_META[seat] ?? SEAT_META[3];
    const st = getSeatTokenStyle(seat);
    if (st === 'hammer') {
      return m.hammer;
    }
    if (st === 'ninja') {
      return m.ninja;
    }
    if (st === 'mascot') {
      return m.mascot;
    }
    return isNature ? m.bug : m.pin;
  };

  const shownDiceVal =
    match.phase === 'awaiting_move' && match.pendingDice > 0 ? match.pendingDice : diceDisplay;

  const rankings = match.phase === 'finished' ? getLocalRankings(match) : [];
  const winnerSeat = rankings[0]?.seat ?? humanSeat;
  const isFinished = match.phase === 'finished';

  // Exact center of the rotated 6x6 winner yard for stamping the #1 golden crown on the board!
  const winnerRSeat = (winnerSeat + boardTurns) % 4;
  const winnerYardPos =
    winnerRSeat === 0
      ? { left: 0, top: 0 }
      : winnerRSeat === 1
        ? { left: 9 * cellPx, top: 0 }
        : winnerRSeat === 2
          ? { left: 9 * cellPx, top: 9 * cellPx }
          : { left: 0, top: 9 * cellPx };

  const handleShareWin = useCallback(() => {
    const winName = rankings[0]?.name ?? labels.you;
    Share.share({
      message: `${winName} won a match in LUDO सम्राट! ${labels.winHeader}: ${stats.games_won} | ${labels.loseHeader}: ${stats.games_lost}`,
    }).catch(() => {});
  }, [rankings, labels.you, labels.winHeader, labels.loseHeader, stats.games_won, stats.games_lost]);

  const scrollW = Math.min(screenW - 14, 384);
  const scrollH = Math.round(scrollW * (180 / 1080));

  return (
    <View style={styles.root}>
      {/* Previous Dark Patterned Ludo Wallpaper */}
      <Image pointerEvents="none" source={bgSource} resizeMode="cover" style={styles.fullBg} />
      <View pointerEvents="none" style={[styles.fullBg, { backgroundColor: bgTint }]} />

      {/* Board Area (shifts smoothly up to TOP side when match finishes so fireworks & board crown shine!) */}
      <View
        style={[
          styles.boardArea,
          isFinished
            ? { justifyContent: 'flex-start', paddingTop: Math.max(insets.top, 8) + 4 }
            : { paddingTop: Math.max(insets.top, 8), paddingBottom: useCornerDocks ? Math.max(insets.bottom, 10) : 0, gap: useCornerDocks ? 10 : 0 },
        ]}>
        {/* Top 2 Per-Home Dice Docks (for Pass N Play & 3P/4P matches) */}
        {useCornerDocks && !isFinished ? (
          <View style={[styles.cornerDockRow, { width: boardPx }]}>
            {renderCornerDock(0, true)}
            {renderCornerDock(1, false)}
          </View>
        ) : null}

        <View style={[styles.boardWrap, { width: boardPx, height: boardPx }]}>
          <Image
            source={isNature ? BOARD_NATURE : BOARD_PRO_CLASSIC}
            resizeMode="contain"
            fadeDuration={0}
            style={[styles.boardImg, boardTurns > 0 ? { transform: [{ rotate: `${boardTurns * 90}deg` }] } : undefined]}
          />

          {/* #1 Golden Crown Stamp inside Winning Player's Home Yard */}
          {isFinished ? (
            <View
              pointerEvents="none"
              style={[
                styles.yardCrownOverlay,
                {
                  left: winnerYardPos.left,
                  top: winnerYardPos.top,
                  width: 6 * cellPx,
                  height: 6 * cellPx,
                },
              ]}>
              <Image
                source={VICTORY_CROWN}
                resizeMode="contain"
                style={{ width: 4.5 * cellPx, height: 3.2 * cellPx }}
              />
              <Text style={styles.yardCrownNum}>1</Text>
            </View>
          ) : null}

          {/* Clean White Yard Player Names aligned to rotated yards */}
          {match.players.map(p => {
            const rSeat = (p.seat + boardTurns) % 4;
            const left = rSeat === 0 || rSeat === 3 ? 0 : 9 * cellPx;
            const top = rSeat === 0 || rSeat === 1 ? cellPx * 0.12 : 14.22 * cellPx;
            return (
              <View key={`yl-${p.seat}`} pointerEvents="none" style={[styles.yardLabelWrap, { left, top, width: 6 * cellPx }]}>
                <Text numberOfLines={1} style={styles.yardLabelTxt}>
                  {p.team ? `${p.name} · T${p.team}` : p.name}
                </Text>
              </View>
            );
          })}

          {/* Reusable 3-slot zero-lag GPU light burst pool for captures */}
          <CaptureBurstPool ref={burstRef} cellPx={cellPx} />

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
              const footX = tok.x + fanSpread;
              const footY = tok.y;
              const seatStyle = getSeatTokenStyle(tok.seat);

              // Bespoke Special Pawns (Hammer / Wind Ninja / Cool Mascot) — ONLY on human's seat!
              if (seatStyle !== 'classic') {
                const drawSp = count > 1 ? specialSize * 0.88 : specialSize;
                const isWindPawn = seatStyle === 'ninja' || seatStyle === 'mascot';
                return (
                  <React.Fragment key={`p-${tok.seat}-${tok.tokenId}`}>
                    {isActiveTurnLegal ? (
                      isWindPawn ? (
                        <WindSwirlRing
                          size={cellPx * 1.44}
                          footX={footX}
                          footY={footY}
                          colorKey={meta.key}
                        />
                      ) : (
                        <HammerThunderRing
                          size={cellPx * 1.38}
                          footX={footX}
                          footY={footY}
                          colorKey={meta.key}
                        />
                      )
                    ) : null}
                    <Pressable
                      disabled={!isTappable}
                      onPress={() => executeMove(tok.tokenId)}
                      hitSlop={isTappable ? 12 : 0}
                      style={[
                        styles.pinPress,
                        {
                          left: footX - drawSp / 2,
                          top: footY - drawSp * 0.74,
                          width: drawSp,
                          height: drawSp,
                          overflow: 'visible',
                          zIndex: isActiveTurnLegal ? 45 + Math.round(footY) : 20 + Math.round(footY) + gIdx,
                        },
                      ]}>
                      <SpecialPawnArt
                        source={getSeatPawnImage(tok.seat)}
                        size={drawSp}
                        kind={seatStyle}
                        active={isActiveTurnLegal}
                      />
                    </Pressable>
                  </React.Fragment>
                );
              }

              if (isNature) {
                const drawBug = count > 1 ? bugSize * 0.84 : bugSize;
                return (
                  <React.Fragment key={`p-${tok.seat}-${tok.tokenId}`}>
                    {/* Soft natural oval ground shadow under bug pawn */}
                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        width: drawBug * 0.72,
                        height: drawBug * 0.28,
                        borderRadius: 999,
                        backgroundColor: 'rgba(28, 18, 6, 0.34)',
                        left: footX - (drawBug * 0.72) / 2,
                        top: footY + drawBug * 0.26,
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
                          left: footX - drawBug / 2,
                          top: footY - drawBug * 0.50,
                          width: drawBug,
                          height: drawBug,
                          overflow: 'visible',
                          zIndex: isActiveTurnLegal ? 45 + Math.round(footY) : 20 + Math.round(footY) + gIdx,
                        },
                      ]}>
                      <FlyingBug source={meta.bug} size={drawBug} flying={isActiveTurnLegal} />
                    </Pressable>
                  </React.Fragment>
                );
              }

              const drawSize = count > 1 ? pinSize * 0.88 : pinSize;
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

          {/* Single-Spline Smooth Native-Thread Hopping Pin / Special Pawn / Flying Bug */}
          {hopInfo ? (
            (() => {
              const hopStyle = getSeatTokenStyle(hopInfo.seat);
              if (hopStyle !== 'classic') {
                const isWind = hopStyle === 'ninja' || hopStyle === 'mascot';
                return (
                  <>
                    <Animated.View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        width: cellPx * 1.24,
                        height: cellPx * 1.24,
                        marginLeft: -(cellPx * 0.62),
                        marginTop: -(cellPx * 0.62),
                        zIndex: 66,
                        transform: [
                          { translateX: hopInfo.x },
                          { translateY: hopInfo.y },
                          { scale: hopInfo.shadowScale },
                        ],
                      }}>
                      <Image
                        source={
                          isWind
                            ? WIND_SWIRL_RINGS[SEAT_META[hopInfo.seat].key]
                            : HAMMER_THUNDER_RINGS[SEAT_META[hopInfo.seat].key]
                        }
                        resizeMode="contain"
                        fadeDuration={0}
                        style={{ width: cellPx * 1.24, height: cellPx * 1.24, opacity: 0.85 }}
                      />
                    </Animated.View>
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.hopPin,
                        {
                          width: specialSize,
                          height: specialSize,
                          marginLeft: -specialSize / 2,
                          marginTop: -specialSize * 0.74,
                          overflow: 'visible',
                          transform: [
                            { translateX: hopInfo.x },
                            { translateY: Animated.add(hopInfo.y, hopInfo.lift) },
                            { scale: hopInfo.scale },
                          ],
                        },
                      ]}>
                      <SpecialPawnArt
                        source={getSeatPawnImage(hopInfo.seat)}
                        size={specialSize}
                        kind={hopStyle}
                        active
                      />
                    </Animated.View>
                  </>
                );
              }
              return isNature ? (
              <>
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: bugSize * 0.72,
                    height: bugSize * 0.28,
                    marginLeft: -(bugSize * 0.36),
                    marginTop: bugSize * 0.26,
                    borderRadius: 999,
                    backgroundColor: 'rgba(28, 18, 6, 0.38)',
                    zIndex: 66,
                    transform: [
                      { translateX: hopInfo.x },
                      { translateY: hopInfo.y },
                      { scale: hopInfo.shadowScale },
                    ],
                  }}
                />
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.hopPin,
                    {
                      width: bugSize,
                      height: bugSize,
                      marginLeft: -bugSize / 2,
                      marginTop: -bugSize * 0.50,
                      overflow: 'visible',
                      transform: [
                        { translateX: hopInfo.x },
                        { translateY: Animated.add(hopInfo.y, hopInfo.lift) },
                        { scale: hopInfo.scale },
                      ],
                    },
                  ]}>
                  <FlyingBug source={SEAT_META[hopInfo.seat].bug} size={bugSize} flying />
                </Animated.View>
              </>
            ) : (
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
            );
            })()
          ) : null}

          {/* Home-Goal Sparkle Celebration Burst */}
          {homeBurst ? <HomeCelebration key={homeBurst.key} burst={homeBurst} onDone={clearHomeBurst} /> : null}

          {/* Captured Opponent Pin(s) / Special Pawn(s) / Bug(s) Reversing Back Smoothly Along Track to Yard! */}
          {reversingList.map(rev => {
            const revStyle = getSeatTokenStyle(rev.seat);
            return (
            <React.Fragment key={`rev-${rev.key}`}>
              {revStyle !== 'classic' ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.hopPin,
                    {
                      width: specialSize,
                      height: specialSize,
                      marginLeft: -specialSize / 2,
                      marginTop: -specialSize * 0.74,
                      overflow: 'visible',
                      zIndex: 68,
                      transform: [
                        { translateX: rev.x },
                        { translateY: Animated.add(rev.y, rev.lift) },
                        { scale: 1.04 },
                      ],
                    },
                  ]}>
                  <SpecialPawnArt
                    source={getSeatPawnImage(rev.seat)}
                    size={specialSize}
                    kind={revStyle}
                    active
                  />
                </Animated.View>
              ) : isNature ? (
                <>
                  <Animated.View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      width: bugSize * 0.68,
                      height: bugSize * 0.26,
                      marginLeft: -(bugSize * 0.34),
                      marginTop: bugSize * 0.26,
                      borderRadius: 999,
                      backgroundColor: 'rgba(28, 18, 6, 0.36)',
                      zIndex: 62,
                      transform: [{ translateX: rev.x }, { translateY: rev.y }],
                    }}
                  />
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.hopPin,
                      {
                        width: bugSize,
                        height: bugSize,
                        marginLeft: -bugSize / 2,
                        marginTop: -bugSize * 0.50,
                        overflow: 'visible',
                        zIndex: 68,
                        transform: [
                          { translateX: rev.x },
                          { translateY: Animated.add(rev.y, rev.lift) },
                          { scale: 1.04 },
                        ],
                      },
                    ]}>
                    <FlyingBug source={SEAT_META[rev.seat].bug} size={bugSize} flying />
                  </Animated.View>
                </>
              ) : (
                <>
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
                </>
              )}
            </React.Fragment>
            );
          })}
        </View>

        {/* Bottom 2 Per-Home Dice Docks (for Pass N Play & 3P/4P matches) */}
        {useCornerDocks && !isFinished ? (
          <View style={[styles.cornerDockRow, { width: boardPx }]}>
            {renderCornerDock(3, true)}
            {renderCornerDock(2, false)}
          </View>
        ) : null}

        {toast ? (
          <View style={styles.toastWrap}>
            <Text style={styles.toastTxt}>{toast}</Text>
          </View>
        ) : null}
      </View>

      {/* Bottom Dock hidden while Victory Scroll Overlay is shown so card sits cleanly at bottom */}
      {!isFinished ? (
        <Pressable
          onPress={() => setMenuOpen(true)}
          hitSlop={12}
          accessibilityLabel="Game menu"
          style={({ pressed }) => [
            styles.menuBtn,
            { bottom: menuBottom },
            pressed && styles.pressed,
          ]}>
          <View style={styles.menuLine} />
          <View style={styles.menuLine} />
          <View style={styles.menuLine} />
        </Pressable>
      ) : null}

      {/* Seamless Bottom Dock: Online Player Profile & Stats HUD (Image 4) OR Nature OR Classic */}
      {!isFinished && !useCornerDocks ? (
      <View style={[styles.dockWrap, { paddingBottom: dockPadBottom }]}>
        {onlineMeta ? (
          <View style={[styles.onlineHudWrap, { width: Math.min(screenW - 8, 424) }]}>
            {/* Dismissible Buddy Chat Tip Bubble above Opponent */}
            {buddyTipOpen ? (
              <View style={styles.buddyBubble}>
                <Pressable
                  onPress={() => setBuddyTipOpen(false)}
                  hitSlop={8}
                  style={styles.buddyCloseBtn}>
                  <Text style={styles.buddyCloseTxt}>✕</Text>
                </Pressable>
                <Text style={styles.buddyTxt}>
                  {lang === 'mr'
                    ? 'बडी म्हणून जोडा आणि कस्टम चॅट सुरू करा!'
                    : lang === 'hi'
                    ? 'बडी जोड़ें और कस्टम चैट शुरू करें!'
                    : 'Add as buddy & start custom chat!'}
                </Text>
                <View style={styles.buddyTail} />
              </View>
            ) : null}

            {/* Floating Avatars + Globes + Chat / Gift + Center Down Arrow */}
            <View style={styles.onlineAvatarsRow}>
              {/* Left: Your Avatar + Chat Dots + Globe */}
              <View style={styles.onlineAvatarLeftGroup}>
                <View style={styles.onlineAvatarWrap}>
                  <Pressable onPress={() => setBuddyTipOpen(true)} style={styles.chatDotsBtn}>
                    <Text style={styles.chatDotsTxt}>•••</Text>
                  </Pressable>
                  <View style={[styles.onlinePortrait, !isRightTurn && styles.onlinePortraitActive]}>
                    <Image
                      source={ONLINE_AVATARS[onlineMeta.playerAvatarIdx % ONLINE_AVATARS.length]}
                      resizeMode="cover"
                      fadeDuration={0}
                      style={styles.onlinePortraitImg}
                    />
                  </View>
                </View>
                <Image source={ICON_GLOBE} resizeMode="contain" fadeDuration={0} style={styles.onlineGlobeImg} />
              </View>

              {/* Center Downward Golden Pointer Above Dice */}
              <View style={styles.onlineArrowWrap}>
                <View style={styles.onlineDownArrow} />
              </View>

              {/* Right: Globe + Gift + Opponent Avatar */}
              <View style={styles.onlineAvatarRightGroup}>
                <Image source={ICON_GLOBE} resizeMode="contain" fadeDuration={0} style={styles.onlineGlobeImg} />
                <View style={styles.onlineAvatarWrap}>
                  <Pressable onPress={() => {}} style={styles.giftMiniBtn}>
                    <Image source={GIFT_BOX_MINI} resizeMode="contain" fadeDuration={0} style={styles.giftMiniImg} />
                  </Pressable>
                  <View style={[styles.onlinePortrait, isRightTurn && styles.onlinePortraitActive]}>
                    <Image
                      source={ONLINE_AVATARS[onlineMeta.opponentAvatarIdx % ONLINE_AVATARS.length]}
                      resizeMode="cover"
                      fadeDuration={0}
                      style={styles.onlinePortraitImg}
                    />
                  </View>
                </View>
              </View>
            </View>

            {/* Exact Bottom Royal-Blue Gold-Trimmed Stats Bar + Centered 3D Die */}
            <View style={styles.onlineStatsBar}>
              {/* Left Wing: You */}
              <View style={styles.onlineStatSideLeft}>
                <View style={styles.onlinePinCol}>
                  <Image source={leftMeta.pin} resizeMode="contain" fadeDuration={0} style={styles.onlinePinImg} />
                  <View style={styles.connDotsRow}>
                    {[0, 1, 2, 3, 4].map(d => (
                      <View key={d} style={styles.connDotOn} />
                    ))}
                  </View>
                </View>
                <View style={styles.onlineTextCol}>
                  <View style={styles.onlineMiniStatRow}>
                    <Image source={TOP_DIAMOND_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.onlineMiniIcon} />
                    <Text style={styles.onlineMiniVal}>{localDiamonds.toLocaleString()}</Text>
                  </View>
                  <Text numberOfLines={1} style={styles.onlineNameTxt}>
                    {profile?.display_name ?? user?.display_name ?? labels.you}
                  </Text>
                  <View style={styles.onlineMiniStatRow}>
                    <View style={styles.onlineHelpDot}>
                      <Text style={styles.onlineHelpTxt}>?</Text>
                    </View>
                    <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.onlineMiniIcon} />
                    <Text style={styles.onlineMiniVal}>{myCoinsDisplay.toLocaleString()}</Text>
                  </View>
                </View>
              </View>

              {/* Center Recessed Rounded Cream 3D Die Tray */}
              <Pressable
                disabled={!canHumanRoll}
                onPress={executeRoll}
                hitSlop={10}
                style={styles.onlineDieWell}>
                <Animated.View
                  style={{
                    width: 48,
                    height: 48,
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'visible',
                    transform: [
                      { translateY: dieLift },
                      { scale: rollPhase !== 'idle' ? dieScale : canHumanRoll ? readyDieScale : 1 },
                    ],
                  }}>
                  {rollPhase === 'tumble' ? (
                    <View style={{ width: dieSheetWin, height: dieSheetWin, overflow: 'hidden', transform: [{ scale: 48 / Math.max(1, dieSheetWin) }] }}>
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
                    <View style={{ width: dieRestSize, height: dieRestSize, overflow: 'hidden', transform: [{ scale: 48 / Math.max(1, dieRestSize) }] }}>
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
                      style={{ width: 48, height: 48 }}
                    />
                  )}
                </Animated.View>
              </Pressable>

              {/* Right Wing: Opponent */}
              <View style={styles.onlineStatSideRight}>
                <View style={[styles.onlineTextCol, { alignItems: 'flex-end' }]}>
                  <Text numberOfLines={1} style={styles.onlineNameTxt}>
                    {onlineMeta.opponentName}
                  </Text>
                  <View style={styles.onlineMiniStatRow}>
                    <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.onlineMiniIcon} />
                    <Text style={styles.onlineMiniVal}>{onlineMeta.opponentCoins.toLocaleString()}</Text>
                  </View>
                </View>
                <View style={styles.onlinePinCol}>
                  <Image source={rightShownMeta.pin} resizeMode="contain" fadeDuration={0} style={styles.onlinePinImg} />
                  <View style={styles.connDotsRow}>
                    {[0, 1, 2, 3, 4].map(d => (
                      <View key={d} style={styles.connDotOn} />
                    ))}
                  </View>
                </View>
              </View>
            </View>
          </View>
        ) : isNature ? (
          <View style={[styles.natureDockRow, { width: Math.min(screenW - 14, 430), height: dockH + 4 }]}>
            {/* Left Wooden Tree-Stump Pedestal + Player Bug Avatar */}
            <Pressable
              disabled={!canHumanRoll || isRightTurn}
              onPress={executeRoll}
              hitSlop={8}
              style={[
                styles.stumpWrap,
                { width: Math.round(dockH * 0.94), height: Math.round(dockH * 0.94) },
              ]}>
              {!isRightTurn ? (
                <Animated.View pointerEvents="none" style={[styles.stumpGlowRing, { opacity: activeDockRingOp }]} />
              ) : null}
              <Image source={WOOD_STUMP_DISC} resizeMode="contain" style={styles.stumpImg} />
              <Image
                source={getSeatPawnImage(leftPlayer.seat)}
                resizeMode="contain"
                style={[
                  styles.stumpBugImg,
                  !isRightTurn ? styles.dockPinActive : styles.dockPinIdle,
                ]}
              />
            </Pressable>

            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.natureDockName}>
              {leftPlayer.name}
            </Text>

            {/* Center 3D Rounded Exact-Landing Die directly over Lush Meadow Grass */}
            <Pressable
              disabled={!canHumanRoll}
              onPress={executeRoll}
              hitSlop={10}
              style={{
                width: trayW + 10,
                height: trayH + 10,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'visible',
                zIndex: 50,
              }}>
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  bottom: 6,
                  width: Math.round(dieFrame * 0.72),
                  height: Math.round(dieFrame * 0.22),
                  borderRadius: 999,
                  backgroundColor: '#0A2404',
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

            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.natureDockName}>
              {rightLabel}
            </Text>

            {/* Right Wooden Tree-Stump Pedestal + Opponent Bug Avatar */}
            <View
              pointerEvents="none"
              style={[
                styles.stumpWrap,
                { width: Math.round(dockH * 0.94), height: Math.round(dockH * 0.94) },
              ]}>
              {isRightTurn ? (
                <Animated.View pointerEvents="none" style={[styles.stumpGlowRing, { opacity: activeDockRingOp }]} />
              ) : null}
              <Image source={WOOD_STUMP_DISC} resizeMode="contain" style={styles.stumpImg} />
              <Image
                source={rightShownMeta.bug}
                resizeMode="contain"
                style={[
                  styles.stumpBugImg,
                  isRightTurn ? styles.dockPinActive : styles.dockPinIdle,
                ]}
              />
            </View>
          </View>
        ) : (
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
              source={getSeatPawnImage(leftPlayer.seat)}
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
        )}
      </View>
      ) : null}

      {/* Small Bottom-Left Corner Exit Popover (same-window overlay -> pixel-exact above ≡ button!) */}
      {menuOpen && !isFinished ? (
        <Pressable style={styles.popoverOverlay} onPress={() => setMenuOpen(false)}>
          <View style={[styles.cornerExitAnchor, { bottom: menuBottom + 38 }]}>
            <View style={styles.cornerExitCard}>
              <Pressable
                onPress={() => {
                  clearAsync();
                  setMenuOpen(false);
                  if (onlineMeta) {
                    setOfflineConfig({ ...offlineConfig, onlineMeta: undefined });
                  }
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

      {/* TOP Fireworks Celebration Over Board + BOTTOM Exact Royal Blue & Gold Scroll Card */}
      {isFinished ? (
        <View pointerEvents="box-none" style={styles.winOverlayRoot}>
          {/* Subtle dim scrim so bright fireworks & crown pop cleanly over the board */}
          <View pointerEvents="none" style={styles.winDimScrim} />

          {/* Realistic Rockets Launch from Bottom -> Explode Over Top Board! */}
          <VictorySkyblasters visible screenW={screenW} screenH={screenH} />

          {/* Bottom Royal Scroll Card (matching reference layout!) */}
          <Animated.View
            style={[
              styles.scrollCardAnchor,
              {
                paddingBottom: Math.max(insets.bottom, 10) + 6,
                opacity: winCardOp,
                transform: [{ translateY: winCardSlide }],
              },
            ]}>
            {/* Subtle Brand Wordmark Above Scroll Roller */}
            <View pointerEvents="none" style={styles.brandCrestRow}>
              <Image source={VICTORY_CROWN} resizeMode="contain" style={styles.brandCrestCrown} />
              <Text style={styles.brandCrestLudo}>LUDO</Text>
              <Text style={styles.brandCrestSamrat}>सम्राट</Text>
            </View>

            {/* 3D Royal-Blue & Turned Brass/Gold Scroll Roller Header */}
            <View style={{ width: scrollW, height: scrollH, alignItems: 'center', justifyContent: 'center', zIndex: 5 }}>
              <Image
                pointerEvents="none"
                source={SCROLL_HEADER_PRO}
                resizeMode="stretch"
                style={{ width: scrollW, height: scrollH }}
              />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.scrollTitleTxt, { maxWidth: Math.round(scrollW * 0.72) }]}>
                {labels.congrats}
              </Text>
            </View>

            {/* Glowing Golden-Trimmed Royal-Blue Scroll Body (exact roller inner width = 81.8%!) */}
            <View
              style={[
                styles.scrollBody,
                { width: Math.round(scrollW * 0.818), marginTop: -Math.round(scrollH * 0.22) },
              ]}>
              <View style={styles.scrollBodyInner}>
              {/* Rankings List (#1 golden highlight bar, #2+ dark navy recessed bar) */}
              <View style={styles.scrollRanks}>
                {rankings.map(r => {
                  const isFirst = r.rank === 1;
                  return (
                    <View key={r.seat} style={styles.scrollRankLine}>
                      {/* Left #1 Crown Badge */}
                      <View style={styles.scrollCrownSlot}>
                        {isFirst ? (
                          <View style={styles.scrollMiniCrownWrap}>
                            <Image source={VICTORY_CROWN} resizeMode="contain" style={styles.scrollMiniCrown} />
                            <Text style={styles.scrollMiniCrownNum}>1</Text>
                          </View>
                        ) : null}
                      </View>
                      {/* Row Bar */}
                      <View style={[styles.scrollRowBar, isFirst ? styles.scrollRowGold : styles.scrollRowDark]}>
                        <Image
                          source={getSeatPawnImage(r.seat)}
                          resizeMode="contain"
                          style={styles.scrollRowPin}
                        />
                        <Text
                          numberOfLines={1}
                          style={[styles.scrollRowName, isFirst ? styles.scrollRowNameGold : styles.scrollRowNameDark]}>
                          {r.name}
                        </Text>
                        {isFirst ? (
                          <View style={styles.scrollRewardWrap}>
                            <Image source={TOP_COIN_SPARKLE} resizeMode="contain" style={styles.scrollCoinIcon} />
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

              {/* Classic Crimson/Maroon WIN | LOSE Split Score Table (Real Local Stats!) */}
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

              {/* Exact 4-Button Bottom Action Row: Back | Home | Share | Green Replay */}
              <View style={styles.scrollBtnRow}>
                <Pressable
                  onPress={() => {
                    clearAsync();
                    setScreen('lobby');
                  }}
                  style={({ pressed }) => [styles.scrollIconBtn, pressed && styles.pressed]}>
                  <View pointerEvents="none" style={styles.btnTopSheen} />
                  <Image source={ICON_WIN_BACK} resizeMode="contain" style={styles.scrollBtnIcon} />
                </Pressable>
                <Pressable
                  onPress={() => {
                    clearAsync();
                    setScreen('lobby');
                  }}
                  style={({ pressed }) => [styles.scrollIconBtn, pressed && styles.pressed]}>
                  <View pointerEvents="none" style={styles.btnTopSheen} />
                  <Image source={ICON_WIN_HOME} resizeMode="contain" style={styles.scrollBtnIcon} />
                </Pressable>
                <Pressable
                  onPress={handleShareWin}
                  style={({ pressed }) => [styles.scrollIconBtn, pressed && styles.pressed]}>
                  <View pointerEvents="none" style={styles.btnTopSheen} />
                  <Image source={ICON_WIN_SHARE} resizeMode="contain" style={styles.scrollBtnIcon} />
                </Pressable>
                <Pressable
                  onPress={handleRestart}
                  style={({ pressed }) => [styles.scrollReplayBtn, pressed && styles.pressed]}>
                  <View pointerEvents="none" style={styles.btnTopSheenGreen} />
                  <Image source={ICON_WIN_REPLAY} resizeMode="contain" style={styles.scrollReplayIcon} />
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
  pressed: { transform: [{ scale: 0.94 }], opacity: 0.92 },

  cornerDockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  cornerSpacer: { width: 98, height: 58 },
  cornerDockOuter: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  cornerDockIdle: { opacity: 0.62 },
  cornerDockBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B53B8',
    borderWidth: 2,
    borderColor: '#C59A32',
    borderRadius: 12,
    paddingHorizontal: 4,
    paddingVertical: 3,
    gap: 5,
    elevation: 8,
  },
  cornerDockBarNature: { backgroundColor: '#3E2411', borderColor: '#B58932' },
  cornerDockBarActive: { borderColor: '#FFE87A', borderWidth: 2.4, elevation: 12 },
  cornerPawnSlot: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  cornerPawnImg: { width: 32, height: 34 },
  cornerTray: {
    width: 50,
    height: 50,
    borderRadius: 10,
    backgroundColor: '#F5D6DA',
    borderWidth: 1.8,
    borderColor: '#7A4248',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  cornerTrayNature: { backgroundColor: '#F5E8C6', borderColor: '#6E461E' },
  cornerTrayReady: { borderColor: '#FFE066', borderWidth: 2.2 },
  cornerArrow: { position: 'absolute', zIndex: 20 },
  cornerArrowTxt: {
    color: '#FFC824',
    fontSize: 22,
    fontWeight: '900',
    textShadowColor: '#5A1E00',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },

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
  /* Exact Online Match HUD (Image 4: floating avatars + globes + tip + royal-blue stats bar + center 3D die) */
  onlineHudWrap: { alignItems: 'center', position: 'relative' },
  buddyBubble: {
    position: 'absolute',
    right: 6,
    top: -62,
    maxWidth: 186,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 11,
    elevation: 10,
    zIndex: 40,
  },
  buddyCloseBtn: {
    position: 'absolute',
    right: -8,
    top: -10,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#DC2626',
    borderWidth: 1.8,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 12,
  },
  buddyCloseTxt: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', includeFontPadding: false },
  buddyTxt: { color: '#1E293B', fontSize: 11.5, fontWeight: '800', textAlign: 'center', lineHeight: 15 },
  buddyTail: {
    position: 'absolute',
    right: 26,
    bottom: -7,
    width: 0,
    height: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FFFFFF',
  },
  onlineAvatarsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  onlineAvatarLeftGroup: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  onlineAvatarRightGroup: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  onlineAvatarWrap: { position: 'relative' },
  onlinePortrait: {
    width: 60,
    height: 60,
    borderRadius: 6,
    borderWidth: 2.5,
    borderColor: '#94A3B8',
    overflow: 'hidden',
    backgroundColor: '#1E293B',
    elevation: 6,
  },
  onlinePortraitActive: {
    borderColor: '#22C55E',
    borderWidth: 3,
    shadowColor: '#22C55E',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 6,
  },
  onlinePortraitImg: { width: '100%', height: '100%' },
  chatDotsBtn: {
    position: 'absolute',
    left: -10,
    top: -10,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    zIndex: 10,
    elevation: 6,
  },
  chatDotsTxt: { color: '#0F172A', fontSize: 10, fontWeight: '900', includeFontPadding: false, letterSpacing: 0.5 },
  giftMiniBtn: { position: 'absolute', left: -24, top: -6, width: 26, height: 26, zIndex: 10, alignItems: 'center', justifyContent: 'center' },
  giftMiniImg: { width: 24, height: 24 },
  onlineGlobeImg: { width: 28, height: 28, marginBottom: 4 },
  onlineArrowWrap: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 },
  onlineDownArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 11,
    borderRightWidth: 11,
    borderTopWidth: 13,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FACC15',
  },
  onlineStatsBar: {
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
  onlineStatSideLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  onlineStatSideRight: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 5 },
  onlinePinCol: { alignItems: 'center', justifyContent: 'center', width: 32 },
  onlinePinImg: { width: 28, height: 28 },
  connDotsRow: { flexDirection: 'row', gap: 2, marginTop: 1 },
  connDotOn: { width: 4.5, height: 4.5, borderRadius: 2.5, backgroundColor: '#22C55E' },
  onlineTextCol: { flex: 1, justifyContent: 'center' },
  onlineNameTxt: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900', includeFontPadding: false },
  onlineMiniStatRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  onlineMiniIcon: { width: 13, height: 13 },
  onlineMiniVal: { color: '#FFE066', fontSize: 11, fontWeight: '900', includeFontPadding: false },
  onlineHelpDot: { width: 13, height: 13, borderRadius: 7, borderWidth: 1, borderColor: '#FFE066', alignItems: 'center', justifyContent: 'center' },
  onlineHelpTxt: { color: '#FFE066', fontSize: 8.5, fontWeight: '900', includeFontPadding: false },
  onlineDieWell: {
    width: 60,
    height: 60,
    borderRadius: 11,
    backgroundColor: '#FBEAEA',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 6,
    elevation: 6,
    overflow: 'visible',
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

  // Top Board #1 Crown Overlay
  yardCrownOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 85,
  },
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

  // Full-Screen Overlay Hosting Top Fireworks + Bottom Royal Scroll Card
  winOverlayRoot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 90,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  winDimScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 8, 22, 0.42)',
  },
  scrollCardAnchor: {
    width: '100%',
    alignItems: 'center',
    zIndex: 10,
  },
  brandCrestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 4,
  },
  brandCrestCrown: {
    width: 34,
    height: 24,
    transform: [{ rotate: '-10deg' }],
    marginRight: -4,
  },
  brandCrestLudo: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.4,
    textShadowColor: '#0A3E86',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  brandCrestSamrat: {
    color: '#FFD54F',
    fontSize: 20,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  scrollTitleTxt: {
    position: 'absolute',
    color: '#FFE34D',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 0.6,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.92)',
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
  scrollRanks: {
    width: '100%',
    gap: 7,
  },
  scrollRankLine: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scrollCrownSlot: {
    width: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollMiniCrownWrap: {
    width: 34,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollMiniCrown: { width: 34, height: 24 },
  scrollMiniCrownNum: {
    position: 'absolute',
    color: '#3B1700',
    fontSize: 10.5,
    fontWeight: '900',
    top: 7,
  },
  scrollRowBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6.5,
    gap: 8,
  },
  scrollRowGold: {
    backgroundColor: '#FFD224',
    borderWidth: 1.5,
    borderColor: '#FFF3A0',
    elevation: 4,
  },
  scrollRowDark: {
    backgroundColor: '#041C48',
    borderWidth: 1,
    borderColor: 'rgba(130, 178, 240, 0.25)',
  },
  scrollRowPin: { width: 22, height: 22 },
  scrollRowName: { flex: 1, fontSize: 14.5, fontWeight: '900' },
  scrollRowNameGold: { color: '#3B1700' },
  scrollRowNameDark: { color: '#E2ECFF' },
  scrollRewardWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  scrollCoinIcon: { width: 19, height: 19 },
  scrollWonTxt: { color: '#3B1700', fontSize: 13.5, fontWeight: '900', letterSpacing: 0.4 },
  scrollLostTxt: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },

  // Classic Crimson / Maroon WIN | LOSE Split Score Table
  scoreTable: {
    width: '100%',
    borderRadius: 6,
    borderWidth: 1.6,
    borderColor: '#F5C842',
    overflow: 'hidden',
  },
  scoreHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#820B0E',
    borderBottomWidth: 1.4,
    borderBottomColor: '#F5C842',
  },
  scoreValRow: {
    flexDirection: 'row',
    backgroundColor: '#560508',
  },
  scoreCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
  },
  scoreCellDiv: {
    borderRightWidth: 1.4,
    borderRightColor: '#F5C842',
  },
  scoreHeaderTxt: {
    color: '#FFE066',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  scoreValTxt: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
  },

  // Exact 4-Button Bottom Action Row (uniform crisp borders — zero half-border!)
  scrollBtnRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 2,
  },
  scrollIconBtn: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    backgroundColor: '#1E7AD8',
    borderWidth: 1.8,
    borderColor: '#7CC6FF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    elevation: 4,
  },
  scrollBtnIcon: { width: 22, height: 22 },
  scrollReplayBtn: {
    flex: 1.75,
    height: 38,
    borderRadius: 9,
    backgroundColor: '#36C91B',
    borderWidth: 1.8,
    borderColor: '#A8FF8E',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    elevation: 5,
  },
  scrollReplayIcon: { width: 26, height: 26 },
  btnTopSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.20)',
  },
  btnTopSheenGreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.26)',
  },

  // Nature Theme Wooden Tree-Stump Dock
  natureDockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  stumpWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  stumpGlowRing: {
    position: 'absolute',
    width: '108%',
    height: '108%',
    borderRadius: 999,
    borderWidth: 2.5,
    borderColor: '#FFF5B8',
    backgroundColor: 'rgba(255, 240, 160, 0.16)',
  },
  stumpImg: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  stumpBugImg: {
    width: '58%',
    height: '58%',
    zIndex: 2,
  },
  natureDockName: {
    flex: 1,
    color: '#FFE66D',
    fontSize: 16.5,
    fontWeight: '900',
    textAlign: 'center',
    includeFontPadding: false,
    textShadowColor: 'rgba(0, 0, 0, 0.90)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
    paddingHorizontal: 4,
  },
});
