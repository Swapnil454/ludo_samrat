import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

const GIFT_BOX_HOME = require('../assets/gift/gift_box_home_3d.webp');

interface DailyGiftHomeTileProps {
  label: string;
  subLabel?: string;
  ready: boolean;
  onPress: () => void;
}

/**
 * Compact 3D Purple Gift Box Home Icon (replaces static coin bag in bottom-left slot).
 * - When claimable (24h cooldown elapsed): plays a playful periodic wiggle + hop loop
 *   on pure GPU native-driver transforms with a bright green ready dot.
 * - When on cooldown: sits calm and still with a muted timer/label underneath.
 */
export function DailyGiftHomeTile({ label, subLabel, ready, onPress }: DailyGiftHomeTileProps) {
  const rotAnim = useRef(new Animated.Value(0)).current;
  const hopAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!ready) {
      rotAnim.stopAnimation();
      hopAnim.stopAnimation();
      scaleAnim.stopAnimation();
      glowAnim.stopAnimation();
      rotAnim.setValue(0);
      hopAnim.setValue(0);
      scaleAnim.setValue(1);
      glowAnim.setValue(0);
      return;
    }

    const shakeLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1850),
        Animated.parallel([
          Animated.sequence([
            Animated.timing(hopAnim, {
              toValue: -6,
              duration: 110,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(hopAnim, {
              toValue: 0,
              duration: 140,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(hopAnim, {
              toValue: -3,
              duration: 90,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(hopAnim, {
              toValue: 0,
              duration: 120,
              easing: Easing.in(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(scaleAnim, { toValue: 1.09, duration: 100, useNativeDriver: true }),
            Animated.timing(scaleAnim, { toValue: 0.98, duration: 90, useNativeDriver: true }),
            Animated.timing(scaleAnim, { toValue: 1.06, duration: 90, useNativeDriver: true }),
            Animated.timing(scaleAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
          ]),
          Animated.sequence([
            Animated.timing(rotAnim, { toValue: -1, duration: 70, useNativeDriver: true }),
            Animated.timing(rotAnim, { toValue: 1, duration: 85, useNativeDriver: true }),
            Animated.timing(rotAnim, { toValue: -0.78, duration: 80, useNativeDriver: true }),
            Animated.timing(rotAnim, { toValue: 0.72, duration: 75, useNativeDriver: true }),
            Animated.timing(rotAnim, { toValue: -0.38, duration: 70, useNativeDriver: true }),
            Animated.timing(rotAnim, { toValue: 0, duration: 80, useNativeDriver: true }),
          ]),
          Animated.sequence([
            Animated.timing(glowAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
            Animated.timing(glowAnim, { toValue: 0, duration: 360, useNativeDriver: true }),
          ]),
        ]),
      ]),
    );
    shakeLoop.start();
    return () => shakeLoop.stop();
  }, [ready, rotAnim, hopAnim, scaleAnim, glowAnim]);

  const tiltDeg = rotAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-13deg', '13deg'],
  });

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.wrap, pressed && styles.pressed]}>
      <View style={styles.stage}>
        {ready ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.readyGlow,
              {
                opacity: glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.72] }),
                transform: [{ scale: glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.25] }) }],
              },
            ]}
          />
        ) : null}

        <Animated.Image
          source={GIFT_BOX_HOME}
          resizeMode="contain"
          style={[
            styles.boxImg,
            !ready && styles.boxCooldown,
            {
              transform: [
                { translateY: hopAnim },
                { rotate: tiltDeg },
                { scale: scaleAnim },
              ],
            },
          ]}
        />

        {ready ? <View style={styles.readyDot} /> : null}
      </View>

      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        style={[styles.label, !ready && styles.labelMuted]}>
        {subLabel ?? label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 58, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.92 }], opacity: 0.9 },
  stage: {
    width: 54,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  readyGlow: {
    position: 'absolute',
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FDE047',
  },
  boxImg: {
    width: 52,
    height: 52,
  },
  boxCooldown: {
    opacity: 0.82,
  },
  readyDot: {
    position: 'absolute',
    top: 2,
    right: 3,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22C55E',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  label: {
    marginTop: 1,
    color: '#FFE066',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.35,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  labelMuted: {
    color: '#D8C7FF',
  },
});
