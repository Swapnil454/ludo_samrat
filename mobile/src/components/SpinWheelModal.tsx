import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { localWallet } from '../game/localWallet';
import {
  computeSpinTargetAngle,
  formatCountdownHHMMSS,
  getRemainingCooldownMs,
  LUCKY_SPIN_SLICES,
  pickWheelSliceIndex,
  SPIN_COOLDOWN_MS,
  SPIN_EXTRA_GEM_COST,
  type SpinSliceReward,
} from '../game/spinWheelEngine';
import { useTranslation } from '../i18n/I18nContext';
import { safeVibrate } from '../utils/haptics';

const STAGE_BG = require('../assets/spin/lucky_spin_stage_bg.webp');
const LUCKY_DISC = require('../assets/spin/lucky_disc_v2.webp');
const LUCKY_BEZEL = require('../assets/spin/lucky_bezel_v2.webp');
const LUCKY_HUB = require('../assets/spin/lucky_hub_dice.webp');
const PURPLE_RIBBON = require('../assets/spin/lucky_ribbon_purple.webp');
const REWARD_PANEL = require('../assets/spin/reward_panel_3d.webp');
const TOPPER_COINS = require('../assets/spin/reward_star_coins.webp');
const TOPPER_GEMS = require('../assets/spin/reward_star_gems.webp');
const FX_STAR = require('../assets/spin/fx_star_gold.webp');
const FX_COIN_3D = require('../assets/spin/fx_coin_3d.webp');
const FX_GEM_3D = require('../assets/spin/fx_gem_3d.webp');
const ICON_CLOSE_X = require('../assets/profile/icon_close_x.webp');

const SPIN_DURATION_MS = 3800;
const WIN_PREVIEW_PAUSE_MS = 260;

// Lean, silky GPU counts — zero FBO thrash on Android!
const FLY_COUNT = 7;
const FLY_MS = 780;
const FLY_STAGGER_MS = 66;

const HEADER_SPARKLES = [
  { dx: -22, dy: -16, size: 13 },
  { dx: 24, dy: -14, size: 11 },
  { dx: -14, dy: 16, size: 10 },
  { dx: 22, dy: 15, size: 12 },
];

const STREAK_RAYS = Array.from({ length: 8 }, (_, i) => ({
  deg: `${(i * 360) / 8}deg`,
  len: i % 2 === 0 ? 150 : 114,
}));

const FIREWORK_STARS = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2 + 0.1;
  const r = i % 2 === 0 ? 152 : 108;
  return {
    dx: Math.cos(a) * r,
    dy: Math.sin(a) * r + 18,
    size: i % 2 === 0 ? 22 : 16,
    rot: i % 2 === 0 ? '85deg' : '-85deg',
  };
});

const BURST_ANGLES = Array.from({ length: FLY_COUNT }, (_, i) => (i / FLY_COUNT) * Math.PI * 2);

interface Point {
  x: number;
  y: number;
}

interface PendingSpinReward extends SpinSliceReward {
  isFree: boolean;
}

interface SpinWheelModalProps {
  visible: boolean;
  onClose: () => void;
  onCooldownChange?: (remainingMs: number) => void;
}

export function SpinWheelModal({ visible, onClose, onCooldownChange }: SpinWheelModalProps) {
  const { localDiamonds, spendDiamonds, addDiamonds, openAddCoins } = useApp();
  const { t, fmtNum, settings } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const [coins, setCoins] = useState<number>(() => localWallet.getBalance());
  const [displayCoins, setDisplayCoins] = useState<number>(() => localWallet.getBalance());
  const [displayGems, setDisplayGems] = useState<number>(localDiamonds);
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    getRemainingCooldownMs(localDb.spin.get().next_free_spin_at),
  );
  const [spinning, setSpinning] = useState(false);
  const [pendingReward, setPendingReward] = useState<PendingSpinReward | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Pre-measured coordinates cached on layout (ZERO measureInWindow blocking on CLAIM tap!)
  const rootRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const headerCoinRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const headerGemRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const coinTargetRef = useRef<Point>({ x: 58, y: Math.max(insets.top, 12) + 22 });
  const gemTargetRef = useRef<Point>({ x: 162, y: Math.max(insets.top, 12) + 22 });
  const originRef = useRef<Point>({ x: screenW / 2, y: screenH / 2 - 60 });

  // Always-mounted flying FX state (only updated ONCE on tap before animation, never mid-flight!)
  const [flyCoords, setFlyCoords] = useState<{ from: Point; to: Point; type: 'coins' | 'diamonds' }>({
    from: originRef.current,
    to: coinTargetRef.current,
    type: 'coins',
  });

  // Pure GPU Native-Driver Values
  const angleValue = useRef(0);
  const wheelAngle = useRef(new Animated.Value(0)).current;
  const hubPop = useRef(new Animated.Value(1)).current;
  const hubRingPulse = useRef(new Animated.Value(0)).current;

  // Reveal sequence
  const dimOpacity = useRef(new Animated.Value(0)).current;
  const heroStarScale = useRef(new Animated.Value(0.85)).current;
  const heroStarRot = useRef(new Animated.Value(0)).current;
  const heroStarOp = useRef(new Animated.Value(0)).current;
  const streakProgress = useRef(new Animated.Value(0)).current;
  const fireworkProgress = useRef(new Animated.Value(0)).current;
  const tagFlipY = useRef(new Animated.Value(0)).current;
  const tagZoom = useRef(new Animated.Value(0.22)).current;
  const tagOpacity = useRef(new Animated.Value(0)).current;
  const haloProgress = useRef(new Animated.Value(0)).current;
  const claimBtnOp = useRef(new Animated.Value(0)).current;
  const claimBtnY = useRef(new Animated.Value(14)).current;
  const tagFloat = useRef(new Animated.Value(0)).current;

  // Header & Flying FX
  const headerCoinPulse = useRef(new Animated.Value(1)).current;
  const headerGemPulse = useRef(new Animated.Value(1)).current;
  const headerGlowOp = useRef(new Animated.Value(0)).current;
  const sparkleAnim = useRef(new Animated.Value(0)).current;
  const rippleAnim = useRef(new Animated.Value(0)).current;
  const arrivalPop = useRef(new Animated.Value(0)).current;
  const flyLayerOp = useRef(new Animated.Value(0)).current;
  const flyAnims = useRef<Animated.Value[]>(
    Array.from({ length: FLY_COUNT }, () => new Animated.Value(0)),
  ).current;

  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const winPauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);
  const hitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const claimingRef = useRef(false);

  // Sync balances only when idle (never causes mid-flight re-renders!)
  useEffect(() => {
    return localWallet.subscribe(bal => {
      setCoins(bal);
      if (!claimingRef.current) {
        setDisplayCoins(bal);
      }
    });
  }, []);

  useEffect(() => {
    if (!claimingRef.current) {
      setDisplayGems(localDiamonds);
    }
  }, [localDiamonds]);

  // CRITICAL PERF FIX: Do NOT tick 1s cooldown interval during spin, reveal, or flight!
  // And NEVER call onCooldownChange() every second (that re-rendered LobbyScreen constantly!).
  useEffect(() => {
    if (!visible) {
      return;
    }
    const rem = getRemainingCooldownMs(localDb.spin.get().next_free_spin_at);
    setRemainingMs(rem);
    onCooldownChange?.(rem);
  }, [visible, onCooldownChange]);

  useEffect(() => {
    if (!visible || remainingMs <= 0 || spinning || claiming || pendingReward !== null) {
      return;
    }
    const timer = setInterval(() => {
      const nextRem = getRemainingCooldownMs(localDb.spin.get().next_free_spin_at);
      setRemainingMs(nextRem);
      if (nextRem === 0) {
        onCooldownChange?.(0);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, remainingMs, spinning, claiming, pendingReward, onCooldownChange]);

  // Gentle hub pulse cue when idle & free spin ready
  useEffect(() => {
    if (!visible || spinning || pendingReward !== null || remainingMs > 0) {
      hubRingPulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(hubRingPulse, {
          toValue: 1,
          duration: 1200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.delay(380),
        Animated.timing(hubRingPulse, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, spinning, pendingReward, remainingMs, hubRingPulse]);

  // Soft breathing float on reward topper once revealed
  useEffect(() => {
    if (pendingReward === null || claiming) {
      tagFloat.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(tagFloat, {
          toValue: -4,
          duration: 1350,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(tagFloat, {
          toValue: 2,
          duration: 1350,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pendingReward, claiming, tagFloat]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
      if (winPauseTimerRef.current) {
        clearTimeout(winPauseTimerRef.current);
      }
      if (hitTimerRef.current) {
        clearTimeout(hitTimerRef.current);
      }
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      wheelAngle.stopAnimation();
      hubPop.stopAnimation();
      tagFloat.stopAnimation();
    };
  }, [wheelAngle, hubPop, tagFloat]);

  const flashNotice = (msg: string) => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    setNotice(msg);
    noticeTimerRef.current = setTimeout(() => setNotice(null), 2000);
  };

  // Pre-measure header pills cleanly on layout (ZERO blocking bridge calls on CLAIM tap!)
  const cacheHeaderPositions = useCallback(() => {
    const rootNode = rootRef.current;
    if (!rootNode) {
      return;
    }
    rootNode.measureInWindow((rx, ry) => {
      headerCoinRef.current?.measureInWindow((cx, cy, cw, ch) => {
        if (cw > 0 && ch > 0) {
          coinTargetRef.current = { x: cx - rx + 18, y: cy - ry + ch / 2 };
        }
      });
      headerGemRef.current?.measureInWindow((gx, gy, gw, gh) => {
        if (gw > 0 && gh > 0) {
          gemTargetRef.current = { x: gx - rx + 18, y: gy - ry + gh / 2 };
        }
      });
    });
  }, []);

  /**
   * Plays the 4-stage reveal AFTER React finishes mounting the overlay (double-rAF!)
   * so Frame 1 never drops or hangs during view inflation.
   */
  const playSmoothReveal = useCallback(() => {
    dimOpacity.setValue(0);
    heroStarScale.setValue(0.85);
    heroStarRot.setValue(0);
    heroStarOp.setValue(0);
    streakProgress.setValue(0);
    fireworkProgress.setValue(0);
    tagFlipY.setValue(0);
    tagZoom.setValue(0.22);
    tagOpacity.setValue(0);
    haloProgress.setValue(0);
    claimBtnOp.setValue(0);
    claimBtnY.setValue(14);

    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = requestAnimationFrame(() => {
        Animated.parallel([
          Animated.timing(dimOpacity, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          }),
          // Beat 1: Plump 3D Gold Star Pop alone (0 -> 260ms)
          Animated.sequence([
            Animated.parallel([
              Animated.timing(heroStarOp, { toValue: 1, duration: 60, useNativeDriver: true }),
              Animated.timing(heroStarScale, { toValue: 0.94, duration: 120, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
              Animated.timing(heroStarRot, { toValue: 0.35, duration: 120, useNativeDriver: true }),
            ]),
            Animated.parallel([
              Animated.timing(heroStarScale, { toValue: 1.38, duration: 100, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
              Animated.timing(heroStarRot, { toValue: 1, duration: 100, useNativeDriver: true }),
            ]),
            Animated.timing(heroStarOp, { toValue: 0, duration: 40, useNativeDriver: true }),
          ]),
          // Beat 2: 8 Ray Streaks + 12 3D Golden Stars Burst (240 -> 720ms)
          Animated.sequence([
            Animated.delay(240),
            Animated.timing(streakProgress, {
              toValue: 1,
              duration: 300,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.delay(240),
            Animated.timing(fireworkProgress, {
              toValue: 1,
              duration: 460,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
          // Beat 3: True 3D perspective Y-flip plaque open (560 -> 940ms)
          Animated.sequence([
            Animated.delay(560),
            Animated.parallel([
              Animated.timing(tagOpacity, { toValue: 1, duration: 50, useNativeDriver: true }),
              Animated.timing(tagZoom, {
                toValue: 1,
                duration: 360,
                easing: Easing.out(Easing.back(1.14)),
                useNativeDriver: true,
              }),
              Animated.timing(tagFlipY, {
                toValue: 1,
                duration: 380,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
              }),
            ]),
          ]),
          // Beat 4: Golden Halo Ring + CLAIM pill glide-up (840 -> 1220ms)
          Animated.sequence([
            Animated.delay(840),
            Animated.parallel([
              Animated.timing(haloProgress, {
                toValue: 1,
                duration: 400,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
              }),
              Animated.timing(claimBtnOp, {
                toValue: 1,
                duration: 200,
                useNativeDriver: true,
              }),
              Animated.spring(claimBtnY, {
                toValue: 0,
                tension: 150,
                friction: 11,
                useNativeDriver: true,
              }),
            ]),
          ]),
        ]).start();
      });
    });
  }, [
    dimOpacity, heroStarScale, heroStarRot, heroStarOp, streakProgress,
    fireworkProgress, tagFlipY, tagZoom, tagOpacity, haloProgress,
    claimBtnOp, claimBtnY,
  ]);

  const launchSpin = () => {
    if (spinning || claiming || pendingReward !== null) {
      return;
    }

    const isFreeSpin = remainingMs === 0;
    if (!isFreeSpin) {
      if (!spendDiamonds(SPIN_EXTRA_GEM_COST)) {
        flashNotice(t('spin.lowGems'));
        safeVibrate(28, settings.vibration_enabled);
        return;
      }
    }

    setSpinning(true);
    safeVibrate(18, settings.vibration_enabled);

    const chosenIndex = pickWheelSliceIndex();
    const reward = LUCKY_SPIN_SLICES[chosenIndex];
    const targetDeg = computeSpinTargetAngle(angleValue.current, chosenIndex, 6, Math.random);
    angleValue.current = targetDeg;

    Animated.timing(wheelAngle, {
      toValue: targetDeg,
      duration: SPIN_DURATION_MS,
      easing: Easing.bezier(0.12, 0.9, 0.22, 1.0),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (!finished) {
        return;
      }
      safeVibrate(42, settings.vibration_enabled);
      Animated.sequence([
        Animated.timing(hubPop, { toValue: 1.12, duration: 110, useNativeDriver: true }),
        Animated.spring(hubPop, { toValue: 1, tension: 200, friction: 10, useNativeDriver: true }),
      ]).start();

      winPauseTimerRef.current = setTimeout(() => {
        setSpinning(false);
        originRef.current = { x: screenW / 2, y: screenH / 2 - 48 };
        setFlyCoords({
          from: originRef.current,
          to: reward.type === 'diamonds' ? gemTargetRef.current : coinTargetRef.current,
          type: reward.type,
        });
        setPendingReward({ ...reward, isFree: isFreeSpin });
        playSmoothReveal();
      }, WIN_PREVIEW_PAUSE_MS);
    });
  };

  /**
   * INSTANT 0ms-DELAY, ZERO-STALL, PURE GPU CLAIM FLIGHT:
   *  - Zero measureInWindow round-trips on tap (pre-cached on layout!)
   *  - Zero mounting/unmounting of flying images (always mounted at opacity 0!)
   *  - Zero AppContext / LobbyScreen re-renders on frame 0!
   *  - Smoothly fades back onto the Spin Wheel page (stays here instead of closing to Home!)
   */
  const handleClaimReward = () => {
    if (!pendingReward || claimingRef.current) {
      return;
    }

    const { type, amount, isFree } = pendingReward;
    const isGems = type === 'diamonds';
    const startVal = isGems ? localDiamonds : coins;
    const endVal = startVal + amount;
    const pulseTarget = isGems ? headerGemPulse : headerCoinPulse;

    claimingRef.current = true;
    setClaiming(true);

    // Reset animation values synchronously & fire immediately on UI thread (0ms lag!)
    flyAnims.forEach(a => a.setValue(0));
    rippleAnim.setValue(0);
    arrivalPop.setValue(0);
    headerGlowOp.setValue(0);
    sparkleAnim.setValue(0);
    flyLayerOp.setValue(1);

    Animated.parallel([
      Animated.timing(tagZoom, {
        toValue: 0.90,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(tagOpacity, {
        toValue: 0,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(claimBtnOp, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      // Smoothly lift the dim veil so the 3D wheel comes right back into crisp focus behind the coins!
      Animated.sequence([
        Animated.delay(140),
        Animated.timing(dimOpacity, {
          toValue: 0,
          duration: 360,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      ...flyAnims.map((anim, i) =>
        Animated.sequence([
          Animated.delay(i * FLY_STAGGER_MS),
          Animated.timing(anim, {
            toValue: 1,
            duration: FLY_MS,
            easing: Easing.bezier(0.25, 0.72, 0.28, 1.0),
            useNativeDriver: true,
          }),
        ]),
      ),
    ]).start();

    // Right when the coin stream strikes home: optimistic header balance bump + pulse + sparkles!
    const hitMs = Math.round(FLY_MS * 0.78);
    hitTimerRef.current = setTimeout(() => {
      if (isGems) {
        setDisplayGems(endVal);
      } else {
        setDisplayCoins(endVal);
      }

      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulseTarget, { toValue: 1.24, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.spring(pulseTarget, { toValue: 1, tension: 190, friction: 10, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(headerGlowOp, { toValue: 1, duration: 130, useNativeDriver: true }),
          Animated.timing(headerGlowOp, { toValue: 0, duration: 480, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        ]),
        Animated.timing(sparkleAnim, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(arrivalPop, { toValue: 1, tension: 165, friction: 11, useNativeDriver: true }),
        Animated.timing(rippleAnim, {
          toValue: 1,
          duration: 480,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }, hitMs);

    // After final coin lands: softly fade out delta/FX, persist reward & STAY on Spin Wheel page!
    const totalMs = (FLY_COUNT - 1) * FLY_STAGGER_MS + FLY_MS + 180;
    closeTimerRef.current = setTimeout(() => {
      Animated.timing(flyLayerOp, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        const nextFreeAt = isFree ? Date.now() + SPIN_COOLDOWN_MS : undefined;
        if (isGems) {
          addDiamonds(amount);
          localDb.spin.recordSpin(0, nextFreeAt);
        } else {
          localWallet.creditPrize(amount);
          localDb.spin.recordSpin(amount, nextFreeAt);
        }
        const nextRem = getRemainingCooldownMs(localDb.spin.get().next_free_spin_at);
        setRemainingMs(nextRem);
        onCooldownChange?.(nextRem);

        arrivalPop.setValue(0);
        rippleAnim.setValue(0);
        headerGlowOp.setValue(0);
        sparkleAnim.setValue(0);
        dimOpacity.setValue(0);
        setPendingReward(null);
        setClaiming(false);
        claimingRef.current = false;
      });
    }, totalMs);
  };

  const handleClose = () => {
    if (spinning || claiming) {
      return;
    }
    if (pendingReward) {
      handleClaimReward();
      return;
    }
    onClose();
  };

  const compact = screenH < 730;
  const usableH = screenH - insets.top - insets.bottom;
  const bezelSize = Math.min(screenW - 18, compact ? 290 : 340, Math.floor(usableH * 0.49));
  const discSize = Math.round(bezelSize * 0.825);
  const hubSize = Math.round(discSize * 0.34);
  const ribbonW = Math.min(screenW - 92, compact ? 212 : 244);
  const ribbonH = Math.round(ribbonW * (200 / 540));

  const panelW = Math.min(screenW - 134, compact ? 196 : 212);
  const panelH = Math.round(panelW * (356 / 460));
  const topperW = Math.round(panelW * 0.72);
  const isGemWin = pendingReward?.type === 'diamonds';
  const topperH = Math.round(topperW * (isGemWin ? 296 / 380 : 369 / 380));
  const topperOverlap = Math.round(topperH * (isGemWin ? 0.34 : 0.30));

  const discRot = wheelAngle.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] });
  const ringScale = hubRingPulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.38] });
  const ringOpacity = hubRingPulse.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.7, 0] });
  const heroStarRotDeg = heroStarRot.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '8deg'] });
  const tagFlipDeg = tagFlipY.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] });

  const freeReady = remainingMs === 0;
  const flyIconSource = flyCoords.type === 'diamonds' ? FX_GEM_3D : FX_COIN_3D;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={handleClose}>
      <View ref={rootRef} collapsable={false} onLayout={cacheHeaderPositions} style={styles.root}>
        <Image pointerEvents="none" source={STAGE_BG} resizeMode="cover" style={styles.stageBg} />

        {/* Floating Safe-Area Header */}
        <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 12) + 4 }]}>
          <View style={styles.balRow}>
            <Animated.View
              ref={headerCoinRef}
              collapsable={false}
              onLayout={cacheHeaderPositions}
              style={{ transform: [{ scale: headerCoinPulse }] }}>
              <Pressable
                onPress={() => {
                  if (!spinning && !claiming && !pendingReward) {
                    onClose();
                    openAddCoins('local');
                  }
                }}
                style={({ pressed }) => [styles.balPill, pressed && styles.pressed]}>
                <Image source={FX_COIN_3D} resizeMode="contain" style={styles.balIcon} />
                <Text style={styles.balTxt}>{fmtNum(displayCoins)}</Text>
                <View style={styles.plusChip}>
                  <Text style={styles.plusTxt}>+</Text>
                </View>
                {claiming && !isGemWin ? (
                  <Animated.View pointerEvents="none" style={[styles.pillGlowRim, { opacity: headerGlowOp }]} />
                ) : null}
              </Pressable>
            </Animated.View>

            <Animated.View
              ref={headerGemRef}
              collapsable={false}
              onLayout={cacheHeaderPositions}
              style={{ transform: [{ scale: headerGemPulse }] }}>
              <View style={styles.balPill}>
                <Image source={FX_GEM_3D} resizeMode="contain" style={styles.balIcon} />
                <Text style={styles.balTxt}>{fmtNum(displayGems)}</Text>
                {claiming && isGemWin ? (
                  <Animated.View pointerEvents="none" style={[styles.pillGlowRim, styles.pillGlowRimGem, { opacity: headerGlowOp }]} />
                ) : null}
              </View>
            </Animated.View>
          </View>

          <Pressable
            disabled={spinning || claiming}
            onPress={handleClose}
            hitSlop={10}
            accessibilityLabel={t('common.close')}
            style={({ pressed }) => [
              styles.closeBtn,
              (spinning || claiming) && styles.disabled,
              pressed && styles.pressed,
            ]}>
            <Image source={ICON_CLOSE_X} resizeMode="contain" style={styles.closeImg} />
          </Pressable>
        </View>

        {/* Wheel Stage */}
        <View
          style={[
            styles.boardBody,
            {
              paddingBottom: Math.max(insets.bottom, 20) + 10,
              gap: compact ? 12 : 18,
            },
          ]}>
          <View style={[styles.ribbonWrap, { width: ribbonW, height: ribbonH }]}>
            <Image source={PURPLE_RIBBON} resizeMode="contain" style={{ width: ribbonW, height: ribbonH }} />
            <View pointerEvents="none" style={styles.ribbonTxtPos}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.ribbonTxt}>
                {t('spin.title')}
              </Text>
            </View>
          </View>

          <View style={[styles.wheelStage, { width: bezelSize, height: bezelSize }]}>
            {/* Keep hardware texture ONLY on the single static-bitmap rotating wheel disc! */}
            <Animated.Image
              renderToHardwareTextureAndroid
              source={LUCKY_DISC}
              resizeMode="contain"
              style={[
                styles.disc,
                { width: discSize, height: discSize, transform: [{ rotate: discRot }] },
              ]}
            />
            <Image
              pointerEvents="none"
              source={LUCKY_BEZEL}
              resizeMode="contain"
              style={{ width: bezelSize, height: bezelSize, position: 'absolute' }}
            />

            {!spinning && freeReady && pendingReward === null ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.hubPulseRing,
                  {
                    width: hubSize,
                    height: hubSize,
                    borderRadius: hubSize / 2,
                    opacity: ringOpacity,
                    transform: [{ scale: ringScale }],
                  },
                ]}
              />
            ) : null}

            <Animated.View style={[styles.hubBtn, { transform: [{ scale: hubPop }] }]}>
              <Pressable
                disabled={spinning || pendingReward !== null}
                onPress={launchSpin}
                style={({ pressed }) => [
                  { width: hubSize, height: hubSize, borderRadius: hubSize / 2, alignItems: 'center', justifyContent: 'center' },
                  pressed && !spinning && styles.hubPressed,
                ]}>
                {freeReady ? (
                  <Image source={LUCKY_HUB} resizeMode="contain" style={{ width: hubSize, height: hubSize }} />
                ) : (
                  <View style={[styles.cooldownHub, { width: hubSize, height: hubSize, borderRadius: hubSize / 2 }]}>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.cdHubLbl}>
                      {t('spin.nextSpin')}
                    </Text>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.cdHubTime}>
                      {formatCountdownHHMMSS(remainingMs)}
                    </Text>
                  </View>
                )}
              </Pressable>
            </Animated.View>
          </View>

          {notice ? <Text style={styles.noticeTxt}>{notice}</Text> : null}

          <View style={[styles.ctaFadeWrap, pendingReward !== null && styles.hiddenDuringReveal]}>
            <Pressable
              disabled={spinning || pendingReward !== null}
              onPress={launchSpin}
              style={({ pressed }) => [
                styles.pillBtnWrap,
                spinning && styles.disabled,
                pressed && !spinning && styles.pillPressed,
              ]}>
              <View
                pointerEvents="none"
                style={[styles.pillLip, freeReady ? styles.pillLipGreen : styles.pillLipViolet]}
              />
              <View style={[styles.pillFace, freeReady ? styles.pillFaceGreen : styles.pillFaceViolet]}>
                <View pointerEvents="none" style={styles.btnTopSheen} />
                <Text style={styles.ctaTxt}>
                  {freeReady ? t('spin.spinNow') : t('spin.spinAgain')}
                </Text>
                {!freeReady ? (
                  <View style={styles.gemCostTag}>
                    <Image source={FX_GEM_3D} resizeMode="contain" style={styles.gemCostImg} />
                    <Text style={styles.gemCostTxt}>{fmtNum(SPIN_EXTRA_GEM_COST)}</Text>
                  </View>
                ) : null}
              </View>
            </Pressable>

            <Text style={styles.footNote}>
              {freeReady ? 'Win Coins or Diamonds • Free every hour' : 'Free spin recharges every 60 min'}
            </Text>
          </View>
        </View>

        {/* Lean GPU Reveal Overlay (ZERO extra FBO texture stalls!) */}
        {pendingReward !== null ? (
          <View style={styles.revealOverlay}>
            <Animated.View pointerEvents="none" style={[styles.dimBackdrop, { opacity: dimOpacity }]} />

            <Animated.View
              pointerEvents="none"
              style={[
                styles.haloRing,
                isGemWin && styles.haloRingGem,
                {
                  width: panelW + 26,
                  height: panelW + 26,
                  borderRadius: (panelW + 26) / 2,
                  opacity: haloProgress.interpolate({ inputRange: [0, 0.28, 1], outputRange: [0, 0.72, 0] }),
                  transform: [{ scale: haloProgress.interpolate({ inputRange: [0, 1], outputRange: [0.76, 1.32] }) }],
                },
              ]}
            />

            <View pointerEvents="none" style={styles.fxOrigin}>
              {STREAK_RAYS.map((r, i) => (
                <Animated.View
                  key={i}
                  style={[
                    styles.streakRay,
                    {
                      width: r.len,
                      marginLeft: -r.len / 2,
                      opacity: streakProgress.interpolate({ inputRange: [0, 0.2, 0.75, 1], outputRange: [0, 0.9, 0.45, 0] }),
                      transform: [{ rotate: r.deg }, { scaleX: streakProgress.interpolate({ inputRange: [0, 1], outputRange: [0.1, 1] }) }],
                    },
                  ]}
                />
              ))}
            </View>

            <View pointerEvents="none" style={styles.fxOrigin}>
              {FIREWORK_STARS.map((st, i) => (
                <Animated.Image
                  key={i}
                  source={FX_STAR}
                  resizeMode="contain"
                  style={[
                    styles.fwStar,
                    {
                      width: st.size,
                      height: st.size,
                      marginLeft: -st.size / 2,
                      marginTop: -st.size / 2,
                      opacity: fireworkProgress.interpolate({ inputRange: [0, 0.14, 0.72, 1], outputRange: [0, 1, 0.85, 0] }),
                      transform: [
                        { translateX: fireworkProgress.interpolate({ inputRange: [0, 1], outputRange: [0, st.dx] }) },
                        { translateY: fireworkProgress.interpolate({ inputRange: [0, 1], outputRange: [0, st.dy] }) },
                        { scale: fireworkProgress.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.25, 1.15, 0.5] }) },
                        { rotate: fireworkProgress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', st.rot] }) },
                      ],
                    },
                  ]}
                />
              ))}
            </View>

            <Animated.Image
              pointerEvents="none"
              source={FX_STAR}
              resizeMode="contain"
              style={[
                styles.heroPopStar,
                {
                  opacity: heroStarOp,
                  transform: [{ scale: heroStarScale }, { rotate: heroStarRotDeg }],
                },
              ]}
            />

            <View style={styles.tagColumn}>
              <Animated.View
                style={[
                  styles.tagCardWrap,
                  {
                    width: panelW,
                    height: panelH + topperH - topperOverlap,
                    opacity: tagOpacity,
                    transform: [
                      { perspective: 900 },
                      { rotateY: tagFlipDeg },
                      { scale: tagZoom },
                    ],
                  },
                ]}>
                <Image
                  source={REWARD_PANEL}
                  resizeMode="contain"
                  style={[styles.tagCardImg, { width: panelW, height: panelH, bottom: 0 }]}
                />

                <Animated.View
                  style={[
                    styles.topperWrap,
                    { width: topperW, height: topperH, top: 0, transform: [{ translateY: tagFloat }] },
                  ]}>
                  <Image
                    source={isGemWin ? TOPPER_GEMS : TOPPER_COINS}
                    resizeMode="contain"
                    style={{ width: topperW, height: topperH }}
                  />
                </Animated.View>

                <View
                  style={[
                    styles.panelContent,
                    {
                      bottom: Math.round(panelH * 0.17),
                      height: Math.round(panelH * 0.62),
                    },
                  ]}>
                  <Text style={styles.panelHeadline}>{t('spin.youWon')}</Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[styles.panelAmt, isGemWin && styles.panelAmtGem]}>
                    +{fmtNum(pendingReward.amount)}
                  </Text>
                  <Text style={[styles.panelSub, isGemWin && styles.panelSubGem]}>
                    {isGemWin ? 'DIAMONDS' : t('spin.coins')}
                  </Text>
                </View>
              </Animated.View>

              <Animated.View style={{ opacity: claimBtnOp, transform: [{ translateY: claimBtnY }] }}>
                <Pressable
                  disabled={claiming}
                  onPress={handleClaimReward}
                  style={({ pressed }) => [
                    styles.pillBtnWrap,
                    claiming && styles.disabled,
                    pressed && !claiming && styles.pillPressed,
                  ]}>
                  <View
                    pointerEvents="none"
                    style={[styles.pillLip, isGemWin ? styles.pillLipCyan : styles.pillLipGreen]}
                  />
                  <View style={[styles.pillFace, isGemWin ? styles.pillFaceCyan : styles.pillFaceGreen]}>
                    <View pointerEvents="none" style={styles.btnTopSheen} />
                    <Image
                      source={isGemWin ? FX_GEM_3D : FX_COIN_3D}
                      resizeMode="contain"
                      style={styles.claimIcon}
                    />
                    <Text style={styles.claimTxt}>{t('home.claim')}</Text>
                  </View>
                </Pressable>
              </Animated.View>
            </View>
          </View>
        ) : null}

        {/* ALWAYS-MOUNTED Zero-Mount-Stall GPU Flying Layer (opacity 0 when idle!) */}
        <Animated.View pointerEvents="none" style={[styles.flyLayer, { opacity: flyLayerOp }]}>
          {/* Ripple Ring */}
          <Animated.View
            style={[
              styles.rippleRing,
              flyCoords.type === 'diamonds' && styles.rippleRingGem,
              {
                left: flyCoords.to.x - 24,
                top: flyCoords.to.y - 24,
                opacity: rippleAnim.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.9, 0] }),
                transform: [{ scale: rippleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1.85] }) }],
              },
            ]}
          />

          {/* 4 Impact Star Glints */}
          {HEADER_SPARKLES.map((sp, idx) => (
            <Animated.Image
              key={`sp-${idx}`}
              source={FX_STAR}
              resizeMode="contain"
              style={{
                position: 'absolute',
                width: sp.size,
                height: sp.size,
                left: flyCoords.to.x + sp.dx - sp.size / 2,
                top: flyCoords.to.y + sp.dy - sp.size / 2,
                opacity: sparkleAnim.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 0] }),
                transform: [
                  { scale: sparkleAnim.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0.25, 1.2, 0.3] }) },
                ],
              }}
            />
          ))}

          {/* Floating +amount delta below pill */}
          {pendingReward ? (
            <Animated.View
              style={[
                styles.floatingDelta,
                flyCoords.type === 'diamonds' && styles.floatingDeltaGem,
                {
                  left: flyCoords.to.x - 16,
                  top: flyCoords.to.y + 20,
                  opacity: arrivalPop.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
                  transform: [{ translateY: arrivalPop.interpolate({ inputRange: [0, 1], outputRange: [-4, 4] }) }],
                },
              ]}>
              <Text style={styles.floatingDeltaTxt}>+{fmtNum(pendingReward.amount)}</Text>
            </Animated.View>
          ) : null}

          {/* 7 Silky 3D CGI Flying Coins / Diamonds */}
          {flyAnims.map((anim, i) => {
            const ang = BURST_ANGLES[i];
            const radius = 48 + (i % 3) * 14;
            const bx = flyCoords.from.x + Math.cos(ang) * radius;
            const by = flyCoords.from.y + Math.sin(ang) * radius * 0.72;

            const tx = anim.interpolate({
              inputRange: [0, 0.3, 1],
              outputRange: [flyCoords.from.x - 14, bx - 14, flyCoords.to.x - 14],
            });
            const ty = anim.interpolate({
              inputRange: [0, 0.3, 1],
              outputRange: [flyCoords.from.y - 14, by - 14, flyCoords.to.y - 14],
            });
            const sc = anim.interpolate({
              inputRange: [0, 0.26, 1],
              outputRange: [0.45, 1.24, 0.48],
            });
            const op = anim.interpolate({
              inputRange: [0, 0.08, 0.88, 1],
              outputRange: [0, 1, 1, 0],
            });

            return (
              <Animated.Image
                key={i}
                source={flyIconSource}
                resizeMode="contain"
                style={[
                  styles.flyIcon,
                  { opacity: op, transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }] },
                ]}
              />
            );
          })}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#08173A' },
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
    backgroundColor: 'rgba(6, 18, 48, 0.92)',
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
  floatingDelta: {
    position: 'absolute',
    backgroundColor: '#139A42',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#FFE478',
    paddingHorizontal: 8,
    paddingVertical: 2,
    zIndex: 108,
  },
  floatingDeltaGem: { backgroundColor: '#0284C7', borderColor: '#BAE6FD' },
  floatingDeltaTxt: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', includeFontPadding: false },
  closeBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  closeImg: { width: 31, height: 31 },

  boardBody: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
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
    letterSpacing: 1.3,
    includeFontPadding: false,
    textShadowColor: '#2E066E',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 1,
  },

  wheelStage: { alignItems: 'center', justifyContent: 'center', position: 'relative', marginTop: 2 },
  disc: { position: 'absolute' },
  hubPulseRing: { position: 'absolute', borderWidth: 3, borderColor: '#FFE478', zIndex: 5 },
  hubBtn: { position: 'absolute', zIndex: 8 },
  hubPressed: { transform: [{ scale: 0.93 }] },
  cooldownHub: {
    backgroundColor: '#0E1C3D',
    borderWidth: 4,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  cdHubLbl: { color: '#B5CBE8', fontSize: 8.5, fontWeight: '800', includeFontPadding: false },
  cdHubTime: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900', marginTop: 1, includeFontPadding: false },

  noticeTxt: { color: '#FCA5A5', fontSize: 12, fontWeight: '900' },

  ctaFadeWrap: { alignItems: 'center', gap: 10 },
  hiddenDuringReveal: { opacity: 0 },

  // Symmetrical 3D Pill Buttons (separate solid lip underneath = ZERO Android border artifact!)
  pillBtnWrap: { minWidth: 148, position: 'relative', paddingBottom: 4 },
  pillPressed: { transform: [{ translateY: 2.5 }, { scale: 0.98 }] },
  pillLip: { position: 'absolute', top: 4, right: 0, bottom: 0, left: 0, borderRadius: 999 },
  pillLipGreen: { backgroundColor: '#0A5625' },
  pillLipCyan: { backgroundColor: '#074870' },
  pillLipViolet: { backgroundColor: '#3B0F82' },
  pillFace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#F5C642',
    paddingVertical: 8.5,
    paddingHorizontal: 22,
    overflow: 'hidden',
    position: 'relative',
    elevation: 6,
  },
  pillFaceGreen: { backgroundColor: '#16A34A' },
  pillFaceCyan: { backgroundColor: '#0284C7' },
  pillFaceViolet: { backgroundColor: '#6D28D9' },
  btnTopSheen: {
    position: 'absolute',
    top: 2.5,
    left: 16,
    right: 16,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.34)',
  },
  ctaTxt: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.1,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.42)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 1,
  },
  gemCostTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(12, 6, 36, 0.55)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  gemCostImg: { width: 14, height: 14 },
  gemCostTxt: { color: '#FFE066', fontSize: 12, fontWeight: '900', includeFontPadding: false },
  footNote: { color: '#9FC2EB', fontSize: 11, fontWeight: '600', letterSpacing: 0.3 },

  revealOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 42,
  },
  dimBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(4, 12, 34, 0.78)',
  },
  haloRing: { position: 'absolute', borderWidth: 5, borderColor: '#FFE478' },
  haloRingGem: { borderColor: '#7DD3FC' },
  fxOrigin: { position: 'absolute', width: 1, height: 1, zIndex: 18 },
  streakRay: { position: 'absolute', height: 2, marginTop: -1, borderRadius: 1, backgroundColor: '#FFE680' },
  fwStar: { position: 'absolute' },
  heroPopStar: { position: 'absolute', width: 136, height: 136, zIndex: 22 },

  tagColumn: { alignItems: 'center', gap: 16, zIndex: 14 },
  tagCardWrap: { alignItems: 'center', justifyContent: 'flex-start', position: 'relative' },
  tagCardImg: { position: 'absolute' },
  topperWrap: { position: 'absolute', zIndex: 8, alignItems: 'center', justifyContent: 'center' },
  panelContent: {
    position: 'absolute',
    left: 22,
    right: 22,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    zIndex: 5,
  },
  panelHeadline: {
    color: '#FFE680',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.4,
    includeFontPadding: false,
    textShadowColor: '#040E26',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 1,
  },
  panelAmt: {
    color: '#FFF4B8',
    fontSize: 44,
    fontWeight: '900',
    letterSpacing: 0.6,
    includeFontPadding: false,
    textShadowColor: '#783B00',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 1,
  },
  panelAmtGem: { color: '#7DD3FC', textShadowColor: '#0C4A6E' },
  panelSub: { color: '#FDE68A', fontSize: 10.5, fontWeight: '900', letterSpacing: 1.6, includeFontPadding: false },
  panelSubGem: { color: '#BAE6FD' },

  claimIcon: { width: 19, height: 19 },
  claimTxt: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: 1.3,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.38)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 1,
  },

  rippleRing: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: '#FFE478',
  },
  rippleRingGem: { borderColor: '#7DD3FC' },
  flyLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 100 },
  flyIcon: { position: 'absolute', top: 0, left: 0, width: 28, height: 28 },
});
