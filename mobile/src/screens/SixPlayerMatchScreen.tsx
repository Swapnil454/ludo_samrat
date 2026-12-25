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
import board6pCoords from '../game/board6pCoords.json';
import {
  applySixPlayerMove,
  applySixPlayerRoll,
  chooseSixPlayerBotMove,
  cloneSixPlayerState,
  createSixPlayerMatch,
  getSixPlayerRankings,
  sixPTokenCoord,
  type SixPlayerColor,
  type SixPlayerMatchState,
} from '../game/sixPlayerEngine';
import { useTranslation } from '../i18n/I18nContext';
import { safeVibrate } from '../utils/haptics';

const HOME_BG = require('../assets/home/ludo_home_bg.webp');
const BOARD_6P_CLASSIC = require('../assets/themes/board_6p_classic.webp');
const PIN_STAND_MAROON = require('../assets/themes/pin_stand_maroon.webp');
const RING_SELECT_DASHED = require('../assets/themes/ring_select_dashed.webp');
const VICTORY_CROWN = require('../assets/themes/victory_crown.webp');
const SCROLL_HEADER_PRO = require('../assets/themes/scroll_header_pro.webp');
const ICON_WIN_BACK = require('../assets/themes/icon_win_back.webp');
const ICON_WIN_HOME = require('../assets/themes/icon_win_home.webp');
const ICON_WIN_SHARE = require('../assets/themes/icon_win_share.webp');
const ICON_WIN_REPLAY = require('../assets/themes/icon_win_replay.webp');
const TOP_COIN_SPARKLE = require('../assets/home/top_coin_sparkle.webp');

const PIN_MAP: Record<SixPlayerColor, number> = {
  blue: require('../assets/themes/token_pin_blue.webp'),
  yellow: require('../assets/themes/token_pin_yellow.webp'),
  purple: require('../assets/themes/token_pin_purple.webp'),
  red: require('../assets/themes/token_pin_red.webp'),
  green: require('../assets/themes/token_pin_green.webp'),
  orange: require('../assets/themes/token_pin_orange.webp'),
};
const HAMMER_MAP: Record<SixPlayerColor, number> = {
  blue: require('../assets/themes/token_hammer_blue.webp'),
  yellow: require('../assets/themes/token_hammer_yellow.webp'),
  purple: require('../assets/themes/token_hammer_purple.webp'),
  red: require('../assets/themes/token_hammer_red.webp'),
  green: require('../assets/themes/token_hammer_green.webp'),
  orange: require('../assets/themes/token_hammer_orange.webp'),
};
const NINJA_MAP: Record<SixPlayerColor, number> = {
  blue: require('../assets/themes/token_ninja_blue.webp'),
  yellow: require('../assets/themes/token_ninja_yellow.webp'),
  purple: require('../assets/themes/token_ninja_purple.webp'),
  red: require('../assets/themes/token_ninja_red.webp'),
  green: require('../assets/themes/token_ninja_green.webp'),
  orange: require('../assets/themes/token_ninja_orange.webp'),
};
const MASCOT_MAP: Record<SixPlayerColor, number> = {
  blue: require('../assets/themes/token_mascot_blue.webp'),
  yellow: require('../assets/themes/token_mascot_yellow.webp'),
  purple: require('../assets/themes/token_mascot_purple.webp'),
  red: require('../assets/themes/token_mascot_red.webp'),
  green: require('../assets/themes/token_mascot_green.webp'),
  orange: require('../assets/themes/token_mascot_orange.webp'),
};

const ROLL_FRAMES = 25;
const ROLL_COLS = 5;
const LAND_FRAMES = 5;

const DIE_SHEETS: Record<SixPlayerColor, number> = {
  blue: require('../assets/themes/die_sheet_blue.webp'),
  yellow: require('../assets/themes/die_sheet_yellow.webp'),
  purple: require('../assets/themes/die_sheet_purple.webp'),
  red: require('../assets/themes/die_sheet_red.webp'),
  green: require('../assets/themes/die_sheet_green.webp'),
  orange: require('../assets/themes/die_sheet_orange.webp'),
};
const DIE_LAND: Record<SixPlayerColor, readonly number[]> = {
  blue: [
    require('../assets/themes/die_land_blue_1.webp'),
    require('../assets/themes/die_land_blue_2.webp'),
    require('../assets/themes/die_land_blue_3.webp'),
    require('../assets/themes/die_land_blue_4.webp'),
    require('../assets/themes/die_land_blue_5.webp'),
    require('../assets/themes/die_land_blue_6.webp'),
  ],
  yellow: [
    require('../assets/themes/die_land_yellow_1.webp'),
    require('../assets/themes/die_land_yellow_2.webp'),
    require('../assets/themes/die_land_yellow_3.webp'),
    require('../assets/themes/die_land_yellow_4.webp'),
    require('../assets/themes/die_land_yellow_5.webp'),
    require('../assets/themes/die_land_yellow_6.webp'),
  ],
  purple: [
    require('../assets/themes/die_land_purple_1.webp'),
    require('../assets/themes/die_land_purple_2.webp'),
    require('../assets/themes/die_land_purple_3.webp'),
    require('../assets/themes/die_land_purple_4.webp'),
    require('../assets/themes/die_land_purple_5.webp'),
    require('../assets/themes/die_land_purple_6.webp'),
  ],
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
  orange: [
    require('../assets/themes/die_land_orange_1.webp'),
    require('../assets/themes/die_land_orange_2.webp'),
    require('../assets/themes/die_land_orange_3.webp'),
    require('../assets/themes/die_land_orange_4.webp'),
    require('../assets/themes/die_land_orange_5.webp'),
    require('../assets/themes/die_land_orange_6.webp'),
  ],
};
const DIE_REST: Record<SixPlayerColor, readonly number[]> = {
  blue: [
    require('../assets/themes/die_3d_blue_1.webp'),
    require('../assets/themes/die_3d_blue_2.webp'),
    require('../assets/themes/die_3d_blue_3.webp'),
    require('../assets/themes/die_3d_blue_4.webp'),
    require('../assets/themes/die_3d_blue_5.webp'),
    require('../assets/themes/die_3d_blue_6.webp'),
  ],
  yellow: [
    require('../assets/themes/die_3d_yellow_1.webp'),
    require('../assets/themes/die_3d_yellow_2.webp'),
    require('../assets/themes/die_3d_yellow_3.webp'),
    require('../assets/themes/die_3d_yellow_4.webp'),
    require('../assets/themes/die_3d_yellow_5.webp'),
    require('../assets/themes/die_3d_yellow_6.webp'),
  ],
  purple: [
    require('../assets/themes/die_3d_purple_1.webp'),
    require('../assets/themes/die_3d_purple_2.webp'),
    require('../assets/themes/die_3d_purple_3.webp'),
    require('../assets/themes/die_3d_purple_4.webp'),
    require('../assets/themes/die_3d_purple_5.webp'),
    require('../assets/themes/die_3d_purple_6.webp'),
  ],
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
  orange: [
    require('../assets/themes/die_3d_orange_1.webp'),
    require('../assets/themes/die_3d_orange_2.webp'),
    require('../assets/themes/die_3d_orange_3.webp'),
    require('../assets/themes/die_3d_orange_4.webp'),
    require('../assets/themes/die_3d_orange_5.webp'),
    require('../assets/themes/die_3d_orange_6.webp'),
  ],
};

function buildSheetRanges(win: number) {
  const input: number[] = [];
  const outX: number[] = [];
  const outY: number[] = [];
  for (let i = 0; i < ROLL_FRAMES; i++) {
    const x = -(i % ROLL_COLS) * win;
    const y = -Math.floor(i / ROLL_COLS) * win;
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

function buildLandRanges(win: number) {
  const input: number[] = [];
  const outX: number[] = [];
  for (let i = 0; i < LAND_FRAMES; i++) {
    const x = -i * win;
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

const DEFAULT_6P_SEATS: ReadonlyArray<{ seat: number; color: SixPlayerColor; defaultName: string }> = [
  { seat: 0, color: 'blue', defaultName: 'Player 1' },
  { seat: 1, color: 'yellow', defaultName: 'Player 2' },
  { seat: 2, color: 'purple', defaultName: 'Player 3' },
  { seat: 3, color: 'red', defaultName: 'Player 4' },
  { seat: 4, color: 'green', defaultName: 'Player 5' },
  { seat: 5, color: 'orange', defaultName: 'Player 6' },
];

const SpinWheelRing = React.memo(function SpinWheelRing({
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
        duration: 1400,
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
      renderToHardwareTextureAndroid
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

interface HopMotion {
  x: Animated.AnimatedInterpolation<number>;
  ty: Animated.AnimatedAddition;
  scale: Animated.AnimatedInterpolation<number>;
  seat: number;
  tokenId: number;
}

interface RevMotion {
  key: string;
  seat: number;
  tokenId: number;
  x: Animated.AnimatedInterpolation<number>;
  ty: Animated.AnimatedAddition;
}

export function SixPlayerMatchScreen() {
  const { offlineConfig, setScreen, goBack, recordMatchStats, stats } = useApp();
  const { lang, settings } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        exit: 'बाहेर पडा',
        congrats: 'अभिनंदन!',
        wonBadge: 'विजेता',
        lostLbl: 'पराभूत',
        winHeader: 'WIN',
        loseHeader: 'LOSE',
      };
    }
    if (lang === 'hi') {
      return {
        exit: 'बाहर निकलें',
        congrats: 'बधाई हो!',
        wonBadge: 'विजेता',
        lostLbl: 'हार',
        winHeader: 'WIN',
        loseHeader: 'LOSE',
      };
    }
    return {
      exit: 'EXIT',
      congrats: 'Congratulations!',
      wonBadge: 'WIN',
      lostLbl: 'Lost',
      winHeader: 'WIN',
      loseHeader: 'LOSE',
    };
  }, [lang]);

  const buildInitialMatch = useCallback((): SixPlayerMatchState => {
    const seats = DEFAULT_6P_SEATS.map((def, idx) => {
      const custom = offlineConfig.customSeats?.[idx];
      return {
        seat: def.seat,
        color: def.color,
        name: custom?.name || def.defaultName,
        isBot: custom?.isBot ?? false,
      };
    });
    const mode = offlineConfig.pnpGameMode === 'quick' ? 'quick' : 'classic';
    return createSixPlayerMatch(seats, { mode, oneTokenOut: Boolean(offlineConfig.oneTokenOut) });
  }, [offlineConfig.customSeats, offlineConfig.pnpGameMode, offlineConfig.oneTokenOut]);

  const [match, setMatch] = useState<SixPlayerMatchState>(() => buildInitialMatch());
  const [diceVal, setDiceVal] = useState(6);
  const [rollPhase, setRollPhase] = useState<'idle' | 'tumble' | 'land'>('idle');
  const [moving, setMoving] = useState(false);
  const [hop, setHop] = useState<HopMotion | null>(null);
  const [revList, setRevList] = useState<RevMotion[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);

  const matchRef = useRef(match);
  matchRef.current = match;
  const menuOpenRef = useRef(false);
  menuOpenRef.current = menuOpen;
  const mountedRef = useRef(true);
  const statsDoneRef = useRef(false);
  const capturesRef = useRef(0);
  const killedRef = useRef(0);
  const burstRef = useRef<CaptureBurstHandle | null>(null);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const rollT = useRef(new Animated.Value(0)).current;
  const landT = useRef(new Animated.Value(0)).current;
  const dieScale = useRef(new Animated.Value(1)).current;
  const idlePulse = useRef(new Animated.Value(0)).current;
  const winCardSlide = useRef(new Animated.Value(70)).current;
  const winCardOp = useRef(new Animated.Value(0)).current;

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(t => clearTimeout(t));
    timersRef.current.clear();
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menuOpenRef.current) {
        setMenuOpen(false);
        return true;
      }
      clearTimers();
      return goBack();
    });
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(idlePulse, { toValue: 1, duration: 550, easing: Easing.inOut(Easing.sin), isInteraction: false, useNativeDriver: true }),
        Animated.timing(idlePulse, { toValue: 0, duration: 550, easing: Easing.inOut(Easing.sin), isInteraction: false, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => {
      mountedRef.current = false;
      sub.remove();
      pulse.stop();
      clearTimers();
    };
  }, [clearTimers, goBack, idlePulse]);

  const usableH = screenH - insets.top - insets.bottom;
  // Scale canvas so visible hexagon fills ~99.5% of device width cleanly!
  const visibleW = board6pCoords.visibleWFrac || 0.763;
  const boardPx = Math.floor(Math.min((screenW * 0.995) / visibleW, (usableH * 0.96) / visibleW));
  const cellPx = boardPx / 23.5;
  const tokenStyle = offlineConfig.tokenStyle;
  const isSpecial = tokenStyle !== 'classic';
  const getTokenImg = useCallback(
    (color: SixPlayerColor): number => {
      if (tokenStyle === 'hammer') return HAMMER_MAP[color];
      if (tokenStyle === 'ninja') return NINJA_MAP[color];
      if (tokenStyle === 'mascot') return MASCOT_MAP[color];
      return PIN_MAP[color];
    },
    [tokenStyle],
  );
  const pinSize = Math.round(cellPx * (isSpecial ? 1.42 : 1.48));
  const pinAnchor = isSpecial ? 0.72 : 0.84;
  const standSize = Math.round(cellPx * 0.90);
  // Crisp padded center 3D die matching the enlarged dark hexagon well
  const dieWin = Math.max(38, Math.round(boardPx * 0.082));
  const sheetRanges = useMemo(() => buildSheetRanges(dieWin), [dieWin]);
  const landRanges = useMemo(() => buildLandRanges(dieWin), [dieWin]);

  const toPx = useCallback((pt: { x: number; y: number }) => ({ x: pt.x * boardPx, y: pt.y * boardPx }), [boardPx]);

  useEffect(() => {
    if (match.phase !== 'finished') return;
    if (!statsDoneRef.current) {
      statsDoneRef.current = true;
      const ranks = getSixPlayerRankings(match);
      const me = ranks.find(r => r.seat === 0);
      recordMatchStats({
        matchId: `pnp6_${Date.now()}`,
        mode: 'pass_and_play',
        won: (me?.rank ?? 2) === 1,
        rank: me?.rank ?? 2,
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
    }, 360);
  }, [match.phase, match, recordMatchStats, schedule, winCardSlide, winCardOp]);

  const executeMove = useCallback(
    (seat: number, tokenId: number) => {
      const cur = matchRef.current;
      if (moving || rollPhase !== 'idle' || cur.phase !== 'awaiting_move' || cur.currentSeat !== seat) return;
      if (!cur.legalMoves.includes(tokenId)) return;
      const p = cur.players.find(pl => pl.seat === seat);
      if (!p) return;

      setMoving(true);
      const from = p.tokens[tokenId];
      const to = from === -1 ? 0 : from + cur.pendingDice;
      const steps: number[] = from <= -1 ? [0] : Array.from({ length: to - from }, (_, i) => from + i + 1);
      const pts = [toPx(sixPTokenCoord(seat, tokenId, from)), ...steps.map(pr => toPx(sixPTokenCoord(seat, tokenId, pr)))];
      const n = steps.length;
      const inLin = pts.map((_, i) => i / n);
      const outX = pts.map(pt => pt.x);
      const outY = pts.map(pt => pt.y);
      const arcIn: number[] = [0];
      const arcLift: number[] = [0];
      const peak = Math.max(8, cellPx * 0.44);
      for (let i = 0; i < n; i++) {
        for (let k = 1; k <= 6; k++) {
          const f = k / 6;
          arcIn.push((i + f) / n);
          arcLift.push(-peak * Math.sin(f * Math.PI));
        }
      }

      const prog = new Animated.Value(0);
      const py = prog.interpolate({ inputRange: inLin, outputRange: outY });
      const lift = prog.interpolate({ inputRange: arcIn, outputRange: arcLift });
      setHop({
        seat,
        tokenId,
        x: prog.interpolate({ inputRange: inLin, outputRange: outX }),
        ty: Animated.add(py, lift),
        scale: prog.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.09, 1] }),
      });

      Animated.timing(prog, {
        toValue: 1,
        duration: Math.max(190, n * 175),
        easing: n === 1 ? Easing.inOut(Easing.sin) : Easing.linear,
        isInteraction: false,
        useNativeDriver: true,
      }).start(() => {
        if (!mountedRef.current) return;
        const next = cloneSixPlayerState(matchRef.current);
        const res = applySixPlayerMove(next, seat, tokenId);

        if (res.captured.length > 0) {
          if (seat === 0) capturesRef.current += res.captured.length;
          if (res.captured.some(c => c.seat === 0)) killedRef.current += 1;
          safeVibrate(48, settings.vibration_enabled);

          const specs = res.captured.map(cap => {
            const capPt = toPx(sixPTokenCoord(cap.seat, cap.tokenId, cap.fromProgress));
            burstRef.current?.trigger(capPt.x, capPt.y);
            const rSteps: number[] = [];
            for (let pr = cap.fromProgress - 1; pr >= 0; pr--) rSteps.push(pr);
            rSteps.push(-1);
            const rPts = [capPt, ...rSteps.map(pr => toPx(sixPTokenCoord(cap.seat, cap.tokenId, pr)))];
            const dists: number[] = [0];
            let td = 0;
            for (let i = 1; i < rPts.length; i++) {
              td += Math.max(0.5, Math.hypot(rPts[i].x - rPts[i - 1].x, rPts[i].y - rPts[i - 1].y));
              dists.push(td);
            }
            const inD = dists.map(d => (td > 0 ? d / td : 1));
            const rp = new Animated.Value(0);
            const rpy = rp.interpolate({ inputRange: inD, outputRange: rPts.map(pt => pt.y) });
            const rl = rp.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -Math.max(8, cellPx * 0.34), 0] });
            const key = `${cap.seat}_${cap.tokenId}_${Date.now()}`;
            return {
              key,
              item: { key, seat: cap.seat, tokenId: cap.tokenId, x: rp.interpolate({ inputRange: inD, outputRange: rPts.map(pt => pt.x) }), ty: Animated.add(rpy, rl) } as RevMotion,
              anim: Animated.timing(rp, {
                toValue: 1,
                duration: Math.max(1250, Math.min(2350, Math.round((td / cellPx) * 72))),
                easing: Easing.inOut(Easing.cubic),
                isInteraction: false,
                useNativeDriver: true,
              }),
            };
          });
          setRevList(prev => [...prev, ...specs.map(s => s.item)]);
          const keys = new Set(specs.map(s => s.key));
          Animated.parallel(specs.map(s => s.anim)).start(() => {
            if (mountedRef.current) setRevList(prev => prev.filter(it => !keys.has(it.key)));
          });
        } else if (res.reachedHome) {
          safeVibrate(38, settings.vibration_enabled);
        }

        matchRef.current = next;
        setMatch(next);
        setHop(null);
        setMoving(false);
      });
    },
    [moving, rollPhase, toPx, cellPx, settings.vibration_enabled],
  );

  const executeRoll = useCallback(() => {
    const cur = matchRef.current;
    if (moving || rollPhase !== 'idle' || cur.phase !== 'awaiting_roll') return;
    const seat = cur.currentSeat;
    const val = Math.floor(Math.random() * 6) + 1;
    safeVibrate(14, settings.vibration_enabled);

    setDiceVal(val);
    setRollPhase('tumble');
    rollT.setValue(0);
    landT.setValue(0);
    dieScale.setValue(1);

    Animated.parallel([
      Animated.timing(rollT, { toValue: ROLL_FRAMES - 0.01, duration: 290, easing: Easing.linear, isInteraction: false, useNativeDriver: true }),
      Animated.timing(dieScale, { toValue: 1.32, duration: 290, easing: Easing.out(Easing.cubic), isInteraction: false, useNativeDriver: true }),
    ]).start(() => {
      if (!mountedRef.current) return;
      setRollPhase('land');
      Animated.parallel([
        Animated.timing(landT, { toValue: LAND_FRAMES - 0.01, duration: 270, easing: Easing.out(Easing.cubic), isInteraction: false, useNativeDriver: true }),
        Animated.timing(dieScale, { toValue: 1, duration: 270, easing: Easing.inOut(Easing.cubic), isInteraction: false, useNativeDriver: true }),
      ]).start(() => {
        if (!mountedRef.current) return;
        setRollPhase('idle');
        const next = cloneSixPlayerState(matchRef.current);
        const res = applySixPlayerRoll(next, seat, val);
        const commit = () => {
          matchRef.current = next;
          setMatch(next);
          const p = next.players.find(pl => pl.seat === seat);
          if (!res.autoSkip && p && !p.isBot && res.legalMoves.length === 1) {
            const autoTok = res.legalMoves[0];
            schedule(() => executeMove(seat, autoTok), 180);
          }
        };
        if (res.autoSkip) {
          schedule(commit, 420);
        } else {
          commit();
        }
      });
    });
  }, [moving, rollPhase, rollT, landT, dieScale, settings.vibration_enabled, schedule, executeMove]);

  useEffect(() => {
    if (menuOpen || match.phase === 'finished' || moving || rollPhase !== 'idle') return;
    const p = match.players.find(pl => pl.seat === match.currentSeat);
    if (!p || !p.isBot) return;
    if (match.phase === 'awaiting_roll') {
      const id = schedule(executeRoll, 620);
      return () => clearTimeout(id);
    }
    if (match.phase === 'awaiting_move' && match.legalMoves.length > 0) {
      const pick = chooseSixPlayerBotMove(match);
      const id = schedule(() => executeMove(p.seat, pick), 420);
      return () => clearTimeout(id);
    }
  }, [match, menuOpen, moving, rollPhase, schedule, executeRoll, executeMove]);

  const handleRestart = () => {
    clearTimers();
    statsDoneRef.current = false;
    capturesRef.current = 0;
    killedRef.current = 0;
    burstRef.current?.reset();
    setHop(null);
    setRevList([]);
    setRollPhase('idle');
    setMoving(false);
    setDiceVal(6);
    setMatch(buildInitialMatch());
    setMenuOpen(false);
  };

  const activePlayer = match.players.find(p => p.seat === match.currentSeat) ?? match.players[0];
  const activeColor: SixPlayerColor = activePlayer?.color ?? 'blue';
  const canHumanRoll = !activePlayer?.isBot && match.phase === 'awaiting_roll' && rollPhase === 'idle' && !moving;

  const sheetX = useMemo(() => rollT.interpolate({ inputRange: sheetRanges.input, outputRange: sheetRanges.outX }), [rollT, sheetRanges]);
  const sheetY = useMemo(() => rollT.interpolate({ inputRange: sheetRanges.input, outputRange: sheetRanges.outY }), [rollT, sheetRanges]);
  const landX = useMemo(() => landT.interpolate({ inputRange: landRanges.input, outputRange: landRanges.outX }), [landT, landRanges]);
  const readyDieScale = idlePulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });

  const revKeys = useMemo(() => new Set(revList.map(r => `${r.seat}_${r.tokenId}`)), [revList]);
  const groupedTokens = useMemo(() => {
    const map = new Map<string, Array<{ seat: number; color: SixPlayerColor; tokenId: number; progress: number; x: number; y: number }>>();
    match.players.forEach(p => {
      p.tokens.forEach((prog, tokId) => {
        if (hop && hop.seat === p.seat && hop.tokenId === tokId) return;
        if (revKeys.has(`${p.seat}_${tokId}`)) return;
        const pt = toPx(sixPTokenCoord(p.seat, tokId, prog));
        const key = prog <= -1 ? `b_${p.seat}_${tokId}` : `${Math.round(pt.x)}_${Math.round(pt.y)}`;
        const arr = map.get(key) ?? [];
        arr.push({ seat: p.seat, color: p.color, tokenId: tokId, progress: prog, x: pt.x, y: pt.y });
        map.set(key, arr);
      });
    });
    return Array.from(map.values());
  }, [match.players, hop, revKeys, toPx]);

  const rankings = match.phase === 'finished' ? getSixPlayerRankings(match) : [];
  const scrollW = Math.min(screenW - 14, 384);
  const scrollH = Math.round(scrollW * (180 / 1080));

  return (
    <View style={styles.root}>
      <Image pointerEvents="none" source={HOME_BG} resizeMode="cover" fadeDuration={0} style={styles.fullBg} />
      <View pointerEvents="none" style={[styles.fullBg, { backgroundColor: 'rgba(6, 22, 54, 0.24)' }]} />

      <View
        style={[
          styles.arena,
          match.phase === 'finished'
            ? { justifyContent: 'flex-start', paddingTop: Math.max(insets.top, 8) + 4 }
            : { paddingTop: Math.max(insets.top, 8), paddingBottom: Math.max(insets.bottom, 10) },
        ]}>
        <View style={[styles.boardWrap, { width: boardPx, height: boardPx }]}>
          <Image source={BOARD_6P_CLASSIC} resizeMode="contain" fadeDuration={0} style={styles.boardImg} />

          {/* Upright Angled Player Name Tabs matching all 6 edges */}
          {match.players.map(p => {
            const tab = (board6pCoords.tabs as Record<string, { x: number; y: number; angleDeg: number }>)[String(p.seat)];
            if (!tab) return null;
            let deg = tab.angleDeg;
            if (deg > 90) deg -= 180;
            if (deg < -90) deg += 180;
            const isActive = p.seat === match.currentSeat && match.phase !== 'finished';
            return (
              <View
                key={`tab6-${p.seat}`}
                pointerEvents="none"
                style={[
                  styles.tabLabelWrap,
                  {
                    left: tab.x * boardPx - 52,
                    top: tab.y * boardPx - 10,
                    transform: [{ rotate: `${deg}deg` }],
                  },
                ]}>
                <Text numberOfLines={1} style={[styles.tabLabelTxt, isActive && styles.tabLabelActive]}>
                  {p.name}
                </Text>
              </View>
            );
          })}

          {/* Center Hexagon Color-Changing 3D Die! */}
          {match.phase !== 'finished' ? (
            <Pressable
              disabled={!canHumanRoll}
              onPress={executeRoll}
              hitSlop={12}
              style={[
                styles.centerDieBtn,
                {
                  left: boardPx / 2 - (dieWin + 12) / 2,
                  top: boardPx / 2 - (dieWin + 12) / 2,
                  width: dieWin + 12,
                  height: dieWin + 12,
                },
              ]}>
              <Animated.View
                style={{
                  width: dieWin,
                  height: dieWin,
                  overflow: 'hidden',
                  transform: [{ scale: rollPhase !== 'idle' ? dieScale : canHumanRoll ? readyDieScale : 1 }],
                }}>
                {rollPhase === 'tumble' ? (
                  <Animated.Image
                    source={DIE_SHEETS[activeColor]}
                    fadeDuration={0}
                    style={{ width: dieWin * ROLL_COLS, height: dieWin * ROLL_COLS, transform: [{ translateX: sheetX }, { translateY: sheetY }] }}
                  />
                ) : rollPhase === 'land' ? (
                  <Animated.Image
                    source={DIE_LAND[activeColor][Math.max(0, Math.min(5, diceVal - 1))]}
                    fadeDuration={0}
                    style={{ width: dieWin * LAND_FRAMES, height: dieWin, transform: [{ translateX: landX }] }}
                  />
                ) : (
                  <Image
                    source={DIE_REST[activeColor][Math.max(0, Math.min(5, diceVal - 1))]}
                    resizeMode="contain"
                    fadeDuration={0}
                    style={{ width: dieWin, height: dieWin }}
                  />
                )}
              </Animated.View>
            </Pressable>
          ) : null}

          <CaptureBurstPool ref={burstRef} cellPx={cellPx * 1.15} />

          {/* Stationary Pawns */}
          {groupedTokens.map(group => {
            const count = group.length;
            return group.map((tok, idx) => {
              const isTurn = tok.seat === match.currentSeat && match.phase === 'awaiting_move' && !moving && rollPhase === 'idle';
              const isLegal = isTurn && match.legalMoves.includes(tok.tokenId);
              const canTap = isLegal && !match.players.find(pl => pl.seat === tok.seat)?.isBot;
              const fan = count > 1 ? (idx - (count - 1) / 2) * (cellPx * 0.28) : 0;
              const fx = tok.x + fan;
              const fy = tok.y;
              const dp = count > 1 ? pinSize * 0.86 : pinSize;
              return (
                <React.Fragment key={`p6-${tok.seat}-${tok.tokenId}`}>
                  {canTap ? <SpinWheelRing size={cellPx * 1.24} footX={fx} footY={fy} /> : null}
                  {!isSpecial ? (
                    <Image
                      pointerEvents="none"
                      source={PIN_STAND_MAROON}
                      resizeMode="contain"
                      fadeDuration={0}
                      style={{ position: 'absolute', width: standSize, height: standSize, left: fx - standSize / 2, top: fy - standSize * 0.5, zIndex: 12 }}
                    />
                  ) : null}
                  <Pressable
                    disabled={!canTap}
                    onPress={() => executeMove(tok.seat, tok.tokenId)}
                    hitSlop={canTap ? 12 : 0}
                    style={{
                      position: 'absolute',
                      left: fx - dp / 2,
                      top: fy - dp * pinAnchor,
                      width: dp,
                      height: dp,
                      alignItems: 'center',
                      justifyContent: 'center',
                      zIndex: canTap ? 45 + Math.round(fy) : 20 + Math.round(fy) + idx,
                    }}>
                    <Image source={getTokenImg(tok.color)} resizeMode="contain" fadeDuration={0} style={{ width: dp, height: dp }} />
                  </Pressable>
                </React.Fragment>
              );
            });
          })}

          {/* Hopping Pawn */}
          {hop ? (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: pinSize,
                height: pinSize,
                marginLeft: -pinSize / 2,
                marginTop: -pinSize * pinAnchor,
                zIndex: 75,
                transform: [{ translateX: hop.x }, { translateY: hop.ty }, { scale: hop.scale }],
              }}>
              <Image
                source={getTokenImg(match.players.find(pl => pl.seat === hop.seat)?.color ?? 'blue')}
                resizeMode="contain"
                fadeDuration={0}
                style={{ width: pinSize, height: pinSize }}
              />
            </Animated.View>
          ) : null}

          {/* Captured Reverse-Back Pawn(s) */}
          {revList.map(r => (
            <Animated.View
              key={`r6-${r.key}`}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: pinSize,
                height: pinSize,
                marginLeft: -pinSize / 2,
                marginTop: -pinSize * pinAnchor,
                zIndex: 70,
                transform: [{ translateX: r.x }, { translateY: r.ty }, { scale: 1.04 }],
              }}>
              <Image
                source={getTokenImg(match.players.find(pl => pl.seat === r.seat)?.color ?? 'blue')}
                resizeMode="contain"
                fadeDuration={0}
                style={{ width: pinSize, height: pinSize }}
              />
            </Animated.View>
          ))}
        </View>
      </View>

      {/* Bottom-left ≡ menu icon */}
      {match.phase !== 'finished' ? (
        <Pressable
          onPress={() => setMenuOpen(true)}
          hitSlop={12}
          style={({ pressed }) => [styles.menuBtn, { bottom: Math.max(insets.bottom, 12) + 8 }, pressed && styles.pressed]}>
          <View style={styles.menuLine} />
          <View style={styles.menuLine} />
          <View style={styles.menuLine} />
        </Pressable>
      ) : null}

      {/* Compact bottom-left EXIT popover */}
      {menuOpen && match.phase !== 'finished' ? (
        <Pressable style={styles.popoverOverlay} onPress={() => setMenuOpen(false)}>
          <View style={[styles.cornerExitAnchor, { bottom: Math.max(insets.bottom, 12) + 46 }]}>
            <View style={styles.cornerExitCard}>
              <Pressable
                onPress={() => {
                  clearTimers();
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

      {/* Victory Celebration & Royal Scroll Card */}
      {match.phase === 'finished' ? (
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
                          <Image source={getTokenImg(r.color)} resizeMode="contain" fadeDuration={0} style={styles.scrollRowPin} />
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
                  <Pressable onPress={() => { clearTimers(); setScreen('lobby'); }} style={({ pressed }) => [styles.scrollIconBtn, pressed && styles.pressed]}>
                    <Image source={ICON_WIN_BACK} resizeMode="contain" fadeDuration={0} style={styles.scrollBtnIcon} />
                  </Pressable>
                  <Pressable onPress={() => { clearTimers(); setScreen('lobby'); }} style={({ pressed }) => [styles.scrollIconBtn, pressed && styles.pressed]}>
                    <Image source={ICON_WIN_HOME} resizeMode="contain" fadeDuration={0} style={styles.scrollBtnIcon} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      Share.share({ message: `${rankings[0]?.name ?? 'Player 1'} won 6-Player Ludo in LUDO सम्राट!` }).catch(() => {});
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
  root: { flex: 1, backgroundColor: '#0A254E', overflow: 'hidden' },
  fullBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  pressed: { transform: [{ scale: 0.94 }], opacity: 0.9 },
  arena: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  boardWrap: { position: 'relative', overflow: 'visible' },
  boardImg: { width: '100%', height: '100%' },

  tabLabelWrap: {
    position: 'absolute',
    width: 104,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 15,
  },
  tabLabelTxt: {
    color: '#111827',
    fontSize: 11,
    fontWeight: '900',
    includeFontPadding: false,
    textShadowColor: 'rgba(255,255,255,0.45)',
    textShadowOffset: { width: 0, height: 0.5 },
    textShadowRadius: 1,
  },
  tabLabelActive: {
    color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2.5,
  },

  centerDieBtn: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 55,
  },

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
  popoverOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(2, 8, 22, 0.24)', zIndex: 60 },
  cornerExitAnchor: { position: 'absolute', left: 12, alignItems: 'flex-start' },
  cornerExitCard: { backgroundColor: '#0A3E86', borderWidth: 2, borderColor: '#F5D247', borderRadius: 12, padding: 4.5, elevation: 14 },
  cornerExitTail: { width: 10, height: 10, marginLeft: 10, marginTop: -6, backgroundColor: '#0A3E86', borderRightWidth: 2, borderBottomWidth: 2, borderColor: '#F5D247', transform: [{ rotate: '45deg' }], zIndex: -1 },
  exitBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#B91C1C', borderWidth: 1.4, borderColor: '#FFE066', borderRadius: 8, paddingVertical: 5.5, paddingHorizontal: 14 },
  exitBtnIcon: { color: '#FFE066', fontSize: 13, fontWeight: '900', includeFontPadding: false },
  exitBtnTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '900', letterSpacing: 0.7, includeFontPadding: false },

  winOverlayRoot: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 90, justifyContent: 'flex-end', alignItems: 'center' },
  winDimScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(2, 8, 22, 0.42)' },
  scrollCardAnchor: { width: '100%', alignItems: 'center', zIndex: 10 },
  scrollTitleTxt: { position: 'absolute', color: '#FFE34D', fontSize: 24, fontWeight: '900', letterSpacing: 0.6, textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.92)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4, includeFontPadding: false },
  scrollBody: { backgroundColor: '#072A6A', borderLeftWidth: 2.5, borderRightWidth: 2.5, borderBottomWidth: 2.5, borderColor: '#F5C842', borderBottomLeftRadius: 15, borderBottomRightRadius: 15, padding: 3, elevation: 18 },
  scrollBodyInner: { width: '100%', borderBottomLeftRadius: 11.5, borderBottomRightRadius: 11.5, backgroundColor: '#08327A', borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: 'rgba(130, 188, 255, 0.28)', paddingTop: 18, paddingBottom: 11, paddingHorizontal: 10, alignItems: 'center', gap: 10 },
  scrollRanks: { width: '100%', gap: 4 },
  scrollRankLine: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  scrollCrownSlot: { width: 32, alignItems: 'center', justifyContent: 'center' },
  scrollMiniCrownWrap: { width: 32, height: 22, alignItems: 'center', justifyContent: 'center' },
  scrollMiniCrown: { width: 32, height: 22 },
  scrollMiniCrownNum: { position: 'absolute', color: '#3B1700', fontSize: 10, fontWeight: '900', top: 6 },
  scrollRowBar: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3.5, gap: 7 },
  scrollRowGold: { backgroundColor: '#FFD224', borderWidth: 1.5, borderColor: '#FFF3A0' },
  scrollRowDark: { backgroundColor: '#041C48', borderWidth: 1, borderColor: 'rgba(130, 178, 240, 0.25)' },
  scrollRowPin: { width: 17, height: 17 },
  scrollRowName: { flex: 1, fontSize: 12.5, fontWeight: '900' },
  scrollRowNameGold: { color: '#3B1700' },
  scrollRowNameDark: { color: '#E2ECFF' },
  scrollRewardWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  scrollCoinIcon: { width: 15, height: 15 },
  scrollWonTxt: { color: '#3B1700', fontSize: 11.5, fontWeight: '900' },
  scrollLostTxt: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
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
