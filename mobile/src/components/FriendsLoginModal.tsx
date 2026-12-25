import React, { useMemo } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../i18n/I18nContext';

const PANEL_BLUE_BG = require('../assets/themes/panel_online_royal_bg.webp');
const DIE_BLUE = require('../assets/themes/die_3d_blue_6.webp');
const DIE_RED = require('../assets/themes/die_3d_red_6.webp');
const TOP_GEM = require('../assets/home/top_gem_sparkle.webp');
const ICON_DOUBLE_HEART = require('../assets/themes/icon_double_heart.webp');
const ICON_GOOGLE_G = require('../assets/themes/icon_google_g.webp');
const ICON_PLAY_GAMES = require('../assets/themes/icon_play_games.webp');

interface FriendsLoginModalProps {
  visible: boolean;
  onClose: () => void;
  onFacebookPress: () => void;
  onGooglePress: () => void;
  onPlayGamesPress: () => void;
}

/**
 * Exact Friends Login modal matching reference media_1798202287896_f3956184.jpg:
 * - Crimson-red gold-trimmed ribbon banner ("LOG IN TO PLAY") + red circular X close button
 * - Vibrant royal-blue gold-bordered card with floating cute blue & red 3D dice characters,
 *   "Hi" speech bubble, overlapping red hearts + linked golden phones + "FRIENDS" emblem,
 *   and sparkling blue diamond clusters
 * - Facebook (blue), Sign in with Google (white), and Play Games (white) buttons
 */
export function FriendsLoginModal({
  visible,
  onClose,
  onFacebookPress,
  onGooglePress,
  onPlayGamesPress,
}: FriendsLoginModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        ribbon: 'प्रवेशासाठी लॉग इन करा',
        facebook: 'फेसबुक सह लॉगिन करा',
        google: 'Sign in with Google',
        playGames: 'Play Games',
      };
    }
    if (lang === 'hi') {
      return {
        ribbon: 'खेलने के लिए लॉग इन करें',
        facebook: 'फेसबुक से लॉगिन करें',
        google: 'Sign in with Google',
        playGames: 'Play Games',
      };
    }
    return {
      ribbon: 'LOG IN TO PLAY',
      facebook: 'Login with Facebook',
      google: 'Sign in with Google',
      playGames: 'Play Games',
    };
  }, [lang]);

  const cardW = Math.min(screenW - 38, 336);

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top, 20), paddingBottom: Math.max(insets.bottom, 20) },
        ]}>
        <View style={styles.wrap}>
          {/* Crimson Gold-Trimmed Top Ribbon Banner */}
          <View style={[styles.ribbonWrap, { width: cardW + 30 }]}>
            <View style={[styles.ribbonTail, styles.ribbonTailLeft]} />
            <View style={[styles.ribbonTail, styles.ribbonTailRight]} />
            <View style={styles.ribbonMain}>
              <View pointerEvents="none" style={styles.ribbonGloss} />
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.ribbonTxt}>
                {labels.ribbon}
              </Text>
            </View>
            {/* Red Circular X Close Button */}
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityLabel="Close"
              style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}>
              <Text style={styles.closeTxt}>✕</Text>
            </Pressable>
          </View>

          {/* Main Royal Sapphire Gold-Bordered Card */}
          <View style={[styles.card, { width: cardW }]}>
            <Image pointerEvents="none" source={PANEL_BLUE_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />

            {/* Hero Illustration Stage */}
            <View style={styles.heroStage}>
              {/* Soft radiant glow behind FRIENDS plaque */}
              <View pointerEvents="none" style={styles.heroGlow} />

              {/* Left Floating Blue Die Character with tiny red cap */}
              <View style={styles.dieCharLeft}>
                <View style={styles.capDome} />
                <View style={styles.capBrim} />
                <Image source={DIE_BLUE} resizeMode="contain" fadeDuration={0} style={styles.dieCharImg} />
                <View style={styles.cuteFace}>
                  <View style={styles.cuteEye} />
                  <View style={styles.cuteEye} />
                </View>
                <View style={styles.cuteSmile} />
              </View>

              {/* Right Floating Red Die Character + "Hi" Bubble */}
              <View style={styles.dieCharRight}>
                <View style={styles.hiBubble}>
                  <Text style={styles.hiTxt}>Hi</Text>
                </View>
                <View style={styles.partyHat} />
                <Image source={DIE_RED} resizeMode="contain" fadeDuration={0} style={styles.dieCharImg} />
                <View style={styles.cuteFace}>
                  <View style={styles.cuteEye} />
                  <View style={styles.cuteEye} />
                </View>
                <View style={styles.cuteSmile} />
              </View>

              {/* Center FRIENDS Plaque with Linked Phones & Glossy 3D Hearts */}
              <View style={styles.friendsBadge}>
                <Image source={ICON_DOUBLE_HEART} resizeMode="contain" fadeDuration={0} style={styles.heartsImg} />
                <View style={styles.phonesRow}>
                  <View style={[styles.miniPhone, { transform: [{ rotate: '-10deg' }] }]} />
                  <Text style={styles.linkDots}>• • • •</Text>
                  <View style={[styles.miniPhone, { transform: [{ rotate: '10deg' }] }]} />
                </View>
                <View style={styles.friendsBanner}>
                  <Text style={styles.friendsTxt}>FRIENDS</Text>
                </View>
              </View>

              {/* Sparkling Blue Diamond Clusters */}
              <Image source={TOP_GEM} resizeMode="contain" fadeDuration={0} style={[styles.gem, { left: 18, bottom: 2, width: 32, height: 32, transform: [{ rotate: '-16deg' }] }]} />
              <Image source={TOP_GEM} resizeMode="contain" fadeDuration={0} style={[styles.gem, { left: 42, bottom: -4, width: 26, height: 26, transform: [{ rotate: '12deg' }] }]} />
              <Image source={TOP_GEM} resizeMode="contain" fadeDuration={0} style={[styles.gem, { right: 18, bottom: 2, width: 32, height: 32, transform: [{ rotate: '18deg' }] }]} />
              <Image source={TOP_GEM} resizeMode="contain" fadeDuration={0} style={[styles.gem, { right: 44, bottom: -4, width: 26, height: 26, transform: [{ rotate: '-14deg' }] }]} />
              <Image source={TOP_GEM} resizeMode="contain" fadeDuration={0} style={[styles.gem, { left: 26, top: 68, width: 20, height: 20, transform: [{ rotate: '-28deg' }] }]} />
              <Image source={TOP_GEM} resizeMode="contain" fadeDuration={0} style={[styles.gem, { right: 26, top: 72, width: 20, height: 20, transform: [{ rotate: '24deg' }] }]} />
            </View>

            {/* 3 Login Buttons */}
            <View style={styles.btnsCol}>
              {/* Facebook Login */}
              <Pressable
                onPress={onFacebookPress}
                style={({ pressed }) => [styles.loginBtn, styles.fbBtn, pressed && styles.pressed]}>
                <View style={styles.fbIconBox}>
                  <Text style={styles.fbIconTxt}>f</Text>
                </View>
                <Text numberOfLines={1} style={styles.fbBtnTxt}>
                  {labels.facebook}
                </Text>
              </Pressable>

              {/* Sign in with Google */}
              <Pressable
                onPress={onGooglePress}
                style={({ pressed }) => [styles.loginBtn, styles.whiteBtn, pressed && styles.pressed]}>
                <View style={styles.googleIconWrap}>
                  <Image source={ICON_GOOGLE_G} resizeMode="contain" fadeDuration={0} style={styles.loginIconImg} />
                </View>
                <Text numberOfLines={1} style={styles.whiteBtnTxt}>
                  {labels.google}
                </Text>
              </Pressable>

              {/* Play Games */}
              <Pressable
                onPress={onPlayGamesPress}
                style={({ pressed }) => [styles.loginBtn, styles.whiteBtn, pressed && styles.pressed]}>
                <View style={styles.playGamesIcon}>
                  <Image source={ICON_PLAY_GAMES} resizeMode="contain" fadeDuration={0} style={styles.playGamesImg} />
                </View>
                <Text numberOfLines={1} style={styles.whiteBtnTxt}>
                  {labels.playGames}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2, 8, 22, 0.86)', alignItems: 'center', justifyContent: 'center' },
  wrap: { alignItems: 'center', position: 'relative' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.96 }] },

  ribbonWrap: {
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: -14,
    zIndex: 10,
    position: 'relative',
  },
  ribbonTail: {
    position: 'absolute',
    bottom: 2,
    width: 28,
    height: 30,
    backgroundColor: '#8B0F1A',
    borderWidth: 1.8,
    borderColor: '#F5C842',
    zIndex: -1,
  },
  ribbonTailLeft: { left: 2, transform: [{ skewY: '-14deg' }], borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
  ribbonTailRight: { right: 2, transform: [{ skewY: '14deg' }], borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  ribbonMain: {
    width: '88%',
    height: 44,
    borderRadius: 12,
    backgroundColor: '#B91C22',
    borderWidth: 2.2,
    borderColor: '#F6C846',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    overflow: 'hidden',
    elevation: 12,
  },
  ribbonGloss: { position: 'absolute', top: 2, left: 10, right: 10, height: '42%', borderRadius: 8, backgroundColor: 'rgba(255, 190, 190, 0.22)' },
  ribbonTxt: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.4,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  closeBtn: {
    position: 'absolute',
    right: 6,
    top: -10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#DC2626',
    borderWidth: 2.4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 14,
    zIndex: 20,
  },
  closeTxt: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', includeFontPadding: false },

  card: {
    borderLeftWidth: 2.2,
    borderRightWidth: 2.2,
    borderBottomWidth: 2.2,
    borderColor: '#F6C846',
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    paddingTop: 28,
    paddingBottom: 24,
    paddingHorizontal: 22,
    overflow: 'hidden',
    elevation: 10,
  },
  bgFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },

  heroStage: { width: '100%', height: 186, alignItems: 'center', justifyContent: 'center', position: 'relative', marginBottom: 18 },
  heroGlow: { position: 'absolute', width: 180, height: 150, borderRadius: 90, backgroundColor: 'rgba(96, 196, 255, 0.24)' },

  dieCharLeft: { position: 'absolute', left: 10, top: 20, alignItems: 'center', transform: [{ rotate: '-10deg' }] },
  dieCharRight: { position: 'absolute', right: 8, top: 34, alignItems: 'center', transform: [{ rotate: '9deg' }] },
  dieCharImg: { width: 56, height: 56 },
  capDome: { width: 34, height: 16, borderTopLeftRadius: 16, borderTopRightRadius: 16, backgroundColor: '#EF4444', marginBottom: -6, zIndex: 2 },
  capBrim: { width: 42, height: 5, borderRadius: 3, backgroundColor: '#B91C1C', marginBottom: -4, zIndex: 3 },
  partyHat: {
    width: 0,
    height: 0,
    borderLeftWidth: 11,
    borderRightWidth: 11,
    borderBottomWidth: 22,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#14B8A6',
    marginBottom: -6,
    zIndex: 2,
  },
  hiBubble: {
    position: 'absolute',
    top: -36,
    left: -16,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    elevation: 4,
    zIndex: 5,
  },
  hiTxt: { color: '#1E293B', fontSize: 13, fontWeight: '900', includeFontPadding: false },
  cuteFace: { position: 'absolute', top: 24, flexDirection: 'row', gap: 12, zIndex: 4 },
  cuteEye: { width: 6, height: 7, borderRadius: 3.5, backgroundColor: '#0F172A' },
  cuteSmile: { position: 'absolute', top: 34, width: 12, height: 6, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, backgroundColor: '#7F1D1D', zIndex: 4 },

  friendsBadge: {
    width: 114,
    backgroundColor: '#0A4EA8',
    borderWidth: 2.5,
    borderColor: '#F6C846',
    borderRadius: 14,
    paddingTop: 12,
    paddingBottom: 6,
    alignItems: 'center',
    marginTop: 42,
    elevation: 10,
    zIndex: 6,
  },
  heartsImg: { position: 'absolute', top: -24, width: 48, height: 48 },
  phonesRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginVertical: 4 },
  miniPhone: { width: 20, height: 28, borderRadius: 4, backgroundColor: '#F5B82E', borderWidth: 1.5, borderColor: '#FFF0A6' },
  linkDots: { color: '#FFE066', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  friendsBanner: { backgroundColor: '#F5B82E', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 2, marginTop: 2 },
  friendsTxt: { color: '#0A254E', fontSize: 13, fontWeight: '900', letterSpacing: 0.6, includeFontPadding: false },
  gem: { position: 'absolute', zIndex: 7 },

  btnsCol: { width: '100%', gap: 12 },
  loginBtn: {
    width: '100%',
    height: 44,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    elevation: 5,
  },
  fbBtn: { backgroundColor: '#1877F2' },
  fbIconBox: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  fbIconTxt: { color: '#1877F2', fontSize: 19, fontWeight: '900', marginTop: 2, includeFontPadding: false },
  fbBtnTxt: { flex: 1, textAlign: 'center', color: '#FFFFFF', fontSize: 14, fontWeight: '800', paddingRight: 18 },

  whiteBtn: { backgroundColor: '#FFFFFF' },
  googleIconWrap: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  loginIconImg: { width: 22, height: 22 },
  playGamesIcon: { width: 28, height: 26, alignItems: 'center', justifyContent: 'center' },
  playGamesImg: { width: 26, height: 22 },
  whiteBtnTxt: { flex: 1, textAlign: 'center', color: '#64748B', fontSize: 14.5, fontWeight: '700', paddingRight: 18 },
});
