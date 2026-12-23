import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Image,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const SPLASH_JIO_BG = require('../assets/splash_jio_bg.webp');
const SPLASH_JIO_ORB = require('../assets/splash_jio_orb.webp');
const SPLASH_JIO_RING = require('../assets/splash_jio_ring.webp');
const SPLASH_JIO_AURA = require('../assets/splash_jio_aura.webp');

const TILE_IMAGES: Record<string, any> = {
  d: require('../assets/deployra/tile_d.webp'),
  e: require('../assets/deployra/tile_e.webp'),
  p: require('../assets/deployra/tile_p.webp'),
  l: require('../assets/deployra/tile_l.webp'),
  o: require('../assets/deployra/tile_o.webp'),
  y: require('../assets/deployra/tile_y.webp'),
  r: require('../assets/deployra/tile_r.webp'),
  a: require('../assets/deployra/tile_a.webp'),
};

interface BrandSplashScreenProps {
  onFinish: () => void;
}

interface LetterSpec {
  char: string;
  bg: string;
  finalDeg: number;
  startDeg: number;
  fromX: number;
  fromY: number;
  heightScale: number;
  widthScale: number;
  offsetY: number;
  glyphShiftY: number;
  corners: [number, number, number, number];
  delay: number;
  zIndex: number;
}

// Balanced, confident stagger (0.55s -> 1.81s starts, settles crisp around ~2.6s)
const LETTERS: LetterSpec[] = [
  {
    char: 'd',
    bg: '#EE1C25',
    finalDeg: -3.2,
    startDeg: -52,
    fromX: -0.74,
    fromY: -0.52,
    heightScale: 1.04,
    widthScale: 1.02,
    offsetY: -1.5,
    glyphShiftY: 0.5,
    corners: [2, 1.5, 2.5, 1.5],
    delay: 550,
    zIndex: 8,
  },
  {
    char: 'e',
    bg: '#96E81B',
    finalDeg: 2.8,
    startDeg: 46,
    fromX: -0.48,
    fromY: 0.62,
    heightScale: 0.96,
    widthScale: 1.0,
    offsetY: 2,
    glyphShiftY: -1.5,
    corners: [1.5, 2.5, 1.5, 2],
    delay: 730,
    zIndex: 6,
  },
  {
    char: 'p',
    bg: '#F31DF5',
    finalDeg: -2.4,
    startDeg: -44,
    fromX: -0.14,
    fromY: -0.68,
    heightScale: 1.06,
    widthScale: 1.0,
    offsetY: -0.5,
    glyphShiftY: -3,
    corners: [2.5, 1.5, 2, 1.5],
    delay: 910,
    zIndex: 9,
  },
  {
    char: 'l',
    bg: '#E2F800',
    finalDeg: 3.6,
    startDeg: 58,
    fromX: -0.86,
    fromY: 0.06,
    heightScale: 1.02,
    widthScale: 0.84,
    offsetY: -1.5,
    glyphShiftY: 0.5,
    corners: [1.5, 2.5, 2, 2],
    delay: 1090,
    zIndex: 7,
  },
  {
    char: 'o',
    bg: '#2B88FA',
    finalDeg: -2.6,
    startDeg: 44,
    fromX: 0.18,
    fromY: -0.66,
    heightScale: 0.96,
    widthScale: 1.0,
    offsetY: 1.5,
    glyphShiftY: -1.5,
    corners: [2, 2, 1.5, 2.5],
    delay: 1270,
    zIndex: 6,
  },
  {
    char: 'y',
    bg: '#FF8A00',
    finalDeg: 3.0,
    startDeg: -48,
    fromX: 0.88,
    fromY: -0.08,
    heightScale: 1.06,
    widthScale: 1.0,
    offsetY: 1.5,
    glyphShiftY: -3,
    corners: [2, 2, 2.5, 1.5],
    delay: 1450,
    zIndex: 8,
  },
  {
    char: 'r',
    bg: '#14E02B',
    finalDeg: -3.5,
    startDeg: -44,
    fromX: 0.14,
    fromY: 0.66,
    heightScale: 0.98,
    widthScale: 0.92,
    offsetY: -1.5,
    glyphShiftY: -1.5,
    corners: [2.5, 1.5, 2, 2],
    delay: 1630,
    zIndex: 7,
  },
  {
    char: 'a',
    bg: '#FFC107',
    finalDeg: 3.2,
    startDeg: 52,
    fromX: 0.76,
    fromY: 0.56,
    heightScale: 1.0,
    widthScale: 1.02,
    offsetY: 0.5,
    glyphShiftY: -1.5,
    corners: [1.5, 2.5, 1.5, 2.5],
    delay: 1810,
    zIndex: 9,
  },
];

const TOTAL_SPLASH_MS = 4500; // + 480ms silky fade-out = ~4.98s total (trimmed last ~2s)

export function BrandSplashScreen({ onFinish }: BrandSplashScreenProps) {
  const { width: screenW, height: screenH } = Dimensions.get('window');

  // Compact, refined torn-paper snippet proportions matching Gametion reference (~72% screen width)
  const tileBaseW = useMemo(() => Math.min(Math.floor((screenW - 84) / 8), 40), [screenW]);
  const tileBaseH = Math.round(tileBaseW * 1.18);
  const maxDim = Math.max(screenW, screenH);
  const orbBase = Math.round(screenW * 1.05);

  const rootOpacity = useRef(new Animated.Value(1)).current;
  const rootScale = useRef(new Animated.Value(1)).current;

  // Radial wave burst + 3 feathered ripples + smooth velvet backdrop
  const orbScale = useRef(new Animated.Value(0.05)).current;
  const orbOpacity = useRef(new Animated.Value(0)).current;
  const ring1Scale = useRef(new Animated.Value(0.08)).current;
  const ring1Opacity = useRef(new Animated.Value(0)).current;
  const ring2Scale = useRef(new Animated.Value(0.06)).current;
  const ring2Opacity = useRef(new Animated.Value(0)).current;
  const ring3Scale = useRef(new Animated.Value(0.05)).current;
  const ring3Opacity = useRef(new Animated.Value(0)).current;
  const bgOpacity = useRef(new Animated.Value(0)).current;

  // Living velvet aura breath behind wordmark
  const auraShift = useRef(new Animated.Value(0)).current;
  const auraOpacity = useRef(new Animated.Value(0.28)).current;

  // Refined zoom-settle + subtle levitation + crisp signature
  const wordScale = useRef(new Animated.Value(1.14)).current;
  const wordFloatY = useRef(new Animated.Value(0)).current;
  const creditOpacity = useRef(new Animated.Value(0)).current;
  const creditY = useRef(new Animated.Value(10)).current;
  const progressBar = useRef(new Animated.Value(0)).current;

  const sheenProgress = useRef(LETTERS.map(() => new Animated.Value(0))).current;
  const sheenEcho = useRef(LETTERS.map(() => new Animated.Value(0))).current;

  const letterAnims = useRef(
    LETTERS.map(spec => ({
      progress: new Animated.Value(0),
      opacity: new Animated.Value(0),
      x: new Animated.Value(spec.fromX * screenW),
      y: new Animated.Value(spec.fromY * screenH),
      scale: new Animated.Value(0.28),
    })),
  ).current;

  const finishedRef = useRef(false);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const floatLoopRef = useRef<Animated.CompositeAnimation | null>(null);

  const runExit = useCallback(() => {
    if (finishedRef.current) {
      return;
    }
    finishedRef.current = true;
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    floatLoopRef.current?.stop();
    Animated.parallel([
      Animated.timing(rootOpacity, {
        toValue: 0,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(rootScale, {
        toValue: 1.04,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      onFinish();
    });
  }, [onFinish, rootOpacity, rootScale]);

  useEffect(() => {
    const burstScaleTarget = (maxDim * 1.48) / orbBase;

    // 1. Snappy-yet-fluid radial wave burst + 3 fading echo ripples
    const waveSequence = Animated.parallel([
      Animated.sequence([
        Animated.delay(180),
        Animated.parallel([
          Animated.timing(orbOpacity, {
            toValue: 1,
            duration: 180,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(orbScale, {
            toValue: burstScaleTarget,
            duration: 1020,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(orbOpacity, {
          toValue: 0,
          duration: 480,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),

      Animated.sequence([
        Animated.delay(340),
        Animated.timing(ring1Opacity, {
          toValue: 0.85,
          duration: 170,
          useNativeDriver: true,
        }),
        Animated.parallel([
          Animated.timing(ring1Scale, {
            toValue: burstScaleTarget * 1.16,
            duration: 1120,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(ring1Opacity, {
            toValue: 0,
            duration: 1120,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ]),

      Animated.sequence([
        Animated.delay(560),
        Animated.timing(ring2Opacity, {
          toValue: 0.66,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.parallel([
          Animated.timing(ring2Scale, {
            toValue: burstScaleTarget * 1.24,
            duration: 1220,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(ring2Opacity, {
            toValue: 0,
            duration: 1220,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ]),

      Animated.sequence([
        Animated.delay(800),
        Animated.timing(ring3Opacity, {
          toValue: 0.46,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.parallel([
          Animated.timing(ring3Scale, {
            toValue: burstScaleTarget * 1.32,
            duration: 1320,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(ring3Opacity, {
            toValue: 0,
            duration: 1320,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ]),

      // Deeper velvet uniform JioHotstar gradient fades seamlessly underneath
      Animated.sequence([
        Animated.delay(680),
        Animated.timing(bgOpacity, {
          toValue: 1,
          duration: 740,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);
    waveSequence.start();

    // 2. Smooth ambient silk aura breathing
    const auraLoop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(auraShift, {
            toValue: 1,
            duration: 2800,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(auraOpacity, {
            toValue: 0.54,
            duration: 2800,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(auraShift, {
            toValue: 0,
            duration: 2800,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(auraOpacity, {
            toValue: 0.24,
            duration: 2800,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ]),
    );
    auraLoop.start();

    // 3. Crisp 8-direction letter flights
    const flightAnimations = LETTERS.map((spec, idx) => {
      const a = letterAnims[idx];
      return Animated.sequence([
        Animated.delay(spec.delay),
        Animated.parallel([
          Animated.timing(a.opacity, {
            toValue: 1,
            duration: 240,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(a.x, {
            toValue: 0,
            tension: 48,
            friction: 9,
            useNativeDriver: true,
          }),
          Animated.spring(a.y, {
            toValue: spec.offsetY,
            tension: 48,
            friction: 9,
            useNativeDriver: true,
          }),
          Animated.spring(a.progress, {
            toValue: 1,
            tension: 44,
            friction: 8.8,
            useNativeDriver: true,
          }),
          Animated.spring(a.scale, {
            toValue: 1,
            tension: 56,
            friction: 8.8,
            useNativeDriver: true,
          }),
        ]),
      ]);
    });
    const compositeFlights = Animated.parallel(flightAnimations);
    compositeFlights.start();

    // 4. Sleek hairline progress bar timed cleanly to the 7.0s intro
    const progressAnim = Animated.timing(progressBar, {
      toValue: 1,
      duration: TOTAL_SPLASH_MS - 300,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    progressAnim.start();

    // 5. Crisp lock-in settle (~2.62s): zoom-settle + float + primary sheen + PRESENTS
    const settleTimer = setTimeout(() => {
      if (finishedRef.current) {
        return;
      }
      Animated.timing(wordScale, {
        toValue: 1,
        duration: 680,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();

      const floatLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(wordFloatY, {
            toValue: -3,
            duration: 1650,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(wordFloatY, {
            toValue: 2,
            duration: 1650,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
      floatLoopRef.current = floatLoop;
      floatLoop.start();

      // Primary clipped diagonal sheen wave across d→e→p→l→o→y→r→a
      Animated.stagger(
        52,
        sheenProgress.map(sp =>
          Animated.timing(sp, {
            toValue: 1,
            duration: 460,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
        ),
      ).start();

      Animated.parallel([
        Animated.timing(creditOpacity, {
          toValue: 1,
          duration: 540,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(creditY, {
          toValue: 0,
          duration: 540,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }, 2620);

    // 6. Delicate second glint echo (~3.65s) right before exit
    const echoTimer = setTimeout(() => {
      if (finishedRef.current) {
        return;
      }
      Animated.stagger(
        46,
        sheenEcho.map(sp =>
          Animated.timing(sp, {
            toValue: 1,
            duration: 380,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
        ),
      ).start();
    }, 3650);

    // 7. Exit cleanly at 4.5s (+ 480ms smooth fade = ~4.98s total)
    const exitTimer = setTimeout(runExit, TOTAL_SPLASH_MS);
    timersRef.current = [settleTimer, echoTimer, exitTimer];

    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      floatLoopRef.current?.stop();
      waveSequence.stop();
      auraLoop.stop();
      compositeFlights.stop();
      progressAnim.stop();
    };
  }, [
    auraOpacity,
    auraShift,
    bgOpacity,
    creditOpacity,
    creditY,
    letterAnims,
    maxDim,
    orbBase,
    orbOpacity,
    orbScale,
    progressBar,
    ring1Opacity,
    ring1Scale,
    ring2Opacity,
    ring2Scale,
    ring3Opacity,
    ring3Scale,
    runExit,
    sheenEcho,
    sheenProgress,
    wordFloatY,
    wordScale,
  ]);

  const auraTx = auraShift.interpolate({
    inputRange: [0, 1],
    outputRange: [-16, 16],
  });
  const auraTy = auraShift.interpolate({
    inputRange: [0, 1],
    outputRange: [-12, 12],
  });
  const auraScale = auraShift.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1.07],
  });

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          opacity: rootOpacity,
          transform: [{ scale: rootScale }],
        },
      ]}>
      <StatusBar barStyle="light-content" />

      <Pressable style={styles.touchLayer} onPress={runExit}>
        {/* Deep velvet, zero-line JioHotstar gradient */}
        <Animated.Image
          pointerEvents="none"
          source={SPLASH_JIO_BG}
          resizeMode="cover"
          style={[styles.bgImage, { opacity: bgOpacity }]}
        />

        {/* Subtle living silk aura drift */}
        <Animated.Image
          pointerEvents="none"
          source={SPLASH_JIO_AURA}
          resizeMode="contain"
          style={[
            styles.waveCenter,
            {
              width: screenW * 1.45,
              height: screenW * 1.45,
              opacity: auraOpacity,
              transform: [
                { translateX: auraTx },
                { translateY: auraTy },
                { scale: auraScale },
              ],
            },
          ]}
        />

        {/* Opening radial gradient wave orb */}
        <Animated.Image
          pointerEvents="none"
          source={SPLASH_JIO_ORB}
          resizeMode="contain"
          style={[
            styles.waveCenter,
            {
              width: orbBase,
              height: orbBase,
              opacity: orbOpacity,
              transform: [{ scale: orbScale }],
            },
          ]}
        />

        {/* Three soft staggered ripple waves dissolving completely */}
        <Animated.Image
          pointerEvents="none"
          source={SPLASH_JIO_RING}
          resizeMode="contain"
          style={[
            styles.waveCenter,
            {
              width: orbBase,
              height: orbBase,
              opacity: ring1Opacity,
              transform: [{ scale: ring1Scale }],
            },
          ]}
        />
        <Animated.Image
          pointerEvents="none"
          source={SPLASH_JIO_RING}
          resizeMode="contain"
          style={[
            styles.waveCenter,
            {
              width: orbBase,
              height: orbBase,
              opacity: ring2Opacity,
              transform: [{ scale: ring2Scale }],
            },
          ]}
        />
        <Animated.Image
          pointerEvents="none"
          source={SPLASH_JIO_RING}
          resizeMode="contain"
          style={[
            styles.waveCenter,
            {
              width: orbBase,
              height: orbBase,
              opacity: ring3Opacity,
              transform: [{ scale: ring3Scale }],
            },
          ]}
        />

        {/* Crisp, compact "deployra" cutout wordmark */}
        <Animated.View
          style={[
            styles.wordRow,
            {
              transform: [{ scale: wordScale }, { translateY: wordFloatY }],
            },
          ]}>
          {LETTERS.map((spec, idx) => {
            const anim = letterAnims[idx];
            const rotate = anim.progress.interpolate({
              inputRange: [0, 1],
              outputRange: [`${spec.startDeg}deg`, `${spec.finalDeg}deg`],
            });
            const tileW = Math.round(tileBaseW * spec.widthScale);
            const tileH = Math.round(tileBaseH * spec.heightScale);

            return (
              <Animated.View
                key={`${spec.char}-${idx}`}
                style={[
                  styles.tileOuter,
                  {
                    width: tileW,
                    height: tileH,
                    zIndex: spec.zIndex,
                    marginHorizontal: -3.5,
                    opacity: anim.opacity,
                    transform: [
                      { translateX: anim.x },
                      { translateY: anim.y },
                      { rotate },
                      { scale: anim.scale },
                    ],
                  },
                ]}>
                <Image
                  source={TILE_IMAGES[spec.char]}
                  resizeMode="contain"
                  style={{ width: tileW, height: tileH }}
                />
              </Animated.View>
            );
          })}
        </Animated.View>

        {/* Refined studio credit */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.creditWrap,
            {
              opacity: creditOpacity,
              transform: [{ translateY: creditY }],
            },
          ]}>
          <View style={styles.creditLine} />
          <Text style={styles.creditText}>PRESENTS</Text>
          <View style={styles.creditLine} />
        </Animated.View>

        {/* Sleek minimal bottom progress hairline */}
        <View pointerEvents="none" style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressFill,
              {
                transform: [{ scaleX: progressBar }],
              },
            ]}
          />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
    backgroundColor: '#000000',
  },
  touchLayer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  bgImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  waveCenter: {
    position: 'absolute',
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileOuter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileSheen: {
    position: 'absolute',
    width: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  creditWrap: {
    position: 'absolute',
    top: '55.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  creditLine: {
    width: 22,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.32)',
  },
  creditText: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 4.8,
  },
  progressTrack: {
    position: 'absolute',
    bottom: 52,
    width: 112,
    height: 2,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    transformOrigin: 'left',
  },
});
