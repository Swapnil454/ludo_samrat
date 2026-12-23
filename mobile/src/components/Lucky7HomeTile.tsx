import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet } from 'react-native';

const BUCKET_BACK = require('../assets/lucky7/l7_bucket_back.webp');
const BUCKET_FRONT = require('../assets/lucky7/l7_bucket_front.webp');
const DIE_6 = require('../assets/lucky7/die_6.webp');
const DIE_1 = require('../assets/lucky7/die_1.webp');
const GOLD_SEVEN = require('../assets/lucky7/l7_seven.webp');

interface Lucky7HomeTileProps {
  onPress: () => void;
}

/**
 * Compact floating 3D Lucky 7 Dice Bucket (NO square bg, NO ring):
 * - Calm, rhythmic pop-bounce cycle with a natural resting interval between bounces
 * - True 5-layer depth: bucket back -> bouncing 3D dice + sculpted gold '7' -> glossy ruby front
 */
export function Lucky7HomeTile({ onPress }: Lucky7HomeTileProps) {
  const dieLeftY = useRef(new Animated.Value(0)).current;
  const dieLeftS = useRef(new Animated.Value(1)).current;
  const dieRightY = useRef(new Animated.Value(0)).current;
  const dieRightS = useRef(new Animated.Value(1)).current;
  const sevenY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loopLeft = Animated.loop(
      Animated.sequence([
        Animated.delay(900),
        Animated.parallel([
          Animated.timing(dieLeftY, {
            toValue: -12,
            duration: 380,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(dieLeftS, {
            toValue: 1.1,
            duration: 380,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(dieLeftY, {
            toValue: 0,
            duration: 500,
            easing: Easing.bounce,
            useNativeDriver: true,
          }),
          Animated.timing(dieLeftS, {
            toValue: 1,
            duration: 420,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        // Clean calm resting interval before next pop
        Animated.delay(1750),
      ]),
    );

    const loopRight = Animated.loop(
      Animated.sequence([
        Animated.delay(1180),
        Animated.parallel([
          Animated.timing(dieRightY, {
            toValue: -11.5,
            duration: 370,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(dieRightS, {
            toValue: 1.1,
            duration: 370,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(dieRightY, {
            toValue: 0,
            duration: 490,
            easing: Easing.bounce,
            useNativeDriver: true,
          }),
          Animated.timing(dieRightS, {
            toValue: 1,
            duration: 410,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.delay(1480),
      ]),
    );

    const loopSeven = Animated.loop(
      Animated.sequence([
        Animated.timing(sevenY, {
          toValue: -3.5,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(sevenY, {
          toValue: 0.5,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    loopLeft.start();
    loopRight.start();
    loopSeven.start();

    return () => {
      loopLeft.stop();
      loopRight.stop();
      loopSeven.stop();
      dieLeftY.stopAnimation();
      dieLeftS.stopAnimation();
      dieRightY.stopAnimation();
      dieRightS.stopAnimation();
      sevenY.stopAnimation();
    };
  }, [dieLeftS, dieLeftY, dieRightS, dieRightY, sevenY]);

  const leftTilt = dieLeftY.interpolate({
    inputRange: [-12, 0],
    outputRange: ['-20deg', '-10deg'],
  });
  const rightTilt = dieRightY.interpolate({
    inputRange: [-11.5, 0],
    outputRange: ['20deg', '10deg'],
  });

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel="Lucky 7"
      style={({ pressed }) => [styles.floatWrap, pressed && styles.pressed]}>
      <Image source={BUCKET_BACK} resizeMode="contain" style={styles.bucketBack} />

      <Animated.Image
        source={DIE_6}
        resizeMode="contain"
        style={[
          styles.dieLeft,
          {
            transform: [
              { translateY: dieLeftY },
              { rotate: leftTilt },
              { scale: dieLeftS },
            ],
          },
        ]}
      />

      <Animated.Image
        source={DIE_1}
        resizeMode="contain"
        style={[
          styles.dieRight,
          {
            transform: [
              { translateY: dieRightY },
              { rotate: rightTilt },
              { scale: dieRightS },
            ],
          },
        ]}
      />

      <Animated.Image
        source={GOLD_SEVEN}
        resizeMode="contain"
        style={[styles.seven, { transform: [{ translateY: sevenY }] }]}
      />

      <Image source={BUCKET_FRONT} resizeMode="contain" style={styles.bucketFront} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  floatWrap: {
    width: 54,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    backgroundColor: 'transparent',
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.92 }],
  },
  bucketBack: {
    position: 'absolute',
    bottom: 0,
    width: 46,
    height: 31,
    zIndex: 1,
  },
  dieLeft: {
    position: 'absolute',
    left: 4,
    bottom: 18,
    width: 21,
    height: 21,
    zIndex: 2,
  },
  dieRight: {
    position: 'absolute',
    right: 4,
    bottom: 18,
    width: 21,
    height: 21,
    zIndex: 2,
  },
  seven: {
    position: 'absolute',
    bottom: 15,
    width: 27,
    height: 37,
    zIndex: 3,
  },
  bucketFront: {
    position: 'absolute',
    bottom: 0,
    width: 46,
    height: 31,
    zIndex: 4,
  },
});
