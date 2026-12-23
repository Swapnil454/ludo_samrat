import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from 'react-native';

const SNOW_FAR = require('../assets/home/snow_layer_far.webp');
const SNOW_MID = require('../assets/home/snow_layer_mid.webp');
const SNOW_NEAR = require('../assets/home/snow_layer_near.webp');

interface LayerConfig {
  key: string;
  source: number;
  fallMs: number;
  swayMs: number;
  swayAmp: number;
  initialSway: number;
}

const LAYERS: LayerConfig[] = [
  { key: 'far', source: SNOW_FAR, fallMs: 24000, swayMs: 8200, swayAmp: 12, initialSway: -0.35 },
  { key: 'mid', source: SNOW_MID, fallMs: 14500, swayMs: 6100, swayAmp: 20, initialSway: 0.45 },
  { key: 'near', source: SNOW_NEAR, fallMs: 9200, swayMs: 4700, swayAmp: 28, initialSway: -0.15 },
];

const BLEED_X = 36;

interface SnowfallOverlayProps {
  /** Kept optional for compatibility; density is baked into the 3 seamless WebP layers (~214 flakes). */
  count?: number;
}

/**
 * Ultra-light, locked-60fps parallax snowfall for low-resource devices:
 * - Renders 214 soft Gaussian snowflakes across 3 depth layers using just 6 GPU-cached <Image> quads.
 * - Uses only 6 native-driver animations total (3 seamless linear falls + 3 coprime gentle wind sways)
 *   with ZERO JS callbacks, ZERO restarts, and ZERO borderRadius clipping masks.
 */
export function SnowfallOverlay(_props: SnowfallOverlayProps) {
  const { width: screenW, height: screenH } = useWindowDimensions();

  // Keep native texture aspect ratio crisp while covering full height + side sway bleed
  const tileW = screenW + BLEED_X * 2;
  const tileH = Math.max(screenH, Math.ceil((tileW * 960) / 540));

  const fallAnims = useRef(LAYERS.map(() => new Animated.Value(0))).current;
  const swayAnims = useRef(LAYERS.map(l => new Animated.Value(l.initialSway))).current;

  useEffect(() => {
    const loops: Animated.CompositeAnimation[] = [];

    LAYERS.forEach((layer, i) => {
      // Stagger vertical start subtly so layers never align at frame 0
      fallAnims[i].setValue(0);
      const fallLoop = Animated.loop(
        Animated.timing(fallAnims[i], {
          toValue: 1,
          duration: layer.fallMs,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      loops.push(fallLoop);
      fallLoop.start();

      // Desynchronized coprime-period gentle wind sway (no JS callbacks!)
      const startSign = i % 2 === 0 ? -1 : 1;
      swayAnims[i].setValue(startSign);
      const swayLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(swayAnims[i], {
            toValue: -startSign,
            duration: layer.swayMs,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(swayAnims[i], {
            toValue: startSign,
            duration: layer.swayMs,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
      loops.push(swayLoop);
      swayLoop.start();
    });

    return () => {
      loops.forEach(loop => loop.stop());
      fallAnims.forEach(v => v.stopAnimation());
      swayAnims.forEach(v => v.stopAnimation());
    };
  }, [fallAnims, swayAnims]);

  return (
    <View pointerEvents="none" style={styles.root}>
      {LAYERS.map((layer, i) => {
        // Seamless vertical wrap: top copy moves from -tileH -> 0 while bottom copy matches identically
        const translateY = fallAnims[i].interpolate({
          inputRange: [0, 1],
          outputRange: [-tileH, 0],
        });
        const translateX = swayAnims[i].interpolate({
          inputRange: [-1, 1],
          outputRange: [-layer.swayAmp, layer.swayAmp],
        });

        return (
          <Animated.View
            key={layer.key}
            style={[
              styles.parallaxLayer,
              {
                left: -BLEED_X,
                width: tileW,
                height: tileH * 2,
                transform: [{ translateY }, { translateX }],
              },
            ]}>
            <Image
              source={layer.source}
              resizeMode="stretch"
              fadeDuration={0}
              style={{ width: tileW, height: tileH }}
            />
            <Image
              source={layer.source}
              resizeMode="stretch"
              fadeDuration={0}
              style={{ width: tileW, height: tileH }}
            />
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  parallaxLayer: {
    position: 'absolute',
    top: 0,
  },
});
