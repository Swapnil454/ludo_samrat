import React from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LANGUAGES, type LangCode } from '../i18n/languages';
import { useTranslation } from '../i18n/I18nContext';
import { safeVibrate } from '../utils/haptics';

const RIBBON_RED = require('../assets/profile/ribbon_red.webp');
const ICON_CLOSE_X = require('../assets/profile/icon_close_x.webp');

interface LanguagePickerModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Polished royal 15-language selector matching the cohesive LUDO सम्राट modal family:
 * - Solid crimson-gold top ribbon + solid crimson close X
 * - Centered English pill + uniform 2-column beveled gold-trimmed grid
 * - Check badge shown on whichever language is currently active
 * - Safe haptics (never crashes without VIBRATE permission)
 */
export function LanguagePickerModal({ visible, onClose }: LanguagePickerModalProps) {
  const { lang, setLanguage, settings, t } = useTranslation();

  const english = LANGUAGES[0];
  const others = LANGUAGES.slice(1);

  const pick = (code: LangCode) => {
    setLanguage(code);
    safeVibrate(18, settings.vibration_enabled);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.cardWrap}>
          {/* Cohesive Solid Crimson-Gold Ribbon Header */}
          <View style={styles.ribbonWrap} pointerEvents="none">
            <Image source={RIBBON_RED} resizeMode="contain" style={styles.ribbonImg} />
            <Text style={styles.ribbonTitle}>{t('settings.language').toUpperCase()}</Text>
          </View>

          {/* Solid Red Close X */}
          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityLabel="Close Language Picker"
            style={({ pressed }) => [styles.closeBtn, pressed && { transform: [{ scale: 0.92 }] }]}>
            <Image source={ICON_CLOSE_X} resizeMode="contain" style={styles.closeImg} />
          </Pressable>

          {/* Gold-bordered Royal Panel */}
          <View style={styles.panel}>
            {/* Top Centered English Pill */}
            <Pressable
              onPress={() => pick(english.code)}
              style={({ pressed }) => [
                styles.topPill,
                lang === english.code && styles.pillActive,
                pressed && styles.pillPressed,
              ]}>
              <View pointerEvents="none" style={styles.pillGloss} />
              <Text style={[styles.topPillText, lang === english.code && styles.pillTextActive]}>
                {english.nativeLabel}
              </Text>
              {lang === english.code ? (
                <View style={styles.checkCircle}>
                  <Text style={styles.checkMark}>✓</Text>
                </View>
              ) : null}
            </Pressable>

            {/* Hairline divider */}
            <View style={styles.divider} />

            {/* 2-Column Uniform Language Grid (14 regional & global languages) */}
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.grid}>
              {others.map(item => {
                const selected = lang === item.code;
                return (
                  <Pressable
                    key={item.code}
                    onPress={() => pick(item.code)}
                    style={({ pressed }) => [
                      styles.gridPill,
                      selected && styles.pillActive,
                      pressed && styles.pillPressed,
                    ]}>
                    <View pointerEvents="none" style={styles.pillGloss} />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.76}
                      style={[
                        styles.gridPillText,
                        selected && styles.pillTextActive,
                        item.rtl && styles.rtlText,
                      ]}>
                      {item.nativeLabel}
                    </Text>
                    {selected ? (
                      <View style={styles.checkDot}>
                        <Text style={styles.checkDotMark}>✓</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 7, 20, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 298,
    position: 'relative',
    paddingTop: 19,
  },
  ribbonWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 43,
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonImg: {
    width: 194,
    height: 42,
  },
  ribbonTitle: {
    position: 'absolute',
    top: 8,
    color: '#FFE680',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
    textShadowColor: '#58060D',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  closeBtn: {
    position: 'absolute',
    top: 9,
    right: -5,
    zIndex: 40,
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeImg: {
    width: 24,
    height: 24,
  },
  panel: {
    backgroundColor: '#051C52',
    borderRadius: 15,
    borderWidth: 1.8,
    borderColor: '#F4C64E',
    paddingHorizontal: 10,
    paddingTop: 26,
    paddingBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.65,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 7 },
    elevation: 16,
  },
  topPill: {
    alignSelf: 'center',
    minWidth: 136,
    height: 31,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0C46AA',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#F4C64E',
    paddingHorizontal: 15,
    overflow: 'hidden',
    position: 'relative',
  },
  topPillText: {
    color: '#EAF3FF',
    fontSize: 12,
    fontWeight: '900',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(244, 198, 78, 0.22)',
    marginVertical: 9,
    marginHorizontal: 6,
  },
  checkCircle: {
    width: 15,
    height: 15,
    borderRadius: 8,
    borderWidth: 1.2,
    borderColor: '#E8FFEC',
    backgroundColor: '#19B83C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
    marginTop: -1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 7.5,
  },
  gridPill: {
    width: '48.2%',
    height: 31,
    backgroundColor: '#0C42A3',
    borderRadius: 999,
    borderWidth: 1.3,
    borderColor: 'rgba(244, 198, 78, 0.85)',
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  pillGloss: {
    position: 'absolute',
    top: 1,
    left: 8,
    right: 8,
    height: '40%',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  pillActive: {
    backgroundColor: '#1E72F5',
    borderColor: '#FFF3B0',
    borderWidth: 1.8,
    shadowColor: '#FACC15',
    shadowOpacity: 0.4,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 5,
  },
  pillPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.965 }],
  },
  gridPillText: {
    color: '#F0F6FF',
    fontSize: 10.6,
    fontWeight: '800',
    flexShrink: 1,
  },
  rtlText: {
    writingDirection: 'rtl',
  },
  pillTextActive: {
    color: '#FFF4AD',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  checkDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#19B83C',
    borderWidth: 1,
    borderColor: '#E8FFEC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDotMark: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
    marginTop: -1,
  },
});
