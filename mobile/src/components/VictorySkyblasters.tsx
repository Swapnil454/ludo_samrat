import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';

const FW_GLOW = require('../assets/themes/fw_glow.webp');
const FW_STREAK = require('../assets/themes/fw_streak.webp');
const FW_ROCKET_TAIL = require('../assets/themes/fw_rocket_tail.webp');

interface SkyShotSpec {
  id: number;
  xFrac: number;
  apexFrac: number;
  driftX: number;
  delayMs: number;
  launchMs: number;
  burstMs: number;
  primary: string;
  secondary: string;
  tailColor: string;
  radius: number;
  sparkCount: number;
  gravity: number;
  seed: number;
}

// 5 staggered realistic festival skyshots launching from bottom -> shooting up -> exploding
// with atmospheric sky glow, multi-ring chrysanthemum/willow streaks, & quadratic gravity droop!
const SKYSHOTS: readonly SkyShotSpec[] = [
  {
    id: 0,
    xFrac: 0.24,
    apexFrac: 0.25,
    driftX: 20,
    delayMs: 0,
    launchMs: 580,
    burstMs: 1460,
    primary: '#FFD54F',
    secondary: '#FF9800',
    tailColor: '#FFCA28',
    radius: 108,
    sparkCount: 22,
    gravity: 66,
    seed: 17,
  },
  {
    id: 1,
    xFrac: 0.77,
    apexFrac: 0.21,
    driftX: -22,
    delayMs: 460,
    launchMs: 560,
    burstMs: 1480,
    primary: '#38BDF8',
    secondary: '#E0F2FE',
    tailColor: '#7DD3FC',
    radius: 112,
    sparkCount: 24,
    gravity: 60,
    seed: 43,
  },
  {
    id: 2,
    xFrac: 0.50,
    apexFrac: 0.15,
    driftX: -8,
    delayMs: 920,
    launchMs: 620,
    burstMs: 1580,
    primary: '#F472B6',
    secondary: '#FFE066',
    tailColor: '#FDE047',
    radius: 126,
    sparkCount: 26,
    gravity: 70,
    seed: 71,
  },
  {
    id: 3,
    xFrac: 0.17,
    apexFrac: 0.36,
    driftX: 14,
    delayMs: 1480,
    launchMs: 520,
    burstMs: 1380,
    primary: '#34D399',
    secondary: '#FEF08A',
    tailColor: '#6EE7B7',
    radius: 96,
    sparkCount: 20,
    gravity: 56,
    seed: 97,
  },
  {
    id: 4,
    xFrac: 0.83,
    apexFrac: 0.34,
    driftX: -16,
    delayMs: 1940,
    launchMs: 540,
    burstMs: 1420,
    primary: '#FB7185',
    secondary: '#FCD34D',
    tailColor: '#FCA5A5',
    radius: 100,
    sparkCount: 20,
    gravity: 58,
    seed: 131,
  },
];

// Fast deterministic PRNG so every shell looks organic & natural without re-render randomness
function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const CYCLE_PAUSE_MS = 1050;

interface SingleShotProps {
  spec: SkyShotSpec;
  screenW: number;
  screenH: number;
}

const SingleSkyShot = React.memo(function SingleSkyShot({
  spec,
  screenW,
  screenH,
}: SingleShotProps) {
  const launchT = useRef(new Animated.Value(0)).current;
  const burstT = useRef(new Animated.Value(0)).current;

  const targetX = screenW * spec.xFrac;
  const targetY = screenH * spec.apexFrac;
  const startX = targetX - spec.driftX;
  const startY = screenH + 30;

  // Build 2-3 organic concentric rings of sparks (outer willow, mid peony, inner crackle core)
  const sparks = useMemo(() => {
    const out = [];
    for (let i = 0; i < spec.sparkCount; i++) {
      const r1 = pseudoRand(spec.seed + i * 3.17);
      const r2 = pseudoRand(spec.seed + i * 7.53);
      const r3 = pseudoRand(spec.seed + i * 11.11);
      const baseAngle = (i * Math.PI * 2) / spec.sparkCount;
      const angleRad = baseAngle + (r1 - 0.5) * 0.24;
      const tier = i % 3 === 0 ? 'inner' : i % 2 === 0 ? 'outer' : 'mid';
      const distMult =
        tier === 'outer'
          ? 0.88 + r2 * 0.22
          : tier === 'mid'
            ? 0.58 + r2 * 0.20
            : 0.30 + r2 * 0.16;
      const dist = spec.radius * distMult;
      const dx = Math.cos(angleRad) * dist;
      const dy = Math.sin(angleRad) * dist;
      const gravScale = tier === 'outer' ? 1.0 : tier === 'mid' ? 0.72 : 0.42;
      const color =
        tier === 'inner'
          ? '#FFFFFF'
          : tier === 'mid'
            ? spec.secondary
            : r3 > 0.25
              ? spec.primary
              : '#FFF8E1';
      out.push({
        idx: i,
        angleDeg: (angleRad * 180) / Math.PI,
        dx,
        dy,
        gravScale,
        color,
        streakLen: tier === 'outer' ? 42 + r3 * 16 : tier === 'mid' ? 28 + r3 * 12 : 16 + r3 * 8,
        streakThick: tier === 'outer' ? 7 : tier === 'mid' ? 6 : 5,
        glowSize: tier === 'outer' ? 16 : tier === 'mid' ? 13 : 11,
        fadeEarly: tier === 'inner',
      });
    }
    return out;
  }, [spec]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let activeAnim: Animated.CompositeAnimation | null = null;

    const fireOnce = () => {
      if (!alive) {
        return;
      }
      launchT.setValue(0);
      burstT.setValue(0);

      activeAnim = Animated.sequence([
        Animated.timing(launchT, {
          toValue: 1,
          duration: spec.launchMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(burstT, {
          toValue: 1,
          duration: spec.burstMs,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]);

      activeAnim.start(({ finished }) => {
        if (finished && alive) {
          timer = setTimeout(fireOnce, CYCLE_PAUSE_MS + Math.round(pseudoRand(spec.seed + 5) * 420));
        }
      });
    };

    timer = setTimeout(fireOnce, spec.delayMs);

    return () => {
      alive = false;
      if (timer) {
        clearTimeout(timer);
      }
      if (activeAnim) {
        activeAnim.stop();
      }
    };
  }, [launchT, burstT, spec]);

  // Rocket ascent transforms
  const rocketX = launchT.interpolate({ inputRange: [0, 1], outputRange: [startX, targetX] });
  const rocketY = launchT.interpolate({ inputRange: [0, 1], outputRange: [startY, targetY] });
  const rocketOp = launchT.interpolate({ inputRange: [0, 0.05, 0.94, 1], outputRange: [0, 1, 1, 0] });
  const rocketTilt = `${Math.atan2(spec.driftX, startY - targetY) * (180 / Math.PI)}deg`;
  const tailScaleY = launchT.interpolate({ inputRange: [0, 0.25, 0.85, 1], outputRange: [0.6, 1.35, 1.0, 0.35] });

  // Huge atmospheric sky bloom behind the burst (lights up the dark sky!)
  const skyBloomScale = burstT.interpolate({ inputRange: [0, 0.12, 0.55, 1], outputRange: [0.2, 1.15, 1.35, 1.5] });
  const skyBloomOp = burstT.interpolate({ inputRange: [0, 0.07, 0.26, 0.65, 1], outputRange: [0, 0.42, 0.26, 0.08, 0] });

  // White-hot explosion core flash
  const coreScale = burstT.interpolate({ inputRange: [0, 0.08, 0.28, 1], outputRange: [0.1, 1.45, 0.55, 0.1] });
  const coreOp = burstT.interpolate({ inputRange: [0, 0.05, 0.18, 0.42, 1], outputRange: [0, 1, 0.72, 0.12, 0] });

  // Silky smooth fade curve (zero jarring dip/flicker, lightweight GPU blending!)
  const outerOp = burstT.interpolate({
    inputRange: [0, 0.08, 0.45, 0.78, 1],
    outputRange: [0, 1, 0.90, 0.42, 0],
  });
  const innerOp = burstT.interpolate({
    inputRange: [0, 0.06, 0.32, 0.62, 1],
    outputRange: [0, 0.95, 0.78, 0.24, 0],
  });
  const streakScaleX = burstT.interpolate({
    inputRange: [0, 0.14, 0.45, 0.78, 1],
    outputRange: [0.18, 1.25, 0.95, 0.58, 0.25],
  });

  const bloomSize = spec.radius * 2.5;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Realistic Ascending Rocket + Luminous Tapered Ember Plume */}
      <Animated.View
        style={[
          styles.rocketWrap,
          {
            opacity: rocketOp,
            transform: [
              { translateX: rocketX },
              { translateY: rocketY },
              { rotate: rocketTilt },
            ],
          },
        ]}>
        <Animated.Image
          source={FW_ROCKET_TAIL}
          resizeMode="stretch"
          style={[
            styles.rocketTailImg,
            {
              tintColor: spec.tailColor,
              transform: [{ scaleY: tailScaleY }],
            },
          ]}
        />
        <Image
          source={FW_GLOW}
          resizeMode="contain"
          style={[styles.rocketHeadHalo, { tintColor: spec.primary }]}
        />
        <Image source={FW_GLOW} resizeMode="contain" style={styles.rocketHeadCore} />
      </Animated.View>

      {/* Explosion Burst Anchored at Apex */}
      <View style={[styles.burstAnchor, { left: targetX, top: targetY }]}>
        {/* Atmospheric Sky Illumination Bloom */}
        <Animated.Image
          source={FW_GLOW}
          resizeMode="contain"
          style={{
            position: 'absolute',
            width: bloomSize,
            height: bloomSize,
            marginLeft: -bloomSize / 2,
            marginTop: -bloomSize / 2,
            tintColor: spec.primary,
            opacity: skyBloomOp,
            transform: [{ scale: skyBloomScale }],
          }}
        />

        {/* White-Hot Core Flash */}
        <Animated.Image
          source={FW_GLOW}
          resizeMode="contain"
          style={{
            position: 'absolute',
            width: 96,
            height: 96,
            marginLeft: -48,
            marginTop: -48,
            opacity: coreOp,
            transform: [{ scale: coreScale }],
          }}
        />

        {/* Organic Multi-Ring Ballistic Sparks with Luminous Trails & Quadratic Gravity Droop */}
        {sparks.map(s => {
          const sx = burstT.interpolate({
            inputRange: [0, 0.22, 0.48, 0.76, 1],
            outputRange: [0, s.dx * 0.46, s.dx * 0.78, s.dx * 0.94, s.dx],
          });
          const sy = burstT.interpolate({
            inputRange: [0, 0.22, 0.48, 0.76, 1],
            outputRange: [
              0,
              s.dy * 0.46 + spec.gravity * s.gravScale * 0.05,
              s.dy * 0.78 + spec.gravity * s.gravScale * 0.23,
              s.dy * 0.94 + spec.gravity * s.gravScale * 0.58,
              s.dy + spec.gravity * s.gravScale,
            ],
          });
          // Slight downward tilt rotates spark streak naturally as gravity bends the trajectory!
          const droopDeg = burstT.interpolate({
            inputRange: [0, 1],
            outputRange: [`${s.angleDeg}deg`, `${s.angleDeg + (s.dx >= 0 ? 18 : -18)}deg`],
          });

          return (
            <Animated.View
              key={s.idx}
              style={[
                styles.sparkAnchor,
                {
                  opacity: s.fadeEarly ? innerOp : outerOp,
                  transform: [{ translateX: sx }, { translateY: sy }],
                },
              ]}>
              <Animated.Image
                source={FW_STREAK}
                resizeMode="stretch"
                fadeDuration={0}
                style={{
                  position: 'absolute',
                  width: s.streakLen,
                  height: s.streakThick,
                  left: -s.streakLen * 0.85,
                  top: -s.streakThick / 2,
                  tintColor: s.color,
                  transform: [{ rotate: droopDeg }, { scaleX: streakScaleX }],
                }}
              />
              <Image
                source={FW_GLOW}
                resizeMode="contain"
                fadeDuration={0}
                style={{
                  position: 'absolute',
                  width: s.glowSize,
                  height: s.glowSize,
                  left: -s.glowSize / 2,
                  top: -s.glowSize / 2,
                  tintColor: s.color,
                }}
              />
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
});

export const VictorySkyblasters = React.memo(function VictorySkyblasters({
  visible,
  screenW,
  screenH,
}: {
  visible: boolean;
  screenW: number;
  screenH: number;
}) {
  if (!visible) {
    return null;
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {SKYSHOTS.map(spec => (
        <SingleSkyShot key={spec.id} spec={spec} screenW={screenW} screenH={screenH} />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  rocketWrap: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 28,
    height: 120,
    marginLeft: -14,
    marginTop: -14,
    alignItems: 'center',
  },
  rocketTailImg: {
    position: 'absolute',
    top: 10,
    width: 14,
    height: 108,
    opacity: 0.92,
  },
  rocketHeadHalo: {
    position: 'absolute',
    top: -12,
    width: 44,
    height: 44,
    opacity: 0.85,
  },
  rocketHeadCore: {
    position: 'absolute',
    top: 2,
    width: 16,
    height: 16,
  },
  burstAnchor: {
    position: 'absolute',
    width: 0,
    height: 0,
  },
  sparkAnchor: {
    position: 'absolute',
    width: 0,
    height: 0,
  },
});
