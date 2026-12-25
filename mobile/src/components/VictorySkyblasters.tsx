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
  cycleMs: number;
  primary: string;
  secondary: string;
  tailColor: string;
  radius: number;
  sparkCount: number;
  gravity: number;
  seed: number;
}

// 5 staggered festival shells driven by 100% pure native Animated.loop (ZERO JS timer recreation!)
// Every rocket launches cleanly from bottom -> streaks up -> illuminates top board & blooms!
const SKYSHOTS: readonly SkyShotSpec[] = [
  {
    id: 0,
    xFrac: 0.22,
    apexFrac: 0.23,
    driftX: 18,
    delayMs: 0,
    cycleMs: 2800,
    primary: '#FFD54F',
    secondary: '#FF9800',
    tailColor: '#FFCA28',
    radius: 106,
    sparkCount: 22,
    gravity: 64,
    seed: 17,
  },
  {
    id: 1,
    xFrac: 0.78,
    apexFrac: 0.20,
    driftX: -20,
    delayMs: 560,
    cycleMs: 2950,
    primary: '#38BDF8',
    secondary: '#E0F2FE',
    tailColor: '#7DD3FC',
    radius: 112,
    sparkCount: 22,
    gravity: 58,
    seed: 43,
  },
  {
    id: 2,
    xFrac: 0.50,
    apexFrac: 0.14,
    driftX: -8,
    delayMs: 1120,
    cycleMs: 3100,
    primary: '#F472B6',
    secondary: '#FFE066',
    tailColor: '#FDE047',
    radius: 124,
    sparkCount: 24,
    gravity: 68,
    seed: 71,
  },
  {
    id: 3,
    xFrac: 0.18,
    apexFrac: 0.29,
    driftX: 14,
    delayMs: 1680,
    cycleMs: 2750,
    primary: '#34D399',
    secondary: '#FEF08A',
    tailColor: '#6EE7B7',
    radius: 96,
    sparkCount: 20,
    gravity: 54,
    seed: 97,
  },
  {
    id: 4,
    xFrac: 0.82,
    apexFrac: 0.27,
    driftX: -14,
    delayMs: 2240,
    cycleMs: 2900,
    primary: '#FB7185',
    secondary: '#FCD34D',
    tailColor: '#FCA5A5',
    radius: 100,
    sparkCount: 20,
    gravity: 56,
    seed: 131,
  },
];

function pseudoRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// Unified single-value cycle fractions:
// [0.00 .. 0.22] = smooth rocket launch from bottom edge to apex
// [0.22 .. 0.84] = lush radial burst + atmospheric bloom + quadratic gravity droop
// [0.84 .. 1.00] = calm pause before next continuous native loop iteration
const L_END = 0.22;
const B_END = 0.84;

const SingleSkyShot = React.memo(function SingleSkyShot({
  spec,
  screenW,
  screenH,
}: {
  spec: SkyShotSpec;
  screenW: number;
  screenH: number;
}) {
  const cycle = useRef(new Animated.Value(0)).current;

  const targetX = screenW * spec.xFrac;
  const targetY = screenH * spec.apexFrac;
  const startX = targetX - spec.driftX;
  const startY = screenH + 26;

  const sparks = useMemo(() => {
    const out = [];
    for (let i = 0; i < spec.sparkCount; i++) {
      const r1 = pseudoRand(spec.seed + i * 3.17);
      const r2 = pseudoRand(spec.seed + i * 7.53);
      const r3 = pseudoRand(spec.seed + i * 11.11);
      const baseAngle = (i * Math.PI * 2) / spec.sparkCount;
      const angleRad = baseAngle + (r1 - 0.5) * 0.22;
      const isOuter = i % 2 === 0;
      const dist = spec.radius * (isOuter ? 0.86 + r2 * 0.22 : 0.44 + r2 * 0.24);
      out.push({
        idx: i,
        angleDeg: (angleRad * 180) / Math.PI,
        dx: Math.cos(angleRad) * dist,
        dy: Math.sin(angleRad) * dist,
        gravScale: isOuter ? 1.0 : 0.58,
        color: isOuter ? (r3 > 0.24 ? spec.primary : '#FFF8E1') : spec.secondary,
        streakLen: isOuter ? 40 + r3 * 14 : 24 + r3 * 10,
        streakThick: isOuter ? 6.5 : 5,
        glowSize: isOuter ? 15 : 12,
        isOuter,
      });
    }
    return out;
  }, [spec]);

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    const startTimer = setTimeout(() => {
      cycle.setValue(0);
      loop = Animated.loop(
        Animated.timing(cycle, {
          toValue: 1,
          duration: spec.cycleMs,
          easing: Easing.linear,
          isInteraction: false,
          useNativeDriver: true,
        }),
        { iterations: -1, resetBeforeIteration: true },
      );
      loop.start();
    }, spec.delayMs);

    return () => {
      clearTimeout(startTimer);
      loop?.stop();
    };
  }, [cycle, spec.delayMs, spec.cycleMs]);

  // Smooth decelerating rocket trajectory across [0 .. L_END]
  const rocketX = cycle.interpolate({
    inputRange: [0, 0.08, 0.16, L_END, 1],
    outputRange: [startX, startX + spec.driftX * 0.52, startX + spec.driftX * 0.86, targetX, targetX],
  });
  const rocketY = cycle.interpolate({
    inputRange: [0, 0.06, 0.13, 0.19, L_END, 1],
    outputRange: [
      startY,
      startY + (targetY - startY) * 0.44,
      startY + (targetY - startY) * 0.78,
      startY + (targetY - startY) * 0.96,
      targetY,
      targetY,
    ],
  });
  const rocketOp = cycle.interpolate({
    inputRange: [0, 0.02, L_END - 0.025, L_END, 1],
    outputRange: [0, 1, 1, 0, 0],
  });
  const tailScaleY = cycle.interpolate({
    inputRange: [0, 0.06, 0.18, L_END, 1],
    outputRange: [0.55, 1.32, 0.95, 0.35, 0.35],
  });
  const rocketTilt = `${Math.atan2(spec.driftX, startY - targetY) * (180 / Math.PI)}deg`;

  // Burst sub-range stops mapped onto the single unified timeline
  const b1 = L_END + (B_END - L_END) * 0.14;
  const b2 = L_END + (B_END - L_END) * 0.40;
  const b3 = L_END + (B_END - L_END) * 0.72;

  const bloomSize = spec.radius * 2.4;
  const skyBloomScale = cycle.interpolate({
    inputRange: [0, L_END, b1, b2, B_END, 1],
    outputRange: [0.1, 0.25, 1.12, 1.32, 1.48, 1.48],
  });
  const skyBloomOp = cycle.interpolate({
    inputRange: [0, L_END, L_END + 0.04, b1 + 0.05, b3, B_END, 1],
    outputRange: [0, 0, 0.40, 0.26, 0.08, 0, 0],
  });

  const coreScale = cycle.interpolate({
    inputRange: [0, L_END, L_END + 0.04, b1 + 0.06, b2, 1],
    outputRange: [0.1, 0.12, 1.45, 0.72, 0.12, 0.12],
  });
  const coreOp = cycle.interpolate({
    inputRange: [0, L_END, L_END + 0.03, b1 + 0.02, b2, 1],
    outputRange: [0, 0, 0.98, 0.58, 0, 0],
  });

  const sparkOp = cycle.interpolate({
    inputRange: [0, L_END, L_END + 0.04, b2, b3, B_END, 1],
    outputRange: [0, 0, 1, 0.92, 0.44, 0, 0],
  });
  const streakScaleX = cycle.interpolate({
    inputRange: [0, L_END, b1, b2, b3, B_END, 1],
    outputRange: [0.15, 0.18, 1.22, 0.94, 0.56, 0.22, 0.22],
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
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
          fadeDuration={0}
          style={[
            styles.rocketTailImg,
            { tintColor: spec.tailColor, transform: [{ scaleY: tailScaleY }] },
          ]}
        />
        <Image
          source={FW_GLOW}
          resizeMode="contain"
          fadeDuration={0}
          style={[styles.rocketHeadHalo, { tintColor: spec.primary }]}
        />
        <Image source={FW_GLOW} resizeMode="contain" fadeDuration={0} style={styles.rocketHeadCore} />
      </Animated.View>

      <View style={[styles.burstAnchor, { left: targetX, top: targetY }]}>
        <Animated.Image
          source={FW_GLOW}
          resizeMode="contain"
          fadeDuration={0}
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
        <Animated.Image
          source={FW_GLOW}
          resizeMode="contain"
          fadeDuration={0}
          style={{
            position: 'absolute',
            width: 90,
            height: 90,
            marginLeft: -45,
            marginTop: -45,
            opacity: coreOp,
            transform: [{ scale: coreScale }],
          }}
        />

        {sparks.map(s => {
          const sx = cycle.interpolate({
            inputRange: [0, L_END, b1, b2, b3, B_END, 1],
            outputRange: [0, 0, s.dx * 0.44, s.dx * 0.78, s.dx * 0.94, s.dx, s.dx],
          });
          const sy = cycle.interpolate({
            inputRange: [0, L_END, b1, b2, b3, B_END, 1],
            outputRange: [
              0,
              0,
              s.dy * 0.44 + spec.gravity * s.gravScale * 0.05,
              s.dy * 0.78 + spec.gravity * s.gravScale * 0.24,
              s.dy * 0.94 + spec.gravity * s.gravScale * 0.58,
              s.dy + spec.gravity * s.gravScale,
              s.dy + spec.gravity * s.gravScale,
            ],
          });

          return (
            <Animated.View
              key={s.idx}
              style={[
                styles.sparkAnchor,
                { opacity: sparkOp, transform: [{ translateX: sx }, { translateY: sy }] },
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
                  transform: [{ rotate: `${s.angleDeg}deg` }, { scaleX: streakScaleX }],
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
    height: 116,
    marginLeft: -14,
    marginTop: -14,
    alignItems: 'center',
  },
  rocketTailImg: {
    position: 'absolute',
    top: 10,
    width: 13,
    height: 104,
    opacity: 0.9,
  },
  rocketHeadHalo: {
    position: 'absolute',
    top: -12,
    width: 42,
    height: 42,
    opacity: 0.82,
  },
  rocketHeadCore: {
    position: 'absolute',
    top: 2,
    width: 15,
    height: 15,
  },
  burstAnchor: { position: 'absolute', width: 0, height: 0 },
  sparkAnchor: { position: 'absolute', width: 0, height: 0 },
});
