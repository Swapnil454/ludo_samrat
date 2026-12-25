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
import type { TokenStyleId } from './SelectTokenPlayerModal';

const PANEL_ROYAL_BG = require('../assets/themes/panel_online_royal_bg.webp');
const BTN_NEXT_BG = require('../assets/themes/btn_online_next.webp');
const CARD_WIN_BG = require('../assets/themes/card_online_win_bg.webp');
const CARD_WIN_TEAL_BG = require('../assets/themes/card_online_win_teal_bg.webp');
const CARD_GOLD_BG = require('../assets/themes/card_online_gold_bg.webp');
const ICON_BACK_GOLD = require('../assets/themes/icon_back_gold.webp');
const ICON_TROPHY = require('../assets/themes/icon_gold_trophy.webp');
const TOP_COIN_SPARKLE = require('../assets/home/top_coin_sparkle.webp');
const TOP_DIAMOND_SPARKLE = require('../assets/home/top_gem_sparkle.webp');

export type OnlineColorId = 'blue' | 'red' | 'green' | 'yellow';

export interface OnlineSetupSelection {
  tokenStyle: TokenStyleId;
  color: OnlineColorId;
  playerCount: 2 | 4 | 5 | 6;
  entryFee: number;
  winPrize: number;
}

interface OnlineSetupModalProps {
  visible: boolean;
  coins: number;
  diamonds: number;
  onBack: () => void;
  onNext: (selection: OnlineSetupSelection) => void;
}

const TOKEN_IMAGES: Record<TokenStyleId, Record<OnlineColorId, number>> = {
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
const COLOR_OPTIONS: ReadonlyArray<{ id: OnlineColorId; hex: string; darkHex: string }> = [
  { id: 'blue', hex: '#24A0ED', darkHex: '#0F6CB0' },
  { id: 'red', hex: '#E52D27', darkHex: '#9E1A16' },
  { id: 'green', hex: '#22C55E', darkHex: '#15803D' },
  { id: 'yellow', hex: '#FACC15', darkHex: '#B48806' },
];

const STAKES: readonly number[] = [500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
const DASH_COUNT = 16;

/**
 * Exact Online Step-2 setup modal matching reference media_1798203367938_71d7feac.jpg:
 * - Coins & Diamonds balance bar aligned above Card 1
 * - Card 1: SELECT TOKEN / COLOR (4 color-reactive pawns + dashed divider + 4 color circles)
 * - Card 2: SELECT PLAYERS (2 / 4 Players + bottom-right 5P/6P maroon-gold toggle switch)
 * - Card 3: SELECT GAME (UP TO 8x crimson ribbon + 3D trophy, - [WIN / Entry gold-olive card] +, NEXT pill)
 * - Bottom-left gold-blue U-turn back button
 */
export function OnlineSetupModal({ visible, coins, diamonds, onBack, onNext }: OnlineSetupModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const [tokenStyle, setTokenStyle] = useState<TokenStyleId>('classic');
  const [color, setColor] = useState<OnlineColorId>('red');
  const [is56Mode, setIs56Mode] = useState(false);
  const [playerCount, setPlayerCount] = useState<2 | 4 | 5 | 6>(2);
  const [stakeIdx, setStakeIdx] = useState(1); // default 1,000 -> WIN 1,900

  const activeColor: OnlineColorId = is56Mode ? 'blue' : color;
  const entryFee = is56Mode ? 10000 : STAKES[stakeIdx];
  const multiplier = is56Mode
    ? playerCount === 2
      ? 1.9
      : playerCount === 4
      ? 3.8
      : playerCount === 5
      ? 3.75
      : 4.5
    : playerCount === 2
    ? 1.9
    : playerCount === 4
    ? 3.8
    : playerCount === 5
    ? 3.75
    : 4.5;
  const winPrize = Math.round(entryFee * multiplier);

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        tokenTitle: 'टोकन / रंग निवडा',
        tokenOnlyTitle: 'टोकन निवडा',
        playersTitle: 'प्लेयर निवडा',
        p2: '२ प्लेयर्स',
        p4: '४ प्लेयर्स',
        p5: '५ प्लेयर्स',
        p6: '६ प्लेयर्स',
        gameTitle: 'गेम निवडा',
        upTo8: '०८ पर्यंत',
        upTo25: '२५ पर्यंत',
        win: 'जिंका',
        entry: 'प्रवेश',
        next: 'पुढे',
      };
    }
    if (lang === 'hi') {
      return {
        tokenTitle: 'टोकन / रंग चुनें',
        tokenOnlyTitle: 'टोकन चुनें',
        playersTitle: 'प्लेयर चुनें',
        p2: '2 प्लेयर्स',
        p4: '4 प्लेयर्स',
        p5: '5 प्लेयर्स',
        p6: '6 प्लेयर्स',
        gameTitle: 'गेम चुनें',
        upTo8: '08 तक',
        upTo25: '25 तक',
        win: 'जीतें',
        entry: 'प्रवेश',
        next: 'आगे',
      };
    }
    return {
      tokenTitle: 'SELECT TOKEN / COLOR',
      tokenOnlyTitle: 'SELECT TOKEN',
      playersTitle: 'SELECT PLAYERS',
      p2: '2 Players',
      p4: '4 Players',
      p5: '5 Players',
      p6: '6 Players',
      gameTitle: 'SELECT GAME',
      upTo8: 'UP TO 8x',
      upTo25: 'UP TO 25x',
      win: 'WIN',
      entry: 'Entry',
      next: 'NEXT',
    };
  }, [lang]);

  const panelW = Math.min(screenW - 56, 326);
  const compact = screenH < 700;

  const cycleToken = (dir: -1 | 1) => {
    const idx = TOKEN_ORDER.indexOf(tokenStyle);
    const next = (idx + dir + TOKEN_ORDER.length) % TOKEN_ORDER.length;
    setTokenStyle(TOKEN_ORDER[next]);
  };

  const toggle56 = () => {
    setIs56Mode(prev => {
      const next = !prev;
      setPlayerCount(next ? 5 : 2);
      return next;
    });
  };

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onBack}>
      <View
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top, 10), paddingBottom: Math.max(insets.bottom, 10) },
        ]}>
        <View style={styles.centerCol}>
          {/* Top Coins & Diamonds Balance Bar */}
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
            <View style={[styles.cardFrame, { paddingVertical: compact ? 8 : 11 }]}>
              <Image pointerEvents="none" source={PANEL_ROYAL_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />

              <Text style={styles.titleTxt}>{is56Mode ? labels.tokenOnlyTitle : labels.tokenTitle}</Text>

              {/* 4 Color-Reactive Token Selector with Gold Arrows */}
              <View style={styles.tokenRow}>
                <Pressable onPress={() => cycleToken(-1)} hitSlop={10} style={({ pressed }) => [styles.arrowBtn, pressed && styles.pressed]}>
                  <View style={[styles.triArrow, styles.triLeft]} />
                </Pressable>

                <View style={styles.tokensStrip}>
                  {TOKEN_ORDER.map(tid => {
                    const active = tokenStyle === tid;
                    return (
                      <Pressable
                        key={tid}
                        onPress={() => setTokenStyle(tid)}
                        style={({ pressed }) => [styles.tokenSlot, pressed && styles.pressed]}>
                        <Image
                          source={TOKEN_IMAGES[tid][activeColor]}
                          resizeMode="contain"
                          fadeDuration={0}
                          style={[
                            styles.tokenImg,
                            tid !== 'classic' && styles.tokenImgBoost,
                            active && styles.tokenImgActive,
                          ]}
                        />
                        {active ? (
                          <View style={styles.tokenCheckBadge}>
                            <Text style={styles.tokenCheckGlyph}>✓</Text>
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable onPress={() => cycleToken(1)} hitSlop={10} style={({ pressed }) => [styles.arrowBtn, pressed && styles.pressed]}>
                  <View style={[styles.triArrow, styles.triRight]} />
                </Pressable>
              </View>

              {/* Crisp Dashed Cyan Horizontal Divider */}
              <View style={styles.dashRow}>
                {Array.from({ length: DASH_COUNT }).map((_, i) => (
                  <View key={i} style={styles.dashSeg} />
                ))}
              </View>

              {/* Color Circles Row (single centered Blue checkmark when 5P/6P is ON!) */}
              <View style={[styles.colorsRow, is56Mode && styles.colorsRowSingle]}>
                {(is56Mode ? COLOR_OPTIONS.slice(0, 1) : COLOR_OPTIONS).map(opt => {
                  const active = activeColor === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => !is56Mode && setColor(opt.id)}
                      disabled={is56Mode}
                      hitSlop={6}
                      style={({ pressed }) => [
                        styles.colorCircle,
                        { backgroundColor: active ? opt.darkHex : opt.hex },
                        active && styles.colorCircleActive,
                        pressed && !is56Mode && styles.pressed,
                      ]}>
                      {active ? <Text style={styles.colorCheck}>✓</Text> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Card 2: SELECT PLAYERS */}
          <View style={[styles.panelGlow, { width: panelW + 6, marginTop: compact ? 8 : 12 }]}>
            <View style={[styles.cardFrame, { paddingTop: compact ? 8 : 11, paddingBottom: compact ? 10 : 14 }]}>
              <Image pointerEvents="none" source={PANEL_ROYAL_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />

              <Text style={styles.titleTxt}>{labels.playersTitle}</Text>

              {is56Mode ? (
                <View style={[styles.playersGrid, { marginTop: compact ? 10 : 14 }]}>
                  {[
                    { count: 2 as const, label: labels.p2 },
                    { count: 4 as const, label: labels.p4 },
                    { count: 5 as const, label: labels.p5 },
                    { count: 6 as const, label: labels.p6 },
                  ].map(opt => {
                    const active = playerCount === opt.count;
                    return (
                      <Pressable
                        key={opt.count}
                        onPress={() => setPlayerCount(opt.count)}
                        style={({ pressed }) => [styles.playerGridItem, pressed && styles.pressed]}>
                        <View style={[styles.radioCircle, active && styles.radioCircleActive]}>
                          {active ? <Text style={styles.radioCheck}>✓</Text> : null}
                        </View>
                        <Text numberOfLines={1} style={styles.playerGridLabel}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View style={[styles.playersList, { marginTop: compact ? 8 : 12 }]}>
                  {[
                    { count: 2 as const, label: labels.p2 },
                    { count: 4 as const, label: labels.p4 },
                  ].map(opt => {
                    const active = playerCount === opt.count;
                    return (
                      <Pressable
                        key={opt.count}
                        onPress={() => setPlayerCount(opt.count)}
                        style={({ pressed }) => [styles.playerRow, pressed && styles.pressed]}>
                        <View style={[styles.radioCircle, active && styles.radioCircleActive]}>
                          {active ? <Text style={styles.radioCheck}>✓</Text> : null}
                        </View>
                        <Text style={styles.playerLabel}>{opt.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {/* Bottom-right 5P/6P Toggle Switch */}
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>5P/6P :</Text>
                <Pressable
                  onPress={toggle56}
                  hitSlop={8}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: is56Mode }}
                  style={[styles.toggleTrack, is56Mode && styles.toggleTrackOn]}>
                  <View style={[styles.toggleThumb, is56Mode && styles.toggleThumbOn]} />
                </Pressable>
              </View>
            </View>
          </View>

          {/* Card 3: SELECT GAME (Stake Stepper + Golden WIN Card + NEXT inside) */}
          <View style={[styles.panelGlow, { width: panelW + 6, marginTop: compact ? 8 : 12 }]}>
            <View style={[styles.cardFrame, { paddingTop: compact ? 8 : 11, paddingBottom: compact ? 12 : 16, paddingHorizontal: 10 }]}>
              <Image pointerEvents="none" source={PANEL_ROYAL_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />

              <Text style={styles.titleTxt}>{labels.gameTitle}</Text>

              {/* Left Crimson Ribbon "UP TO 8x" / "UP TO 25x" + Gleaming 3D Trophy */}
              <View style={styles.ribbonRow}>
                <View style={styles.ribbonTag}>
                  <Text style={styles.ribbonTxt}>{is56Mode ? labels.upTo25 : labels.upTo8}</Text>
                  <View style={styles.ribbonPoint} />
                </View>
                <Image source={ICON_TROPHY} resizeMode="contain" fadeDuration={0} style={styles.trophyImg} />
              </View>

              {/* Stepper Row: [ - ]  [ WIN / Entry Card ]  [ + ] (no +/- in 5P/6P mode!) */}
              <View style={[styles.stakeRow, is56Mode && styles.stakeRowSingle]}>
                {!is56Mode ? (
                  <Pressable
                    onPress={() => setStakeIdx(i => Math.max(0, i - 1))}
                    disabled={stakeIdx === 0}
                    hitSlop={10}
                    style={({ pressed }) => [
                      styles.stepBtn,
                      stakeIdx === 0 && styles.stepBtnDisabled,
                      pressed && styles.pressed,
                    ]}>
                    <View style={styles.minusBar} />
                  </Pressable>
                ) : null}

                <View style={styles.goldCardOuter}>
                  <Image pointerEvents="none" source={CARD_GOLD_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />

                  <View style={styles.winInnerBox}>
                    <Image
                      pointerEvents="none"
                      source={is56Mode ? CARD_WIN_TEAL_BG : CARD_WIN_BG}
                      resizeMode="stretch"
                      fadeDuration={0}
                      style={styles.bgFill}
                    />

                    <View style={styles.winHeadRow}>
                      <Image source={TOP_COIN_SPARKLE} resizeMode="contain" fadeDuration={0} style={styles.winCoinIcon} />
                      <Text style={styles.winHeadTxt}>{labels.win}</Text>
                    </View>

                    <View style={[styles.winAmountPill, is56Mode && styles.winAmountPillTeal]}>
                      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.winAmountTxt}>
                        {winPrize.toLocaleString()}
                      </Text>
                    </View>
                  </View>

                  <Text numberOfLines={1} style={styles.entryTxt}>
                    {labels.entry}: {entryFee.toLocaleString()}
                  </Text>
                </View>

                {!is56Mode ? (
                  <Pressable
                    onPress={() => setStakeIdx(i => Math.min(STAKES.length - 1, i + 1))}
                    disabled={stakeIdx === STAKES.length - 1}
                    hitSlop={10}
                    style={({ pressed }) => [
                      styles.stepBtn,
                      stakeIdx === STAKES.length - 1 && styles.stepBtnDisabled,
                      pressed && styles.pressed,
                    ]}>
                    <View style={styles.minusBar} />
                    <View style={styles.plusVertBar} />
                  </Pressable>
                ) : null}
              </View>

              {/* Glowing NEXT Pill INSIDE Card 3 */}
              <View style={styles.nextCenter}>
                <View style={styles.nextGlow}>
                  <Pressable
                    onPress={() =>
                      onNext({
                        tokenStyle,
                        color: activeColor,
                        playerCount,
                        entryFee,
                        winPrize,
                      })
                    }
                    style={({ pressed }) => [styles.nextBtn, pressed && styles.pressed]}>
                    <Image pointerEvents="none" source={BTN_NEXT_BG} resizeMode="stretch" fadeDuration={0} style={styles.bgFill} />
                    <Text style={styles.nextTxt}>{labels.next}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Bottom-Left Gold-Blue U-Turn Back Button */}
        <Pressable
          onPress={onBack}
          hitSlop={12}
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.backBtn,
            { bottom: Math.max(insets.bottom, 12) + 8 },
            pressed && styles.pressed,
          ]}>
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

  balRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, marginBottom: 6 },
  balItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  balIcon: { width: 24, height: 24 },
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
    shadowRadius: 9,
    elevation: 14,
  },
  cardFrame: {
    width: '100%',
    borderWidth: 1.8,
    borderColor: '#F6CA4E',
    borderRadius: 4,
    paddingHorizontal: 14,
    overflow: 'hidden',
    position: 'relative',
  },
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

  /* Card 1: Token / Color */
  tokenRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 10 },
  arrowBtn: { width: 22, height: 34, alignItems: 'center', justifyContent: 'center' },
  triArrow: { width: 0, height: 0, borderTopWidth: 8, borderBottomWidth: 8, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  triLeft: { borderRightWidth: 12, borderRightColor: '#FACC15' },
  triRight: { borderLeftWidth: 12, borderLeftColor: '#FACC15' },
  tokensStrip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4 },
  tokenSlot: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  tokenImg: { width: 46, height: 46 },
  tokenImgBoost: { width: 52, height: 52 },
  tokenImgActive: { transform: [{ scale: 1.07 }] },
  tokenCheckBadge: {
    position: 'absolute',
    top: -1,
    left: -1,
    width: 19,
    height: 19,
    borderRadius: 4,
    backgroundColor: '#052A6B',
    borderWidth: 1.8,
    borderColor: '#FFE066',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tokenCheckGlyph: { color: '#FFE066', fontSize: 12, fontWeight: '900', includeFontPadding: false, lineHeight: 13 },

  dashRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, marginBottom: 11 },
  dashSeg: { width: 9, height: 2, borderRadius: 1, backgroundColor: '#56B4E9', opacity: 0.9 },

  colorsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 24, marginBottom: 2 },
  colorsRowSingle: { justifyContent: 'center' },
  colorCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: '#E8F2FF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  colorCircleActive: { borderColor: '#FFFFFF', borderWidth: 2.5, transform: [{ scale: 1.08 }] },
  colorCheck: { color: '#FFFFFF', fontSize: 19, fontWeight: '900', includeFontPadding: false, textShadowColor: 'rgba(0,0,0,0.65)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },

  /* Card 2: Players */
  playersList: { alignSelf: 'center', gap: 14, minWidth: 162 },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  playersGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18, paddingHorizontal: 4 },
  playerGridItem: { width: '48%', flexDirection: 'row', alignItems: 'center', gap: 10 },
  playerGridLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  radioCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#052A6B',
    borderWidth: 2.8,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  radioCircleActive: { backgroundColor: '#0B49A4', borderColor: '#FFE87A' },
  radioCheck: { color: '#FFE066', fontSize: 19, fontWeight: '900', includeFontPadding: false, lineHeight: 21 },
  playerLabel: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 10 },
  toggleLabel: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900', includeFontPadding: false, letterSpacing: 0.3 },
  toggleTrack: {
    width: 50,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#5B0B0E',
    borderWidth: 1.5,
    borderColor: '#B47E1E',
    padding: 2,
    justifyContent: 'center',
  },
  toggleTrackOn: { backgroundColor: '#166534', borderColor: '#FACC15' },
  toggleThumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FACC15', alignSelf: 'flex-start', elevation: 3 },
  toggleThumbOn: { alignSelf: 'flex-end', backgroundColor: '#FFE87A' },

  /* Card 3: Stake Selector + Golden WIN Card + NEXT */
  ribbonRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginLeft: -10, marginBottom: -22, zIndex: 5 },
  ribbonTag: {
    backgroundColor: '#9E1418',
    paddingVertical: 4,
    paddingLeft: 10,
    paddingRight: 10,
    borderTopWidth: 1.2,
    borderBottomWidth: 1.2,
    borderColor: '#F4C64E',
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  ribbonTxt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900', includeFontPadding: false, letterSpacing: 0.3 },
  ribbonPoint: {
    position: 'absolute',
    right: -8,
    width: 0,
    height: 0,
    borderTopWidth: 10.5,
    borderBottomWidth: 10.5,
    borderLeftWidth: 8,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#9E1418',
  },
  trophyImg: { width: 36, height: 36, marginLeft: 7 },

  stakeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', marginTop: 18, marginBottom: 14 },
  stakeRowSingle: { justifyContent: 'center' },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 2.8,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(6, 38, 96, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  stepBtnDisabled: { opacity: 0.38 },
  minusBar: { width: 20, height: 5.5, borderRadius: 2, backgroundColor: '#FFFFFF' },
  plusVertBar: { position: 'absolute', width: 5.5, height: 20, borderRadius: 2, backgroundColor: '#FFFFFF' },

  goldCardOuter: {
    width: 126,
    borderRadius: 14,
    borderWidth: 2.2,
    borderColor: '#FDE047',
    padding: 5,
    paddingBottom: 6,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#F5C438',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 10,
  },
  winInnerBox: {
    width: '100%',
    borderRadius: 9,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 232, 122, 0.55)',
    paddingTop: 7,
    paddingBottom: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
    overflow: 'hidden',
  },
  winHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginBottom: 6 },
  winCoinIcon: { width: 28, height: 28 },
  winHeadTxt: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  winAmountPill: {
    width: '92%',
    backgroundColor: 'rgba(22, 34, 8, 0.62)',
    borderRadius: 7,
    paddingVertical: 4,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  winAmountPillTeal: { backgroundColor: 'rgba(6, 56, 52, 0.65)' },
  winAmountTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', includeFontPadding: false },
  entryTxt: { color: '#1E293B', fontSize: 11.5, fontWeight: '900', marginTop: 4, includeFontPadding: false },

  nextCenter: { alignItems: 'center' },
  nextGlow: {
    padding: 2.5,
    borderRadius: 999,
    backgroundColor: 'rgba(246, 200, 70, 0.2)',
    shadowColor: '#F5C438',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 8,
    elevation: 10,
  },
  nextBtn: {
    minWidth: 122,
    borderWidth: 2,
    borderColor: '#F8D056',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 30,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  nextTxt: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: 0.8,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2.5,
  },

  backBtn: { position: 'absolute', left: 16, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  backImg: { width: 46, height: 46 },
});
