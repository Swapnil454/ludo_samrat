import React, { useMemo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../i18n/I18nContext';

const PANEL_BLUE_BG = require('../assets/themes/panel_online_royal_bg.webp');
const ICON_BACK_GOLD = require('../assets/themes/icon_back_gold.webp');
const PILL_QUICK = require('../assets/themes/pill_online_quick.webp');
const PILL_CLASSIC = require('../assets/themes/pill_online_classic.webp');
const BTN_NEXT_BG = require('../assets/themes/btn_online_next.webp');

export type TeamUpPlayerMode = '4p_online' | '2f_2o';
export type TeamUpGameMode = 'quick' | 'classic';

interface TeamUpModeModalProps {
  visible: boolean;
  onBack: () => void;
  onNext: (selection: { playerMode: TeamUpPlayerMode; gameMode: TeamUpGameMode }) => void;
}

/** Clean vector 2v2 silhouette icon for "4 Player Online". */
function IconFourOnline() {
  return (
    <View style={styles.playerBadgeBox}>
      <View style={styles.personPair}>
        <View style={styles.personCol}>
          <View style={[styles.personHead, { backgroundColor: '#FDE047' }]} />
          <View style={[styles.personBody, { backgroundColor: '#F59E0B' }]} />
        </View>
        <View style={[styles.personCol, { marginLeft: -4 }]}>
          <View style={[styles.personHead, { backgroundColor: '#FFFFFF' }]} />
          <View style={[styles.personBody, { backgroundColor: '#CBD5E1' }]} />
        </View>
      </View>
      <Text style={styles.vsMiniTxt}>VS</Text>
      <View style={styles.personPair}>
        <View style={styles.personCol}>
          <View style={[styles.personHead, { backgroundColor: '#FDE047' }]} />
          <View style={[styles.personBody, { backgroundColor: '#F59E0B' }]} />
        </View>
        <View style={[styles.personCol, { marginLeft: -4 }]}>
          <View style={[styles.personHead, { backgroundColor: '#FFFFFF' }]} />
          <View style={[styles.personBody, { backgroundColor: '#CBD5E1' }]} />
        </View>
      </View>
    </View>
  );
}

/** Clean vector 2 Friends -> Globe icon for "2 Friends 2 Online". */
function IconTwoFriendsOnline() {
  return (
    <View style={styles.playerBadgeBox}>
      <View style={styles.personPair}>
        <View style={styles.personCol}>
          <View style={[styles.personHead, { backgroundColor: '#FDE047' }]} />
          <View style={[styles.personBody, { backgroundColor: '#F59E0B' }]} />
        </View>
        <View style={[styles.personCol, { marginLeft: -4 }]}>
          <View style={[styles.personHead, { backgroundColor: '#FFFFFF' }]} />
          <View style={[styles.personBody, { backgroundColor: '#CBD5E1' }]} />
        </View>
      </View>
      <Text style={styles.arrowMiniTxt}>›</Text>
      <View style={styles.globeCircle}>
        <View style={styles.globeMeridian} />
        <View style={styles.globeEquator} />
      </View>
    </View>
  );
}

/**
 * Exact Team Up modal matching reference media_1798202303480_d0ad7551.jpg:
 * - Top card: SELECT PLAYERS (4 Player Online / 2 Friends 2 Online) + `?` help
 * - Bottom card: SELECT GAME (Quick green pill / Classic blue pill + live counts) + `?` help
 * - Glossy royal-blue gold-bordered NEXT pill + bottom-left U-turn back button
 */
export function TeamUpModeModal({ visible, onBack, onNext }: TeamUpModeModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const [playerMode, setPlayerMode] = useState<TeamUpPlayerMode>('4p_online');
  const [gameMode, setGameMode] = useState<TeamUpGameMode>('classic');
  const [helpTopic, setHelpTopic] = useState<'players' | 'game' | null>(null);

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        playersTitle: 'प्लेयर निवडा',
        p4Online: '4 प्लेयर ऑनलाइन',
        p2f2o: '2 फ्रेंड्स 2\nऑनलाइन',
        gameTitle: 'गेम निवडा',
        quick: 'क्विक',
        classic: 'क्लासिक',
        playersCount: 'प्लेयर्स',
        next: 'पुढे',
        gotIt: 'समजले',
        help4p: 'जगभरातील ऑनलाइन खेळाडूंसोबत 2v2 टीम सामना खेळा.',
        help2f: 'तुमच्या मित्रासोबत टीम बनवा आणि 2 ऑनलाइन विरोधकांना आव्हान द्या.',
        helpQuick: 'जलद 2-टोकन टीम सामना. बाहेर पडण्यासाठी 6 ची गरज नाही.',
        helpClassic: 'पारंपारिक 4-टोकन टीम सामना. दोन्ही सहकारी जिंकल्यावर टीम जिंकते.',
      };
    }
    if (lang === 'hi') {
      return {
        playersTitle: 'प्लेयर चुनें',
        p4Online: '4 प्लेयर ऑनलाइन',
        p2f2o: '2 फ्रेंड्स 2\nऑनलाइन',
        gameTitle: 'गेम चुनें',
        quick: 'क्विक',
        classic: 'क्लासिक',
        playersCount: 'प्लेयर्स',
        next: 'आगे',
        gotIt: 'समझ गया',
        help4p: 'दुनिया भर के ऑनलाइन खिलाड़ियों के साथ 2v2 टीम मैच खेलें।',
        help2f: 'अपने दोस्त के साथ टीम बनाएँ और 2 ऑनलाइन विरोधियों से खेलें।',
        helpQuick: 'तेज़ 2-टोकन टीम मैच। निकलने के लिए 6 की ज़रूरत नहीं।',
        helpClassic: 'क्लासिक 4-टोकन टीम मैच। दोनों साथी पहले घर पहुँचें।',
      };
    }
    return {
      playersTitle: 'SELECT PLAYERS',
      p4Online: '4 Player Online',
      p2f2o: '2 Friends 2\nOnline',
      gameTitle: 'SELECT GAME',
      quick: 'QUICK',
      classic: 'CLASSIC',
      playersCount: 'Players',
      next: 'NEXT',
      gotIt: 'GOT IT',
      help4p: 'Play a 2v2 team battle matched with online players.',
      help2f: 'Pair up with a friend and face 2 online opponents.',
      helpQuick: 'Fast 2-token team match. No 6 needed to leave home.',
      helpClassic: 'Classic 4-token team match. Both teammates finish home to win.',
    };
  }, [lang]);

  const cardW = Math.min(screenW - 24, 368);

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onBack}>
      <View
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 16) },
        ]}>
        <View style={styles.centerCol}>
          {/* Top Card: SELECT PLAYERS */}
          <View style={[styles.cardGlow, { width: cardW + 6 }]}>
            <View style={styles.cardBody}>
              <Image pointerEvents="none" source={PANEL_BLUE_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />

              <View style={styles.headerRow}>
                <Text style={styles.titleTxt}>{labels.playersTitle}</Text>
                <Pressable
                  onPress={() => setHelpTopic('players')}
                  hitSlop={10}
                  style={({ pressed }) => [styles.helpBtn, pressed && styles.pressed]}>
                  <Text style={styles.helpTxt}>?</Text>
                </Pressable>
              </View>

              <View style={styles.playerOptionsRow}>
                {/* 4 Player Online */}
                <Pressable
                  onPress={() => setPlayerMode('4p_online')}
                  style={({ pressed }) => [styles.playerOptCol, pressed && styles.pressed]}>
                  <View style={styles.playerOptLabelWrap}>
                    <Text style={styles.playerOptLabel}>{labels.p4Online}</Text>
                  </View>
                  <View style={[styles.playerIconWrap, playerMode === '4p_online' && styles.playerIconWrapActive]}>
                    <IconFourOnline />
                    <View style={[styles.bottomRadio, playerMode === '4p_online' && styles.bottomRadioActive]}>
                      {playerMode === '4p_online' ? <Text style={styles.radioCheckSm}>✓</Text> : null}
                    </View>
                  </View>
                </Pressable>

                {/* 2 Friends 2 Online */}
                <Pressable
                  onPress={() => setPlayerMode('2f_2o')}
                  style={({ pressed }) => [styles.playerOptCol, pressed && styles.pressed]}>
                  <View style={styles.playerOptLabelWrap}>
                    <Text style={styles.playerOptLabel}>{labels.p2f2o}</Text>
                  </View>
                  <View style={[styles.playerIconWrap, playerMode === '2f_2o' && styles.playerIconWrapActive]}>
                    <IconTwoFriendsOnline />
                    <View style={[styles.bottomRadio, playerMode === '2f_2o' && styles.bottomRadioActive]}>
                      {playerMode === '2f_2o' ? <Text style={styles.radioCheckSm}>✓</Text> : null}
                    </View>
                  </View>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Bottom Card: SELECT GAME */}
          <View style={[styles.cardGlow, { width: cardW + 6, marginTop: 18 }]}>
            <View style={[styles.cardBody, { paddingBottom: 22 }]}>
              <Image pointerEvents="none" source={PANEL_BLUE_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />

              <View style={styles.headerRow}>
                <Text style={styles.titleTxt}>{labels.gameTitle}</Text>
                <Pressable
                  onPress={() => setHelpTopic('game')}
                  hitSlop={10}
                  style={({ pressed }) => [styles.helpBtn, pressed && styles.pressed]}>
                  <Text style={styles.helpTxt}>?</Text>
                </Pressable>
              </View>

              <View style={styles.modeRowsWrap}>
                {/* QUICK */}
                <Pressable
                  onPress={() => setGameMode('quick')}
                  style={({ pressed }) => [styles.modeRowWrap, pressed && styles.pressed]}>
                  <View style={styles.pillComposite}>
                    <View style={[styles.pillBar, gameMode === 'quick' && styles.pillActive]}>
                      <Image pointerEvents="none" source={PILL_QUICK} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />
                      <Text style={styles.pillTxt}>{labels.quick}</Text>
                    </View>
                    <View style={[styles.radioCircle, gameMode === 'quick' && styles.radioCircleActive]}>
                      {gameMode === 'quick' ? <Text style={styles.radioCheck}>✓</Text> : null}
                    </View>
                  </View>
                </Pressable>

                {/* CLASSIC */}
                <Pressable
                  onPress={() => setGameMode('classic')}
                  style={({ pressed }) => [styles.modeRowWrap, pressed && styles.pressed]}>
                  <View style={styles.pillComposite}>
                    <View style={[styles.pillBar, gameMode === 'classic' && styles.pillActive]}>
                      <Image pointerEvents="none" source={PILL_CLASSIC} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />
                      <Text style={styles.pillTxt}>{labels.classic}</Text>
                    </View>
                    <View style={[styles.radioCircle, gameMode === 'classic' && styles.radioCircleActive]}>
                      {gameMode === 'classic' ? <Text style={styles.radioCheck}>✓</Text> : null}
                    </View>
                  </View>
                </Pressable>
              </View>
            </View>
          </View>

          {/* Royal-Blue Glossy Gold-Bordered NEXT Pill */}
          <View style={styles.nextGlow}>
            <Pressable
              onPress={() => onNext({ playerMode, gameMode })}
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

        {helpTopic ? (
          <View style={styles.helpBackdrop}>
            <View style={styles.helpCard}>
              <Text style={styles.helpTitle}>
                {helpTopic === 'players' ? labels.playersTitle : labels.gameTitle}
              </Text>
              {helpTopic === 'players' ? (
                <>
                  <Text style={styles.helpHead}>{labels.p4Online}</Text>
                  <Text style={styles.helpBody}>{labels.help4p}</Text>
                  <Text style={[styles.helpHead, { marginTop: 8 }]}>2 Friends 2 Online</Text>
                  <Text style={styles.helpBody}>{labels.help2f}</Text>
                </>
              ) : (
                <>
                  <Text style={[styles.helpHead, { color: '#86EFAC' }]}>{labels.quick}</Text>
                  <Text style={styles.helpBody}>{labels.helpQuick}</Text>
                  <Text style={[styles.helpHead, { marginTop: 8 }]}>{labels.classic}</Text>
                  <Text style={styles.helpBody}>{labels.helpClassic}</Text>
                </>
              )}
              <Pressable onPress={() => setHelpTopic(null)} style={styles.helpOkBtn}>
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
  backdrop: { flex: 1, backgroundColor: 'rgba(2, 8, 22, 0.88)', alignItems: 'center', justifyContent: 'center' },
  centerCol: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.94 }] },

  cardGlow: {
    padding: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(246, 200, 70, 0.16)',
    shadowColor: '#F5C438',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 10,
    elevation: 14,
  },
  cardBody: { width: '100%', borderWidth: 1.8, borderColor: '#F6CA4E', borderRadius: 4, paddingTop: 14, paddingBottom: 24, paddingHorizontal: 18, overflow: 'hidden' },
  bgFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },

  headerRow: { width: '100%', alignItems: 'center', justifyContent: 'center', position: 'relative', marginBottom: 16 },
  titleTxt: {
    color: '#F8D462',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.5,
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
    backgroundColor: '#06337A',
    borderWidth: 2,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpTxt: { color: '#FFE066', fontSize: 17, fontWeight: '900', includeFontPadding: false },

  playerOptionsRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-around', marginTop: 4 },
  playerOptCol: { alignItems: 'center', width: 136 },
  playerOptLabelWrap: { height: 38, justifyContent: 'flex-end', marginBottom: 8 },
  playerOptLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', textAlign: 'center', lineHeight: 18 },
  playerIconWrap: { alignItems: 'center', position: 'relative', paddingBottom: 18 },
  playerIconWrapActive: {},
  playerBadgeBox: {
    width: 90,
    height: 76,
    borderRadius: 14,
    backgroundColor: '#063B94',
    borderWidth: 2.4,
    borderColor: '#F5C842',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    elevation: 6,
  },
  personPair: { flexDirection: 'row', alignItems: 'flex-end' },
  personCol: { alignItems: 'center' },
  personHead: { width: 11, height: 11, borderRadius: 5.5, marginBottom: 1 },
  personBody: { width: 16, height: 13, borderTopLeftRadius: 7, borderTopRightRadius: 7, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  vsMiniTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', includeFontPadding: false },
  arrowMiniTxt: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', marginHorizontal: 1, includeFontPadding: false },
  globeCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#93C5FD',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  globeMeridian: { position: 'absolute', width: 11, height: 24, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(30,58,138,0.45)' },
  globeEquator: { position: 'absolute', width: 24, height: 1, backgroundColor: 'rgba(30,58,138,0.45)' },
  bottomRadio: {
    position: 'absolute',
    bottom: 0,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#052F72',
    borderWidth: 3,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
  },
  bottomRadioActive: { backgroundColor: '#0B49A4', borderColor: '#FFE87A' },
  radioCheckSm: { color: '#FFE066', fontSize: 18, fontWeight: '900', includeFontPadding: false, lineHeight: 20 },

  modeRowsWrap: { gap: 14, alignItems: 'center' },
  modeRowWrap: { width: '82%', alignItems: 'center' },
  pillComposite: { width: '100%', position: 'relative', justifyContent: 'center', paddingLeft: 20 },
  pillBar: {
    width: '100%',
    height: 44,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#D9A630',
    justifyContent: 'center',
    paddingLeft: 32,
    overflow: 'hidden',
    position: 'relative',
  },
  pillQuick: { backgroundColor: '#1E8E2A' },
  pillBlue: { backgroundColor: '#0B4EB2' },
  pillActive: { borderColor: '#FFE87A', borderWidth: 2.3, elevation: 7 },
  pillGloss: { position: 'absolute', top: 2, left: 10, right: 10, height: '42%', borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.18)' },
  pillTxt: { color: '#FFFFFF', fontSize: 17.5, fontWeight: '900', letterSpacing: 0.4, includeFontPadding: false, textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  radioCircle: {
    position: 'absolute',
    left: 0,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#052F72',
    borderWidth: 3.2,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 9,
  },
  radioCircleActive: { backgroundColor: '#0B49A4', borderColor: '#FFE87A' },
  radioCheck: { color: '#FFE066', fontSize: 23, fontWeight: '900', includeFontPadding: false, lineHeight: 25 },
  liveCountRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, alignSelf: 'flex-start', paddingLeft: 44 },
  greenDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' },
  liveCountTxt: { color: '#E2ECFF', fontSize: 12, fontWeight: '700', includeFontPadding: false },

  nextGlow: {
    marginTop: 22,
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
    minWidth: 136,
    borderWidth: 2,
    borderColor: '#F8D056',
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 36,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  btnGloss: { position: 'absolute', top: 2, left: 14, right: 14, height: '40%', borderRadius: 999, backgroundColor: 'rgba(130, 196, 255, 0.24)' },
  nextTxt: { color: '#FFE87A', fontSize: 17, fontWeight: '900', letterSpacing: 0.8, includeFontPadding: false, textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },

  backBtn: { position: 'absolute', left: 16, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  backImg: { width: 46, height: 46 },

  helpBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(2, 8, 22, 0.78)', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 30 },
  helpCard: { width: '100%', maxWidth: 300, backgroundColor: '#073174', borderWidth: 2, borderColor: '#F4C64E', borderRadius: 16, padding: 18, alignItems: 'center', gap: 4 },
  helpTitle: { color: '#FFE066', fontSize: 17, fontWeight: '900', marginBottom: 6 },
  helpHead: { color: '#7DD3FC', fontSize: 13.5, fontWeight: '900', alignSelf: 'flex-start' },
  helpBody: { color: '#E2EFFF', fontSize: 12.5, lineHeight: 17, alignSelf: 'flex-start' },
  helpOkBtn: { marginTop: 12, backgroundColor: '#1260CC', borderWidth: 1.8, borderColor: '#F5C434', borderRadius: 999, paddingHorizontal: 28, paddingVertical: 7 },
  helpOkTxt: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' },
});
