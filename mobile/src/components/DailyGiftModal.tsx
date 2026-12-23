import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Animated,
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
import { localDb } from '../db/localDb';
import {
  DAILY_GIFT_COOLDOWN_MS,
  DAILY_GIFT_REWARDS,
  formatGiftCountdown,
  getDailyGiftRewardForStreak,
  getGiftRemainingMs,
  type DailyGiftReward,
} from '../game/dailyGiftEngine';
import { localWallet } from '../game/localWallet';
import { useTranslation } from '../i18n/I18nContext';
import { safeVibrate } from '../utils/haptics';

const STAGE_BG = require('../assets/gift/gift_stage_bg.webp');
const GIFT_BASE = require('../assets/gift/gift_box_base_3d.webp');
const GIFT_LID = require('../assets/gift/gift_box_lid_3d.webp');
const GIFT_CLOSED = require('../assets/gift/gift_box_closed_3d.webp');
const GIFT_GLOW = require('../assets/gift/gift_open_glow.webp');
const PURPLE_RIBBON = require('../assets/spin/lucky_ribbon_purple.webp');
const FX_COIN_3D = require('../assets/spin/fx_coin_3d.webp');
const FX_GEM_3D = require('../assets/spin/fx_gem_3d.webp');
const FX_STAR = require('../assets/spin/fx_star_gold.webp');
const ICON_CLOSE_X = require('../assets/profile/icon_close_x.webp');

type GiftPhase = 'ready' | 'opening' | 'reveal' | 'claiming' | 'cooldown';

interface Point {
  x: number;
  y: number;
}

interface BurstSpec {
  kind: 'coin' | 'gem' | 'star';
  dx: number;
  peakY: number;
  endY: number;
  rot: number;
  scale: number;
  size: number;
}

/**
 * 16 Gold Coins + 6 Blue Diamonds + 2 Sparkle Stars.
 * All peakY/endY strictly stay BELOW the "DAY 1 OF 7" badge.
 */
const BURST_ITEMS: readonly BurstSpec[] = [
  // Tight flanks hugging both sides of +500 / +5
  { kind: 'coin', dx: -68, peakY: -120, endY: -96, rot: -26, scale: 0.94, size: 28 },
  { kind: 'coin', dx: 68, peakY: -122, endY: -98, rot: 28, scale: 0.94, size: 28 },
  { kind: 'gem', dx: -62, peakY: -94, endY: -66, rot: -18, scale: 0.88, size: 26 },
  { kind: 'gem', dx: 64, peakY: -92, endY: -64, rot: 18, scale: 0.88, size: 26 },

  // Compact upper arch sitting safely below "DAY 1 OF 7"
  { kind: 'coin', dx: -42, peakY: -152, endY: -134, rot: -18, scale: 0.86, size: 26 },
  { kind: 'coin', dx: 42, peakY: -154, endY: -136, rot: 20, scale: 0.86, size: 26 },
  { kind: 'coin', dx: 0, peakY: -158, endY: -138, rot: 10, scale: 0.88, size: 27 },
  { kind: 'gem', dx: -82, peakY: -148, endY: -126, rot: -24, scale: 0.84, size: 25 },
  { kind: 'gem', dx: 84, peakY: -150, endY: -128, rot: 24, scale: 0.84, size: 25 },

  // Lush mid-left & mid-right clusters framing the glowing mouth
  { kind: 'coin', dx: -96, peakY: -116, endY: -90, rot: -42, scale: 0.95, size: 28 },
  { kind: 'coin', dx: 96, peakY: -118, endY: -92, rot: 44, scale: 0.95, size: 28 },
  { kind: 'coin', dx: -112, peakY: -86, endY: -56, rot: -48, scale: 0.88, size: 27 },
  { kind: 'coin', dx: 112, peakY: -84, endY: -54, rot: 48, scale: 0.88, size: 27 },
  { kind: 'coin', dx: -86, peakY: -74, endY: -44, rot: -34, scale: 0.86, size: 26 },
  { kind: 'coin', dx: 88, peakY: -72, endY: -42, rot: 36, scale: 0.86, size: 26 },

  // Lower cascading coins beside the glowing box walls
  { kind: 'coin', dx: -94, peakY: -44, endY: -6, rot: -52, scale: 0.88, size: 26 },
  { kind: 'coin', dx: 92, peakY: -42, endY: -4, rot: 52, scale: 0.88, size: 27 },
  { kind: 'coin', dx: 114, peakY: -34, endY: 16, rot: 62, scale: 0.86, size: 26 },
  { kind: 'coin', dx: -108, peakY: -32, endY: 18, rot: -60, scale: 0.84, size: 25 },
  { kind: 'coin', dx: 74, peakY: -16, endY: 32, rot: 40, scale: 0.84, size: 25 },

  // Extra blue diamonds flanking rim
  { kind: 'gem', dx: 108, peakY: -60, endY: -22, rot: 30, scale: 0.84, size: 25 },
  { kind: 'gem', dx: -110, peakY: -122, endY: -98, rot: -28, scale: 0.82, size: 24 },

  // Sparkle accents (fade cleanly after opening)
  { kind: 'star', dx: -52, peakY: -144, endY: -120, rot: -50, scale: 0.68, size: 22 },
  { kind: 'star', dx: 54, peakY: -142, endY: -118, rot: 50, scale: 0.68, size: 22 },
];

// Optimistic 60fps-locked fly stream: 8 gold coins + 3 blue diamonds = 11 crisp flyers
// (eliminates Android GPU overdraw stall while looking rich & shimmering!)
const FLY_ITEMS: readonly BurstSpec[] = [
  BURST_ITEMS[0],  // coin tight left
  BURST_ITEMS[1],  // coin tight right
  BURST_ITEMS[2],  // gem tight left
  BURST_ITEMS[4],  // coin arch left
  BURST_ITEMS[5],  // coin arch right
  BURST_ITEMS[3],  // gem tight right
  BURST_ITEMS[9],  // coin mid left
  BURST_ITEMS[10], // coin mid right
  BURST_ITEMS[7],  // gem arch left
  BURST_ITEMS[15], // coin low left
  BURST_ITEMS[16], // coin low right
];

// Silky, readable flight timing — finishes via animation callback (NEVER wiped early by JS timer!)
const FLY_MS = 680;
const FLY_STAGGER_MS = 58;

const HEADER_SPARKLES = [
  { dx: -18, dy: -14, size: 12 },
  { dx: 20, dy: -12, size: 10 },
  { dx: -12, dy: 14, size: 9 },
  { dx: 18, dy: 13, size: 11 },
];

interface LiveCounterHandle {
  setValue: (n: number) => void;
}

const LiveCounterText = forwardRef<LiveCounterHandle, { initial: number; fmt: (n: number) => string; style: any }>(
  ({ initial, fmt, style }, ref) => {
    const [val, setVal] = useState(initial);
    useEffect(() => {
      setVal(initial);
    }, [initial]);
    useImperativeHandle(ref, () => ({ setValue: setVal }), []);
    return <Text style={style}>{fmt(val)}</Text>;
  },
);

interface DailyGiftModalProps {
  visible: boolean;
  onClose: () => void;
  onStateChange?: (remainingMs: number) => void;
}

export function DailyGiftModal({ visible, onClose, onStateChange }: DailyGiftModalProps) {
  const { localDiamonds, addDiamonds, openAddCoins } = useApp();
  const { t, fmtNum, settings } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const [coins, setCoins] = useState<number>(() => localWallet.getBalance());
  const [baseCoins, setBaseCoins] = useState<number>(() => localWallet.getBalance());
  const [baseGems, setBaseGems] = useState<number>(localDiamonds);
  const [streak, setStreak] = useState<number>(() => localDb.dailyGift.get().streak);
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    getGiftRemainingMs(localDb.dailyGift.get().next_claim_at),
  );
  const [phase, setPhase] = useState<GiftPhase>(() =>
    getGiftRemainingMs(localDb.dailyGift.get().next_claim_at) === 0 ? 'ready' : 'cooldown',
  );
  const [reward, setReward] = useState<DailyGiftReward>(() =>
    getDailyGiftRewardForStreak(localDb.dailyGift.get().streak),
  );

  const coinTextRef = useRef<LiveCounterHandle | null>(null);
  const gemTextRef = useRef<LiveCounterHandle | null>(null);

  const compact = screenH < 730;
  const ribbonW = Math.min(screenW - 88, compact ? 216 : 248);
  const ribbonH = Math.round(ribbonW * (200 / 540));
  const boxSize = Math.min(screenW * 0.56, compact ? 198 : 224);
  const lidW = Math.round(boxSize * 0.84);
  const lidH = Math.round(lidW * (360 / 420));
  const glowW = Math.round(boxSize * 1.18);
  const glowH = Math.round(glowW * (380 / 460));
  const fountainBottom = Math.round(boxSize * 0.62);

  // Deterministic safe-area fallback coordinates (always valid even before measureInWindow!)
  const defaultCoinTo: Point = { x: 38, y: Math.max(insets.top, 12) + 20 };
  const defaultGemTo: Point = { x: 146, y: Math.max(insets.top, 12) + 20 };
  const defaultOrigin: Point = { x: screenW / 2, y: Math.round(screenH * 0.50) };

  const rootRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const stageRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const headerCoinRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const headerGemRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const coinTargetRef = useRef<Point>(defaultCoinTo);
  const gemTargetRef = useRef<Point>(defaultGemTo);
  const originRef = useRef<Point>(defaultOrigin);

  // Frozen snapshot used to build interpolated curves (never shifts mid-flight!)
  const [flyCoords, setFlyCoords] = useState<{ origin: Point; coinTo: Point; gemTo: Point }>({
    origin: defaultOrigin,
    coinTo: defaultCoinTo,
    gemTo: defaultGemTo,
  });

  // Box & UI animations
  const boxSquashX = useRef(new Animated.Value(1)).current;
  const boxSquashY = useRef(new Animated.Value(1)).current;
  const boxTilt = useRef(new Animated.Value(0)).current;
  const boxHop = useRef(new Animated.Value(0)).current;
  const lidProgress = useRef(new Animated.Value(0)).current;
  const lidOp = useRef(new Animated.Value(0)).current;
  const glowOp = useRef(new Animated.Value(0)).current;
  const glowScaleY = useRef(new Animated.Value(0.18)).current;
  const rewardOp = useRef(new Animated.Value(0)).current;
  const rewardY = useRef(new Animated.Value(22)).current;
  const rewardScale = useRef(new Animated.Value(0.45)).current;
  const rewardFloat = useRef(new Animated.Value(0)).current;
  const claimOp = useRef(new Animated.Value(0)).current;
  const claimY = useRef(new Animated.Value(14)).current;

  // PROVEN ARCHITECTURE (identical to SpinWheelModal.tsx):
  //   1) `burstAnims[i]` ONLY drives the opening fountain (0 -> 1).
  //   2) `flyAnims[i]`   is a completely SEPARATE value that ONLY drives the claim flight (0 -> 1).
  //   ZERO reused Animated.Values, ZERO nested sequences inside parallel!
  const burstLayerOp = useRef(new Animated.Value(0)).current;
  const burstAnims = useRef<Animated.Value[]>(
    BURST_ITEMS.map(() => new Animated.Value(0)),
  ).current;

  const flyLayerOp = useRef(new Animated.Value(0)).current;
  const flyAnims = useRef<Animated.Value[]>(
    FLY_ITEMS.map(() => new Animated.Value(0)),
  ).current;

  // Header impact FX
  const coinPulse = useRef(new Animated.Value(1)).current;
  const gemPulse = useRef(new Animated.Value(1)).current;
  const headerGlowOp = useRef(new Animated.Value(0)).current;
  const rippleAnim = useRef(new Animated.Value(0)).current;
  const sparkleAnim = useRef(new Animated.Value(0)).current;
  const deltaOp = useRef(new Animated.Value(0)).current;
  const deltaY = useRef(new Animated.Value(0)).current;
  const fxLayerOp = useRef(new Animated.Value(0)).current;

  const claimingRef = useRef(false);
  const phaseRef = useRef<GiftPhase>(phase);
  phaseRef.current = phase;
  const strikeTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const measureTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    strikeTimersRef.current.forEach(id => clearTimeout(id));
    strikeTimersRef.current = [];
    if (measureTimerRef.current) {
      clearTimeout(measureTimerRef.current);
      measureTimerRef.current = null;
    }
    if (doneTimerRef.current) {
      clearTimeout(doneTimerRef.current);
      doneTimerRef.current = null;
    }
    if (revealTimerRef.current) {
      clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  }, []);

  const resetVisuals = useCallback((nextPhase: GiftPhase) => {
    boxSquashX.setValue(1);
    boxSquashY.setValue(1);
    boxTilt.setValue(0);
    boxHop.setValue(0);
    lidProgress.setValue(0);
    lidOp.setValue(0);
    glowOp.setValue(0);
    glowScaleY.setValue(0.18);
    rewardOp.setValue(0);
    rewardY.setValue(22);
    rewardScale.setValue(0.45);
    rewardFloat.setValue(0);
    claimOp.setValue(0);
    claimY.setValue(14);
    burstLayerOp.setValue(0);
    burstAnims.forEach(v => v.setValue(0));
    flyLayerOp.setValue(0);
    flyAnims.forEach(v => v.setValue(0));
    fxLayerOp.setValue(0);
    deltaOp.setValue(0);
    rippleAnim.setValue(0);
    sparkleAnim.setValue(0);
    headerGlowOp.setValue(0);
    setPhase(nextPhase);
  }, [
    boxSquashX, boxSquashY, boxTilt, boxHop, lidProgress, lidOp, glowOp, glowScaleY,
    rewardOp, rewardY, rewardScale, rewardFloat, claimOp, claimY, burstLayerOp, burstAnims,
    flyLayerOp, flyAnims, fxLayerOp, deltaOp, rippleAnim, sparkleAnim, headerGlowOp,
  ]);

  // Measure real root-space coordinates cleanly AFTER Android Modal DecorView finishes laying out
  const cachePositions = useCallback(() => {
    const rootNode = rootRef.current;
    if (!rootNode || phaseRef.current === 'claiming') {
      return;
    }
    rootNode.measureInWindow((rx, ry) => {
      headerCoinRef.current?.measureInWindow((cx, cy, cw, ch) => {
        if (cw > 0 && ch > 0) {
          coinTargetRef.current = { x: cx - rx + 18, y: cy - ry + ch / 2 };
          setFlyCoords(prev => ({ ...prev, coinTo: coinTargetRef.current }));
        }
      });
      headerGemRef.current?.measureInWindow((gx, gy, gw, gh) => {
        if (gw > 0 && gh > 0) {
          gemTargetRef.current = { x: gx - rx + 18, y: gy - ry + gh / 2 };
          setFlyCoords(prev => ({ ...prev, gemTo: gemTargetRef.current }));
        }
      });
      stageRef.current?.measureInWindow((sx, sy, sw, sh) => {
        if (sw > 0 && sh > 0) {
          originRef.current = {
            x: sx - rx + sw / 2,
            y: sy - ry + sh - fountainBottom - 14,
          };
          setFlyCoords(prev => ({ ...prev, origin: originRef.current }));
        }
      });
    });
  }, [fountainBottom]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const dbState = localDb.dailyGift.get();
    const rem = getGiftRemainingMs(dbState.next_claim_at);
    const bal = localWallet.getBalance();
    clearTimers();
    claimingRef.current = false;
    setCoins(bal);
    setBaseCoins(bal);
    setBaseGems(localDiamonds);
    coinTextRef.current?.setValue(bal);
    gemTextRef.current?.setValue(localDiamonds);
    setStreak(dbState.streak);
    setRemainingMs(rem);
    setReward(getDailyGiftRewardForStreak(dbState.streak));
    resetVisuals(rem === 0 ? 'ready' : 'cooldown');
    onStateChange?.(rem);

    // Extra delayed measure once Android Modal fade-in finishes settling
    measureTimerRef.current = setTimeout(cachePositions, 180);
  }, [visible, localDiamonds, onStateChange, resetVisuals, clearTimers, cachePositions]);

  useEffect(() => {
    return localWallet.subscribe(bal => {
      setCoins(bal);
      if (!claimingRef.current) {
        setBaseCoins(bal);
        coinTextRef.current?.setValue(bal);
      }
    });
  }, []);

  useEffect(() => {
    if (!visible || phase !== 'cooldown') {
      return;
    }
    const timer = setInterval(() => {
      const nextRem = getGiftRemainingMs(localDb.dailyGift.get().next_claim_at);
      setRemainingMs(nextRem);
      if (nextRem === 0) {
        setReward(getDailyGiftRewardForStreak(localDb.dailyGift.get().streak));
        resetVisuals('ready');
        onStateChange?.(0);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, phase, onStateChange, resetVisuals]);

  useEffect(() => {
    if (!visible || phase !== 'ready') {
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1450),
        Animated.parallel([
          Animated.sequence([
            Animated.timing(boxHop, { toValue: -8, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.timing(boxHop, { toValue: 0, duration: 140, easing: Easing.in(Easing.quad), useNativeDriver: true }),
          ]),
          Animated.sequence([
            Animated.timing(boxTilt, { toValue: -1, duration: 70, useNativeDriver: true }),
            Animated.timing(boxTilt, { toValue: 1, duration: 85, useNativeDriver: true }),
            Animated.timing(boxTilt, { toValue: -0.7, duration: 75, useNativeDriver: true }),
            Animated.timing(boxTilt, { toValue: 0.6, duration: 75, useNativeDriver: true }),
            Animated.timing(boxTilt, { toValue: 0, duration: 80, useNativeDriver: true }),
          ]),
        ]),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      boxTilt.setValue(0);
      boxHop.setValue(0);
    };
  }, [visible, phase, boxTilt, boxHop]);

  useEffect(() => {
    if (!visible || phase !== 'reveal') {
      rewardFloat.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(rewardFloat, { toValue: -4, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(rewardFloat, { toValue: 2, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, phase, rewardFloat]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const handleOpenGift = () => {
    if (phase !== 'ready') {
      return;
    }
    boxTilt.stopAnimation();
    boxHop.stopAnimation();
    boxTilt.setValue(0);
    boxHop.setValue(0);

    // Freeze fresh coords right as the box pops
    cachePositions();
    burstAnims.forEach(a => a.setValue(0));
    burstLayerOp.setValue(1);
    flyLayerOp.setValue(0);
    lidOp.setValue(1);
    setPhase('opening');
    safeVibrate(22, settings.vibration_enabled);

    Animated.sequence([
      Animated.parallel([
        Animated.timing(boxSquashX, { toValue: 1.09, duration: 145, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(boxSquashY, { toValue: 0.87, duration: 145, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.spring(boxSquashX, { toValue: 1, tension: 185, friction: 9, useNativeDriver: true }),
        Animated.spring(boxSquashY, { toValue: 1, tension: 185, friction: 9, useNativeDriver: true }),
        Animated.timing(lidProgress, {
          toValue: 1,
          duration: 680,
          easing: Easing.bezier(0.22, 0.9, 0.3, 1.0),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(45),
          Animated.parallel([
            Animated.timing(glowOp, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
            Animated.spring(glowScaleY, { toValue: 1, tension: 120, friction: 10, useNativeDriver: true }),
          ]),
        ]),
        // Single-value burst tween per sprite (0 -> 1)
        ...burstAnims.map((anim, i) =>
          Animated.sequence([
            Animated.delay(55 + (i % 8) * 26),
            Animated.timing(anim, {
              toValue: 1,
              duration: 660,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
        ),
        Animated.sequence([
          Animated.delay(320),
          Animated.parallel([
            Animated.timing(rewardOp, { toValue: 1, duration: 220, useNativeDriver: true }),
            Animated.spring(rewardY, { toValue: 0, tension: 140, friction: 10, useNativeDriver: true }),
            Animated.spring(rewardScale, { toValue: 1, tension: 155, friction: 9, useNativeDriver: true }),
          ]),
        ]),
        Animated.sequence([
          Animated.delay(520),
          Animated.parallel([
            Animated.timing(claimOp, { toValue: 1, duration: 220, useNativeDriver: true }),
            Animated.spring(claimY, { toValue: 0, tension: 150, friction: 11, useNativeDriver: true }),
          ]),
        ]),
      ]),
    ]).start();

    revealTimerRef.current = setTimeout(() => {
      safeVibrate(36, settings.vibration_enabled);
      cachePositions();
      setPhase('reveal');
    }, 900);
  };

  /**
   * 60FPS-LOCKED, ZERO-STALL, ZERO-EARLY-WIPE LIVE FLIGHT:
   *  - 11 crisp flyers (8 coins + 3 blue diamonds) -> ZERO Android GPU overdraw choke!
   *  - Only 4 lightweight coin counter ticks & 2 gem ticks -> ZERO JS/UI bridge flood!
   *  - Single clean pulse/ripple/sparkle per pill (ZERO `stopAnimation()` spam!)
   *  - Completion commits inside `.start()` callback -> coins ALWAYS reach the header!
   */
  const handleClaim = () => {
    if (phase !== 'reveal' || claimingRef.current) {
      return;
    }

    claimingRef.current = true;
    clearTimers();
    setPhase('claiming');
    safeVibrate(18, settings.vibration_enabled);

    const startCoins = coins;
    const startGems = localDiamonds;
    const endCoins = startCoins + reward.coins;
    const endGems = startGems + reward.diamonds;

    // Reset fresh fly tweens synchronously & swap resting burst -> sleek flyer stream!
    flyAnims.forEach(a => a.setValue(0));
    rippleAnim.setValue(0);
    sparkleAnim.setValue(0);
    headerGlowOp.setValue(0);
    deltaOp.setValue(0);
    deltaY.setValue(0);
    burstLayerOp.setValue(0);
    flyLayerOp.setValue(1);
    fxLayerOp.setValue(1);

    // Lightweight counter cadence (4 smooth coin steps + 2 gem steps — ZERO bridge thrash!)
    const firstCoinHitMs = Math.round(FLY_MS * 0.88);
    const lastHitMs = (FLY_ITEMS.length - 1) * FLY_STAGGER_MS + Math.round(FLY_MS * 0.88);
    const spanMs = Math.max(120, lastHitMs - firstCoinHitMs);

    [0.25, 0.5, 0.75, 1].forEach((frac, idx) => {
      const val = frac === 1 ? endCoins : startCoins + Math.round(reward.coins * frac);
      const tMs = firstCoinHitMs + Math.round(spanMs * (idx / 3));
      strikeTimersRef.current.push(
        setTimeout(() => {
          coinTextRef.current?.setValue(val);
          if (idx === 0) {
            Animated.parallel([
              Animated.sequence([
                Animated.timing(coinPulse, { toValue: 1.22, duration: 130, easing: Easing.out(Easing.quad), useNativeDriver: true }),
                Animated.spring(coinPulse, { toValue: 1, tension: 190, friction: 10, useNativeDriver: true }),
              ]),
              Animated.sequence([
                Animated.timing(headerGlowOp, { toValue: 1, duration: 120, useNativeDriver: true }),
                Animated.timing(headerGlowOp, { toValue: 0, duration: 540, useNativeDriver: true }),
              ]),
              Animated.timing(rippleAnim, { toValue: 1, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
              Animated.timing(sparkleAnim, { toValue: 1, duration: 580, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
              Animated.timing(deltaOp, { toValue: 1, duration: 160, useNativeDriver: true }),
              Animated.timing(deltaY, { toValue: 6, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
            ]).start();
          }
        }, tMs),
      );
    });

    [0.5, 1].forEach((frac, idx) => {
      const val = frac === 1 ? endGems : startGems + Math.round(reward.diamonds * frac);
      const tMs = firstCoinHitMs + 140 + idx * Math.round(spanMs * 0.45);
      strikeTimersRef.current.push(
        setTimeout(() => {
          gemTextRef.current?.setValue(val);
          if (idx === 0) {
            Animated.sequence([
              Animated.timing(gemPulse, { toValue: 1.24, duration: 130, easing: Easing.out(Easing.quad), useNativeDriver: true }),
              Animated.spring(gemPulse, { toValue: 1, tension: 190, friction: 10, useNativeDriver: true }),
            ]).start();
          }
        }, tMs),
      );
    });

    // 1. Fade UI props independently (NEVER include unmounting `claimOp` inside flight parallel!)
    // On RN 0.89 Fabric, animating an unmounting native-driver node cancels the whole parallel batch!
    Animated.parallel([
      Animated.timing(rewardOp, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(glowOp, { toValue: 0.22, duration: 360, useNativeDriver: true }),
      Animated.timing(lidOp, { toValue: 0, duration: 240, useNativeDriver: true }),
    ]).start();

    // 2. Run the 11 flying coins & diamonds in their OWN isolated native-driver batch!
    const flightBatch = Animated.parallel(
      flyAnims.map((anim, i) =>
        Animated.sequence([
          Animated.delay(i * FLY_STAGGER_MS),
          Animated.timing(anim, {
            toValue: 1,
            duration: FLY_MS,
            easing: Easing.bezier(0.28, 0.08, 0.24, 1.0),
            useNativeDriver: true,
          }),
        ]),
      ),
    );

    const finishClaim = () => {
      if (!claimingRef.current) {
        return;
      }
      claimingRef.current = false;
      coinTextRef.current?.setValue(endCoins);
      gemTextRef.current?.setValue(endGems);

      doneTimerRef.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(flyLayerOp, { toValue: 0, duration: 180, useNativeDriver: true }),
          Animated.timing(fxLayerOp, { toValue: 0, duration: 220, useNativeDriver: true }),
        ]).start(() => {
          const nextAt = Date.now() + DAILY_GIFT_COOLDOWN_MS;
          localWallet.creditPrize(reward.coins);
          addDiamonds(reward.diamonds);
          const saved = localDb.dailyGift.recordClaim(reward.coins, reward.diamonds, nextAt);
          const nextRem = getGiftRemainingMs(saved.next_claim_at);

          setBaseCoins(endCoins);
          setBaseGems(endGems);
          setStreak(saved.streak);
          setRemainingMs(nextRem);
          onStateChange?.(nextRem);
          clearTimers();
          resetVisuals('cooldown');
        });
      }, 220);
    };

    flightBatch.start(() => finishClaim());
  };

  const handleClose = () => {
    if (phase === 'opening' || phase === 'claiming') {
      return;
    }
    onClose();
  };

  const readyTilt = boxTilt.interpolate({ inputRange: [-1, 1], outputRange: ['-10deg', '10deg'] });
  const lidTX = lidProgress.interpolate({ inputRange: [0, 0.42, 1], outputRange: [0, -boxSize * 0.46, -boxSize * 0.62] });
  const lidTY = lidProgress.interpolate({ inputRange: [0, 0.42, 1], outputRange: [-boxSize * 0.16, -boxSize * 0.56, -boxSize * 0.04] });
  const lidRot = lidProgress.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '-42deg', '-22deg'] });
  const lidScale = lidProgress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.95, 0.86, 0.72] });

  const currentCycleDayIdx = streak % DAILY_GIFT_REWARDS.length;
  const showOpenScene = phase === 'opening' || phase === 'reveal' || phase === 'claiming';

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={handleClose}>
      <View ref={rootRef} collapsable={false} onLayout={cachePositions} style={styles.root}>
        <Image pointerEvents="none" source={STAGE_BG} resizeMode="cover" style={styles.stageBg} />

        {/* Safe-Area Header */}
        <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
          <View style={styles.balRow}>
            <Animated.View
              ref={headerCoinRef}
              collapsable={false}
              onLayout={cachePositions}
              style={{ transform: [{ scale: coinPulse }] }}>
              <Pressable
                onPress={() => {
                  if (phase === 'ready' || phase === 'cooldown') {
                    onClose();
                    openAddCoins('local');
                  }
                }}
                style={({ pressed }) => [styles.balPill, pressed && styles.pressed]}>
                <Image source={FX_COIN_3D} resizeMode="contain" style={styles.balIcon} />
                <LiveCounterText ref={coinTextRef} initial={baseCoins} fmt={fmtNum} style={styles.balTxt} />
                <View style={styles.plusChip}>
                  <Text style={styles.plusTxt}>+</Text>
                </View>
                {phase === 'claiming' ? (
                  <Animated.View pointerEvents="none" style={[styles.pillGlowRim, { opacity: headerGlowOp }]} />
                ) : null}
              </Pressable>
            </Animated.View>

            <Animated.View
              ref={headerGemRef}
              collapsable={false}
              onLayout={cachePositions}
              style={{ transform: [{ scale: gemPulse }] }}>
              <View style={styles.balPill}>
                <Image source={FX_GEM_3D} resizeMode="contain" style={styles.balIcon} />
                <LiveCounterText ref={gemTextRef} initial={baseGems} fmt={fmtNum} style={styles.balTxt} />
                {phase === 'claiming' ? (
                  <Animated.View pointerEvents="none" style={[styles.pillGlowRim, styles.pillGlowRimGem, { opacity: headerGlowOp }]} />
                ) : null}
              </View>
            </Animated.View>
          </View>

          <Pressable
            disabled={phase === 'opening' || phase === 'claiming'}
            onPress={handleClose}
            hitSlop={10}
            accessibilityLabel={t('common.close')}
            style={({ pressed }) => [
              styles.closeBtn,
              (phase === 'opening' || phase === 'claiming') && styles.disabled,
              pressed && styles.pressed,
            ]}>
            <Image source={ICON_CLOSE_X} resizeMode="contain" style={styles.closeImg} />
          </Pressable>
        </View>

        {/* Main Gift Box Theatre */}
        <View style={[styles.body, { paddingBottom: Math.max(insets.bottom, 18) + 8, gap: compact ? 10 : 14 }]}>
          <View style={styles.titleBlock}>
            <View style={[styles.ribbonWrap, { width: ribbonW, height: ribbonH }]}>
              <Image source={PURPLE_RIBBON} resizeMode="contain" style={{ width: ribbonW, height: ribbonH }} />
              <View pointerEvents="none" style={styles.ribbonTxtPos}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.ribbonTxt}>
                  DAILY GIFT
                </Text>
              </View>
            </View>
            <View style={styles.dayBadge}>
              <Text style={styles.dayBadgeTxt}>
                {phase === 'cooldown' ? `NEXT: DAY ${currentCycleDayIdx + 1} OF 7` : `DAY ${reward.day} OF 7`}
              </Text>
            </View>
          </View>

          {/* 3D Gift Box Stage */}
          <View
            ref={stageRef}
            collapsable={false}
            onLayout={cachePositions}
            style={[styles.stage, { width: screenW - 16, height: Math.round(boxSize * 1.48) }]}>
            {showOpenScene ? (
              <>
                <Animated.Image
                  pointerEvents="none"
                  source={GIFT_GLOW}
                  resizeMode="contain"
                  style={[
                    styles.glowCone,
                    {
                      width: glowW,
                      height: glowH,
                      bottom: Math.round(boxSize * 0.56),
                      opacity: glowOp,
                      transform: [{ scaleY: glowScaleY }],
                    },
                  ]}
                />

                {/* Resting burst layer (fades instantaneously on CLAIM as fly layer takes over!) */}
                <Animated.View
                  pointerEvents="none"
                  style={[styles.burstLayer, { bottom: fountainBottom, opacity: burstLayerOp }]}>
                  {BURST_ITEMS.map((item, i) => {
                    const a = burstAnims[i];
                    const src =
                      item.kind === 'coin' ? FX_COIN_3D : item.kind === 'gem' ? FX_GEM_3D : FX_STAR;
                    const tx = a.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, item.dx * 0.80, item.dx] });
                    const ty = a.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, item.peakY, item.endY] });
                    const sc = a.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.22, item.scale * 1.12, item.scale] });
                    const op =
                      item.kind === 'star'
                        ? a.interpolate({ inputRange: [0, 0.15, 0.72, 1], outputRange: [0, 1, 0.8, 0] })
                        : a.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 1] });
                    const rot = a.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${item.rot}deg`] });
                    return (
                      <Animated.View
                        key={`rst-${i}`}
                        style={[
                          styles.burstSprite,
                          {
                            width: item.size,
                            height: item.size,
                            marginLeft: -item.size / 2,
                            marginTop: -item.size / 2,
                            opacity: op,
                            transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }, { rotate: rot }],
                          },
                        ]}>
                        <Image source={src} resizeMode="contain" style={{ width: item.size, height: item.size }} />
                      </Animated.View>
                    );
                  })}
                </Animated.View>

                <Animated.View
                  style={[
                    styles.boxAnchor,
                    { width: boxSize, height: boxSize, transform: [{ scaleX: boxSquashX }, { scaleY: boxSquashY }] },
                  ]}>
                  <Image source={GIFT_BASE} resizeMode="contain" style={{ width: boxSize, height: boxSize }} />
                </Animated.View>

                <Animated.Image
                  pointerEvents="none"
                  source={GIFT_LID}
                  resizeMode="contain"
                  style={[
                    styles.lidOverlay,
                    {
                      width: lidW,
                      height: lidH,
                      marginLeft: -lidW / 2,
                      bottom: Math.round(boxSize * 0.24),
                      opacity: lidOp,
                      transform: [{ translateX: lidTX }, { translateY: lidTY }, { rotate: lidRot }, { scale: lidScale }],
                    },
                  ]}
                />

                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.rewardFloatWrap,
                    {
                      bottom: Math.round(boxSize * 0.94),
                      opacity: rewardOp,
                      transform: [{ translateY: rewardY }, { translateY: rewardFloat }, { scale: rewardScale }],
                    },
                  ]}>
                  <View style={styles.rewardRow}>
                    <Image source={FX_COIN_3D} resizeMode="contain" style={styles.rewardHeroIcon} />
                    <Text style={styles.rewardHeroCoins}>+{fmtNum(reward.coins)}</Text>
                  </View>
                  <View style={styles.rewardGemRow}>
                    <Image source={FX_GEM_3D} resizeMode="contain" style={styles.rewardGemIcon} />
                    <Text style={styles.rewardGemTxt}>+{fmtNum(reward.diamonds)}</Text>
                  </View>
                </Animated.View>
              </>
            ) : (
              <Pressable disabled={phase !== 'ready'} onPress={handleOpenGift} style={styles.closedTapZone}>
                <Animated.Image
                  source={GIFT_CLOSED}
                  resizeMode="contain"
                  style={[
                    styles.closedImg,
                    {
                      width: boxSize,
                      height: boxSize,
                      opacity: phase === 'cooldown' ? 0.78 : 1,
                      transform: [{ translateY: boxHop }, { rotate: readyTilt }],
                    },
                  ]}
                />
              </Pressable>
            )}
          </View>

          {/* Primary Action / Cooldown */}
          <View style={styles.ctaZone}>
            {phase === 'ready' ? (
              <Pressable onPress={handleOpenGift} style={({ pressed }) => [styles.pillBtnWrap, pressed && styles.pillPressed]}>
                <View pointerEvents="none" style={[styles.pillLip, styles.pillLipMagenta]} />
                <View style={[styles.pillFace, styles.pillFaceMagenta]}>
                  <View pointerEvents="none" style={styles.btnTopSheen} />
                  <Text style={styles.ctaTxt}>OPEN GIFT</Text>
                </View>
              </Pressable>
            ) : null}

            {phase === 'reveal' ? (
              <Animated.View style={{ opacity: claimOp, transform: [{ translateY: claimY }] }}>
                <Pressable onPress={handleClaim} style={({ pressed }) => [styles.claimBtnWrap, pressed && styles.pillPressed]}>
                  <View pointerEvents="none" style={[styles.pillLip, styles.pillLipGold]} />
                  <View style={[styles.claimFace, styles.pillFaceGold]}>
                    <View pointerEvents="none" style={styles.btnTopSheenGold} />
                    <Image source={FX_COIN_3D} resizeMode="contain" style={styles.claimIcon} />
                    <Text style={styles.claimTxtGold}>{t('home.claim')}</Text>
                  </View>
                </Pressable>
              </Animated.View>
            ) : null}

            {phase === 'cooldown' ? (
              <View style={styles.cooldownWrap}>
                <View style={styles.cooldownLip} />
                <View style={styles.cooldownCard}>
                  <Text style={styles.cooldownLbl}>NEXT GIFT IN</Text>
                  <Text style={styles.cooldownTimer}>{formatGiftCountdown(remainingMs)}</Text>
                </View>
              </View>
            ) : null}

            {phase === 'opening' || phase === 'claiming' ? <View style={styles.ctaPlaceholder} /> : null}
          </View>

          {/* Compact Jewel-Like 3D 7-Day Escalating Reward Cards */}
          <View style={styles.streakRow}>
            {DAILY_GIFT_REWARDS.map((item, idx) => {
              const completed = idx < currentCycleDayIdx;
              const isNext = idx === currentCycleDayIdx;
              const isActive = isNext && phase !== 'cooldown';
              const isGrand = item.day === 7;
              return (
                <View key={item.day} style={[styles.dayCardShell, isGrand && styles.dayCardShellGrand]}>
                  <View
                    style={[
                      styles.dayCardLip,
                      completed && styles.lipDone,
                      isActive && styles.lipActive,
                      isGrand && !completed && !isActive && styles.lipGrand,
                    ]}
                  />
                  <View
                    style={[
                      styles.dayCardFace,
                      completed && styles.faceDone,
                      isActive && styles.faceActive,
                      isNext && phase === 'cooldown' && styles.faceNextCd,
                      isGrand && !completed && !isActive && styles.faceGrand,
                    ]}>
                    <View
                      style={[
                        styles.dayHeaderBand,
                        completed && styles.bandDone,
                        isActive && styles.bandActive,
                        isGrand && !completed && !isActive && styles.bandGrand,
                      ]}>
                      <Text
                        style={[
                          styles.dayChipNum,
                          isActive && styles.dayChipNumActive,
                          isGrand && !completed && !isActive && styles.dayChipNumGrand,
                        ]}>
                        {isGrand ? '★ D7' : `D${item.day}`}
                      </Text>
                    </View>
                    <View style={styles.dayCardBody}>
                      <View style={styles.dayIconWrap}>
                        {isGrand ? (
                          <>
                            <Image source={FX_COIN_3D} resizeMode="contain" style={styles.dayIconGrandBack} />
                            <Image source={FX_GEM_3D} resizeMode="contain" style={styles.dayIconGrandFront} />
                          </>
                        ) : (
                          <Image source={FX_COIN_3D} resizeMode="contain" style={styles.dayChipIcon} />
                        )}
                      </View>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={[
                          styles.dayChipVal,
                          completed && styles.dayChipValDone,
                          isGrand && !completed && !isActive && styles.dayChipValGrand,
                        ]}>
                        {completed ? '✓' : fmtNum(item.coins)}
                      </Text>
                      {!completed ? (
                        <View style={styles.gemMiniRow}>
                          <Image source={FX_GEM_3D} resizeMode="contain" style={styles.gemMiniIcon} />
                          <Text style={[styles.gemMiniTxt, isGrand && !isActive && styles.gemMiniTxtGrand]}>
                            +{item.diamonds}
                          </Text>
                        </View>
                      ) : (
                        <Text style={styles.claimedMiniTxt}>DONE</Text>
                      )}
                    </View>
                  </View>
                </View>
              );
            })}
          </View>

          <Text style={styles.footNote}>1 Free Gift every 24 hours • Streak boosts rewards</Text>
        </View>

        {/*
          ALWAYS-MOUNTED, HIGHEST-ELEVATION (`elevation: 40, zIndex: 999`) LIVE FLIGHT OVERLAY
          Strictly above Android `elevation: 6` pills & buttons!
          Uses the exact single-value `0 -> 1` + `interpolate` pattern proven on SpinWheelModal.tsx!
        */}
        <Animated.View pointerEvents="none" style={[styles.flyOverlay, { opacity: flyLayerOp }]}>
          {FLY_ITEMS.map((item, i) => {
            const anim = flyAnims[i];
            const isGem = item.kind === 'gem';
            const dest = isGem ? flyCoords.gemTo : flyCoords.coinTo;
            const half = item.size / 2;

            const startX = flyCoords.origin.x + item.dx - half;
            const startY = flyCoords.origin.y + item.endY - half;
            // Visible sweeping outward arc right between the open box and the top header
            const midX = startX + (dest.x - startX) * 0.42 + (item.dx < 0 ? -24 : 24);
            const midY = startY + (dest.y - startY) * 0.40 - 16;
            const endX = dest.x - half;
            const endY = dest.y - half;

            const tx = anim.interpolate({ inputRange: [0, 0.32, 1], outputRange: [startX, midX, endX] });
            const ty = anim.interpolate({ inputRange: [0, 0.32, 1], outputRange: [startY, midY, endY] });
            const sc = anim.interpolate({ inputRange: [0, 0.24, 0.88, 1], outputRange: [item.scale, 1.28, 0.82, 0.48] });
            const rot = anim.interpolate({ inputRange: [0, 1], outputRange: [`${item.rot}deg`, `${item.rot + (item.dx < 0 ? 180 : -180)}deg`] });
            // Stay 100% opaque across almost the entire flight across the screen!
            const op = anim.interpolate({ inputRange: [0, 0.90, 1], outputRange: [1, 1, 0] });

            return (
              <Animated.View
                key={`fl-${i}`}
                style={[
                  styles.flySprite,
                  {
                    width: item.size,
                    height: item.size,
                    opacity: op,
                    transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }, { rotate: rot }],
                  },
                ]}>
                <Image
                  source={isGem ? FX_GEM_3D : FX_COIN_3D}
                  fadeDuration={0}
                  resizeMode="contain"
                  style={{ width: item.size, height: item.size }}
                />
              </Animated.View>
            );
          })}
        </Animated.View>

        {/* Impact Ripples, Sparkles & +Delta Pills */}
        <Animated.View pointerEvents="none" style={[styles.fxOverlay, { opacity: fxLayerOp }]}>
          <Animated.View
            style={[
              styles.rippleRing,
              {
                left: flyCoords.coinTo.x - 22,
                top: flyCoords.coinTo.y - 22,
                opacity: rippleAnim.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.95, 0] }),
                transform: [{ scale: rippleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1.85] }) }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.rippleRing,
              styles.rippleRingGem,
              {
                left: flyCoords.gemTo.x - 22,
                top: flyCoords.gemTo.y - 22,
                opacity: rippleAnim.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.95, 0] }),
                transform: [{ scale: rippleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1.85] }) }],
              },
            ]}
          />

          {HEADER_SPARKLES.map((sp, idx) => (
            <Animated.Image
              key={`csp-${idx}`}
              source={FX_STAR}
              resizeMode="contain"
              style={{
                position: 'absolute',
                width: sp.size,
                height: sp.size,
                left: flyCoords.coinTo.x + sp.dx - sp.size / 2,
                top: flyCoords.coinTo.y + sp.dy - sp.size / 2,
                opacity: sparkleAnim.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 0] }),
                transform: [{ scale: sparkleAnim.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.25, 1.25, 0.3] }) }],
              }}
            />
          ))}

          <Animated.View
            style={[
              styles.floatingDelta,
              {
                left: flyCoords.coinTo.x - 16,
                top: flyCoords.coinTo.y + 18,
                opacity: deltaOp,
                transform: [{ translateY: deltaY }],
              },
            ]}>
            <Text style={styles.floatingDeltaTxt}>+{fmtNum(reward.coins)}</Text>
          </Animated.View>
          <Animated.View
            style={[
              styles.floatingDelta,
              styles.floatingDeltaGem,
              {
                left: flyCoords.gemTo.x - 12,
                top: flyCoords.gemTo.y + 18,
                opacity: deltaOp,
                transform: [{ translateY: deltaY }],
              },
            ]}>
            <Text style={styles.floatingDeltaTxt}>+{fmtNum(reward.diamonds)}</Text>
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0E0420' },
  stageBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  pressed: { opacity: 0.9, transform: [{ scale: 0.94 }] },
  disabled: { opacity: 0.5 },

  topBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 6,
    zIndex: 55,
  },
  balRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  balPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(18, 6, 40, 0.92)',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#E5B23A',
    paddingVertical: 3.5,
    paddingHorizontal: 9,
    position: 'relative',
  },
  pillGlowRim: {
    position: 'absolute',
    top: -3,
    right: -3,
    bottom: -3,
    left: -3,
    borderRadius: 999,
    borderWidth: 2.5,
    borderColor: '#FFF3A8',
  },
  pillGlowRimGem: { borderColor: '#7DD3FC' },
  balIcon: { width: 18, height: 18 },
  balTxt: { color: '#FFF6CE', fontSize: 12.5, fontWeight: '900', includeFontPadding: false },
  plusChip: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    backgroundColor: '#19B83C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusTxt: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '900', lineHeight: 13, includeFontPadding: false },
  closeBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  closeImg: { width: 31, height: 31 },

  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  titleBlock: { alignItems: 'center', gap: 5 },
  ribbonWrap: { alignItems: 'center', justifyContent: 'center', position: 'relative' },
  ribbonTxtPos: {
    position: 'absolute',
    bottom: '21%',
    left: '20%',
    right: '20%',
    height: '37%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonTxt: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 1.4,
    includeFontPadding: false,
    textShadowColor: '#2E066E',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 1,
  },
  dayBadge: {
    backgroundColor: 'rgba(54, 14, 92, 0.88)',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#E5B23A',
    paddingHorizontal: 14,
    paddingVertical: 3,
  },
  dayBadgeTxt: {
    color: '#FFE8A3',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    includeFontPadding: false,
  },

  stage: { alignItems: 'center', justifyContent: 'flex-end', position: 'relative' },
  glowCone: { position: 'absolute', zIndex: 4 },
  burstLayer: { position: 'absolute', width: 1, height: 1, zIndex: 18 },
  burstSprite: { position: 'absolute', left: 0, top: 0 },
  boxAnchor: { zIndex: 6, alignItems: 'center', justifyContent: 'center' },
  lidOverlay: { position: 'absolute', left: '50%', zIndex: 8 },

  rewardFloatWrap: { position: 'absolute', alignItems: 'center', gap: 1, zIndex: 22 },
  rewardRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  rewardHeroIcon: { width: 27, height: 27 },
  rewardHeroCoins: {
    color: '#FFF6B8',
    fontSize: 33,
    fontWeight: '900',
    letterSpacing: 0.2,
    includeFontPadding: false,
    textShadowColor: '#5C2400',
    textShadowOffset: { width: 0, height: 2.5 },
    textShadowRadius: 5,
  },
  rewardGemRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: -1 },
  rewardGemIcon: { width: 19, height: 19 },
  rewardGemTxt: {
    color: '#BAE6FD',
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: 0.3,
    includeFontPadding: false,
    textShadowColor: '#0C4A6E',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },

  closedTapZone: { alignItems: 'center', justifyContent: 'center' },
  closedImg: { zIndex: 5 },

  ctaZone: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  ctaPlaceholder: { height: 42 },
  pillBtnWrap: { minWidth: 152, position: 'relative', paddingBottom: 3.5 },
  claimBtnWrap: { minWidth: 124, position: 'relative', paddingBottom: 3.5 },
  pillPressed: { transform: [{ translateY: 2 }, { scale: 0.97 }] },
  pillLip: { position: 'absolute', top: 3.5, right: 0, bottom: 0, left: 0, borderRadius: 999 },
  pillLipMagenta: { backgroundColor: '#5B136B' },
  pillLipGold: { backgroundColor: '#92400E' },
  pillFace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#F5C642',
    paddingVertical: 8.5,
    paddingHorizontal: 24,
    overflow: 'hidden',
    position: 'relative',
    elevation: 6,
  },
  claimFace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1.8,
    borderColor: '#FEF08A',
    paddingVertical: 7,
    paddingHorizontal: 20,
    overflow: 'hidden',
    position: 'relative',
    elevation: 6,
  },
  pillFaceMagenta: { backgroundColor: '#A21CAF' },
  pillFaceGold: { backgroundColor: '#F59E0B' },
  btnTopSheen: { position: 'absolute', top: 2, left: 16, right: 16, height: 2.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.36)' },
  btnTopSheenGold: { position: 'absolute', top: 2, left: 14, right: 14, height: 2.5, borderRadius: 2, backgroundColor: 'rgba(255,252,220,0.58)' },
  claimIcon: { width: 17, height: 17 },
  claimTxtGold: {
    color: '#3B1700',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    includeFontPadding: false,
    textShadowColor: 'rgba(255,248,196,0.75)',
    textShadowOffset: { width: 0, height: 0.8 },
    textShadowRadius: 1,
  },
  ctaTxt: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 1,
  },

  cooldownWrap: { position: 'relative', paddingBottom: 4 },
  cooldownLip: { position: 'absolute', top: 4, right: 0, bottom: 0, left: 0, borderRadius: 16, backgroundColor: '#2A0854' },
  cooldownCard: {
    backgroundColor: '#43127D',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#E5B23A',
    paddingHorizontal: 24,
    paddingVertical: 7,
    alignItems: 'center',
    gap: 1,
  },
  cooldownLbl: { color: '#E9D5FF', fontSize: 9.5, fontWeight: '900', letterSpacing: 1.3, includeFontPadding: false },
  cooldownTimer: { color: '#FFF6CE', fontSize: 22, fontWeight: '900', letterSpacing: 1.6, includeFontPadding: false },

  streakRow: { width: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 4, paddingHorizontal: 4, marginTop: 2 },
  dayCardShell: { flex: 1, maxWidth: 48, position: 'relative', paddingBottom: 3 },
  dayCardShellGrand: { maxWidth: 54, paddingBottom: 3.5 },
  dayCardLip: { position: 'absolute', top: 3, right: 0, bottom: 0, left: 0, borderRadius: 10, backgroundColor: '#16042C' },
  lipDone: { backgroundColor: '#0A3C1E' },
  lipActive: { backgroundColor: '#6B136B' },
  lipGrand: { backgroundColor: '#78350F' },

  dayCardFace: {
    backgroundColor: '#2B0D52',
    borderRadius: 10,
    borderWidth: 1.4,
    borderColor: 'rgba(196, 138, 255, 0.38)',
    overflow: 'hidden',
    alignItems: 'center',
  },
  faceDone: { backgroundColor: '#15803D', borderColor: '#86EFAC' },
  faceActive: { backgroundColor: '#86198F', borderColor: '#FDE047', borderWidth: 1.8 },
  faceNextCd: { backgroundColor: '#3B1570', borderColor: '#D8B4FE', borderWidth: 1.5 },
  faceGrand: { backgroundColor: '#F59E0B', borderColor: '#FEF08A', borderWidth: 1.8 },

  dayHeaderBand: { width: '100%', backgroundColor: 'rgba(16, 4, 34, 0.55)', paddingVertical: 2, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: 'rgba(255, 255, 255, 0.12)' },
  bandDone: { backgroundColor: 'rgba(10, 56, 28, 0.65)' },
  bandActive: { backgroundColor: '#FDE047' },
  bandGrand: { backgroundColor: '#B45309' },

  dayCardBody: { width: '100%', alignItems: 'center', paddingVertical: 4, paddingHorizontal: 2, gap: 1.5 },
  dayChipNum: { color: '#E9D5FF', fontSize: 7.5, fontWeight: '900', includeFontPadding: false, letterSpacing: 0.35 },
  dayChipNumActive: { color: '#4A044E' },
  dayChipNumGrand: { color: '#FEF3C7' },
  dayIconWrap: { width: 22, height: 18, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  dayChipIcon: { width: 16, height: 16 },
  dayIconGrandBack: { width: 13, height: 13, position: 'absolute', left: 1, top: 2 },
  dayIconGrandFront: { width: 14, height: 14, position: 'absolute', right: 0, bottom: 1 },
  dayChipVal: { color: '#FFE88A', fontSize: 9, fontWeight: '900', includeFontPadding: false },
  dayChipValDone: { color: '#DCFCE7', fontSize: 11 },
  dayChipValGrand: { color: '#3B1700' },

  gemMiniRow: { flexDirection: 'row', alignItems: 'center', gap: 1.5 },
  gemMiniIcon: { width: 8.5, height: 8.5 },
  gemMiniTxt: { color: '#BAE6FD', fontSize: 7.5, fontWeight: '900', includeFontPadding: false },
  gemMiniTxtGrand: { color: '#1E293B' },
  claimedMiniTxt: { color: '#BBF7D0', fontSize: 6.8, fontWeight: '900', includeFontPadding: false },
  footNote: { color: '#D8C7F8', fontSize: 10.5, fontWeight: '600', letterSpacing: 0.25 },

  flyOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 999, elevation: 40 },
  flySprite: { position: 'absolute', left: 0, top: 0 },
  fxOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 998, elevation: 38 },
  rippleRing: { position: 'absolute', width: 44, height: 44, borderRadius: 22, borderWidth: 3, borderColor: '#FFE478' },
  rippleRingGem: { borderColor: '#7DD3FC' },
  floatingDelta: {
    position: 'absolute',
    backgroundColor: '#139A42',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#FFE478',
    paddingHorizontal: 7,
    paddingVertical: 1.5,
  },
  floatingDeltaGem: { backgroundColor: '#0284C7', borderColor: '#BAE6FD' },
  floatingDeltaTxt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900', includeFontPadding: false },
});
