import React, { useMemo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../i18n/I18nContext';

const TOKEN_PIN_BLUE = require('../assets/themes/token_pin_blue.webp');
const TOKEN_PIN_RED = require('../assets/themes/token_pin_red.webp');
const TOKEN_PIN_GREEN = require('../assets/themes/token_pin_green.webp');
const TOKEN_PIN_YELLOW = require('../assets/themes/token_pin_yellow.webp');
const TOKEN_HAMMER_MAP: Record<PlayerColorId, number> = {
  blue: require('../assets/themes/token_hammer_blue.webp'),
  red: require('../assets/themes/token_hammer_red.webp'),
  green: require('../assets/themes/token_hammer_green.webp'),
  yellow: require('../assets/themes/token_hammer_yellow.webp'),
};
const TOKEN_NINJA_MAP: Record<PlayerColorId, number> = {
  blue: require('../assets/themes/token_ninja_blue.webp'),
  red: require('../assets/themes/token_ninja_red.webp'),
  green: require('../assets/themes/token_ninja_green.webp'),
  yellow: require('../assets/themes/token_ninja_yellow.webp'),
};
const TOKEN_MASCOT_MAP: Record<PlayerColorId, number> = {
  blue: require('../assets/themes/token_mascot_blue.webp'),
  red: require('../assets/themes/token_mascot_red.webp'),
  green: require('../assets/themes/token_mascot_green.webp'),
  yellow: require('../assets/themes/token_mascot_yellow.webp'),
};
const ICON_BACK_GOLD = require('../assets/themes/icon_back_gold.webp');

export type PlayerColorId = 'blue' | 'red' | 'green' | 'yellow';
export type PlayerCountOption = 2 | 4;
export type TokenStyleId = 'classic' | 'hammer' | 'ninja' | 'mascot';

const COLOR_OPTIONS: readonly { id: PlayerColorId; hex: string; border: string; pin: number }[] = [
  { id: 'blue', hex: '#1E96FF', border: '#8FD0FF', pin: TOKEN_PIN_BLUE },
  { id: 'red', hex: '#EC1F27', border: '#FF8D92', pin: TOKEN_PIN_RED },
  { id: 'green', hex: '#10F25A', border: '#9EFFBE', pin: TOKEN_PIN_GREEN },
  { id: 'yellow', hex: '#FFE61B', border: '#FFF6A3', pin: TOKEN_PIN_YELLOW },
];

interface SelectTokenPlayerModalProps {
  visible: boolean;
  isRush?: boolean;
  onBack: () => void;
  onPlay: (config: {
    color: PlayerColorId;
    tokenStyle: TokenStyleId;
    playerCount: PlayerCountOption;
  }) => void;
}

/**
 * Exact classic "CHOOSE TOKEN / COLOR" & "SELECT PLAYERS" modal matching
 * media_1798055433823_e1f76f6f.jpg 1:1 — every token, arrow, color disc, and player
 * count radio is genuinely separate and interactive!
 */
export function SelectTokenPlayerModal({ visible, isRush = false, onBack, onPlay }: SelectTokenPlayerModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const [color, setColor] = useState<PlayerColorId>('blue');
  const [playerCount, setPlayerCount] = useState<PlayerCountOption>(2);
  const [tokenStyle, setTokenStyle] = useState<TokenStyleId>('classic');

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        tokenTitle: 'टोकन / रंग निवडा',
        playersTitle: 'प्लेयर निवडा',
        p2: '२ प्लेयर्स',
        p4: '४ प्लेयर्स',
        play: 'खेळा',
      };
    }
    if (lang === 'hi') {
      return {
        tokenTitle: 'टोकन / रंग चुनें',
        playersTitle: 'प्लेयर चुनें',
        p2: '2 प्लेयर्स',
        p4: '4 प्लेयर्स',
        play: 'खेलें',
      };
    }
    return {
      tokenTitle: 'CHOOSE TOKEN / COLOR',
      playersTitle: 'SELECT PLAYERS',
      p2: '2 Players',
      p4: '4 Players',
      play: 'PLAY',
    };
  }, [lang]);

  const activePin = COLOR_OPTIONS.find(c => c.id === color)?.pin ?? TOKEN_PIN_BLUE;

  const tokens: readonly { id: TokenStyleId; image: number; name: string }[] = [
    { id: 'classic', image: activePin, name: 'Pin' },
    { id: 'hammer', image: TOKEN_HAMMER_MAP[color], name: 'Hammer' },
    { id: 'ninja', image: TOKEN_NINJA_MAP[color], name: 'Wind' },
    { id: 'mascot', image: TOKEN_MASCOT_MAP[color], name: 'Cool' },
  ];

  const cardW = Math.min(screenW - 44, 336);

  const renderPlayerOption = (count: PlayerCountOption, label: string) => {
    const active = playerCount === count;
    return (
      <Pressable
        key={count}
        onPress={() => setPlayerCount(count)}
        style={({ pressed }) => [styles.playerRow, pressed && styles.pressed]}>
        <View style={[styles.playerRadio, active && styles.playerRadioActive]}>
          {active ? <Text style={styles.playerCheck}>✓</Text> : null}
        </View>
        <Text style={styles.playerTxt}>{label}</Text>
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
          {/* 3-Step Wizard Indicator Dots */}
          <View style={styles.stepDotsRow}>
            <View style={styles.stepDotDone} />
            <View style={styles.stepDotDone} />
            <View style={[styles.stepDot, styles.stepDotActive]} />
          </View>

          {/* Top Card: All 4 Unlocked Color-Matched Tokens (NO arrows, NO locks!) + Color Discs */}
          <View style={[styles.cardOuter, { width: cardW }]}>
          <View style={styles.card}>
            <View pointerEvents="none" style={styles.cardTopSheen} />
            <Text style={styles.titleTxt}>{labels.tokenTitle}</Text>

            <View style={styles.tokensStripFull}>
              {tokens.map(tok => {
                const isSel = tok.id === tokenStyle;
                return (
                  <Pressable
                    key={tok.id}
                    onPress={() => setTokenStyle(tok.id)}
                    style={({ pressed }) => [
                      styles.tokenSlot,
                      isSel && styles.tokenSlotActive,
                      pressed && styles.pressed,
                    ]}>
                    <Image source={tok.image} resizeMode="contain" style={styles.tokenImg} />
                    <Text style={[styles.tokenNameTxt, isSel && styles.tokenNameTxtActive]}>
                      {tok.name}
                    </Text>
                    {isSel ? (
                      <View style={styles.tokenCheckBadge}>
                        <Text style={styles.tokenCheckTxt}>✓</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            {/* Real Spaced Dashed Cyan Divider (Android RN ignores borderStyle dashed on 1px height!) */}
            <View style={styles.dashedRow}>
              {Array.from({ length: 18 }, (_, i) => (
                <View key={i} style={styles.dashSegment} />
              ))}
            </View>

            {/* 4 Interactive Color Selection Circles */}
            <View style={styles.colorRow}>
              {COLOR_OPTIONS.map(c => {
                const selected = c.id === color;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setColor(c.id)}
                    accessibilityLabel={`Select ${c.id}`}
                    style={({ pressed }) => [
                      styles.colorDisc,
                      { backgroundColor: c.hex, borderColor: selected ? '#FFFFFF' : 'rgba(0,0,0,0.28)' },
                      selected && styles.colorDiscActive,
                      pressed && styles.pressed,
                    ]}>
                    {selected ? <Text style={styles.colorCheck}>✓</Text> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
          </View>

          {/* Bottom Card: SELECT PLAYERS (auto 4-player parallel in Rush Mode!) */}
          <View style={[styles.cardOuter, { width: cardW }]}>
          <View style={[styles.card, styles.playersCard]}>
            <View pointerEvents="none" style={styles.cardTopSheen} />
            <Text style={styles.titleTxt}>{labels.playersTitle}</Text>

            {isRush ? (
              <View style={styles.playersList}>
                <View style={styles.playerRow}>
                  <View style={[styles.playerRadio, styles.playerRadioActive]}>
                    <Text style={styles.playerCheck}>✓</Text>
                  </View>
                  <Text style={styles.playerTxt}>{labels.p4} (Rush)</Text>
                </View>
              </View>
            ) : (
              <View style={styles.playersList}>
                {renderPlayerOption(2, labels.p2)}
                {renderPlayerOption(4, labels.p4)}
              </View>
            )}
          </View>
          </View>

          {/* Sleek Uniform-Border Glossy Golden PLAY Button */}
          <Pressable
            onPress={() => onPlay({ color, tokenStyle, playerCount: isRush ? 4 : playerCount })}
            style={({ pressed }) => [styles.playBtnFace, pressed && styles.pressed]}>
            <View pointerEvents="none" style={styles.btnTopGlossGold} />
            <Text style={styles.playBtnTxt}>{labels.play}</Text>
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
  centerCol: { alignItems: 'center', justifyContent: 'center', gap: 12 },
  stepDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: -2,
  },
  stepDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(245, 200, 66, 0.45)',
  },
  stepDotDone: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  stepDotActive: {
    width: 24,
    backgroundColor: '#F5C842',
    borderColor: '#FFF3B0',
  },
  pressed: { opacity: 0.88, transform: [{ scale: 0.93 }] },

  cardOuter: {
    borderRadius: 22,
    padding: 2.5,
    backgroundColor: '#F5C842',
    borderWidth: 1,
    borderColor: '#9A6700',
    elevation: 14,
  },
  card: {
    width: '100%',
    backgroundColor: '#072E70',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 240, 175, 0.45)',
    borderRadius: 19.5,
    paddingTop: 14,
    paddingBottom: 16,
    paddingHorizontal: 14,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  playersCard: {
    paddingBottom: 18,
  },
  cardTopSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '40%',
    backgroundColor: 'rgba(66, 146, 245, 0.16)',
  },

  titleTxt: {
    color: '#F7D362',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 12,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 2,
  },

  tokensStripFull: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  tokenSlot: {
    flex: 1,
    height: 74,
    borderRadius: 14,
    backgroundColor: 'rgba(4, 22, 58, 0.65)',
    borderWidth: 1.5,
    borderColor: 'rgba(130, 188, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 2,
    position: 'relative',
  },
  tokenSlotActive: {
    backgroundColor: 'rgba(245, 200, 66, 0.16)',
    borderWidth: 2,
    borderColor: '#F6CE4B',
    elevation: 6,
  },
  tokenImg: { width: 44, height: 44 },
  tokenNameTxt: {
    color: '#B8D4FA',
    fontSize: 10.5,
    fontWeight: '800',
    includeFontPadding: false,
  },
  tokenNameTxtActive: {
    color: '#FFE680',
    fontWeight: '900',
  },
  tokenCheckBadge: {
    position: 'absolute',
    top: -6,
    right: -5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#13A34A',
    borderWidth: 1.8,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  tokenCheckTxt: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    includeFontPadding: false,
  },

  dashedRow: {
    width: '92%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 10,
  },
  dashSegment: {
    width: 8,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(64, 184, 255, 0.78)',
  },

  colorRow: {
    width: '86%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 6,
  },
  colorDisc: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  colorDiscActive: {
    transform: [{ scale: 1.08 }],
    borderWidth: 2.5,
    elevation: 7,
  },
  colorCheck: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  toastPill: {
    position: 'absolute',
    top: '43%',
    zIndex: 25,
    backgroundColor: 'rgba(8, 24, 58, 0.96)',
    borderWidth: 1.5,
    borderColor: '#F4C64E',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  toastTxt: { color: '#FFE680', fontSize: 12, fontWeight: '800' },

  playersList: { gap: 14, alignSelf: 'center', paddingRight: 10 },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  playerRadio: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#063376',
    borderWidth: 2.8,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerRadioActive: { backgroundColor: '#0B49A4', borderColor: '#FFE066' },
  playerCheck: { color: '#FFE066', fontSize: 19, fontWeight: '900', includeFontPadding: false, lineHeight: 21 },
  playerTxt: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },

  playBtnFace: {
    minWidth: 164,
    marginTop: 4,
    backgroundColor: '#F5B82E',
    borderWidth: 2,
    borderColor: '#FFF0A6',
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 34,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    elevation: 8,
  },
  btnTopGlossGold: {
    position: 'absolute',
    top: 2,
    left: 16,
    right: 16,
    height: '38%',
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  playBtnTxt: {
    color: '#3B1700',
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: 1.0,
    includeFontPadding: false,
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
});
