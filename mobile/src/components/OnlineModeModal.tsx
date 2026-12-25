import React, { useMemo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../i18n/I18nContext';

const PANEL_ROYAL_BG = require('../assets/themes/panel_online_royal_bg.webp');
const ICON_BACK_GOLD = require('../assets/themes/icon_back_gold.webp');
const TOP_COIN_SPARKLE = require('../assets/home/top_coin_sparkle.webp');
const TOP_DIAMOND_SPARKLE = require('../assets/home/top_gem_sparkle.webp');

const BADGE_CLASSIC = require('../assets/themes/badge_online_classic.webp');
const BADGE_ONEKILL = require('../assets/themes/badge_online_onekill.webp');
const BADGE_QUICK = require('../assets/themes/badge_online_quick.webp');
const BADGE_MASK = require('../assets/themes/badge_online_mask.webp');

const PILL_CLASSIC = require('../assets/themes/pill_online_classic.webp');
const PILL_ONEKILL = require('../assets/themes/pill_online_onekill.webp');
const PILL_QUICK = require('../assets/themes/pill_online_quick.webp');
const PILL_MASK = require('../assets/themes/pill_online_mask.webp');
const BTN_NEXT_BG = require('../assets/themes/btn_online_next.webp');

export type OnlineGameModeId = 'classic' | 'one_kill_win' | 'quick' | 'mask';

interface OnlineModeModalProps {
  visible: boolean;
  coins: number;
  diamonds: number;
  onBack: () => void;
  onNext: (mode: OnlineGameModeId) => void;
}

/**
 * Exact Online "SELECT GAME" modal matching reference media_1798202319475_c63765ab.jpg:
 * - Coins & Diamonds balance bar aligned above panel
 * - Deep radial sapphire panel with crisp 4-sided glowing golden frame
 * - 5 free-floating 3D-shaded metallic emblem badges (laurel pin, ruby shield+sword,
 *   crowned chalice+sword, purple laurel arrow, smiling masked mascot)
 * - Glossy horizontal+vertical beveled gradient mode pills + overlapping gold radio checks
 * - Compact glowing royal-blue NEXT pill + bottom-left gold-blue U-turn back button
 */
export function OnlineModeModal({ visible, coins, diamonds, onBack, onNext }: OnlineModeModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const [mode, setMode] = useState<OnlineGameModeId>('classic');
  const [helpOpen, setHelpOpen] = useState(false);

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        title: 'SELECT GAME',
        classic: 'क्लासिक',
        oneKill: 'वन किल विन',
        quick: 'क्विक',
        mask: 'मास्क',
        players: 'प्लेयर्स',
        next: 'पुढे',
        gotIt: 'समजले',
      };
    }
    if (lang === 'hi') {
      return {
        title: 'SELECT GAME',
        classic: 'क्लासिक',
        oneKill: 'वन किल विन',
        quick: 'क्विक',
        mask: 'मास्क',
        players: 'प्लेयर्स',
        next: 'आगे',
        gotIt: 'समझ गया',
      };
    }
    return {
      title: 'SELECT GAME',
      classic: 'Classic',
      oneKill: 'One Kill Win',
      quick: 'Quick',
      mask: 'Mask',
      players: 'Players',
      next: 'NEXT',
      gotIt: 'GOT IT',
    };
  }, [lang]);

  const modes: ReadonlyArray<{
    id: OnlineGameModeId;
    title: string;
    pillImg: number;
    badge: number;
    desc: string;
  }> = useMemo(
    () => [
      { id: 'classic', title: labels.classic, pillImg: PILL_CLASSIC, badge: BADGE_CLASSIC, desc: 'Traditional 4-token Ludo online match.' },
      { id: 'one_kill_win', title: labels.oneKill, pillImg: PILL_ONEKILL, badge: BADGE_ONEKILL, desc: 'First player to capture an opponent pawn wins immediately!' },
      { id: 'quick', title: labels.quick, pillImg: PILL_QUICK, badge: BADGE_QUICK, desc: 'Fast 2-token match — no 6 needed to leave home.' },
      { id: 'mask', title: labels.mask, pillImg: PILL_MASK, badge: BADGE_MASK, desc: 'Special shield mask mode with safe power plays.' },
    ],
    [labels],
  );

  const panelW = Math.min(screenW - 56, 326);

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onBack}>
      <View
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top, 14), paddingBottom: Math.max(insets.bottom, 14) },
        ]}>
        <View style={styles.centerCol}>
          {/* Coins & Diamonds Balance Bar */}
          <View style={[styles.balRow, { width: panelW }]}>
            <View style={styles.balItem}>
              <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.balIcon} />
              <Text style={styles.balTxt}>{coins.toLocaleString()}</Text>
            </View>
            <View style={styles.balItem}>
              <Image source={TOP_DIAMOND_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.balIcon} />
              <Text style={styles.balTxt}>{diamonds.toLocaleString()}</Text>
            </View>
          </View>

          {/* Soft golden outer glow frame wrapping deep radial sapphire panel */}
          <View style={[styles.panelGlow, { width: panelW + 6 }]}>
            <View style={styles.cardFrame}>
              <Image pointerEvents="none" source={PANEL_ROYAL_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />

              <View style={styles.headerRow}>
                <Text style={styles.titleTxt}>{labels.title}</Text>
                <Pressable
                  onPress={() => setHelpOpen(true)}
                  hitSlop={10}
                  style={({ pressed }) => [styles.helpBtn, pressed && styles.pressed]}>
                  <Text style={styles.helpTxt}>?</Text>
                </Pressable>
              </View>

              <View style={styles.listWrap}>
                {modes.map(m => {
                  const active = mode === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => setMode(m.id)}
                      style={({ pressed }) => [styles.modeRow, pressed && styles.pressed]}>
                      {/* Free-floating 3D glossy metallic emblem badge */}
                      <Image source={m.badge} resizeMode="contain" fadeDuration={0} style={styles.badgeImg} />

                      <View style={styles.pillCol}>
                        <View style={styles.pillComposite}>
                          <View style={[styles.pillBar, active && styles.pillBarActive]}>
                            <Image
                              pointerEvents="none"
                              source={m.pillImg}
                              resizeMode="stretch"
                              fadeDuration={0}
                              style={styles.bgFill}
                            />
                            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.pillTxt}>
                              {m.title}
                            </Text>
                          </View>
                          <View style={[styles.radioCircle, active && styles.radioCircleActive]}>
                            {active ? <Text style={styles.radioCheck}>✓</Text> : null}
                          </View>
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Compact Glowing Royal-Blue Gold-Bordered NEXT Pill */}
          <View style={styles.nextGlow}>
            <Pressable
              onPress={() => onNext(mode)}
              style={({ pressed }) => [styles.nextBtn, pressed && styles.pressed]}>
              <Image pointerEvents="none" source={BTN_NEXT_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />
              <Text style={styles.nextTxt}>{labels.next}</Text>
            </Pressable>
          </View>
        </View>

        {/* Bottom-Left Gold-Blue U-Turn Back Button */}
        <Pressable
          onPress={onBack}
          hitSlop={12}
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.backBtn,
            { bottom: Math.max(insets.bottom, 14) + 10 },
            pressed && styles.pressed,
          ]}>
          <Image source={ICON_BACK_GOLD} resizeMode="contain" fadeDuration={0} style={styles.backImg} />
        </Pressable>

        {helpOpen ? (
          <View style={styles.helpBackdrop}>
            <View style={styles.helpCard}>
              <Text style={styles.helpTitle}>{labels.title}</Text>
              {modes.map(m => (
                <View key={m.id} style={styles.helpLine}>
                  <Text style={styles.helpHead}>{m.title}</Text>
                  <Text style={styles.helpBody}>{m.desc}</Text>
                </View>
              ))}
              <Pressable onPress={() => setHelpOpen(false)} style={styles.helpOkBtn}>
                <Text style={styles.helpOkTxt}>{labels.gotIt}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2, 7, 20, 0.88)', alignItems: 'center', justifyContent: 'center' },
  centerCol: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.9, transform: [{ scale: 0.95 }] },

  balRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, marginBottom: 8 },
  balItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  balIcon: { width: 25, height: 25 },
  balTxt: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  panelGlow: {
    padding: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(246, 200, 70, 0.16)',
    shadowColor: '#F5C438',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 10,
    elevation: 14,
  },
  cardFrame: {
    width: '100%',
    borderWidth: 1.8,
    borderColor: '#F6CA4E',
    borderRadius: 4,
    paddingTop: 16,
    paddingBottom: 22,
    paddingHorizontal: 14,
    overflow: 'hidden',
  },
  bgFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },

  headerRow: { width: '100%', alignItems: 'center', justifyContent: 'center', position: 'relative', marginBottom: 12 },
  titleTxt: {
    color: '#F8D462',
    fontSize: 21,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 0.8,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  helpBtn: {
    position: 'absolute',
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#052762',
    borderWidth: 2,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpTxt: { color: '#FFE066', fontSize: 17, fontWeight: '900', includeFontPadding: false },

  listWrap: { gap: 16, paddingHorizontal: 4 },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },

  badgeImg: { width: 54, height: 54 },

  pillCol: { flex: 1 },
  pillComposite: { width: '100%', position: 'relative', justifyContent: 'center', paddingLeft: 18 },
  pillBar: {
    width: '100%',
    height: 38,
    borderRadius: 9,
    borderWidth: 1.8,
    borderColor: '#DDA932',
    justifyContent: 'center',
    paddingLeft: 30,
    paddingRight: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  pillBarActive: {
    borderColor: '#FFE87A',
    borderWidth: 2.2,
    shadowColor: '#FFE066',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 6,
    elevation: 6,
  },
  pillTxt: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: 0.3,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2.5,
  },
  radioCircle: {
    position: 'absolute',
    left: 0,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#04255E',
    borderWidth: 2.8,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 9,
  },
  radioCircleActive: { backgroundColor: '#093D94', borderColor: '#FFE87A' },
  radioCheck: { color: '#FFE066', fontSize: 21, fontWeight: '900', includeFontPadding: false, lineHeight: 23 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3, paddingLeft: 44 },
  greenDot: { width: 7.5, height: 7.5, borderRadius: 4, backgroundColor: '#22C55E' },
  countTxt: { color: '#DCE8FF', fontSize: 11.5, fontWeight: '700', includeFontPadding: false },

  nextGlow: {
    marginTop: 18,
    padding: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(246, 200, 70, 0.2)',
    shadowColor: '#F5C438',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 8,
    elevation: 12,
  },
  nextBtn: {
    minWidth: 128,
    borderWidth: 2,
    borderColor: '#F8D056',
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 32,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  nextTxt: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.8,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2.5,
  },

  backBtn: { position: 'absolute', left: 16, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  backImg: { width: 46, height: 46 },

  helpBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(2, 8, 22, 0.78)', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 30 },
  helpCard: { width: '100%', maxWidth: 304, backgroundColor: '#073174', borderWidth: 2, borderColor: '#F4C64E', borderRadius: 16, padding: 18, alignItems: 'center', gap: 6 },
  helpTitle: { color: '#FFE066', fontSize: 17, fontWeight: '900', marginBottom: 4 },
  helpLine: { width: '100%' },
  helpHead: { color: '#7DD3FC', fontSize: 13, fontWeight: '900' },
  helpBody: { color: '#E2EFFF', fontSize: 12, lineHeight: 16 },
  helpOkBtn: { marginTop: 10, backgroundColor: '#1260CC', borderWidth: 1.8, borderColor: '#F5C434', borderRadius: 999, paddingHorizontal: 28, paddingVertical: 7 },
  helpOkTxt: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' },
});
