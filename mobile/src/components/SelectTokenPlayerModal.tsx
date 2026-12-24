import React, { useMemo, useRef, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../i18n/I18nContext';

const TOKEN_PIN_BLUE = require('../assets/themes/token_pin_blue.webp');
const TOKEN_PIN_RED = require('../assets/themes/token_pin_red.webp');
const TOKEN_PIN_GREEN = require('../assets/themes/token_pin_green.webp');
const TOKEN_PIN_YELLOW = require('../assets/themes/token_pin_yellow.webp');
const TOKEN_HAMMER = require('../assets/themes/token_hammer.webp');
const TOKEN_NINJA = require('../assets/themes/token_ninja.webp');
const TOKEN_MASCOT = require('../assets/themes/token_mascot.webp');
const ICON_LOCK_GOLD = require('../assets/themes/icon_lock_gold.webp');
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
export function SelectTokenPlayerModal({ visible, onBack, onPlay }: SelectTokenPlayerModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const [color, setColor] = useState<PlayerColorId>('blue');
  const [playerCount, setPlayerCount] = useState<PlayerCountOption>(2);
  const [tokenStyle, setTokenStyle] = useState<TokenStyleId>('classic');
  const [lockedToast, setLockedToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        tokenTitle: 'टोकन / रंग निवडा',
        playersTitle: 'प्लेयर निवडा',
        p2: '२ प्लेयर्स',
        p4: '४ प्लेयर्स',
        play: 'खेळा',
        locked: 'स्टोअरमध्ये अनलॉक करा',
      };
    }
    if (lang === 'hi') {
      return {
        tokenTitle: 'टोकन / रंग चुनें',
        playersTitle: 'प्लेयर चुनें',
        p2: '2 प्लेयर्स',
        p4: '4 प्लेयर्स',
        play: 'खेलें',
        locked: 'स्टोर में अनलॉक करें',
      };
    }
    return {
      tokenTitle: 'CHOOSE TOKEN / COLOR',
      playersTitle: 'SELECT PLAYERS',
      p2: '2 Players',
      p4: '4 Players',
      play: 'PLAY',
      locked: 'Unlock this token in Store',
    };
  }, [lang]);

  const activePin = COLOR_OPTIONS.find(c => c.id === color)?.pin ?? TOKEN_PIN_BLUE;

  const tokens: readonly { id: TokenStyleId; image: number; locked: boolean }[] = [
    { id: 'classic', image: activePin, locked: false },
    { id: 'hammer', image: TOKEN_HAMMER, locked: true },
    { id: 'ninja', image: TOKEN_NINJA, locked: true },
    { id: 'mascot', image: TOKEN_MASCOT, locked: true },
  ];

  const showLockedNotice = () => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setLockedToast(labels.locked);
    toastTimerRef.current = setTimeout(() => setLockedToast(null), 1600);
  };

  const handleTokenPress = (id: TokenStyleId, locked: boolean) => {
    if (locked) {
      showLockedNotice();
      return;
    }
    setTokenStyle(id);
  };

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
          {/* Top Card: Token Style Carousel + Dashed Divider + 4 Interactive Color Discs */}
          <View style={[styles.card, { width: cardW }]}>
            <View pointerEvents="none" style={styles.cardTopSheen} />
            <Text style={styles.titleTxt}>{labels.tokenTitle}</Text>

            <View style={styles.tokenRow}>
              <Pressable
                onPress={() => setTokenStyle('classic')}
                hitSlop={10}
                style={({ pressed }) => [styles.arrowBtn, pressed && styles.pressed]}>
                <View style={styles.triLeft} />
              </Pressable>

              <View style={styles.tokensStrip}>
                {tokens.map(tok => {
                  const isSel = tok.id === tokenStyle && !tok.locked;
                  return (
                    <Pressable
                      key={tok.id}
                      onPress={() => handleTokenPress(tok.id, tok.locked)}
                      style={({ pressed }) => [styles.tokenSlot, pressed && styles.pressed]}>
                      <Image
                        source={tok.image}
                        resizeMode="contain"
                        style={[styles.tokenImg, tok.locked && styles.tokenLocked]}
                      />
                      {isSel ? (
                        <View style={styles.tokenCheckBadge}>
                          <Text style={styles.tokenCheckTxt}>✓</Text>
                        </View>
                      ) : null}
                      {tok.locked ? (
                        <Image
                          source={ICON_LOCK_GOLD}
                          resizeMode="contain"
                          style={styles.lockBadge}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={showLockedNotice}
                hitSlop={10}
                style={({ pressed }) => [styles.arrowBtn, pressed && styles.pressed]}>
                <View style={styles.triRight} />
              </Pressable>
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

          {lockedToast ? (
            <View style={styles.toastPill}>
              <Text style={styles.toastTxt}>{lockedToast}</Text>
            </View>
          ) : null}

          {/* Bottom Card: SELECT PLAYERS (2 Players / 4 Players) */}
          <View style={[styles.card, styles.playersCard, { width: cardW }]}>
            <View pointerEvents="none" style={styles.cardTopSheen} />
            <Text style={styles.titleTxt}>{labels.playersTitle}</Text>

            <View style={styles.playersList}>
              {renderPlayerOption(2, labels.p2)}
              {renderPlayerOption(4, labels.p4)}
            </View>
          </View>

          {/* Glossy Royal Blue PLAY Button */}
          <Pressable
            onPress={() => onPlay({ color, tokenStyle, playerCount })}
            style={({ pressed }) => [styles.playBtnWrap, pressed && styles.pressed]}>
            <View style={styles.playBtnLip} />
            <View style={styles.playBtnFace}>
              <View pointerEvents="none" style={styles.btnTopGloss} />
              <Text style={styles.playBtnTxt}>{labels.play}</Text>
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
  centerCol: { alignItems: 'center', justifyContent: 'center', gap: 14 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.93 }] },

  card: {
    backgroundColor: '#052B68',
    borderWidth: 2,
    borderColor: '#F4C64E',
    borderRadius: 4,
    paddingTop: 14,
    paddingBottom: 16,
    paddingHorizontal: 14,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    elevation: 8,
  },
  playersCard: {
    paddingBottom: 18,
  },
  cardTopSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '44%',
    backgroundColor: 'rgba(30, 108, 212, 0.22)',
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

  tokenRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  arrowBtn: {
    width: 24,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  triLeft: {
    width: 0,
    height: 0,
    borderTopWidth: 8,
    borderBottomWidth: 8,
    borderRightWidth: 13,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: '#FFDA24',
  },
  triRight: {
    width: 0,
    height: 0,
    borderTopWidth: 8,
    borderBottomWidth: 8,
    borderLeftWidth: 13,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#FFDA24',
  },
  tokensStrip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tokenSlot: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tokenImg: { width: 48, height: 48 },
  tokenLocked: { opacity: 0.9 },
  tokenCheckBadge: {
    position: 'absolute',
    top: 2,
    left: 2,
    width: 19,
    height: 19,
    borderRadius: 4,
    backgroundColor: '#0A3370',
    borderWidth: 1.8,
    borderColor: '#DDF06E',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    elevation: 4,
  },
  tokenCheckTxt: {
    color: '#FFE62A',
    fontSize: 16,
    fontWeight: '900',
    includeFontPadding: false,
    lineHeight: 17,
    marginTop: -2,
    marginLeft: 2,
    textShadowColor: '#04122B',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  lockBadge: { position: 'absolute', top: 0, left: 0, width: 17, height: 17 },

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

  playBtnWrap: {
    minWidth: 142,
    marginTop: 2,
    position: 'relative',
    paddingBottom: 3,
  },
  playBtnLip: {
    position: 'absolute',
    top: 3,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 999,
    backgroundColor: '#042454',
  },
  playBtnFace: {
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
  playBtnTxt: {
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
});
