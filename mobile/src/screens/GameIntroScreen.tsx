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

const LUDO_SAMRAT_BG = require('../assets/ludo_samrat_bg.webp');
const LUDO_SAMRAT_EMBLEM = require('../assets/ludo_samrat_emblem.webp');

const EMBLEM_ASPECT = 887 / 842;
const INTRO_DURATION_MS = 3000;

interface GameIntroScreenProps {
  /** Fired right before the fade-out starts so the login screen mounts invisibly underneath. */
  onExitStart?: () => void;
  onFinish: () => void;
}

/**
 * Second launch stage shown strictly after deployra splash and strictly before login:
 * Starts SOLID OPAQUE (rootOpacity = 1) so the login page can NEVER flash through under any condition.
 */
export function GameIntroScreen({ onExitStart, onFinish }: GameIntroScreenProps) {
  const { width: screenW } = Dimensions.get('window');

  const emblemW = useMemo(() => Math.round(Math.min(screenW * 0.78, 360)), [screenW]);
  const emblemH = Math.round(emblemW * EMBLEM_ASPECT);

  // Start strictly opaque so zero underlying screen can ever peek through!
  const rootOpacity = useRef(new Animated.Value(1)).current;
  const bgOpacity = useRef(new Animated.Value(0)).current;
  const bgScale = useRef(new Animated.Value(1.08)).current;
  const emblemOpacity = useRef(new Animated.Value(0)).current;
  const emblemScale = useRef(new Animated.Value(0.74)).current;
  const emblemY = useRef(new Animated.Value(28)).current;
  const floatY = useRef(new Animated.Value(0)).current;
  const barOpacity = useRef(new Animated.Value(0)).current;
  const barProgress = useRef(new Animated.Value(0)).current;

  const finishedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const floatLoopRef = useRef<Animated.CompositeAnimation | null>(null);

  const runExit = useCallback(() => {
    if (finishedRef.current) {
      return;
    }
    finishedRef.current = true;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    floatLoopRef.current?.stop();
    // Mount AppShell cleanly underneath BEFORE fading this opaque screen away
    onExitStart?.();
    requestAnimationFrame(() => {
      Animated.timing(rootOpacity, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        onFinish();
      });
    });
  }, [onExitStart, onFinish, rootOpacity]);

  useEffect(() => {
    const enterAnim = Animated.parallel([
      Animated.timing(bgOpacity, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(bgScale, {
        toValue: 1.0,
        duration: 1800,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(140),
        Animated.parallel([
          Animated.timing(emblemOpacity, {
            toValue: 1,
            duration: 360,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(emblemScale, {
            toValue: 1,
            tension: 48,
            friction: 7.5,
            useNativeDriver: true,
          }),
          Animated.spring(emblemY, {
            toValue: 0,
            tension: 48,
            friction: 8,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(380),
        Animated.parallel([
          Animated.timing(barOpacity, {
            toValue: 1,
            duration: 280,
            useNativeDriver: true,
          }),
          Animated.timing(barProgress, {
            toValue: 1,
            duration: INTRO_DURATION_MS - 500,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);
    enterAnim.start();

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatY, {
          toValue: -5,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatY, {
          toValue: 4,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    floatLoopRef.current = floatLoop;
    floatLoop.start();

    timerRef.current = setTimeout(runExit, INTRO_DURATION_MS);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      enterAnim.stop();
      floatLoopRef.current?.stop();
    };
  }, [
    barOpacity,
    barProgress,
    bgOpacity,
    bgScale,
    emblemOpacity,
    emblemScale,
    emblemY,
    floatY,
    runExit,
  ]);

  return (
    <Animated.View style={[styles.overlay, { opacity: rootOpacity }]}>
      <StatusBar barStyle="light-content" />

      <Pressable style={styles.touchLayer} onPress={runExit}>
        {/* Layer 1: Seamless royal Ludo mosaic wallpaper fading softly from solid deep navy */}
        <Animated.Image
          pointerEvents="none"
          source={LUDO_SAMRAT_BG}
          resizeMode="cover"
          style={[
            styles.bgImage,
            {
              opacity: bgOpacity,
              transform: [{ scale: bgScale }],
            },
          ]}
        />

        {/* Layer 2: Transparent RGBA 3D LUDO सम्राट emblem */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.emblemWrap,
            {
              opacity: emblemOpacity,
              transform: [
                { translateY: Animated.add(emblemY, floatY) },
                { scale: emblemScale },
              ],
            },
          ]}>
          <Image
            source={LUDO_SAMRAT_EMBLEM}
            resizeMode="contain"
            style={{ width: emblemW, height: emblemH }}
          />
        </Animated.View>

        {/* Bottom loading bar */}
        <Animated.View pointerEvents="none" style={[styles.loaderWrap, { opacity: barOpacity }]}>
          <Text style={styles.loaderLabel}>LOADING</Text>
          <View style={styles.loaderTrack}>
            <Animated.View
              style={[
                styles.loaderFill,
                {
                  transform: [{ scaleX: barProgress }],
                },
              ]}
            />
          </View>
        </Animated.View>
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
    zIndex: 998,
    backgroundColor: '#050E1E',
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
  emblemWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderWrap: {
    position: 'absolute',
    bottom: 64,
    alignItems: 'center',
    gap: 8,
  },
  loaderLabel: {
    color: 'rgba(255, 232, 168, 0.92)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 4,
  },
  loaderTrack: {
    width: 170,
    height: 5,
    borderRadius: 4,
    backgroundColor: 'rgba(5, 18, 36, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(247, 196, 67, 0.42)',
    overflow: 'hidden',
  },
  loaderFill: {
    width: '100%',
    height: '100%',
    backgroundColor: '#F7C443',
    transformOrigin: 'left',
  },
});
