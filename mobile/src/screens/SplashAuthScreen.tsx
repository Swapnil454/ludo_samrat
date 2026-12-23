import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useApp } from '../app/AppContext';
import { useTranslation } from '../i18n/I18nContext';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

const LUDO_SAMRAT_BG = require('../assets/ludo_samrat_bg.webp');
const LUDO_SAMRAT_EMBLEM = require('../assets/ludo_samrat_emblem.webp');
const AUTH_GOLD_GLOW = require('../assets/auth_gold_glow.webp');
const AUTH_SCRIM = require('../assets/auth_vignette_scrim.webp');
const ICON_GOOGLE = require('../assets/icon_google.webp');
const ICON_CLOUD_SAVE = require('../assets/icon_cloud_save.webp');
const ICON_CHANGE_DEVICE = require('../assets/icon_change_device.webp');

const EMBLEM_ASPECT = 887 / 842;

const GUEST_PREFIXES = [
  'Ace',
  'Leo',
  'Kai',
  'Raj',
  'Dev',
  'Ari',
  'Max',
  'Neo',
  'Rex',
  'Jai',
  'Sam',
  'Ray',
  'Ash',
  'Sky',
  'Zed',
  'Kavi',
];

function generateUniqueGuestName(): string {
  const prefix = GUEST_PREFIXES[Math.floor(Math.random() * GUEST_PREFIXES.length)];
  const randPart = 10 + Math.floor(Math.random() * 90);
  const timeDigit = Date.now() % 10;
  return `${prefix}${randPart}${timeDigit}`;
}

export function SplashAuthScreen() {
  const { bootError, refreshBootstrap, guestLogin, busy } = useApp();
  const { t } = useTranslation();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const isCompactH = screenH < 720;
  const isNarrowW = screenW < 360;

  const emblemW = Math.round(
    Math.min(screenW * (isCompactH ? 0.38 : 0.44), isCompactH ? 154 : 180),
  );
  const emblemH = Math.round(emblemW * EMBLEM_ASPECT);

  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [googleNote, setGoogleNote] = useState<string | null>(null);

  const heroOpacity = useRef(new Animated.Value(0)).current;
  const heroScale = useRef(new Animated.Value(0.92)).current;
  const actionsOpacity = useRef(new Animated.Value(0)).current;
  const actionsY = useRef(new Animated.Value(18)).current;
  const haloScale = useRef(new Animated.Value(0.92)).current;
  const haloOpacity = useRef(new Animated.Value(0.55)).current;
  const guestSheen = useRef(new Animated.Value(0)).current;
  const noteOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const enterAnim = Animated.parallel([
      Animated.timing(heroOpacity, {
        toValue: 1,
        duration: 440,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(heroScale, {
        toValue: 1,
        tension: 56,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(130),
        Animated.parallel([
          Animated.timing(actionsOpacity, {
            toValue: 1,
            duration: 440,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(actionsY, {
            toValue: 0,
            tension: 58,
            friction: 9,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);
    enterAnim.start();

    const haloLoop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(haloScale, {
            toValue: 1.09,
            duration: 2100,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(haloOpacity, {
            toValue: 0.9,
            duration: 2100,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(haloScale, {
            toValue: 0.92,
            duration: 2100,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(haloOpacity, {
            toValue: 0.48,
            duration: 2100,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ]),
    );
    haloLoop.start();

    const sheenLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1500),
        Animated.timing(guestSheen, {
          toValue: 1,
          duration: 860,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.delay(2300),
        Animated.timing(guestSheen, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    sheenLoop.start();

    return () => {
      enterAnim.stop();
      haloLoop.stop();
      sheenLoop.stop();
    };
  }, [actionsOpacity, actionsY, guestSheen, haloOpacity, haloScale, heroOpacity, heroScale]);

  const showGoogleNotice = () => {
    setGoogleNote('Google OAuth is not connected yet — continue as Guest to play now.');
    noteOpacity.setValue(0);
    Animated.timing(noteOpacity, {
      toValue: 1,
      duration: 240,
      useNativeDriver: true,
    }).start();
  };

  // Instant 1-tap guest entry with a short unique random name (no modal!)
  const handleInstantGuest = async () => {
    if (busy) {
      return;
    }
    const randomName = generateUniqueGuestName();
    await guestLogin(randomName);
  };

  const sheenTx = guestSheen.interpolate({
    inputRange: [0, 1],
    outputRange: [-170, 320],
  });

  return (
    <View style={styles.root}>
      <Image source={LUDO_SAMRAT_BG} resizeMode="cover" style={styles.bgImage} />
      <Image source={AUTH_SCRIM} resizeMode="stretch" style={styles.bgImage} />

      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollLayout,
          {
            paddingHorizontal: isNarrowW ? 20 : 28,
            paddingTop: isCompactH ? 14 : 24,
            paddingBottom: isCompactH ? 22 : 34,
          },
        ]}>
        <View style={[styles.centerGroup, { gap: isCompactH ? 12 : 14 }]}>
          <Animated.View
            style={[
              styles.heroZone,
              {
                opacity: heroOpacity,
                transform: [{ scale: heroScale }],
              },
            ]}>
            <Animated.Image
              pointerEvents="none"
              source={AUTH_GOLD_GLOW}
              resizeMode="contain"
              style={[
                styles.stageGlow,
                {
                  width: emblemW * 1.95,
                  height: emblemW * 1.95,
                  opacity: haloOpacity,
                  transform: [{ scale: haloScale }],
                },
              ]}
            />

            <Image
              source={LUDO_SAMRAT_EMBLEM}
              resizeMode="contain"
              style={{ width: emblemW, height: emblemH }}
            />

            <View style={styles.eyebrowRow}>
              <View style={styles.eyebrowLine} />
              <Text style={[styles.eyebrowText, isNarrowW && styles.eyebrowTextSm]}>
                SIGN IN TO PLAY
              </Text>
              <View style={styles.eyebrowLine} />
            </View>

            {bootError ? (
              <Pressable onPress={refreshBootstrap} style={styles.errorPill}>
                <Text style={styles.errorText}>Server offline — tap to retry</Text>
              </Pressable>
            ) : null}
          </Animated.View>

          <Animated.View
            style={[
              styles.actionsZone,
              {
                opacity: actionsOpacity,
                transform: [{ translateY: actionsY }],
                gap: isCompactH ? 9 : 10,
              },
            ]}>
            <View style={styles.perkRow}>
              <View style={styles.perkHalfLeft}>
                <Image source={ICON_CLOUD_SAVE} resizeMode="contain" style={styles.perkIcon} />
                <Text
                  numberOfLines={1}
                  style={[styles.perkLabel, isNarrowW && styles.perkLabelSm]}>
                  {t('profile.saveData')}
                </Text>
              </View>

              <View style={styles.perkDotWrap}>
                <View style={styles.perkDot} />
              </View>

              <View style={styles.perkHalfRight}>
                <Image source={ICON_CHANGE_DEVICE} resizeMode="contain" style={styles.perkIcon} />
                <Text
                  numberOfLines={1}
                  style={[styles.perkLabel, isNarrowW && styles.perkLabelSm]}>
                  {t('profile.changeDevice')}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={showGoogleNotice}
              style={({ pressed }) => [styles.googlePill, pressed && styles.btnPressed]}>
              <Image source={ICON_GOOGLE} resizeMode="contain" style={styles.googleIcon} />
              <Text numberOfLines={1} style={styles.googleText}>
                {t('profile.continueGoogle')}
              </Text>
              <Text style={styles.googleChevron}>›</Text>
            </Pressable>

            {googleNote ? (
              <Animated.View style={[styles.inlineNote, { opacity: noteOpacity }]}>
                <Pressable onPress={() => setGoogleNote(null)}>
                  <Text style={styles.inlineNoteText}>{googleNote}</Text>
                </Pressable>
              </Animated.View>
            ) : null}

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <View style={styles.diamondPip} />
              <Text style={styles.orText}>OR</Text>
              <View style={styles.diamondPip} />
              <View style={styles.dividerLine} />
            </View>

            {/* Instant 1-tap Guest Login (assigns short unique name automatically) */}
            <Pressable
              disabled={busy}
              onPress={handleInstantGuest}
              style={({ pressed }) => [
                styles.guestPill,
                pressed && styles.btnPressed,
                busy && styles.disabled,
              ]}>
              <View pointerEvents="none" style={styles.guestTopGloss} />
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.guestSheen,
                  {
                    transform: [{ translateX: sheenTx }, { rotate: '22deg' }],
                  },
                ]}
              />
              {busy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <View style={styles.guestContent}>
                  <Text numberOfLines={1} style={styles.guestText}>
                    {t('auth.playGuest')}
                  </Text>
                  <Text style={styles.guestArrow}>→</Text>
                </View>
              )}
            </Pressable>
          </Animated.View>
        </View>

        <Animated.View style={[styles.footerWrap, { opacity: actionsOpacity }]}>
          <Text style={[styles.footerText, isNarrowW && styles.footerTextSm]}>
            By continuing, you agree to <Text style={styles.brandWord}>Deployra&apos;s</Text>{' '}
            <Text
              style={[styles.privacyLink, isNarrowW && styles.footerTextSm]}
              onPress={() => setPrivacyModalOpen(true)}>
              Privacy Policy
            </Text>
          </Text>
        </Animated.View>
      </ScrollView>

      <Modal visible={privacyModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalKicker}>DEPLOYRA</Text>
            <Text style={styles.modalTitle}>Privacy Policy</Text>
            <Text style={styles.modalBody}>
              Deployra stores only your player profile and match history to keep your progress
              synced securely across sessions and devices. We never post to third-party accounts.
            </Text>
            <Pressable
              onPress={() => setPrivacyModalOpen(false)}
              style={({ pressed }) => [styles.modalCta, pressed && styles.btnPressed]}>
              <Text style={styles.modalCtaText}>GOT IT</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#040B1A' },
  bgImage: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  scrollLayout: { flexGrow: 1, justifyContent: 'space-between', alignItems: 'center' },
  centerGroup: { flex: 1, width: '100%', justifyContent: 'center', alignItems: 'center' },
  heroZone: { alignItems: 'center', justifyContent: 'center' },
  stageGlow: { position: 'absolute', top: -28 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  eyebrowLine: { width: 24, height: 1, backgroundColor: 'rgba(247, 196, 67, 0.52)' },
  eyebrowText: {
    color: '#FFE59A',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 3.2,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 6,
  },
  eyebrowTextSm: { fontSize: 10, letterSpacing: 2.6 },
  errorPill: {
    marginTop: 8,
    backgroundColor: 'rgba(242, 92, 84, 0.2)',
    borderColor: COLORS.danger,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  errorText: { color: '#FFD2D4', fontSize: 11, fontWeight: '700' },
  actionsZone: { width: '100%', maxWidth: 276, alignItems: 'center' },
  perkRow: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 24, marginBottom: 4 },
  perkHalfLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  perkHalfRight: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: 6 },
  perkDotWrap: { width: 24, alignItems: 'center', justifyContent: 'center' },
  perkDot: { width: 4.5, height: 4.5, borderRadius: 2.5, backgroundColor: '#F7C443' },
  perkIcon: { width: 17, height: 17 },
  perkLabel: {
    color: 'rgba(232, 242, 255, 0.92)',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    includeFontPadding: false,
    textAlignVertical: 'center',
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  perkLabelSm: { fontSize: 11, lineHeight: 15 },
  googlePill: {
    width: '88%',
    maxWidth: 244,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FBFF',
    borderRadius: RADIUS.pill,
    paddingVertical: 11,
    paddingHorizontal: 15,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 7,
  },
  googleIcon: { width: 18, height: 18 },
  googleText: {
    flex: 1,
    color: '#1A2233',
    fontSize: 13.5,
    lineHeight: 17,
    fontWeight: '800',
    textAlign: 'center',
    includeFontPadding: false,
    letterSpacing: 0.1,
  },
  googleChevron: { color: '#94A3B8', fontSize: 18, lineHeight: 18, fontWeight: '700', width: 16, textAlign: 'right', includeFontPadding: false },
  inlineNote: {
    width: '100%',
    backgroundColor: 'rgba(247, 196, 67, 0.12)',
    borderColor: 'rgba(247, 196, 67, 0.42)',
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  inlineNoteText: { color: '#FFE49B', fontSize: 10.5, fontWeight: '700', textAlign: 'center', lineHeight: 14 },
  dividerRow: { width: '62%', maxWidth: 196, flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 1 },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255, 255, 255, 0.18)' },
  diamondPip: { width: 4, height: 4, backgroundColor: '#F7C443', transform: [{ rotate: '45deg' }], opacity: 0.85 },
  orText: { color: 'rgba(255, 228, 146, 0.92)', fontSize: 10.5, lineHeight: 14, fontWeight: '900', letterSpacing: 2, includeFontPadding: false },
  guestPill: {
    width: '88%',
    maxWidth: 244,
    backgroundColor: '#1256C4',
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: '#F7C443',
    paddingVertical: 11.5,
    paddingHorizontal: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2E89FF',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 8,
  },
  guestTopGloss: { position: 'absolute', top: 0, left: 0, right: 0, height: '46%', backgroundColor: 'rgba(255, 255, 255, 0.12)' },
  guestSheen: { position: 'absolute', top: -16, width: 40, height: 86, backgroundColor: 'rgba(255, 255, 255, 0.25)' },
  guestContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  guestText: { color: '#FFFFFF', fontSize: 13.5, lineHeight: 17, fontWeight: '900', letterSpacing: 1.5, includeFontPadding: false },
  guestArrow: { color: '#FFE07A', fontSize: 15, lineHeight: 17, fontWeight: '900', includeFontPadding: false },
  footerWrap: { width: '100%', paddingTop: 12, paddingHorizontal: 8, alignItems: 'center' },
  footerText: { color: 'rgba(206, 224, 248, 0.72)', fontSize: 10.5, lineHeight: 15, textAlign: 'center' },
  footerTextSm: { fontSize: 10, lineHeight: 14 },
  brandWord: { color: '#FFFFFF', fontWeight: '800' },
  privacyLink: { color: '#F7C443', fontSize: 10.5, lineHeight: 15, fontWeight: '800' },
  btnPressed: { opacity: 0.9, transform: [{ scale: 0.975 }] },
  disabled: { opacity: 0.6 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(2, 8, 22, 0.8)', justifyContent: 'center', alignItems: 'center', padding: SPACING.lg },
  modalSheet: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#0A1E40',
    borderColor: 'rgba(247, 196, 67, 0.35)',
    borderWidth: 1,
    borderRadius: 26,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 11,
    elevation: 18,
  },
  modalKicker: { color: '#F7C443', fontSize: 10, fontWeight: '900', letterSpacing: 3 },
  modalTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '900' },
  modalBody: { color: '#BDD2EE', fontSize: 12, textAlign: 'center', lineHeight: 18, marginBottom: 4 },
  modalCta: { width: '100%', backgroundColor: '#F7C443', borderRadius: RADIUS.pill, paddingVertical: 12.5, alignItems: 'center', marginTop: 2 },
  modalCtaText: { color: '#08142C', fontSize: 13.5, fontWeight: '900', letterSpacing: 1.4 },
});
