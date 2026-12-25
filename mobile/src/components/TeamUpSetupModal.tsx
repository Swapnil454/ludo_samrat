import React, { useMemo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../i18n/I18nContext';
import type { TokenStyleId } from './SelectTokenPlayerModal';
import type { TeamUpGameMode, TeamUpPlayerMode } from './TeamUpModeModal';

const PANEL_ROYAL_BG = require('../assets/themes/panel_online_royal_bg.webp');
const BTN_NEXT_BG = require('../assets/themes/btn_online_next.webp');
const CARD_WIN_BG = require('../assets/themes/card_online_win_bg.webp');
const CARD_WIN_TEAL_BG = require('../assets/themes/card_online_win_teal_bg.webp');
const CARD_GOLD_BG = require('../assets/themes/card_online_gold_bg.webp');
const ICON_BACK_GOLD = require('../assets/themes/icon_back_gold.webp');
const TOP_COIN_SPARKLE = require('../assets/home/top_coin_sparkle.webp');
const TOP_DIAMOND_SPARKLE = require('../assets/home/top_gem_sparkle.webp');

type ColorId = 'blue' | 'red' | 'green' | 'yellow';

export interface TeamUpSetupSelection {
  playerMode: TeamUpPlayerMode;
  gameMode: TeamUpGameMode;
  tokenStyle: TokenStyleId;
  color: ColorId;
  entryFee: number;
  winEach: number;
  potTotal: number;
}

interface TeamUpSetupModalProps {
  visible: boolean;
  playerMode: TeamUpPlayerMode;
  gameMode: TeamUpGameMode;
  coins: number;
  diamonds: number;
  onBack: () => void;
  onPlay: (selection: TeamUpSetupSelection) => void;
}

const TOKEN_IMAGES: Record<TokenStyleId, Record<ColorId, number>> = {
  classic: {
    blue: require('../assets/themes/token_pin_blue.webp'),
    red: require('../assets/themes/token_pin_red.webp'),
    green: require('../assets/themes/token_pin_green.webp'),
    yellow: require('../assets/themes/token_pin_yellow.webp'),
  },
  hammer: {
    blue: require('../assets/themes/token_hammer_blue.webp'),
    red: require('../assets/themes/token_hammer_red.webp'),
    green: require('../assets/themes/token_hammer_green.webp'),
    yellow: require('../assets/themes/token_hammer_yellow.webp'),
  },
  ninja: {
    blue: require('../assets/themes/token_ninja_blue.webp'),
    red: require('../assets/themes/token_ninja_red.webp'),
    green: require('../assets/themes/token_ninja_green.webp'),
    yellow: require('../assets/themes/token_ninja_yellow.webp'),
  },
  mascot: {
    blue: require('../assets/themes/token_mascot_blue.webp'),
    red: require('../assets/themes/token_mascot_red.webp'),
    green: require('../assets/themes/token_mascot_green.webp'),
    yellow: require('../assets/themes/token_mascot_yellow.webp'),
  },
};

const TOKEN_ORDER: readonly TokenStyleId[] = ['classic', 'hammer', 'ninja', 'mascot'];
const COLOR_OPTIONS: ReadonlyArray<{ id: ColorId; hex: string; darkHex: string }> = [
  { id: 'blue', hex: '#24A0ED', darkHex: '#0F6CB0' },
  { id: 'red', hex: '#E52D27', darkHex: '#9E1A16' },
  { id: 'green', hex: '#22C55E', darkHex: '#15803D' },
  { id: 'yellow', hex: '#FACC15', darkHex: '#B48806' },
];

const STAKES: readonly number[] = [500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];

/**
 * Team Up Step-2 Prize & Token Setup Modal matching our exact royal-blue gold-framed style:
 * - Authoritative wallet balance bar above Card 1
 * - Card 1: SELECT TOKEN / COLOR (4 color-reactive pawns + 4 color circles)
 * - Card 2: 2v2 PRIZE SELECTOR (shows T1: Red & Yellow vs T2: Green & Blue,
 *   - / + stake stepper, golden WIN EACH card with total 4P pot, glowing PLAY button)
 */
export function TeamUpSetupModal({
  visible,
  playerMode,
  gameMode,
  coins,
  diamonds,
  onBack,
  onPlay,
}: TeamUpSetupModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const [tokenStyle, setTokenStyle] = useState<TokenStyleId>('classic');
  const [color, setColor] = useState<ColorId>('blue');
  const [stakeIdx, setStakeIdx] = useState(1); // default 1,000 -> pot 4,000 -> 1,900 each winner

  const entryFee = STAKES[stakeIdx];
  const potTotal = entryFee * 4;
  const prizePool = Math.round(potTotal * 0.95); // 5% rake matching DB rake_bps = 500
  const winEach = Math.floor(prizePool / 2);

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        tokenTitle: 'टोकन / रंग निवडा',
        prizeTitle: gameMode === 'quick' ? 'टीम अप क्विक • 2v2' : 'टीम अप क्लासिक • 2v2',
        winEach: 'प्रत्येकी जिंका',
        entry: 'प्रवेश',
        pot: 'एकूण पॉट',
        play: 'खेळा',
      };
    }
    if (lang === 'hi') {
      return {
        tokenTitle: 'टोकन / रंग चुनें',
        prizeTitle: gameMode === 'quick' ? 'टीम अप क्विक • 2v2' : 'टीम अप क्लासिक • 2v2',
        winEach: 'प्रत्येक को जीत',
        entry: 'प्रवेश',
        pot: 'कुल पॉट',
        play: 'खेलें',
      };
    }
    return {
      tokenTitle: 'SELECT TOKEN / COLOR',
      prizeTitle: gameMode === 'quick' ? 'TEAM UP QUICK • 2v2' : 'TEAM UP CLASSIC • 2v2',
      winEach: 'WIN EACH',
      entry: 'Entry',
      pot: 'Pot',
      play: 'PLAY',
    };
  }, [lang, gameMode]);

  const panelW = Math.min(screenW - 52, 330);

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onBack}>
      <View
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top, 14), paddingBottom: Math.max(insets.bottom, 14) },
        ]}>
        <View style={styles.centerCol}>
          {/* Balance Bar */}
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

          {/* Card 1: SELECT TOKEN / COLOR */}
          <View style={[styles.panelGlow, { width: panelW + 6 }]}>
            <View style={styles.cardFrame}>
              <Image pointerEvents="none" source={PANEL_ROYAL_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />
              <Text style={styles.titleTxt}>{labels.tokenTitle}</Text>

              <View style={styles.tokensRow}>
                {TOKEN_ORDER.map(tid => {
                  const active = tokenStyle === tid;
                  return (
                    <Pressable key={tid} onPress={() => setTokenStyle(tid)} style={({ pressed }) => [styles.tokenSlot, pressed && styles.pressed]}>
                      <Image
                        source={TOKEN_IMAGES[tid][color]}
                        resizeMode="contain"
                        fadeDuration={0}
                        style={[styles.tokenImg, tid !== 'classic' && styles.tokenBoost, active && styles.tokenActive]}
                      />
                      {active ? (
                        <View style={styles.checkBadge}>
                          <Text style={styles.checkGlyph}>✓</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.dashRow}>
                {Array.from({ length: 16 }).map((_, i) => (
                  <View key={i} style={styles.dashSeg} />
                ))}
              </View>

              <View style={styles.colorsRow}>
                {COLOR_OPTIONS.map(opt => {
                  const active = color === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setColor(opt.id)}
                      style={[
                        styles.colorCircle,
                        { backgroundColor: active ? opt.darkHex : opt.hex },
                        active && styles.colorCircleActive,
                      ]}>
                      {active ? <Text style={styles.colorCheck}>✓</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Card 2: 2v2 PRIZE SELECTOR */}
          <View style={[styles.panelGlow, { width: panelW + 6, marginTop: 14 }]}>
            <View style={styles.cardFrame}>
              <Image pointerEvents="none" source={PANEL_ROYAL_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />
              <Text style={styles.titleTxt}>{labels.prizeTitle}</Text>

              {/* Team Pairing Chips */}
              <View style={styles.teamChipsRow}>
                <View style={styles.teamChip}>
                  <View style={[styles.teamDot, { backgroundColor: '#EF4444' }]} />
                  <View style={[styles.teamDot, { backgroundColor: '#FACC15' }]} />
                  <Text style={styles.teamChipTxt}>Team 1</Text>
                </View>
                <Text style={styles.vsMini}>VS</Text>
                <View style={styles.teamChip}>
                  <View style={[styles.teamDot, { backgroundColor: '#22C55E' }]} />
                  <View style={[styles.teamDot, { backgroundColor: '#3B82F6' }]} />
                  <Text style={styles.teamChipTxt}>Team 2</Text>
                </View>
              </View>

              {/* Stake Stepper Row */}
              <View style={styles.stakeRow}>
                <Pressable
                  onPress={() => setStakeIdx(i => Math.max(0, i - 1))}
                  disabled={stakeIdx === 0}
                  style={({ pressed }) => [styles.stepBtn, stakeIdx === 0 && styles.stepDisabled, pressed && styles.pressed]}>
                  <View style={styles.minusBar} />
                </Pressable>

                <View style={styles.goldCardOuter}>
                  <Image pointerEvents="none" source={CARD_GOLD_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />
                  <View style={styles.winInner}>
                    <Image
                      pointerEvents="none"
                      source={gameMode === 'quick' ? CARD_WIN_TEAL_BG : CARD_WIN_BG}
                      resizeMode="stretch"
                      fadeDuration={0}
                      style={styles.bgFill}
                    />
                    <Text style={styles.winHead}>{labels.winEach}</Text>
                    <View style={styles.winAmtPill}>
                      <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.winCoin} />
                      <Text style={styles.winAmtTxt}>{winEach.toLocaleString()}</Text>
                    </View>
                  </View>
                  <Text style={styles.entryTxt}>
                    {labels.entry}: {entryFee.toLocaleString()} • {labels.pot}: {potTotal.toLocaleString()}
                  </Text>
                </View>

                <Pressable
                  onPress={() => setStakeIdx(i => Math.min(STAKES.length - 1, i + 1))}
                  disabled={stakeIdx === STAKES.length - 1}
                  style={({ pressed }) => [
                    styles.stepBtn,
                    stakeIdx === STAKES.length - 1 && styles.stepDisabled,
                    pressed && styles.pressed,
                  ]}>
                  <View style={styles.minusBar} />
                  <View style={styles.plusVertBar} />
                </Pressable>
              </View>

              <View style={styles.playCenter}>
                <View style={styles.playGlow}>
                  <Pressable
                    onPress={() => onPlay({ playerMode, gameMode, tokenStyle, color, entryFee, winEach, potTotal })}
                    style={({ pressed }) => [styles.playBtn, pressed && styles.pressed]}>
                    <Image pointerEvents="none" source={BTN_NEXT_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />
                    <Text style={styles.playTxt}>{labels.play}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </View>

        <Pressable
          onPress={onBack}
          hitSlop={12}
          style={({ pressed }) => [styles.backBtn, { bottom: Math.max(insets.bottom, 14) + 10 }, pressed && styles.pressed]}>
          <Image source={ICON_BACK_GOLD} resizeMode="contain" fadeDuration={0} style={styles.backImg} />
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2, 7, 20, 0.88)', alignItems: 'center', justifyContent: 'center' },
  centerCol: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.88, transform: [{ scale: 0.94 }] },

  balRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, marginBottom: 8 },
  balItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  balIcon: { width: 24, height: 24 },
  balTxt: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', includeFontPadding: false },

  panelGlow: {
    padding: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(246, 200, 70, 0.16)',
    shadowColor: '#F5C438',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 9,
    elevation: 14,
  },
  cardFrame: { width: '100%', borderWidth: 1.8, borderColor: '#F6CA4E', borderRadius: 4, paddingVertical: 14, paddingHorizontal: 14, overflow: 'hidden' },
  bgFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  titleTxt: {
    color: '#F8D462',
    fontSize: 17.5,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 0.6,
    textAlign: 'center',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },

  tokensRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', marginVertical: 12 },
  tokenSlot: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  tokenImg: { width: 46, height: 46 },
  tokenBoost: { width: 52, height: 52 },
  tokenActive: { transform: [{ scale: 1.07 }] },
  checkBadge: { position: 'absolute', top: -1, left: -1, width: 19, height: 19, borderRadius: 4, backgroundColor: '#052A6B', borderWidth: 1.8, borderColor: '#FFE066', alignItems: 'center', justifyContent: 'center' },
  checkGlyph: { color: '#FFE066', fontSize: 12, fontWeight: '900', includeFontPadding: false },

  dashRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, marginBottom: 12 },
  dashSeg: { width: 9, height: 2, borderRadius: 1, backgroundColor: '#56B4E9', opacity: 0.9 },

  colorsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 22 },
  colorCircle: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: '#E8F2FF', alignItems: 'center', justifyContent: 'center' },
  colorCircleActive: { borderColor: '#FFFFFF', borderWidth: 2.5, transform: [{ scale: 1.08 }] },
  colorCheck: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', includeFontPadding: false },

  teamChipsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 12 },
  teamChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(4, 24, 62, 0.72)', borderWidth: 1.2, borderColor: 'rgba(246, 200, 70, 0.55)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 },
  teamDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: '#FFFFFF' },
  teamChipTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  vsMini: { color: '#FFE87A', fontSize: 13, fontWeight: '900', fontStyle: 'italic' },

  stakeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 16 },
  stepBtn: { width: 42, height: 42, borderRadius: 10, borderWidth: 2.6, borderColor: '#FFFFFF', backgroundColor: 'rgba(6, 38, 96, 0.35)', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  stepDisabled: { opacity: 0.36 },
  minusBar: { width: 19, height: 5, borderRadius: 2, backgroundColor: '#FFFFFF' },
  plusVertBar: { position: 'absolute', width: 5, height: 19, borderRadius: 2, backgroundColor: '#FFFFFF' },

  goldCardOuter: { flex: 1, marginHorizontal: 10, borderRadius: 14, borderWidth: 2.2, borderColor: '#FDE047', padding: 5, paddingBottom: 6, alignItems: 'center', overflow: 'hidden', elevation: 10 },
  winInner: { width: '100%', borderRadius: 9, borderWidth: 1.2, borderColor: 'rgba(255,232,122,0.55)', paddingVertical: 8, paddingHorizontal: 8, alignItems: 'center', overflow: 'hidden' },
  winHead: { color: '#FFFFFF', fontSize: 13, fontWeight: '900', letterSpacing: 0.5, marginBottom: 5 },
  winAmtPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, width: '90%', backgroundColor: 'rgba(18, 32, 8, 0.62)', borderRadius: 7, paddingVertical: 4 },
  winCoin: { width: 17, height: 17 },
  winAmtTxt: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', includeFontPadding: false },
  entryTxt: { color: '#1E293B', fontSize: 10.5, fontWeight: '900', marginTop: 4, includeFontPadding: false },

  playCenter: { alignItems: 'center' },
  playGlow: { padding: 2.5, borderRadius: 999, backgroundColor: 'rgba(246, 200, 70, 0.2)', elevation: 10 },
  playBtn: { minWidth: 132, borderWidth: 2, borderColor: '#F8D056', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 34, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  playTxt: { color: '#FFFFFF', fontSize: 16.5, fontWeight: '900', letterSpacing: 0.9, includeFontPadding: false },

  backBtn: { position: 'absolute', left: 16, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  backImg: { width: 46, height: 46 },
});
