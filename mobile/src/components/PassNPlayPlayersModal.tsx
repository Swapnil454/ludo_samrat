import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '../i18n/I18nContext';
import type { PassNPlayGameMode } from './PassNPlayModeModal';
import type { PlayerColorId, TokenStyleId } from './SelectTokenPlayerModal';

const PANEL_BLUE_BG = require('../assets/themes/panel_royal_blue_bg.webp');
const PIN_MAP: Record<ExtendedColorId, number> = {
  blue: require('../assets/themes/token_pin_blue.webp'),
  red: require('../assets/themes/token_pin_red.webp'),
  green: require('../assets/themes/token_pin_green.webp'),
  yellow: require('../assets/themes/token_pin_yellow.webp'),
  orange: require('../assets/themes/token_pin_orange.webp'),
  purple: require('../assets/themes/token_pin_purple.webp'),
};
const ICON_DIE_CLASSIC = require('../assets/themes/icon_die_classic.webp');
const ICON_BACK_GOLD = require('../assets/themes/icon_back_gold.webp');

type ExtendedColorId = PlayerColorId | 'orange' | 'purple';

export interface CustomSeatConfig {
  color: PlayerColorId | 'orange' | 'purple';
  name: string;
  isBot: boolean;
}

interface PassNPlayPlayersModalProps {
  visible: boolean;
  gameMode: PassNPlayGameMode;
  tokenStyle: TokenStyleId;
  onBack: () => void;
  onPlay: (config: {
    seats: CustomSeatConfig[];
    oneTokenOut: boolean;
  }) => void;
}

const ALL_4_COLORS: readonly PlayerColorId[] = ['blue', 'red', 'green', 'yellow'];
const COLORS_5P: readonly ExtendedColorId[] = ['blue', 'orange', 'green', 'red', 'yellow'];
const COLORS_6P: readonly ExtendedColorId[] = ['blue', 'yellow', 'purple', 'red', 'green', 'orange'];

/** Clean flat vector robot head icon (replaces cheap system emoji!) */
function RobotIcon({ size = 15, color = '#FFFFFF' }: { size?: number; color?: string }) {
  const w = size;
  const h = Math.round(size * 0.8);
  return (
    <View style={{ width: w + 4, height: h + 6, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={{ width: 2.5, height: 2.5, borderRadius: 1.5, backgroundColor: color, marginBottom: 1 }} />
      <View style={{ width: 1.5, height: 2.5, backgroundColor: color, marginBottom: -0.5 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 2, height: h * 0.42, borderRadius: 1, backgroundColor: color, marginRight: 0.5 }} />
        <View
          style={{
            width: w,
            height: h,
            borderRadius: 3.5,
            borderWidth: 1.5,
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1.5,
          }}>
          <View style={{ flexDirection: 'row', gap: w * 0.2 }}>
            <View style={{ width: 2.2, height: 2.2, borderRadius: 1.1, backgroundColor: color }} />
            <View style={{ width: 2.2, height: 2.2, borderRadius: 1.1, backgroundColor: color }} />
          </View>
          <View style={{ width: w * 0.48, height: 1.3, borderRadius: 1, backgroundColor: color }} />
        </View>
        <View style={{ width: 2, height: h * 0.42, borderRadius: 1, backgroundColor: color, marginLeft: 0.5 }} />
      </View>
    </View>
  );
}

/**
 * Pass N Play — Step 2 matching ALL 5 reference screenshots (2P, 3P, 4P, 5P, 6P) 1:1:
 * Full-width silky royal-blue gradient panel with crisp golden horizontal top/bottom bars,
 * full-bleed 2P pair stripes, clean white rounded inputs, flat vector RobotIcon,
 * glowing 2P-6P pills, and dual royal-blue glossy gold-bordered PLAY pills!
 */
export function PassNPlayPlayersModal({
  visible,
  gameMode,
  onBack,
  onPlay,
}: PassNPlayPlayersModalProps) {
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const isTeamUp = gameMode === 'team_up';
  const [count, setCount] = useState<2 | 3 | 4 | 5 | 6>(isTeamUp ? 4 : 2);
  const [pairChoice, setPairChoice] = useState<'bg' | 'ry'>('bg');
  const [names2BG, setNames2BG] = useState<[string, string]>(['Player 1', 'Player 2']);
  const [names2RY, setNames2RY] = useState<[string, string]>(['Player 1', 'Player 2']);

  const [colors3, setColors3] = useState<[PlayerColorId, PlayerColorId, PlayerColorId]>(['blue', 'red', 'green']);
  const [names3, setNames3] = useState<[string, string, string]>(['Player 1', 'Player 2', 'Player 3']);
  const [bots3, setBots3] = useState<[boolean, boolean, boolean]>([false, false, false]);

  const [names4, setNames4] = useState<string[]>(['Player 1', 'Player 2', 'Player 3', 'Player 4']);
  const [bots4, setBots4] = useState<boolean[]>([false, false, false, false]);

  const [names5, setNames5] = useState<string[]>(['Player 1', 'Player 2', 'Player 3', 'Player 4', 'Player 5']);
  const [bots5, setBots5] = useState<boolean[]>([false, false, false, false, false]);

  const [names6, setNames6] = useState<string[]>([
    'Player 1', 'Player 2', 'Player 3', 'Player 4', 'Player 5', 'Player 6',
  ]);
  const [bots6, setBots6] = useState<boolean[]>([false, false, false, false, false, false]);

  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isTeamUp) {
      setCount(4);
    }
    setNotice(null);
  }, [isTeamUp, visible]);

  const labels = useMemo(() => {
    if (lang === 'mr') {
      return {
        title: 'रंग आणि नाव निवडा',
        play: 'खेळा',
        oneOut: 'एक टोकन बाहेर',
        soon6: '6P बोर्ड लवकरच येत आहे! सध्या 2P, 3P, 4P किंवा 5P निवडा.',
      };
    }
    if (lang === 'hi') {
      return {
        title: 'रंग और नाम चुनें',
        play: 'खेलें',
        oneOut: 'एक टोकन बाहर',
        soon6: '6P बोर्ड जल्द आ रहा है! अभी 2P, 3P, 4P या 5P चुनें।',
      };
    }
    return {
      title: 'SELECT COLOR & NAME',
      play: 'PLAY',
      oneOut: 'ONE TOKEN OUT',
      soon6: '6P board coming soon! Please pick 2P, 3P, 4P, or 5P to play.',
    };
  }, [lang]);

  const maxBots = count === 2 ? 0 : count === 3 ? 1 : count === 4 ? 2 : count === 5 ? 3 : 4;
  const activeBotsCount =
    count === 3
      ? bots3.filter(Boolean).length
      : count === 4
        ? bots4.filter(Boolean).length
        : count === 5
          ? bots5.filter(Boolean).length
          : count === 6
            ? bots6.filter(Boolean).length
            : 0;

  const pickColor3 = (rowIdx: number, nextColor: PlayerColorId) => {
    setColors3(prev => {
      const next = [...prev] as [PlayerColorId, PlayerColorId, PlayerColorId];
      const existingIdx = next.indexOf(nextColor);
      if (existingIdx !== -1 && existingIdx !== rowIdx) {
        next[existingIdx] = next[rowIdx];
      }
      next[rowIdx] = nextColor;
      return next;
    });
  };

  const toggleBotAt = (list: boolean[], setter: (v: boolean[]) => void, idx: number, cap: number) => {
    const next = [...list];
    if (next[idx]) {
      next[idx] = false;
      setter(next);
    } else if (next.filter(Boolean).length < cap) {
      next[idx] = true;
      setter(next);
    }
  };

  const toggleBot3 = (rowIdx: number) => {
    setBots3(prev => {
      const next = [...prev] as [boolean, boolean, boolean];
      if (next[rowIdx]) {
        next[rowIdx] = false;
        return next;
      }
      return [rowIdx === 0, rowIdx === 1, rowIdx === 2];
    });
  };

  const handleLaunch = (oneTokenOut: boolean) => {
    let seats: CustomSeatConfig[];
    if (count === 2) {
      seats =
        pairChoice === 'bg'
          ? [
              { color: 'blue', name: names2BG[0].trim() || 'Player 1', isBot: false },
              { color: 'green', name: names2BG[1].trim() || 'Player 2', isBot: false },
            ]
          : [
              { color: 'red', name: names2RY[0].trim() || 'Player 1', isBot: false },
              { color: 'yellow', name: names2RY[1].trim() || 'Player 2', isBot: false },
            ];
    } else if (count === 3) {
      seats = [0, 1, 2].map(i => ({
        color: colors3[i],
        name: names3[i].trim() || (bots3[i] ? `Bot ${i + 1}` : `Player ${i + 1}`),
        isBot: bots3[i],
      }));
    } else if (count === 5) {
      const order5: Array<PlayerColorId | 'orange'> = ['blue', 'orange', 'green', 'red', 'yellow'];
      seats = order5.map((color, i) => ({
        color,
        name: names5[i].trim() || (bots5[i] ? `Bot ${i + 1}` : `Player ${i + 1}`),
        isBot: bots5[i],
      }));
    } else if (count === 6) {
      const order6: Array<PlayerColorId | 'orange' | 'purple'> = ['blue', 'yellow', 'purple', 'red', 'green', 'orange'];
      seats = order6.map((color, i) => ({
        color,
        name: names6[i].trim() || (bots6[i] ? `Bot ${i + 1}` : `Player ${i + 1}`),
        isBot: bots6[i],
      }));
    } else {
      seats = ALL_4_COLORS.map((color, i) => ({
        color,
        name: names4[i].trim() || (bots4[i] ? `Bot ${i + 1}` : `Player ${i + 1}`),
        isBot: bots4[i],
      }));
    }
    onPlay({ seats, oneTokenOut });
  };

  const renderStandardRows = (
    colors: readonly ExtendedColorId[],
    names: string[],
    setNames: (v: string[]) => void,
    bots: boolean[],
    onToggleBot: (idx: number) => void,
    showTeamBadges?: boolean,
  ) => (
    <View style={styles.standardRowsWrap}>
      {colors.map((cid, rowIdx) => {
        const isTeamA = cid === 'blue' || cid === 'green';
        return (
          <View key={cid} style={styles.inputRow}>
            <View style={styles.pinWrap}>
              <Image source={PIN_MAP[cid]} resizeMode="contain" fadeDuration={0} style={styles.rowPin} />
              {showTeamBadges ? (
                <Text style={[styles.teamTag, isTeamA ? styles.teamATag : styles.teamBTag]}>
                  {isTeamA ? 'A' : 'B'}
                </Text>
              ) : null}
            </View>
            <View style={styles.nameInputWrap}>
              <TextInput
                value={names[rowIdx]}
                maxLength={14}
                onChangeText={txt => {
                  const next = [...names];
                  next[rowIdx] = txt;
                  setNames(next);
                }}
                placeholder={`Player ${rowIdx + 1}`}
                placeholderTextColor="#7A8AA6"
                style={styles.nameInput}
              />
            </View>
            <Image source={ICON_DIE_CLASSIC} resizeMode="contain" fadeDuration={0} style={styles.rowDie} />
            <Pressable
              onPress={() => onToggleBot(rowIdx)}
              style={({ pressed }) => [
                styles.botToggle,
                bots[rowIdx] && styles.botToggleActive,
                pressed && styles.pressed,
              ]}>
              <RobotIcon size={14} color={bots[rowIdx] ? '#FFE680' : '#94A3B8'} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );

  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onBack}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top, 14), paddingBottom: Math.max(insets.bottom, 14) },
        ]}>
        <View style={[styles.centerCol, { width: screenW }]}>
          {/* Full-Width Silky Royal-Blue Panel with Crisp Top/Bottom Gold Bars */}
          <View style={styles.panelWrap}>
            <View style={styles.goldBar} />
            <View style={styles.panelBody}>
              <Image pointerEvents="none" source={PANEL_BLUE_BG} resizeMode="stretch" fadeDuration={0} style={styles.panelBg} />

              {/* Header Row: Centered Golden Title + Vector Robot Counter */}
              <View style={styles.headerRow}>
                <Text style={styles.titleTxt}>{labels.title}</Text>
                <View style={styles.botCountBadge}>
                  <RobotIcon size={12} color="#E2ECFF" />
                  <Text style={styles.botCountTxt}>
                    {activeBotsCount}/{maxBots}
                  </Text>
                </View>
              </View>

              {/* 2P: Full-Bleed Alternating Blue / Dark-Navy Pair Stripes */}
              {count === 2 ? (
                <View style={styles.pairsFullWrap}>
                  {(['bg', 'ry'] as const).map(pair => {
                    const active = pairChoice === pair;
                    const pairColors: [ExtendedColorId, ExtendedColorId] =
                      pair === 'bg' ? ['blue', 'green'] : ['red', 'yellow'];
                    const pairNames = pair === 'bg' ? names2BG : names2RY;
                    const setPairNames = pair === 'bg' ? setNames2BG : setNames2RY;

                    return (
                      <Pressable
                        key={pair}
                        onPress={() => setPairChoice(pair)}
                        style={[styles.pairBand, active ? styles.pairBandActive : styles.pairBandDim]}>
                        <View style={[styles.pairRadio, active && styles.pairRadioActive]}>
                          {active ? <Text style={styles.pairRadioCheck}>✓</Text> : null}
                        </View>
                        <View style={styles.pairInputsCol}>
                          {[0, 1].map(idx => (
                            <View key={idx} style={styles.inputRow}>
                              <Image
                                source={PIN_MAP[pairColors[idx]]}
                                resizeMode="contain"
                                fadeDuration={0}
                                style={[styles.rowPin, !active && { opacity: 0.62 }]}
                              />
                              <View style={[styles.nameInputWrap, !active && styles.nameInputDim]}>
                                <TextInput
                                  editable={active}
                                  value={pairNames[idx]}
                                  maxLength={14}
                                  onChangeText={txt => {
                                    const next: [string, string] = [...pairNames] as [string, string];
                                    next[idx] = txt;
                                    setPairNames(next);
                                  }}
                                  placeholder={`Player ${idx + 1}`}
                                  placeholderTextColor="#5C6C84"
                                  style={[styles.nameInput, !active && { color: '#334155' }]}
                                />
                              </View>
                              <Image
                                source={ICON_DIE_CLASSIC}
                                resizeMode="contain"
                                fadeDuration={0}
                                style={[styles.rowDie, !active && { opacity: 0.4 }]}
                              />
                            </View>
                          ))}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {/* 3P: 3 Rows with 4 Clickable Color Pins Each (green active circle!) */}
              {count === 3 ? (
                <View style={styles.standardRowsWrap}>
                  {[0, 1, 2].map(rowIdx => (
                    <View key={rowIdx} style={styles.inputRow}>
                      <View style={styles.colorPickStrip}>
                        {ALL_4_COLORS.map(cid => {
                          const selected = colors3[rowIdx] === cid;
                          return (
                            <Pressable
                              key={cid}
                              onPress={() => pickColor3(rowIdx, cid)}
                              hitSlop={4}
                              style={[styles.miniPinSlot, selected && styles.miniPinSlotActive]}>
                              <Image source={PIN_MAP[cid]} resizeMode="contain" fadeDuration={0} style={styles.miniPinImg} />
                            </Pressable>
                          );
                        })}
                      </View>
                      <View style={styles.nameInputWrap}>
                        <TextInput
                          value={names3[rowIdx]}
                          maxLength={12}
                          onChangeText={txt => {
                            const next = [...names3] as [string, string, string];
                            next[rowIdx] = txt;
                            setNames3(next);
                          }}
                          placeholder={`Player ${rowIdx + 1}`}
                          placeholderTextColor="#7A8AA6"
                          style={styles.nameInput}
                        />
                      </View>
                      <Image source={ICON_DIE_CLASSIC} resizeMode="contain" fadeDuration={0} style={styles.rowDie} />
                      <Pressable
                        onPress={() => toggleBot3(rowIdx)}
                        style={({ pressed }) => [
                          styles.botToggle,
                          bots3[rowIdx] && styles.botToggleActive,
                          pressed && styles.pressed,
                        ]}>
                        <RobotIcon size={14} color={bots3[rowIdx] ? '#FFE680' : '#94A3B8'} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* 4P / Team Up */}
              {count === 4
                ? renderStandardRows(
                    ALL_4_COLORS,
                    names4,
                    setNames4,
                    bots4,
                    idx => toggleBotAt(bots4, setBots4, idx, 2),
                    isTeamUp,
                  )
                : null}

              {/* 5P (exact reference color order: Blue, Orange, Green, Red, Yellow) */}
              {count === 5
                ? renderStandardRows(
                    COLORS_5P,
                    names5,
                    setNames5,
                    bots5,
                    idx => toggleBotAt(bots5, setBots5, idx, 3),
                  )
                : null}

              {/* 6P (exact reference color order: Blue, Yellow, Purple, Red, Green, Orange) */}
              {count === 6
                ? renderStandardRows(
                    COLORS_6P,
                    names6,
                    setNames6,
                    bots6,
                    idx => toggleBotAt(bots6, setBots6, idx, 4),
                  )
                : null}

              {/* Bottom Player Count Pills: 2P · 3P · 4P · 5P · 6P (matching all references!) */}
              <View style={styles.countBar}>
                {([2, 3, 4, 5, 6] as const).map(n => {
                  const selected = count === n;
                  const disabled = isTeamUp && n !== 4;
                  return (
                    <Pressable
                      key={n}
                      disabled={disabled}
                      onPress={() => {
                        setNotice(null);
                        setCount(n);
                      }}
                      style={({ pressed }) => [
                        styles.countPill,
                        selected ? styles.countPillActive : styles.countPillIdle,
                        disabled && styles.countPillDisabled,
                        pressed && styles.pressed,
                      ]}>
                      <Text style={[styles.countPillTxt, selected && styles.countPillTxtActive]}>{n}P</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={styles.goldBar} />
          </View>

          {notice ? (
            <View style={styles.noticePill}>
              <Text style={styles.noticeTxt}>{notice}</Text>
            </View>
          ) : null}

          {/* Dual Deep Royal-Blue Glossy Gold-Bordered Launch Buttons (exact reference!) */}
          <View style={styles.playCol}>
            <Pressable
              onPress={() => handleLaunch(false)}
              style={({ pressed }) => [styles.playBlueBtn, pressed && styles.pressed]}>
              <View pointerEvents="none" style={styles.btnGloss} />
              <Text style={styles.playGoldTxt}>{labels.play}</Text>
            </Pressable>

            <Pressable
              onPress={() => handleLaunch(true)}
              style={({ pressed }) => [styles.playBlueBtnWide, pressed && styles.pressed]}>
              <View pointerEvents="none" style={styles.btnGloss} />
              <Text style={styles.playGoldTxt}>{labels.play}</Text>
              <Text style={styles.playSubTxt}>- {labels.oneOut} -</Text>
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
      </KeyboardAvoidingView>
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

  panelWrap: { width: '100%', elevation: 14 },
  goldBar: { width: '100%', height: 2.2, backgroundColor: '#F6C846' },
  panelBody: {
    width: '100%',
    paddingTop: 14,
    paddingBottom: 16,
    overflow: 'hidden',
  },
  panelBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },

  headerRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    position: 'relative',
    marginBottom: 14,
  },
  titleTxt: {
    color: '#F8D462',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.4,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  botCountBadge: {
    position: 'absolute',
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#021536',
    borderWidth: 1,
    borderColor: 'rgba(246, 200, 70, 0.45)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  botCountTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', includeFontPadding: false },

  // 2P Full-bleed edge-to-edge pair stripes (exact match to reference!)
  pairsFullWrap: { width: '100%' },
  pairBand: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 28,
    paddingVertical: 11,
  },
  pairBandActive: { backgroundColor: 'rgba(18, 114, 232, 0.34)' },
  pairBandDim: { backgroundColor: 'rgba(2, 16, 46, 0.56)' },
  pairRadio: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 3.2,
    borderColor: '#1EE050',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pairRadioActive: { backgroundColor: '#22C55E', borderColor: '#BBF7D0' },
  pairRadioCheck: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', includeFontPadding: false, lineHeight: 24 },
  pairInputsCol: { flex: 1, gap: 8 },

  standardRowsWrap: { width: '100%', paddingHorizontal: 18, gap: 9 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pinWrap: { width: 28, height: 30, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  rowPin: { width: 26, height: 28 },
  teamTag: {
    position: 'absolute',
    bottom: -1,
    right: -3,
    fontSize: 9,
    fontWeight: '900',
    color: '#FFFFFF',
    paddingHorizontal: 3.5,
    borderRadius: 5,
    overflow: 'hidden',
  },
  teamATag: { backgroundColor: '#16A34A' },
  teamBTag: { backgroundColor: '#DC2626' },

  colorPickStrip: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  miniPinSlot: {
    width: 24,
    height: 30,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.8,
    borderColor: 'transparent',
  },
  miniPinSlotActive: {
    borderColor: '#22C55E',
    backgroundColor: 'rgba(34, 197, 94, 0.24)',
  },
  miniPinImg: { width: 20, height: 22 },

  // Clean white rounded input (zero ugly thick Android dashed blob!)
  nameInputWrap: {
    flex: 1,
    height: 31,
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    borderWidth: 1.2,
    borderColor: '#334155',
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  nameInputDim: { backgroundColor: '#8B97A8', borderColor: '#334155' },
  nameInput: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '800',
    paddingVertical: 0,
    includeFontPadding: false,
  },
  rowDie: { width: 28, height: 28 },

  botToggle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(2, 18, 50, 0.85)',
    borderWidth: 1.6,
    borderColor: 'rgba(246, 200, 70, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.72,
  },
  botToggleActive: {
    backgroundColor: '#15803D',
    borderColor: '#FFE066',
    opacity: 1,
  },

  // Exact full-width 2P · 3P · 4P · 5P · 6P pill bar matching ALL 5 reference screenshots!
  countBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 14,
    marginTop: 18,
  },
  countPill: {
    width: 52,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countPillIdle: {
    backgroundColor: '#0B52B8',
    borderWidth: 2,
    borderColor: '#F6C846',
    elevation: 5,
  },
  countPillActive: {
    backgroundColor: '#031942',
    borderWidth: 1.8,
    borderColor: 'rgba(246, 200, 70, 0.42)',
  },
  countPillDisabled: { opacity: 0.32 },
  countPillTxt: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900', includeFontPadding: false },
  countPillTxtActive: { color: '#FFE066' },

  noticePill: {
    marginTop: 10,
    backgroundColor: 'rgba(8, 28, 68, 0.94)',
    borderWidth: 1.2,
    borderColor: '#F6C846',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 5,
  },
  noticeTxt: { color: '#FFE87A', fontSize: 11.5, fontWeight: '800' },

  // Exact matching dual royal-blue glossy gold-bordered PLAY pills!
  playCol: { alignItems: 'center', gap: 12, marginTop: 18 },
  playBlueBtn: {
    minWidth: 126,
    backgroundColor: '#0A4CA8',
    borderWidth: 2.2,
    borderColor: '#F6C846',
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 32,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    elevation: 10,
  },
  playBlueBtnWide: {
    minWidth: 176,
    backgroundColor: '#0A4CA8',
    borderWidth: 2.2,
    borderColor: '#F6C846',
    borderRadius: 16,
    paddingVertical: 9,
    paddingHorizontal: 26,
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
  playGoldTxt: {
    color: '#FFE87A',
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: 0.7,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  playSubTxt: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
    marginTop: 1,
    includeFontPadding: false,
    letterSpacing: 0.4,
  },

  backBtn: { position: 'absolute', left: 16, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  backImg: { width: 46, height: 46 },
});
