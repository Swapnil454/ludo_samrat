import React, { useMemo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../i18n/I18nContext';

const ICON_DIE_CLASSIC = require('../assets/themes/icon_die_classic.webp');
const ICON_BACK_GOLD = require('../assets/themes/icon_back_gold.webp');

export type ComputerGameMode = 'classic' | 'rush';

interface SelectGameModeModalProps {
  visible: boolean;
  initialMode?: ComputerGameMode;
  onBack: () => void;
  onNext: (mode: ComputerGameMode) => void;
}

/**
 * Exact classic "SELECT GAME" modal matching media_1798055362431_51a7e70e.jpg 1:1.
 * Every control (Classic/Rush radio rows, `?` rules popup, NEXT pill, Back button) is interactive.
 */
export function SelectGameModeModal({
  visible,
  initialMode = 'classic',
  onBack,
  onNext,
}: SelectGameModeModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const [mode, setMode] = useState<ComputerGameMode>(initialMode);
  const [rulesOpen, setRulesOpen] = useState(false);

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        title: 'गेम निवडा',
        classic: 'क्लासिक',
        rush: 'रश मोड',
        next: 'पुढे',
        classicDesc: 'पारंपारिक ४ टोकन लुडो. सर्व ४ टोकन घरात पोहोचवणारा जिंकतो.',
        rushDesc: 'जलद सामने! २x टर्बो वेग आणि वेळेवर आधारित झटपट विजय.',
        gotIt: 'समजले',
      };
    }
    if (lang === 'hi') {
      return {
        title: 'गेम चुनें',
        classic: 'क्लासिक',
        rush: 'रश मोड',
        next: 'आगे',
        classicDesc: 'क्लासिक 4 टोकन लुडो। सबसे पहले चारों टोकन घर पहुँचाएँ।',
        rushDesc: 'तेज़ मैच! 2x तेज़ गति और त्वरित जीत के नियम।',
        gotIt: 'समझ गया',
      };
    }
    return {
      title: 'SELECT GAME',
      classic: 'CLASSIC',
      rush: 'RUSH MODE',
      next: 'NEXT',
      classicDesc: 'Traditional 4-token Ludo. Be the first to bring all 4 pawns home.',
      rushDesc: 'Fast-paced action! Quick turn timer and speedy home runs.',
      gotIt: 'GOT IT',
    };
  }, [lang]);

  const cardW = Math.min(screenW - 34, 344);

  const renderModeRow = (id: ComputerGameMode, label: string) => {
    const active = mode === id;
    return (
      <Pressable
        key={id}
        onPress={() => setMode(id)}
        style={({ pressed }) => [styles.modeRow, pressed && styles.pressed]}>
        {/* Joined Radio Ring + Glossy Pill */}
        <View style={styles.pillComposite}>
          <View style={[styles.pillBar, active && styles.pillBarActive]}>
            <View pointerEvents="none" style={styles.pillTopGloss} />
            <Text style={[styles.pillLabel, !active && styles.pillLabelDim]}>{label}</Text>
          </View>
          <View style={[styles.radioRing, active && styles.radioRingActive]}>
            {active ? <Text style={styles.radioCheck}>✓</Text> : null}
          </View>
        </View>

        {/* Crisp 3D Die Indicator */}
        <Image
          source={ICON_DIE_CLASSIC}
          resizeMode="contain"
          style={[styles.dieImg, !active && styles.dieDim]}
        />
      </Pressable>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onBack}>
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}>
        <View style={styles.centerCol}>
          {/* Main Royal Sapphire Gold-Bordered Card */}
          <View style={[styles.card, { width: cardW }]}>
            <View pointerEvents="none" style={styles.cardTopSheen} />

            {/* Header Row with Title & Gold ? Help Button */}
            <View style={styles.headerRow}>
              <Text style={styles.titleTxt}>{labels.title}</Text>
              <Pressable
                onPress={() => setRulesOpen(true)}
                hitSlop={10}
                accessibilityLabel="Game rules"
                style={({ pressed }) => [styles.helpBtn, pressed && styles.pressed]}>
                <Text style={styles.helpTxt}>?</Text>
              </Pressable>
            </View>

            {/* 2 Interactive Game Mode Rows */}
            <View style={styles.rowsWrap}>
              {renderModeRow('classic', labels.classic)}
              {renderModeRow('rush', labels.rush)}
            </View>
          </View>

          {/* Glossy Royal Blue NEXT Button */}
          <Pressable
            onPress={() => onNext(mode)}
            style={({ pressed }) => [styles.nextBtnWrap, pressed && styles.pressed]}>
            <View style={styles.nextBtnLip} />
            <View style={styles.nextBtnFace}>
              <View pointerEvents="none" style={styles.btnTopGloss} />
              <Text style={styles.nextBtnTxt}>{labels.next}</Text>
            </View>
          </Pressable>
        </View>

        {/* Bottom-Left Glossy Gold-Blue U-Turn Back Button */}
        <Pressable
          onPress={onBack}
          hitSlop={12}
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.backBtn,
            { bottom: Math.max(insets.bottom, 14) + 10 },
            pressed && styles.pressed,
          ]}>
          <Image source={ICON_BACK_GOLD} resizeMode="contain" style={styles.backImg} />
        </Pressable>

        {/* Rules Info Popup */}
        {rulesOpen ? (
          <View style={styles.rulesBackdrop}>
            <View style={styles.rulesCard}>
              <Text style={styles.rulesTitle}>{labels.title}</Text>
              <Text style={styles.rulesHeading}>{labels.classic}</Text>
              <Text style={styles.rulesBody}>{labels.classicDesc}</Text>
              <Text style={[styles.rulesHeading, { marginTop: 8 }]}>{labels.rush}</Text>
              <Text style={styles.rulesBody}>{labels.rushDesc}</Text>
              <Pressable
                onPress={() => setRulesOpen(false)}
                style={({ pressed }) => [styles.rulesOkBtn, pressed && styles.pressed]}>
                <Text style={styles.rulesOkTxt}>{labels.gotIt}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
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
  centerCol: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.94 }] },

  card: {
    backgroundColor: '#052B68',
    borderWidth: 2,
    borderColor: '#F4C64E',
    borderRadius: 4,
    paddingTop: 18,
    paddingBottom: 24,
    paddingHorizontal: 18,
    position: 'relative',
    overflow: 'hidden',
    elevation: 8,
  },
  cardTopSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '44%',
    backgroundColor: 'rgba(30, 108, 212, 0.22)',
  },

  headerRow: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 18,
  },
  titleTxt: {
    color: '#F7D362',
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 0.5,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 2,
  },
  helpBtn: {
    position: 'absolute',
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#0E4EA8',
    borderWidth: 2,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpTxt: { color: '#FFE066', fontSize: 17, fontWeight: '900', includeFontPadding: false },

  rowsWrap: { gap: 18, alignItems: 'center' },
  modeRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  pillComposite: {
    width: '68%',
    position: 'relative',
    justifyContent: 'center',
    paddingLeft: 20,
  },
  pillBar: {
    width: '100%',
    height: 40,
    borderRadius: 999,
    backgroundColor: '#0A4396',
    borderWidth: 2,
    borderColor: '#F4C64E',
    justifyContent: 'center',
    alignItems: 'center',
    paddingLeft: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  pillBarActive: {
    backgroundColor: '#1260CC',
    borderColor: '#FFE066',
    elevation: 6,
  },
  pillTopGloss: {
    position: 'absolute',
    top: 2,
    left: 14,
    right: 14,
    height: '40%',
    borderRadius: 999,
    backgroundColor: 'rgba(130, 198, 255, 0.25)',
  },
  pillLabel: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.4,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  pillLabelDim: { color: '#DCEAFF' },

  radioRing: {
    position: 'absolute',
    left: 0,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#063376',
    borderWidth: 3,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 7,
  },
  radioRingActive: {
    backgroundColor: '#0B49A4',
    borderColor: '#FFE066',
  },
  radioCheck: {
    color: '#FFE066',
    fontSize: 22,
    fontWeight: '900',
    includeFontPadding: false,
    lineHeight: 24,
  },

  dieImg: { width: 42, height: 42 },
  dieDim: { opacity: 0.36 },

  nextBtnWrap: {
    minWidth: 142,
    marginTop: 18,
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
    paddingHorizontal: 30,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    elevation: 6,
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

  backBtn: {
    position: 'absolute',
    left: 16,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backImg: { width: 46, height: 46 },

  rulesBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 8, 22, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    zIndex: 30,
  },
  rulesCard: {
    width: '100%',
    maxWidth: 300,
    backgroundColor: '#073174',
    borderWidth: 2,
    borderColor: '#F4C64E',
    borderRadius: 14,
    padding: 18,
    alignItems: 'center',
    gap: 4,
  },
  rulesTitle: { color: '#FFE066', fontSize: 17, fontWeight: '900', marginBottom: 6 },
  rulesHeading: { color: '#7DD3FC', fontSize: 13.5, fontWeight: '900', alignSelf: 'flex-start' },
  rulesBody: { color: '#E2EFFF', fontSize: 12.5, lineHeight: 17, alignSelf: 'flex-start' },
  rulesOkBtn: {
    marginTop: 12,
    backgroundColor: '#1260CC',
    borderWidth: 1.8,
    borderColor: '#F5C434',
    borderRadius: 999,
    paddingHorizontal: 28,
    paddingVertical: 6.5,
  },
  rulesOkTxt: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' },
});
