import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';

const LUCKY_DISC = require('../assets/spin/lucky_disc_v2.webp');
const LUCKY_BEZEL = require('../assets/spin/lucky_bezel_v2.webp');
const LUCKY_HUB = require('../assets/spin/lucky_hub_dice.webp');
const COINS_STACK = require('../assets/spin/spin_coins_stack.webp');

interface SpinWheelHomeTileProps {
  label: string;
  ready: boolean;
  onPress: () => void;
}

/**
 * Compact 3D Live-Rotating Home Spin Wheel Icon matching the v2 8-slice Lucky Spin wheel.
 * Bezel & top ruby-pink pointer stay rigidly fixed while only the disc rotates on GPU.
 */
export function SpinWheelHomeTile({ label, ready, onPress }: SpinWheelHomeTileProps) {
  const spinAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 10500,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    spinLoop.start();
    return () => spinLoop.stop();
  }, [spinAnim]);

  const wheelRot = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.wrap, pressed && styles.pressed]}>
      <View style={styles.stage}>
        <Animated.Image
          renderToHardwareTextureAndroid
          source={LUCKY_DISC}
          resizeMode="contain"
          style={[styles.disc, { transform: [{ rotate: wheelRot }] }]}
        />
        <Image source={LUCKY_BEZEL} resizeMode="contain" style={styles.bezel} />
        <Image source={LUCKY_HUB} resizeMode="contain" style={styles.hub} />
        <Image source={COINS_STACK} resizeMode="contain" style={styles.coins} />
        {ready ? <View style={styles.readyDot} /> : null}
      </View>

      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 58, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.93 }], opacity: 0.9 },
  stage: {
    width: 54,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  disc: { position: 'absolute', top: 4.5, width: 41, height: 41 },
  bezel: { position: 'absolute', top: -0.5, width: 50, height: 50 },
  hub: { position: 'absolute', top: 16, width: 17.5, height: 17.5 },
  coins: { position: 'absolute', bottom: -3, width: 29, height: 23 },
  readyDot: {
    position: 'absolute',
    top: 2,
    right: 2,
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
    letterSpacing: 0.4,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
