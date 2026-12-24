import React, { useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../i18n/I18nContext';

const THEME_DEFAULT = require('../assets/themes/theme_default.webp');
const THEME_NATURE = require('../assets/themes/theme_nature.webp');
const THEME_ROYAL = require('../assets/themes/theme_royal.webp');
const THEME_EMERALD = require('../assets/themes/theme_emerald.webp');
const ICON_BACK_GOLD = require('../assets/themes/icon_back_gold.webp');
const ICON_AD_CLAPPER = require('../assets/themes/icon_ad_clapper.webp');

export interface BoardThemeOption {
  id: 'default' | 'nature' | 'royal' | 'emerald';
  name: string;
  priceLabel: string;
  isPremium?: boolean;
  image: number;
}

interface SelectThemeModalProps {
  visible: boolean;
  onClose: () => void;
  onNext: (themeId: BoardThemeOption['id']) => void;
}

/**
 * Exact classic "SELECT THEME" modal matching media_1798054417195_b21cbabd.jpg 1:1:
 *  - Gold title above card ("SELECT THEME" / "थीम चुनें" / "थीम निवडा")
 *  - Overlapping maroon gold-bordered theme pill ("DEFAULT")
 *  - Deep royal-blue gold-bordered card with FREE/price pill & tall board preview
 *  - Gold triangle carousel arrows (◀ / ▶) + "✓ SELECTED" / "SELECT" button
 *  - Glossy royal-blue "NEXT" button + "PLAY WITH DEFAULT" caption
 *  - Bottom-left glossy gold-blue U-turn back button
 */
export function SelectThemeModal({ visible, onClose, onNext }: SelectThemeModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        title: 'थीम निवडा',
        free: 'मोफत',
        selected: 'निवडले',
        select: 'निवडा',
        next: 'पुढे',
        playWith: 'PLAY WITH',
      };
    }
    if (lang === 'hi') {
      return {
        title: 'थीम चुनें',
        free: 'मुफ़्त',
        selected: 'चुना गया',
        select: 'चुनें',
        next: 'आगे',
        playWith: 'PLAY WITH',
      };
    }
    return {
      title: 'SELECT THEME',
      free: 'FREE',
      selected: 'SELECTED',
      select: 'SELECT',
      next: 'NEXT',
      playWith: 'PLAY WITH',
    };
  }, [lang]);

  const themes: readonly BoardThemeOption[] = useMemo(
    () => [
      { id: 'default', name: 'DEFAULT', priceLabel: labels.free, image: THEME_DEFAULT },
      { id: 'nature', name: 'NATURE', priceLabel: 'BUY ₹180.00', isPremium: true, image: THEME_NATURE },
      { id: 'royal', name: 'ROYAL GOLD', priceLabel: labels.free, image: THEME_ROYAL },
      { id: 'emerald', name: 'EMERALD', priceLabel: labels.free, image: THEME_EMERALD },
    ],
    [labels.free],
  );

  const [browseIdx, setBrowseIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<BoardThemeOption['id']>('default');
  const [unlockedIds, setUnlockedIds] = useState<Set<BoardThemeOption['id']>>(
    () => new Set(['default', 'royal', 'emerald']),
  );

  const activeTheme = themes[browseIdx];
  const isUnlocked = unlockedIds.has(activeTheme.id);
  const isSelected = activeTheme.id === selectedId;

  const handlePrev = () => {
    setBrowseIdx(i => (i - 1 + themes.length) % themes.length);
  };

  const handleNextTheme = () => {
    setBrowseIdx(i => (i + 1) % themes.length);
  };

  const handleSelectCurrent = () => {
    if (!isUnlocked) {
      // Ad-trial unlock for current session
      setUnlockedIds(prev => {
        const next = new Set(prev);
        next.add(activeTheme.id);
        return next;
      });
    }
    setSelectedId(activeTheme.id);
  };

  const handleProceed = () => {
    const chosen = isSelected ? activeTheme.id : selectedId;
    onNext(chosen);
  };

  const compact = screenH < 730;
  const cardW = Math.min(screenW - 58, compact ? 290 : 316);
  const previewW = Math.round(cardW * 0.65);
  const previewH = Math.round(previewW * (526 / 360));
  const selectedThemeName = themes.find(th => th.id === selectedId)?.name ?? 'DEFAULT';

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}>
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 16) + 12,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
          },
        ]}>
        {/* Main Centered Column */}
        <View style={styles.centerCol}>
          {/* Gold Title */}
          <Text style={styles.titleTxt}>{labels.title}</Text>

          {/* Overlapping Maroon Theme Name Pill + Royal Blue Gold-Bordered Card */}
          <View style={[styles.cardContainer, { width: cardW }]}>
            <View style={styles.maroonPill}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.maroonPillTxt}>
                {activeTheme.name}
              </Text>
            </View>

            <View style={[styles.blueCard, { width: cardW }]}>
              {/* Subtle top-to-bottom glossy sapphire sheen */}
              <View pointerEvents="none" style={styles.cardInnerTopSheen} />

              {/* FREE or Glossy Green BUY Pill */}
              {activeTheme.isPremium && !isUnlocked ? (
                <Pressable
                  onPress={handleSelectCurrent}
                  style={({ pressed }) => [styles.buyPill, pressed && styles.pressed]}>
                  <View pointerEvents="none" style={styles.buyPillGloss} />
                  <Text style={styles.buyPillTxt}>{activeTheme.priceLabel}</Text>
                </Pressable>
              ) : (
                <View style={styles.freePill}>
                  <Text style={styles.freePillTxt}>{labels.free}</Text>
                </View>
              )}

              {/* Tall Vertical Cream/Gold-Framed Ludo Theme Preview */}
              <View style={[styles.previewFrame, { width: previewW, height: previewH }]}>
                <Image
                  source={activeTheme.image}
                  resizeMode="cover"
                  style={{ width: '100%', height: '100%' }}
                />
              </View>

              {/* Bottom Controls: Gold ◀ | ✓ SELECTED | Gold ▶ */}
              <View style={styles.controlsRow}>
                <Pressable
                  onPress={handlePrev}
                  hitSlop={12}
                  accessibilityLabel="Previous theme"
                  style={({ pressed }) => [styles.arrowBtn, pressed && styles.pressed]}>
                  <View style={styles.triLeft} />
                </Pressable>

                <Pressable
                  onPress={handleSelectCurrent}
                  style={({ pressed }) => [
                    styles.selectBtnWrap,
                    pressed && styles.pressed,
                  ]}>
                  <View style={styles.selectBtnLip} />
                  <View style={[styles.selectBtnFace, !isSelected && styles.selectBtnFaceIdle]}>
                    <View pointerEvents="none" style={styles.btnTopGloss} />
                    {activeTheme.isPremium && !isUnlocked ? (
                      <>
                        <View style={styles.adIconWrap}>
                          <Image source={ICON_AD_CLAPPER} resizeMode="contain" style={styles.adClapperImg} />
                          <Text style={styles.adTagTxt}>AD</Text>
                        </View>
                        <Text style={styles.selectBtnTxt}>Try Now</Text>
                      </>
                    ) : (
                      <>
                        {isSelected ? <Text style={styles.checkMark}>✓</Text> : null}
                        <Text style={styles.selectBtnTxt}>
                          {isSelected ? labels.selected : labels.select}
                        </Text>
                      </>
                    )}
                  </View>
                </Pressable>

                <Pressable
                  onPress={handleNextTheme}
                  hitSlop={12}
                  accessibilityLabel="Next theme"
                  style={({ pressed }) => [styles.arrowBtn, pressed && styles.pressed]}>
                  <View style={styles.triRight} />
                </Pressable>
              </View>
            </View>
          </View>

          {/* Glossy Royal Blue NEXT Button */}
          <Pressable
            onPress={handleProceed}
            style={({ pressed }) => [styles.nextBtnWrap, pressed && styles.pressed]}>
            <View style={styles.nextBtnLip} />
            <View style={styles.nextBtnFace}>
              <View pointerEvents="none" style={styles.btnTopGloss} />
              <Text style={styles.nextBtnTxt}>{labels.next}</Text>
            </View>
          </Pressable>

          {/* Subtitle Caption */}
          <Text style={styles.playWithTxt}>
            {labels.playWith} {selectedThemeName}
          </Text>
        </View>

        {/* Bottom-Left Glossy Gold-Blue Round Back Button */}
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.backBtn,
            { bottom: Math.max(insets.bottom, 14) + 10 },
            pressed && styles.pressed,
          ]}>
          <Image source={ICON_BACK_GOLD} resizeMode="contain" style={styles.backImg} />
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(3, 10, 26, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerCol: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.88, transform: [{ scale: 0.94 }] },

  titleTxt: {
    color: '#F7D362',
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginBottom: 14,
    includeFontPadding: false,
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },

  cardContainer: {
    alignItems: 'center',
    position: 'relative',
    paddingTop: 19,
  },
  maroonPill: {
    position: 'absolute',
    top: 0,
    zIndex: 10,
    minWidth: 162,
    paddingHorizontal: 22,
    paddingVertical: 6.5,
    borderRadius: 999,
    backgroundColor: '#4E0A0C',
    borderWidth: 2,
    borderColor: '#E8BC3C',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
  },
  maroonPillTxt: {
    color: '#F9C94A',
    fontSize: 18,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 0.8,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 2,
  },

  blueCard: {
    backgroundColor: '#052F6F',
    borderWidth: 1.8,
    borderColor: '#E5B23A',
    borderRadius: 4,
    paddingTop: 28,
    paddingBottom: 16,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 10,
    position: 'relative',
    overflow: 'hidden',
    elevation: 6,
  },
  cardInnerTopSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '45%',
    backgroundColor: 'rgba(28, 108, 212, 0.22)',
  },

  freePill: {
    minWidth: 74,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 4,
    backgroundColor: '#094396',
    borderWidth: 1,
    borderColor: 'rgba(130, 192, 255, 0.45)',
    alignItems: 'center',
  },
  freePillTxt: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    includeFontPadding: false,
  },
  buyPill: {
    minWidth: 126,
    paddingHorizontal: 18,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#25B12B',
    borderWidth: 1.5,
    borderColor: '#9AF27E',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    elevation: 4,
  },
  buyPillGloss: {
    position: 'absolute',
    top: 1.5,
    left: 12,
    right: 12,
    height: '40%',
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  buyPillTxt: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.4,
    includeFontPadding: false,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  adIconWrap: {
    width: 24,
    height: 22,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -1,
  },
  adClapperImg: {
    width: 23,
    height: 21,
  },
  adTagTxt: {
    position: 'absolute',
    bottom: -1,
    right: -3,
    color: '#FFFFFF',
    fontSize: 6.5,
    fontWeight: '900',
    backgroundColor: '#1E293B',
    paddingHorizontal: 2,
    borderRadius: 2,
    includeFontPadding: false,
  },

  previewFrame: {
    borderWidth: 2,
    borderColor: '#FFF0AC',
    overflow: 'hidden',
    backgroundColor: '#0A2C5C',
    elevation: 4,
  },

  controlsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginTop: 6,
  },
  arrowBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  triLeft: {
    width: 0,
    height: 0,
    borderTopWidth: 15,
    borderBottomWidth: 15,
    borderRightWidth: 26,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: '#FFDA24',
  },
  triRight: {
    width: 0,
    height: 0,
    borderTopWidth: 15,
    borderBottomWidth: 15,
    borderLeftWidth: 26,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#FFDA24',
  },

  selectBtnWrap: {
    minWidth: 128,
    position: 'relative',
    paddingBottom: 3,
  },
  selectBtnLip: {
    position: 'absolute',
    top: 3,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 999,
    backgroundColor: '#042454',
  },
  selectBtnFace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0D4CA6',
    borderWidth: 2,
    borderColor: '#F5C434',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  selectBtnFaceIdle: {
    backgroundColor: '#125EC6',
  },
  btnTopGloss: {
    position: 'absolute',
    top: 2,
    left: 14,
    right: 14,
    height: '38%',
    borderRadius: 999,
    backgroundColor: 'rgba(130, 198, 255, 0.28)',
  },
  checkMark: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    includeFontPadding: false,
  },
  selectBtnTxt: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },

  nextBtnWrap: {
    minWidth: 158,
    marginTop: 14,
    position: 'relative',
    paddingBottom: 3,
  },
  nextBtnLip: {
    position: 'absolute',
    top: 3,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 999,
    backgroundColor: '#042454',
  },
  nextBtnFace: {
    backgroundColor: '#0E58BC',
    borderWidth: 2,
    borderColor: '#F5C434',
    borderRadius: 999,
    paddingVertical: 7.5,
    paddingHorizontal: 32,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  nextBtnTxt: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: 0.6,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },

  playWithTxt: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginTop: 9,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  backBtn: {
    position: 'absolute',
    left: 16,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backImg: {
    width: 46,
    height: 46,
  },
});
