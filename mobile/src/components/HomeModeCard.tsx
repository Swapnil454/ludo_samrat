import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';

const SNOW_CAP = require('../assets/home/sprites/card_snow_top.webp');
const SPRITE_GLOBE = require('../assets/home/sprites/sprite_globe.webp');
const SPRITE_PHONE = require('../assets/home/sprites/sprite_phone_gold.webp');
const SPRITE_SWORD = require('../assets/home/sprites/sprite_sword.webp');
const SPRITE_HEARTS = require('../assets/home/sprites/sprite_hearts.webp');
const SPRITE_PAWN_G = require('../assets/home/sprites/sprite_pawn_green.webp');
const SPRITE_PAWN_B = require('../assets/home/sprites/sprite_pawn_blue.webp');
const SPRITE_PAWN_Y = require('../assets/home/sprites/sprite_pawn_yellow.webp');
const SPRITE_PAWN_R = require('../assets/home/sprites/sprite_pawn_red.webp');
const SPRITE_VS_PHONE = require('../assets/home/sprites/sprite_vs_phone.webp');
const SPRITE_PASSPLAY = require('../assets/home/sprites/sprite_passplay.webp');

export type HomeCardVariant = 'online' | 'teamup' | 'friends' | 'computer' | 'passnplay';

interface HomeModeCardProps {
  variant: HomeCardVariant;
  label: string;
  width: number;
  height: number;
  wide?: boolean;
  onPress: () => void;
}

/**
 * Multi-shaped stepped royal Ludo King card (NOT a flat square!):
 * - Upper snow-capped glossy sapphire panel (89% width) with curved snowy top rim
 * - Wider chunky rounded glossy golden bottom banner bar (100% width) wrapping beneath
 * - 3D hero artwork (rotating Globe, vibrating Talwar + 4 pawns, beating ruby Hearts,
 *   3D VS phone, 3D Pass & Play figurines) pops cleanly OUT above the snow edge!
 * - Crisp live translated white-on-gold outlined typography supporting ALL 15 languages.
 */
export function HomeModeCard({
  variant,
  label,
  width,
  height,
  wide = false,
  onPress,
}: HomeModeCardProps) {
  const anim = useRef(new Animated.Value(0)).current;
  const beat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let beatLoop: Animated.CompositeAnimation | null = null;

    if (variant === 'online') {
      anim.setValue(0);
      loop = Animated.loop(
        Animated.timing(anim, {
          toValue: 1,
          duration: 16000,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      loop.start();
    } else if (variant === 'teamup') {
      // Crisp periodic heroic vibration on the royal talwar (sword)
      anim.setValue(0);
      loop = Animated.loop(
        Animated.sequence([
          Animated.delay(1300),
          Animated.timing(anim, { toValue: 1, duration: 65, useNativeDriver: true }),
          Animated.timing(anim, { toValue: -1, duration: 65, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.75, duration: 60, useNativeDriver: true }),
          Animated.timing(anim, { toValue: -0.75, duration: 60, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: 65, useNativeDriver: true }),
        ]),
      );
      loop.start();

      beatLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(beat, {
            toValue: 1,
            duration: 1350,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(beat, {
            toValue: 0,
            duration: 1350,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
      beatLoop.start();
    } else if (variant === 'friends') {
      // Double-heartbeat + subtle shake/vibrate on glossy ruby hearts
      beat.setValue(0);
      beatLoop = Animated.loop(
        Animated.sequence([
          Animated.delay(1100),
          Animated.timing(beat, { toValue: 1, duration: 105, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(beat, { toValue: 0.25, duration: 95, useNativeDriver: true }),
          Animated.timing(beat, { toValue: 0.88, duration: 105, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(beat, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]),
      );
      beatLoop.start();
    } else {
      beat.setValue(0);
      beatLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(beat, {
            toValue: 1,
            duration: variant === 'computer' ? 1600 : 1950,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(beat, {
            toValue: 0,
            duration: variant === 'computer' ? 1600 : 1950,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
      beatLoop.start();
    }

    return () => {
      loop?.stop();
      beatLoop?.stop();
      anim.stopAnimation();
      beat.stopAnimation();
    };
  }, [anim, beat, variant]);

  // Single seamless card frame:
  // Exact same gold border on ALL 4 sides; inner height = height - 4 (2px top + 2px bottom border).
  const borderW = 2;
  const innerH = height - borderW * 2;
  const popTop = wide ? 6 : 14;
  const barH = Math.round(innerH * (wide ? 0.31 : 0.33));
  const upperH = innerH - barH;
  const upperW = width;

  const globeSize = Math.round(Math.min(width * 0.56, upperH * 1.16));
  const phoneW = Math.round(width * 0.175);
  const phoneH = Math.round(phoneW * (205 / 110));

  const globeRotate = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const swordRot = anim.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-8deg', '8deg'],
  });
  const swordTx = anim.interpolate({
    inputRange: [-1, 1],
    outputRange: [-2.4, 2.4],
  });
  const pawnLift = beat.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -3.5],
  });
  const heartScale = beat.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.15],
  });
  const heartTilt = beat.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['0deg', '-5deg', '3deg'],
  });
  const gentleY = beat.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -3.5],
  });

  const artLayerBottom = borderW + barH; // sits strictly flush RIGHT above the yellow label space!

  const renderPopArtwork = () => {
    switch (variant) {
      case 'online':
        return (
          <View pointerEvents="none" style={[styles.artLayer, { top: 0, bottom: artLayerBottom }]}>
            {/* Subtle golden dotted signal arc connecting the phones behind the globe */}
            <View
              style={[
                styles.signalArc,
                {
                  width: upperW * 0.62,
                  height: upperH * 0.28,
                  bottom: 6,
                },
              ]}
            />
            <Image
              source={SPRITE_PHONE}
              resizeMode="contain"
              style={[
                styles.sidePhoneLeft,
                { width: phoneW, height: phoneH, left: width * 0.06, bottom: 1 },
              ]}
            />
            <Animated.Image
              source={SPRITE_GLOBE}
              resizeMode="contain"
              style={{
                width: globeSize,
                height: globeSize,
                marginBottom: 2,
                transform: [{ rotate: globeRotate }],
                zIndex: 5,
              }}
            />
            <Image
              source={SPRITE_PHONE}
              resizeMode="contain"
              style={[
                styles.sidePhoneRight,
                { width: phoneW, height: phoneH, right: width * 0.06, bottom: 1 },
              ]}
            />
          </View>
        );

      case 'teamup': {
        const pawnW = Math.round(upperW * 0.19);
        const pawnH = Math.round(pawnW * 1.56);
        const swordH = Math.round(upperH * 1.22);
        const swordW = Math.round(swordH * (96 / 257));
        return (
          <View pointerEvents="none" style={[styles.artLayer, { top: 0, bottom: artLayerBottom }]}>
            <Animated.Image
              source={SPRITE_PAWN_G}
              resizeMode="contain"
              style={{
                position: 'absolute',
                left: width * 0.07,
                bottom: 1,
                width: pawnW,
                height: pawnH,
                transform: [{ translateY: pawnLift }],
              }}
            />
            <Animated.Image
              source={SPRITE_PAWN_B}
              resizeMode="contain"
              style={{
                position: 'absolute',
                left: width * 0.22,
                bottom: 6,
                width: pawnW * 0.9,
                height: pawnH * 0.9,
                transform: [{ translateY: Animated.multiply(pawnLift, -0.75) }],
              }}
            />
            <Animated.Image
              source={SPRITE_PAWN_Y}
              resizeMode="contain"
              style={{
                position: 'absolute',
                right: width * 0.22,
                bottom: 6,
                width: pawnW * 0.9,
                height: pawnH * 0.9,
                transform: [{ translateY: Animated.multiply(pawnLift, -0.75) }],
              }}
            />
            <Animated.Image
              source={SPRITE_PAWN_R}
              resizeMode="contain"
              style={{
                position: 'absolute',
                right: width * 0.07,
                bottom: 1,
                width: pawnW,
                height: pawnH,
                transform: [{ translateY: pawnLift }],
              }}
            />
            <Animated.Image
              source={SPRITE_SWORD}
              resizeMode="contain"
              style={{
                width: swordW,
                height: swordH,
                marginBottom: 0,
                zIndex: 8,
                transform: [{ translateX: swordTx }, { rotate: swordRot }],
              }}
            />
          </View>
        );
      }

      case 'friends': {
        const heartsW = Math.round(upperW * 0.54);
        const heartsH = Math.round(heartsW * (114 / 160));
        return (
          <View pointerEvents="none" style={[styles.artLayer, { top: 0, bottom: artLayerBottom }]}>
            <View
              style={[
                styles.signalArc,
                {
                  width: upperW * 0.62,
                  height: upperH * 0.28,
                  bottom: 5,
                },
              ]}
            />
            <Image
              source={SPRITE_PHONE}
              resizeMode="contain"
              style={[
                styles.sidePhoneLeft,
                { width: phoneW, height: phoneH, left: width * 0.06, bottom: 1 },
              ]}
            />
            <Animated.Image
              source={SPRITE_HEARTS}
              resizeMode="contain"
              style={{
                width: heartsW,
                height: heartsH,
                marginBottom: 6,
                zIndex: 8,
                transform: [{ scale: heartScale }, { rotate: heartTilt }],
              }}
            />
            <Image
              source={SPRITE_PHONE}
              resizeMode="contain"
              style={[
                styles.sidePhoneRight,
                { width: phoneW, height: phoneH, right: width * 0.06, bottom: 1 },
              ]}
            />
          </View>
        );
      }

      case 'computer': {
        const vsH = Math.round(upperH * 0.96);
        const vsW = Math.round(vsH * (119 / 146));
        return (
          <View pointerEvents="none" style={[styles.artLayer, { top: 0, bottom: artLayerBottom }]}>
            <Animated.Image
              source={SPRITE_VS_PHONE}
              resizeMode="contain"
              style={{
                width: vsW,
                height: vsH,
                marginBottom: 1,
                zIndex: 6,
                transform: [{ translateY: gentleY }],
              }}
            />
          </View>
        );
      }

      case 'passnplay': {
        const ppW = Math.round(upperW * 0.78);
        const ppH = Math.round(ppW * (124 / 209));
        return (
          <View pointerEvents="none" style={[styles.artLayer, { top: 0, bottom: artLayerBottom }]}>
            <Animated.Image
              source={SPRITE_PASSPLAY}
              resizeMode="contain"
              style={{
                width: ppW,
                height: Math.min(ppH, Math.round(upperH * 0.96)),
                marginBottom: 1,
                zIndex: 6,
                transform: [{ translateY: gentleY }],
              }}
            />
          </View>
        );
      }
    }
  };

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.outerWrap,
        { width, height: height + popTop },
        pressed && styles.pressed,
      ]}>
      {/* Single Seamless Card Frame (ONE clean outer border — sapphire upper + darker golden label space) */}
      <View style={[styles.cardShell, { width, height }]}>
        {/* Upper Glossy Sapphire Sky Area */}
        <View style={[styles.upperFill, { height: upperH }]}>
          <View pointerEvents="none" style={styles.upperGlossArc} />
          <View pointerEvents="none" style={styles.upperInnerGlow} />
        </View>

        {/* Slightly Darker Rich Golden-Amber Label Space (no separate lane box or extra border!) */}
        <View style={[styles.lowerGoldFill, { height: barH }]}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.56}
            style={[styles.barLabel, wide && styles.barLabelWide]}>
            {label}
          </Text>
        </View>
      </View>

      {/* Shared Puffy Winter Snow Bank Draped Across Top Edge */}
      <Image
        pointerEvents="none"
        source={SNOW_CAP}
        resizeMode="stretch"
        style={[
          styles.snowCap,
          {
            width: upperW + 6,
            height: Math.round((upperW + 6) * (92 / 440)),
            bottom: height - Math.round((upperW + 6) * (92 / 440)) * 0.68,
          },
        ]}
      />

      {/* 3D Pop-Out Hero Artwork (rises cleanly ABOVE the snow rim!) */}
      {renderPopArtwork()}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  pressed: {
    opacity: 0.93,
    transform: [{ scale: 0.96 }],
  },
  cardShell: {
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#EBB726',
    overflow: 'hidden',
    backgroundColor: '#F0B61A',
    shadowColor: '#000',
    shadowOpacity: 0.56,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  upperFill: {
    width: '100%',
    backgroundColor: '#0C4AA8',
    position: 'relative',
    overflow: 'hidden',
  },
  upperGlossArc: {
    position: 'absolute',
    top: 0,
    left: -10,
    right: -10,
    height: '58%',
    backgroundColor: 'rgba(130, 204, 255, 0.22)',
    borderBottomLeftRadius: 56,
    borderBottomRightRadius: 56,
  },
  upperInnerGlow: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: '8%',
    width: '68%',
    height: '66%',
    borderRadius: 999,
    backgroundColor: 'rgba(90, 182, 255, 0.20)',
  },
  lowerGoldFill: {
    width: '100%',
    backgroundColor: '#F0B61A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingTop: 0,
    paddingBottom: 0,
  },
  snowCap: {
    position: 'absolute',
    zIndex: 4,
  },
  artLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  signalArc: {
    position: 'absolute',
    borderBottomWidth: 2,
    borderStyle: 'dotted',
    borderColor: 'rgba(255, 224, 102, 0.85)',
    borderBottomLeftRadius: 999,
    borderBottomRightRadius: 999,
    zIndex: 1,
  },
  sidePhoneLeft: {
    position: 'absolute',
    transform: [{ rotate: '-18deg' }],
    zIndex: 3,
  },
  sidePhoneRight: {
    position: 'absolute',
    transform: [{ rotate: '18deg' }],
    zIndex: 3,
  },
  barLabel: {
    color: '#FFFDF5',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.35,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
    textShadowColor: '#4A1D00',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 2.5,
  },
  barLabelWide: {
    fontSize: 12.5,
    letterSpacing: 0.35,
  },
});
