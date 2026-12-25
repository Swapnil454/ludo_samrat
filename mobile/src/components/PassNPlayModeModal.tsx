import React, { useMemo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../i18n/I18nContext';
import type { TokenStyleId } from './SelectTokenPlayerModal';

const PANEL_BLUE_BG = require('../assets/themes/panel_royal_blue_bg.webp');
const TOKEN_PIN_BLUE = require('../assets/themes/token_pin_blue.webp');
const TOKEN_HAMMER_BLUE = require('../assets/themes/token_hammer_blue.webp');
const TOKEN_NINJA_BLUE = require('../assets/themes/token_ninja_blue.webp');
const TOKEN_MASCOT_BLUE = require('../assets/themes/token_mascot_blue.webp');
const ICON_BACK_GOLD = require('../assets/themes/icon_back_gold.webp');

export type PassNPlayGameMode = 'classic' | 'team_up' | 'quick';

interface PassNPlayModeModalProps {
  visible: boolean;
  initialMode?: PassNPlayGameMode;
  initialTokenStyle?: TokenStyleId;
  onBack: () => void;
  onNext: (config: { gameMode: PassNPlayGameMode; tokenStyle: TokenStyleId }) => void;
}

function ModeBadgeIcon({ mode }: { mode: PassNPlayGameMode }) {
  if (mode === 'classic') {
    return (
      <View style={styles.badgeBox}>
        <View style={[styles.dotHead, { top: 6, alignSelf: 'center' }]} />
        <View style={[styles.dotHead, { left: 7, top: 20 }]} />
        <View style={[styles.dotHead, { right: 7, top: 20 }]} />
        <View style={[styles.dotHead, { bottom: 6, alignSelf: 'center' }]} />
        <Text style={styles.badgeVs}>VS</Text>
      </View>
    );
  }
  if (mode === 'team_up') {
    return (
      <View style={styles.badgeBox}>
        <View style={styles.teamClusterTR}>
          <View style={styles.dotHeadSm} />
          <View style={styles.dotHeadSm} />
        </View>
        <View style={styles.teamClusterBL}>
          <View style={styles.dotHeadSm} />
          <View style={styles.dotHeadSm} />
        </View>
        <Text style={styles.badgeVs}>VS</Text>
      </View>
    );
  }
  return (
    <View style={styles.badgeBox}>
      <View style={[styles.dotHead, { top: 5, alignSelf: 'center' }]} />
      <View style={[styles.dotHead, { left: 6, top: 20 }]} />
      <View style={[styles.dotHead, { right: 6, top: 20 }]} />
      <View style={[styles.dotHead, { bottom: 5, alignSelf: 'center' }]} />
      <View style={styles.cycleRing}>
        <Text style={styles.cycleTxt}>↻</Text>
      </View>
    </View>
  );
}

/**
 * Pass N Play — Step 1 matching the reference screenshot:
 * Full-width silky royal-blue gradient bands with crisp golden horizontal borders,
 * floating Choose Token strip, 3 Classic/Team Up/Quick rows, `?` rules popup,
 * and deep royal-blue glossy gold-bordered NEXT pill.
 */
export function PassNPlayModeModal({
  visible,
  initialMode = 'classic',
  initialTokenStyle = 'classic',
  onBack,
  onNext,
}: PassNPlayModeModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const [tokenStyle, setTokenStyle] = useState<TokenStyleId>(initialTokenStyle);
  const [gameMode, setGameMode] = useState<PassNPlayGameMode>(initialMode);
  const [rulesOpen, setRulesOpen] = useState(false);

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        tokenTitle: 'टोकन निवडा',
        gameTitle: 'गेम निवडा',
        classic: 'क्लासिक',
        teamUpTop: 'क्लासिक',
        teamUp: 'टीम बनवा',
        quick: 'क्विक',
        next: 'पुढे',
        gotIt: 'समजले',
        classicDesc: 'पारंपारिक ४ टोकन लुडो. सर्व ४ टोकन घरात पोहोचवणारा जिंकतो.',
        teamUpDesc: '२ विरुद्ध २ टीम सामना (निळा+हिरवा विरुद्ध लाल+पिवळा).',
        quickDesc: '२ टोकन, घराबाहेर पडायला ६ ची गरज नाही! पहिला जिंकतो.',
      };
    }
    if (lang === 'hi') {
      return {
        tokenTitle: 'टोकन चुनें',
        gameTitle: 'गेम चुनें',
        classic: 'क्लासिक',
        teamUpTop: 'क्लासिक',
        teamUp: 'टीम बनाओ',
        quick: 'क्विक',
        next: 'आगे',
        gotIt: 'समझ गया',
        classicDesc: 'पारंपरिक 4 टोकन लुडो। चारों टोकन पहले घर पहुँचाएँ।',
        teamUpDesc: '2 बनाम 2 टीम मैच (नीला+हरा बनाम लाल+पीला)।',
        quickDesc: '2 टोकन, बाहर निकलने के लिए 6 ज़रूरी नहीं! तेज़ जीत।',
      };
    }
    return {
      tokenTitle: 'CHOOSE TOKEN',
      gameTitle: 'SELECT GAME',
      classic: 'CLASSIC',
      teamUpTop: 'CLASSIC',
      teamUp: 'TEAM UP',
      quick: 'QUICK',
      next: 'NEXT',
      gotIt: 'GOT IT',
      classicDesc: 'Traditional 4-token Ludo. Bring all 4 pawns home to win.',
      teamUpDesc: '2 vs 2 team battle (Blue+Green vs Red+Yellow).',
      quickDesc: '2 tokens per player, no 6 needed to exit! First home wins.',
    };
  }, [lang]);

  const tokens: readonly { id: TokenStyleId; image: number }[] = [
    { id: 'classic', image: TOKEN_PIN_BLUE },
    { id: 'hammer', image: TOKEN_HAMMER_BLUE },
    { id: 'ninja', image: TOKEN_NINJA_BLUE },
    { id: 'mascot', image: TOKEN_MASCOT_BLUE },
  ];

  const renderModeRow = (
    id: PassNPlayGameMode,
    title: string,
    subtitle?: string,
    isQuick?: boolean,
  ) => {
    const active = gameMode === id;
    return (
      <Pressable
        key={id}
        onPress={() => setGameMode(id)}
        style={({ pressed }) => [styles.modeRow, pressed && styles.pressed]}>
        <ModeBadgeIcon mode={id} />

        <View style={styles.pillComposite}>
          <View
            style={[
              styles.pillBar,
              isQuick ? styles.pillBarQuick : styles.pillBarBlue,
              active && styles.pillBarActive,
            ]}>
            <View pointerEvents="none" style={styles.pillTopGloss} />
            {subtitle ? <Text style={styles.pillSubTxt}>{subtitle}</Text> : null}
            <Text style={[styles.pillMainTxt, subtitle ? { fontSize: 16 } : null]}>{title}</Text>
          </View>
          <View style={[styles.radioRing, active && styles.radioRingActive]}>
            {active ? <Text style={styles.radioCheck}>✓</Text> : null}
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onBack}>
      <View
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) },
        ]}>
        <View style={[styles.centerCol, { width: screenW }]}>
          {/* Top Full-Width Band: CHOOSE TOKEN */}
          <View style={styles.bandWrap}>
            <View style={styles.goldBar} />
            <View style={styles.tokenBand}>
              <Image pointerEvents="none" source={PANEL_BLUE_BG} resizeMode="stretch" fadeDuration={0} style={styles.bandBg} />
              <Text style={styles.sectionTitle}>{labels.tokenTitle}</Text>
              <View style={styles.tokensRow}>
                {tokens.map(tok => {
                  const selected = tok.id === tokenStyle;
                  return (
                    <Pressable
                      key={tok.id}
                      onPress={() => setTokenStyle(tok.id)}
                      style={({ pressed }) => [styles.tokenSlot, pressed && styles.pressed]}>
                      <View style={[styles.tokenGlowRing, selected && styles.tokenGlowRingActive]}>
                        <Image source={tok.image} resizeMode="contain" fadeDuration={0} style={styles.tokenImg} />
                      </View>
                      {selected ? (
                        <View style={styles.tokenCheckBadge}>
                          <Text style={styles.tokenCheckTxt}>✓</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={styles.goldBar} />
          </View>

          {/* Main Full-Width Band: SELECT GAME */}
          <View style={[styles.bandWrap, { marginTop: 10 }]}>
            <View style={styles.goldBar} />
            <View style={styles.gameBand}>
              <Image pointerEvents="none" source={PANEL_BLUE_BG} resizeMode="stretch" fadeDuration={0} style={styles.bandBg} />

              <View style={styles.headerRow}>
                <Text style={styles.sectionTitle}>{labels.gameTitle}</Text>
                <Pressable
                  onPress={() => setRulesOpen(true)}
                  hitSlop={10}
                  accessibilityLabel="Game rules"
                  style={({ pressed }) => [styles.helpBtn, pressed && styles.pressed]}>
                  <Text style={styles.helpTxt}>?</Text>
                </Pressable>
              </View>

              <View style={styles.rowsWrap}>
                {renderModeRow('classic', labels.classic)}
                {renderModeRow('team_up', labels.teamUp, labels.teamUpTop)}
                {renderModeRow('quick', labels.quick, undefined, true)}
              </View>
            </View>
            <View style={styles.goldBar} />
          </View>

          {/* Deep Royal-Blue Glossy Gold-Bordered NEXT Button (exact reference style!) */}
          <Pressable
            onPress={() => onNext({ gameMode, tokenStyle })}
            style={({ pressed }) => [styles.nextBtn, pressed && styles.pressed]}>
            <View pointerEvents="none" style={styles.btnGloss} />
            <Text style={styles.nextBtnTxt}>{labels.next}</Text>
          </Pressable>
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

        {/* Rules Help Popup */}
        {rulesOpen ? (
          <View style={styles.rulesBackdrop}>
            <View style={styles.rulesCard}>
              <Text style={styles.rulesTitle}>{labels.gameTitle}</Text>
              <Text style={styles.rulesHeading}>{labels.classic}</Text>
              <Text style={styles.rulesBody}>{labels.classicDesc}</Text>
              <Text style={[styles.rulesHeading, { marginTop: 8 }]}>{labels.teamUp}</Text>
              <Text style={styles.rulesBody}>{labels.teamUpDesc}</Text>
              <Text style={[styles.rulesHeading, { marginTop: 8, color: '#86EFAC' }]}>{labels.quick}</Text>
              <Text style={styles.rulesBody}>{labels.quickDesc}</Text>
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
    backgroundColor: 'rgba(2, 8, 22, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerCol: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.94 }] },

  bandWrap: { width: '100%', elevation: 12 },
  goldBar: { width: '100%', height: 2.2, backgroundColor: '#F6C846' },
  bandBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },

  tokenBand: {
    width: '100%',
    paddingTop: 10,
    paddingBottom: 14,
    paddingHorizontal: 22,
    alignItems: 'center',
    overflow: 'hidden',
  },
  gameBand: {
    width: '100%',
    paddingTop: 14,
    paddingBottom: 24,
    paddingHorizontal: 32,
    overflow: 'hidden',
  },

  sectionTitle: {
    color: '#F8D462',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.5,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },

  tokensRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 10,
  },
  tokenSlot: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tokenGlowRing: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tokenGlowRingActive: {
    backgroundColor: 'rgba(255, 224, 102, 0.16)',
    borderWidth: 2,
    borderColor: '#FFE066',
  },
  tokenImg: { width: 46, height: 46 },
  tokenCheckBadge: {
    position: 'absolute',
    top: 0,
    left: 2,
    width: 20,
    height: 20,
    borderRadius: 5,
    backgroundColor: '#0E2D62',
    borderWidth: 1.5,
    borderColor: '#FFE066',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tokenCheckTxt: { color: '#FFE066', fontSize: 12, fontWeight: '900', includeFontPadding: false },

  headerRow: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 20,
  },
  helpBtn: {
    position: 'absolute',
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#06337A',
    borderWidth: 1.8,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpTxt: { color: '#FFE066', fontSize: 16, fontWeight: '900', includeFontPadding: false },

  rowsWrap: { gap: 18, width: '100%' },
  modeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },

  badgeBox: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#06388A',
    borderWidth: 2.2,
    borderColor: '#F5C842',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    elevation: 6,
  },
  dotHead: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FFFFFF',
  },
  teamClusterTR: { position: 'absolute', top: 8, right: 8, flexDirection: 'row', gap: 3 },
  teamClusterBL: { position: 'absolute', bottom: 8, left: 8, flexDirection: 'row', gap: 3 },
  dotHeadSm: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  badgeVs: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: 0.4, includeFontPadding: false },
  cycleRing: {
    width: 21,
    height: 21,
    borderRadius: 10.5,
    backgroundColor: 'rgba(245, 200, 66, 0.22)',
    borderWidth: 1.5,
    borderColor: '#FFE066',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleTxt: { color: '#FFE066', fontSize: 13, fontWeight: '900', includeFontPadding: false, lineHeight: 15 },

  pillComposite: { flex: 1, maxWidth: 224, position: 'relative', justifyContent: 'center', paddingLeft: 24 },
  pillBar: {
    width: '100%',
    height: 44,
    borderRadius: 10,
    borderWidth: 2.2,
    borderColor: '#D9A630',
    justifyContent: 'center',
    alignItems: 'center',
    paddingLeft: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  pillBarBlue: { backgroundColor: '#0B4EB2' },
  pillBarQuick: { backgroundColor: '#1E8E2A' },
  pillBarActive: { borderColor: '#FFE87A', elevation: 8 },
  pillTopGloss: {
    position: 'absolute',
    top: 2,
    left: 10,
    right: 10,
    height: '42%',
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  pillSubTxt: { color: '#DCEBFF', fontSize: 9.5, fontWeight: '800', includeFontPadding: false, marginBottom: -1 },
  pillMainTxt: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  radioRing: {
    position: 'absolute',
    left: 0,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#052F72',
    borderWidth: 3.2,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 9,
  },
  radioRingActive: { backgroundColor: '#0B49A4', borderColor: '#FFE87A' },
  radioCheck: { color: '#FFE066', fontSize: 24, fontWeight: '900', includeFontPadding: false, lineHeight: 26 },

  nextBtn: {
    minWidth: 138,
    marginTop: 22,
    backgroundColor: '#0A4CA8',
    borderWidth: 2.2,
    borderColor: '#F6C846',
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 38,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    elevation: 10,
  },
  btnGloss: {
    position: 'absolute',
    top: 2,
    left: 14,
    right: 14,
    height: '40%',
    borderRadius: 999,
    backgroundColor: 'rgba(130, 196, 255, 0.24)',
  },
  nextBtnTxt: {
    color: '#FFE87A',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.8,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  backBtn: { position: 'absolute', left: 16, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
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
    maxWidth: 306,
    backgroundColor: '#073174',
    borderWidth: 2,
    borderColor: '#F4C64E',
    borderRadius: 16,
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
    paddingVertical: 7,
  },
  rulesOkTxt: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' },
});
