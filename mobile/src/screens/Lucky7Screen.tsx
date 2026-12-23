import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useApp } from '../app/AppContext';
import { localDb } from '../db/localDb';
import { localWallet } from '../game/localWallet';
import {
  calculateLucky7Payout,
  classifyLucky7Total,
  evaluateLucky7Roll,
  LUCKY7_BET_STEPS,
  LUCKY7_DEFAULT_BET,
  LUCKY7_HISTORY_LIMIT,
  LUCKY7_OPTIONS,
  rollFairDie,
  stepLucky7Bet,
  type Lucky7Pick,
  type Lucky7RollResult,
} from '../game/lucky7Engine';
import { useTranslation } from '../i18n/I18nContext';
import { safeVibrate } from '../utils/haptics';

const RIBBON_RED = require('../assets/profile/ribbon_red.webp');
const ICON_CLOSE_X = require('../assets/profile/icon_close_x.webp');
const TOP_COIN = require('../assets/home/top_coin_sparkle.webp');
const TOP_GEM = require('../assets/home/top_gem_sparkle.webp');

const DIE_FACES: Record<number, number> = {
  1: require('../assets/lucky7/die_1.webp'),
  2: require('../assets/lucky7/die_2.webp'),
  3: require('../assets/lucky7/die_3.webp'),
  4: require('../assets/lucky7/die_4.webp'),
  5: require('../assets/lucky7/die_5.webp'),
  6: require('../assets/lucky7/die_6.webp'),
};

// Crisp two-tone solid palette — zero blur, zero neon glow
const SOLID_ZONE: Record<
  Lucky7Pick,
  {
    headerBg: string;
    bodyBg: string;
    divider: string;
    bevelTop: string;
    lip: string;
    pillBg: string;
    border: string;
    subText: string;
    badgeBg: string;
    badgeText: string;
    badgeLip: string;
    histBg: string;
    histLip: string;
    histBorder: string;
    histText: string;
  }
> = {
  under: {
    headerBg: '#1D63D4',
    bodyBg: '#12429A',
    divider: '#3F86F5',
    bevelTop: '#5698FF',
    lip: '#09245A',
    pillBg: '#0B2C6C',
    border: '#5E9FFF',
    subText: '#CFE2FF',
    badgeBg: '#2563EB',
    badgeText: '#FFFFFF',
    badgeLip: '#0F2E75',
    histBg: '#1756BE',
    histLip: '#0B2E6B',
    histBorder: '#6BAEFF',
    histText: '#FFFFFF',
  },
  seven: {
    headerBg: '#D11D2D',
    bodyBg: '#9B111E',
    divider: '#F04E5C',
    bevelTop: '#FF707D',
    lip: '#54060D',
    pillBg: '#630811',
    border: '#F5C230',
    subText: '#FFE499',
    badgeBg: '#F4B828',
    badgeText: '#2A1000',
    badgeLip: '#9E6804',
    histBg: '#EAB308',
    histLip: '#9A6B00',
    histBorder: '#FFF0A0',
    histText: '#2A1000',
  },
  over: {
    headerBg: '#159456',
    bodyBg: '#0D6439',
    divider: '#37BC7B',
    bevelTop: '#5AD197',
    lip: '#053920',
    pillBg: '#074024',
    border: '#57DA98',
    subText: '#CCF5DF',
    badgeBg: '#16A34A',
    badgeText: '#FFFFFF',
    badgeLip: '#0A5625',
    histBg: '#13824B',
    histLip: '#074828',
    histBorder: '#5BE09A',
    histText: '#FFFFFF',
  },
};

const RIVET_POSITIONS = [
  { top: 4, left: '24%' },
  { top: 4, left: '49%' },
  { top: 4, right: '24%' },
  { bottom: 4, left: '24%' },
  { bottom: 4, left: '49%' },
  { bottom: 4, right: '24%' },
] as const;

interface ToastState {
  key: number;
  kind: 'win' | 'lose' | 'info';
  title: string;
  subtitle: string;
}

function shortChipLabel(v: number): string {
  return v >= 1000 ? `${v / 1000}K` : String(v);
}

function SectionHeader({ label }: { label: string }) {
  return (
    <View style={styles.sectionHeadRow}>
      <View style={styles.sectionLine} />
      <View style={styles.sectionDiamond} />
      <Text style={styles.sectionTitle}>{label}</Text>
      <View style={styles.sectionDiamond} />
      <View style={styles.sectionLine} />
    </View>
  );
}

export function Lucky7Screen() {
  const { setScreen, localDiamonds, openAddCoins } = useApp();
  const { t, fmtNum, settings } = useTranslation();
  const { width: screenW, height: screenH } = useWindowDimensions();

  const [coins, setCoins] = useState<number>(() => localWallet.getBalance());
  const [selectedPick, setSelectedPick] = useState<Lucky7Pick>('under');
  const [bet, setBet] = useState<number>(LUCKY7_DEFAULT_BET);
  const [die1, setDie1] = useState<number>(6);
  const [die2, setDie2] = useState<number>(1);
  const [rolling, setRolling] = useState<boolean>(false);
  const [lastResult, setLastResult] = useState<Lucky7RollResult | null>(null);
  const [history, setHistory] = useState<number[]>(() => localDb.lucky7.getHistory());
  const [rulesOpen, setRulesOpen] = useState<boolean>(false);
  const [oddsOpen, setOddsOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const rollAnim = useRef(new Animated.Value(0)).current;
  const landScale = useRef(new Animated.Value(1)).current;
  const toastAnim = useRef(new Animated.Value(0)).current;
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => localWallet.subscribe(setCoins), []);

  useEffect(() => {
    return () => {
      if (tickTimerRef.current) {
        clearInterval(tickTimerRef.current);
      }
      if (endTimerRef.current) {
        clearTimeout(endTimerRef.current);
      }
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      rollAnim.stopAnimation();
      landScale.stopAnimation();
      toastAnim.stopAnimation();
    };
  }, [landScale, rollAnim, toastAnim]);

  const showToast = (next: Omit<ToastState, 'key'>) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ ...next, key: Date.now() });
    toastAnim.setValue(0);
    Animated.spring(toastAnim, {
      toValue: 1,
      tension: 120,
      friction: 9,
      useNativeDriver: true,
    }).start();

    toastTimerRef.current = setTimeout(() => {
      Animated.timing(toastAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          setToast(null);
        }
      });
    }, 2400);
  };

  const dismissToast = () => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    Animated.timing(toastAnim, {
      toValue: 0,
      duration: 160,
      useNativeDriver: true,
    }).start(() => setToast(null));
  };

  const handleAdjustBet = (dir: 'inc' | 'dec') => {
    if (rolling) {
      return;
    }
    setBet(prev => stepLucky7Bet(prev, dir));
    safeVibrate(14, settings.vibration_enabled);
  };

  const handleRoll = () => {
    if (rolling) {
      return;
    }
    if (!localWallet.lockEntry(bet)) {
      showToast({
        kind: 'info',
        title: t('lucky7.lowCoins'),
        subtitle: t('lobby.addCoins'),
      });
      safeVibrate(34, settings.vibration_enabled);
      return;
    }

    dismissToast();
    setLastResult(null);
    setRolling(true);
    safeVibrate(22, settings.vibration_enabled);

    const finalD1 = rollFairDie();
    const finalD2 = rollFairDie();
    const outcome = evaluateLucky7Roll(selectedPick, bet, finalD1, finalD2);

    tickTimerRef.current = setInterval(() => {
      setDie1(rollFairDie());
      setDie2(rollFairDie());
    }, 78);

    rollAnim.setValue(0);
    Animated.timing(rollAnim, {
      toValue: 1,
      duration: 980,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    endTimerRef.current = setTimeout(() => {
      if (tickTimerRef.current) {
        clearInterval(tickTimerRef.current);
        tickTimerRef.current = null;
      }
      setDie1(finalD1);
      setDie2(finalD2);
      setRolling(false);
      setLastResult(outcome);

      landScale.setValue(1.2);
      Animated.spring(landScale, {
        toValue: 1,
        tension: 130,
        friction: 7,
        useNativeDriver: true,
      }).start();

      if (outcome.won) {
        localWallet.creditPrize(outcome.payout);
        safeVibrate(48, settings.vibration_enabled);
        showToast({
          kind: 'win',
          title: `${t('lucky7.youWon')} +${fmtNum(outcome.payout)}`,
          subtitle: `${fmtNum(outcome.die1)} + ${fmtNum(outcome.die2)} = ${fmtNum(outcome.total)}`,
        });
      } else {
        safeVibrate(18, settings.vibration_enabled);
        showToast({
          kind: 'lose',
          title: `${t('lucky7.tryAgain')} (-${fmtNum(outcome.bet)})`,
          subtitle: `${fmtNum(outcome.die1)} + ${fmtNum(outcome.die2)} = ${fmtNum(outcome.total)}`,
        });
      }

      const nextHist = localDb.lucky7.pushTotal(outcome.total, LUCKY7_HISTORY_LIMIT);
      setHistory(nextHist);
    }, 990);
  };

  const die1Rot = rollAnim.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['0deg', '190deg', '380deg', '560deg', '720deg'],
  });
  const die2Rot = rollAnim.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: ['0deg', '-190deg', '-380deg', '-560deg', '-720deg'],
  });
  const die1Jump = rollAnim.interpolate({
    inputRange: [0, 0.2, 0.45, 0.68, 0.88, 1],
    outputRange: [0, -19, 2, -10, 1, 0],
  });
  const die2Jump = rollAnim.interpolate({
    inputRange: [0, 0.24, 0.5, 0.72, 0.9, 1],
    outputRange: [0, -17, 2, -9, 1, 0],
  });
  const shadow1Scale = rollAnim.interpolate({
    inputRange: [0, 0.2, 0.45, 0.68, 0.88, 1],
    outputRange: [1, 0.58, 1.04, 0.74, 1, 1],
  });
  const shadow2Scale = rollAnim.interpolate({
    inputRange: [0, 0.24, 0.5, 0.72, 0.9, 1],
    outputRange: [1, 0.6, 1.04, 0.76, 1, 1],
  });

  const canDec = bet > LUCKY7_BET_STEPS[0] && !rolling;
  const canInc = bet < LUCKY7_BET_STEPS[LUCKY7_BET_STEPS.length - 1] && !rolling;
  const compact = screenH < 730;
  const contentW = Math.min(screenW - 36, 316);
  const trayW = Math.min(screenW - 56, 274);
  const tileSize = Math.min(34, Math.floor((contentW - 20 - 5 * 6) / 6));

  const subLabel = (pick: Lucky7Pick) =>
    pick === 'under'
      ? t('lucky7.under7')
      : pick === 'seven'
        ? t('lucky7.equal7')
        : t('lucky7.over7');

  return (
    <View style={styles.root}>
      {/* Compact Anchored Solid Top Bar */}
      <View style={[styles.topBar, { paddingTop: compact ? 6 : 9 }]}>
        <View style={styles.balRow}>
          <Pressable
            onPress={() => openAddCoins('local')}
            style={({ pressed }) => [styles.balPill, pressed && styles.pressed]}>
            <Image source={TOP_COIN} resizeMode="contain" style={styles.balIcon} />
            <Text style={styles.balTxt}>{fmtNum(coins)}</Text>
            <View style={styles.plusChip}>
              <Text style={styles.plusTxt}>+</Text>
            </View>
          </Pressable>

          <View style={styles.balPill}>
            <Image source={TOP_GEM} resizeMode="contain" style={styles.balIcon} />
            <Text style={styles.balTxt}>{fmtNum(localDiamonds)}</Text>
          </View>
        </View>

        <View style={styles.topActions}>
          <Pressable
            onPress={() => setRulesOpen(true)}
            accessibilityLabel={t('lucky7.rulesTitle')}
            style={({ pressed }) => [styles.utilBtn, pressed && styles.pressed]}>
            <Text style={styles.utilTxt}>?</Text>
          </Pressable>
          <Pressable
            onPress={() => setOddsOpen(true)}
            accessibilityLabel={t('lucky7.oddsTitle')}
            style={({ pressed }) => [styles.utilBtn, pressed && styles.pressed]}>
            <Text style={styles.utilTxt}>i</Text>
          </Pressable>
          <Pressable
            onPress={() => setScreen('lobby')}
            accessibilityLabel="Close Lucky 7"
            hitSlop={8}
            style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}>
            <Image source={ICON_CLOSE_X} resizeMode="contain" style={styles.closeImg} />
          </Pressable>
        </View>
      </View>

      {/* Tight, Centered Game Console Layout — Zero Stretched Gaps */}
      <View style={[styles.page, { gap: compact ? 13 : 18 }]}>
        {/* Compact Centered Crimson-Gold Ribbon */}
        <View style={styles.ribbonWrap}>
          <Image source={RIBBON_RED} resizeMode="contain" style={styles.ribbonImg} />
          <View style={styles.ribbonTxtOverlay}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.ribbonTxt}>
              {t('lucky7.title')}
            </Text>
          </View>
        </View>

        {/* Compact Two-Tone Solid Betting Cards */}
        <View style={[styles.sectionBlock, { width: contentW }]}>
          <SectionHeader label={t('lucky7.chooseOption').toUpperCase()} />
          <View style={styles.cardsRow}>
            {LUCKY7_OPTIONS.map(opt => {
              const z = SOLID_ZONE[opt.pick];
              const selected = selectedPick === opt.pick;
              const payout = calculateLucky7Payout(bet, opt.pick);
              return (
                <Pressable
                  key={opt.pick}
                  disabled={rolling}
                  onPress={() => {
                    setSelectedPick(opt.pick);
                    safeVibrate(14, settings.vibration_enabled);
                  }}
                  style={({ pressed }) => [
                    styles.cardWrap,
                    selected && styles.cardWrapSelected,
                    pressed && styles.pressed,
                  ]}>
                  {/* Multiplier Badge */}
                  <View
                    style={[
                      styles.multTag,
                      {
                        backgroundColor: z.badgeBg,
                        borderBottomColor: z.badgeLip,
                        borderColor: selected ? '#FFF5B8' : '#FFE08A',
                      },
                    ]}>
                    <Text style={[styles.multTxt, { color: z.badgeText }]}>
                      {opt.pick === 'seven' ? `★ ${fmtNum(opt.multiplier)}x` : `${fmtNum(opt.multiplier)}x`}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.betCard,
                      {
                        borderColor: selected ? '#FFE875' : z.border,
                        borderTopColor: selected ? '#FFF6C2' : z.bevelTop,
                        borderBottomColor: z.lip,
                        backgroundColor: z.bodyBg,
                      },
                      opt.pick === 'seven' && styles.betCardCenter,
                      selected && styles.betCardSelected,
                    ]}>
                    {/* Top Solid Header Band */}
                    <View
                      style={[
                        styles.cardHeaderBand,
                        {
                          backgroundColor: z.headerBg,
                          borderBottomColor: z.divider,
                        },
                        opt.pick === 'seven' && styles.cardHeaderBandCenter,
                      ]}>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={[styles.rangeTxt, opt.pick === 'seven' && styles.rangeTxtSeven]}>
                        {opt.pick === 'under'
                          ? `${fmtNum(2)}–${fmtNum(6)}`
                          : opt.pick === 'seven'
                            ? fmtNum(7)
                            : `${fmtNum(8)}–${fmtNum(12)}`}
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={[styles.cardSubTxt, { color: z.subText }]}>
                        {subLabel(opt.pick).toUpperCase()}
                      </Text>
                    </View>

                    {/* Body */}
                    <View style={styles.cardBody}>
                      <View
                        style={[
                          styles.radioCircle,
                          { borderColor: selected ? '#FFFFFF' : 'rgba(255,255,255,0.65)' },
                          selected && styles.radioCircleOn,
                        ]}>
                        {selected ? <Text style={styles.checkTxt}>✓</Text> : null}
                      </View>

                      <Text style={styles.winLbl}>{t('lucky7.win')}</Text>

                      <View style={[styles.winBar, { backgroundColor: z.pillBg }]}>
                        <Image source={TOP_COIN} resizeMode="contain" style={styles.winCoin} />
                        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.winAmt}>
                          {fmtNum(payout)}
                        </Text>
                      </View>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Compact Wager Stepper & Chips */}
        <View style={[styles.sectionBlock, { width: contentW, gap: 7 }]}>
          <SectionHeader label={t('lucky7.coins').toUpperCase()} />
          <View style={styles.stepperRow}>
            <Pressable
              disabled={!canDec}
              onPress={() => handleAdjustBet('dec')}
              accessibilityLabel="Decrease stake"
              style={({ pressed }) => [
                styles.stepBtn,
                !canDec && styles.disabled,
                pressed && canDec && styles.btnDepress,
              ]}>
              <Text style={styles.stepTxt}>−</Text>
            </Pressable>

            <View style={styles.betBox}>
              <Image source={TOP_COIN} resizeMode="contain" style={styles.betCoin} />
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.betTxt}>
                {fmtNum(bet)}
              </Text>
            </View>

            <Pressable
              disabled={!canInc}
              onPress={() => handleAdjustBet('inc')}
              accessibilityLabel="Increase stake"
              style={({ pressed }) => [
                styles.stepBtn,
                !canInc && styles.disabled,
                pressed && canInc && styles.btnDepress,
              ]}>
              <Text style={styles.stepTxt}>+</Text>
            </Pressable>
          </View>

          <View style={styles.chipsRow}>
            {LUCKY7_BET_STEPS.map(amt => {
              const active = bet === amt;
              return (
                <Pressable
                  key={amt}
                  disabled={rolling}
                  onPress={() => {
                    setBet(amt);
                    safeVibrate(12, settings.vibration_enabled);
                  }}
                  style={({ pressed }) => [
                    styles.chip,
                    active && styles.chipActive,
                    pressed && !rolling && styles.btnDepress,
                  ]}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[styles.chipTxt, active && styles.chipTxtActive]}>
                    {shortChipLabel(amt)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Compact Solid Walnut & Felt Roll Dice Tray */}
        <View style={styles.trayWrap}>
          <Pressable
            disabled={rolling}
            onPress={handleRoll}
            style={({ pressed }) => [
              styles.trayOuter,
              { width: trayW },
              pressed && !rolling && styles.trayPressed,
            ]}>
            {RIVET_POSITIONS.map((pos, idx) => (
              <View key={idx} style={[styles.rivet, pos]} />
            ))}

            <View style={[styles.trayInner, { width: trayW - 20 }]}>
              <View style={styles.dieSlot}>
                <Animated.View
                  style={[styles.dieShadow, { transform: [{ scaleX: shadow1Scale }, { scaleY: shadow1Scale }] }]}
                />
                <Animated.Image
                  source={DIE_FACES[die1]}
                  resizeMode="contain"
                  style={[
                    styles.dieImg,
                    {
                      transform: [
                        { translateY: die1Jump },
                        { rotate: die1Rot },
                        { scale: landScale },
                      ],
                    },
                  ]}
                />
              </View>

              <View style={[styles.rollPlaque, rolling && styles.rollPlaqueRolling]}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.rollTitle}>
                  {rolling ? '...' : t('lucky7.rollDice').toUpperCase()}
                </Text>
              </View>

              <View style={styles.dieSlot}>
                <Animated.View
                  style={[styles.dieShadow, { transform: [{ scaleX: shadow2Scale }, { scaleY: shadow2Scale }] }]}
                />
                <Animated.Image
                  source={DIE_FACES[die2]}
                  resizeMode="contain"
                  style={[
                    styles.dieImg,
                    {
                      transform: [
                        { translateY: die2Jump },
                        { rotate: die2Rot },
                        { scale: landScale },
                      ],
                    },
                  ]}
                />
              </View>
            </View>
          </Pressable>

          {/* Bottom-rim Result Pill (zero layout jump) */}
          <View
            pointerEvents="none"
            style={[
              styles.resultBadge,
              !lastResult || rolling
                ? styles.resultBadgeHidden
                : lastResult.won
                  ? styles.resultBadgeWin
                  : styles.resultBadgeLose,
            ]}>
            {lastResult && !rolling ? (
              <Text style={styles.resultBadgeTxt}>
                {fmtNum(lastResult.die1)} + {fmtNum(lastResult.die2)} = {fmtNum(lastResult.total)}
              </Text>
            ) : (
              <Text style={styles.resultBadgeTxt}> </Text>
            )}
          </View>
        </View>

        {/* Compact Scoreboard Recent Rolls Strip */}
        <View style={[styles.historyWrap, { width: contentW }]}>
          <View style={styles.histTopRow}>
            <Text style={styles.histLabel}>RECENT ROLLS</Text>
            <View style={styles.legendRow}>
              <View style={styles.legendPill}>
                <View style={[styles.legendDot, { backgroundColor: '#1D63D4' }]} />
                <Text style={styles.legendTxt}>{fmtNum(2)}–{fmtNum(6)}</Text>
              </View>
              <View style={styles.legendPill}>
                <View style={[styles.legendDot, { backgroundColor: '#EAB308' }]} />
                <Text style={styles.legendTxt}>{fmtNum(7)}</Text>
              </View>
              <View style={styles.legendPill}>
                <View style={[styles.legendDot, { backgroundColor: '#159456' }]} />
                <Text style={styles.legendTxt}>{fmtNum(8)}–{fmtNum(12)}</Text>
              </View>
            </View>
          </View>

          <View style={styles.histDivider} />

          <View style={styles.histRow}>
            {Array.from({ length: LUCKY7_HISTORY_LIMIT }).map((_, idx) => {
              const val = history[idx];
              const cls = val != null ? classifyLucky7Total(val) : null;
              const isLatest = idx === 0 && val != null;
              const z = cls ? SOLID_ZONE[cls] : null;
              return (
                <View key={idx} style={styles.histCol}>
                  <View
                    style={[
                      styles.histTile,
                      {
                        width: tileSize,
                        height: tileSize,
                        backgroundColor: z ? z.histBg : '#180306',
                        borderColor: isLatest ? '#FFFFFF' : z ? z.histBorder : '#4B1920',
                        borderBottomColor: z ? z.histLip : '#0E0103',
                      },
                      isLatest && styles.histTileLatest,
                    ]}>
                    <Text
                      style={[
                        styles.histTxt,
                        !z && styles.histTxtEmpty,
                        cls === 'seven' && styles.histTxtSeven,
                      ]}>
                      {val != null ? fmtNum(val) : '—'}
                    </Text>
                  </View>
                  <View style={[styles.latestArrow, !isLatest && styles.invisible]} />
                </View>
              );
            })}
          </View>
        </View>
      </View>

      {/* Compact Solid Win / Loss / Info Toast */}
      {toast ? (
        <Animated.View
          style={[
            styles.toastWrap,
            {
              opacity: toastAnim,
              transform: [{ translateY: toastAnim.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }],
            },
          ]}>
          <Pressable
            onPress={() => {
              if (toast.kind === 'info') {
                dismissToast();
                openAddCoins('local');
              } else {
                dismissToast();
              }
            }}
            style={[
              styles.toastBox,
              toast.kind === 'win' && styles.toastWin,
              toast.kind === 'lose' && styles.toastLose,
              toast.kind === 'info' && styles.toastInfo,
            ]}>
            <View
              style={[
                styles.toastIconCircle,
                toast.kind === 'win' && styles.toastIconWin,
                toast.kind === 'lose' && styles.toastIconLose,
                toast.kind === 'info' && styles.toastIconInfo,
              ]}>
              <Text style={styles.toastIconTxt}>
                {toast.kind === 'win' ? '✓' : toast.kind === 'lose' ? '×' : '!'}
              </Text>
            </View>
            <View>
              <Text style={styles.toastTitle}>{toast.title}</Text>
              <Text style={styles.toastSub}>{toast.subtitle}</Text>
            </View>
          </Pressable>
        </Animated.View>
      ) : null}

      {/* Rules Modal (?) */}
      <Modal visible={rulesOpen} transparent animationType="fade" onRequestClose={() => setRulesOpen(false)}>
        <View style={styles.modalBg}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setRulesOpen(false)} />
          <View style={styles.modalWrap}>
            <Pressable onPress={() => setRulesOpen(false)} hitSlop={10} style={styles.modalClose}>
              <Image source={ICON_CLOSE_X} resizeMode="contain" style={styles.closeImg} />
            </Pressable>
            <View style={styles.modalShell}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{t('lucky7.rulesTitle')}</Text>
              </View>
              <ScrollView contentContainerStyle={styles.modalBody}>
                <Text style={styles.modalIntro}>
                  Two 6-sided dice roll together. Their sum ({fmtNum(2)} to {fmtNum(12)}) decides the winning card.
                </Text>
                <View style={styles.exTable}>
                  {[
                    { title: t('lucky7.under7'), mult: '2x', d1: 1, d2: 2, win: 1000, col: '#66AEFF' },
                    { title: t('lucky7.equal7'), mult: '3x', d1: 5, d2: 2, win: 1500, col: '#FACC15' },
                    { title: t('lucky7.over7'), mult: '2x', d1: 5, d2: 4, win: 1000, col: '#5BE09A' },
                  ].map((ex, i) => (
                    <View key={ex.title} style={[styles.exCol, i > 0 && styles.exSep]}>
                      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.exHead, { color: ex.col }]}>
                        {ex.title}
                      </Text>
                      <Text style={styles.exWin}>{t('lucky7.win')}</Text>
                      <Text style={styles.exAmt}>{fmtNum(ex.win)}</Text>
                      <Text style={styles.exMult}>↑ {ex.mult}</Text>
                      <View style={styles.exDice}>
                        <Image source={DIE_FACES[ex.d1]} style={styles.exDie} />
                        <Image source={DIE_FACES[ex.d2]} style={styles.exDie} />
                      </View>
                      <Text style={styles.exCoins}>{fmtNum(500)}</Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.modalFoot}>
                  {t('lucky7.under7')} &amp; {t('lucky7.over7')} pay 2x • {t('lucky7.equal7')} pays 3x • Virtual coins only.
                </Text>
              </ScrollView>
            </View>
          </View>
        </View>
      </Modal>

      {/* Fair Odds Modal (i) */}
      <Modal visible={oddsOpen} transparent animationType="fade" onRequestClose={() => setOddsOpen(false)}>
        <View style={styles.modalBg}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOddsOpen(false)} />
          <View style={styles.modalWrap}>
            <Pressable onPress={() => setOddsOpen(false)} hitSlop={10} style={styles.modalClose}>
              <Image source={ICON_CLOSE_X} resizeMode="contain" style={styles.closeImg} />
            </Pressable>
            <View style={styles.modalShell}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{t('lucky7.oddsTitle')}</Text>
              </View>
              <View style={styles.modalBody}>
                <Text style={styles.modalIntro}>
                  Two fair dice = {fmtNum(36)} equally likely combinations:
                </Text>
                {LUCKY7_OPTIONS.map(o => (
                  <View key={o.pick} style={[styles.oddsRow, { borderLeftColor: SOLID_ZONE[o.pick].headerBg }]}>
                    <Text style={styles.oddsLbl}>{o.label}</Text>
                    <Text style={styles.oddsMid}>{o.winningCombos}/36 ({o.probabilityPct})</Text>
                    <Text style={styles.oddsMult}>{o.multiplier}x</Text>
                  </View>
                ))}
                <Text style={styles.modalFoot}>
                  Virtual Coins Mode — isolated from online/real-money ledgers.
                </Text>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#3B080E' },
  page: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.96 }] },
  btnDepress: { transform: [{ translateY: 2 }] },
  disabled: { opacity: 0.36 },
  invisible: { opacity: 0 },

  // Compact Anchored Top Header Bar
  topBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#240407',
    borderBottomWidth: 2,
    borderBottomColor: '#C99528',
    paddingHorizontal: 12,
    paddingBottom: 7,
  },
  balRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  balPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#130204',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#E5B23A',
    borderTopColor: '#9C7219',
    paddingVertical: 3,
    paddingHorizontal: 7,
  },
  balIcon: { width: 15, height: 15 },
  balTxt: { color: '#FFF6CE', fontSize: 11.5, fontWeight: '900', includeFontPadding: false },
  plusChip: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    backgroundColor: '#19B83C',
    borderBottomWidth: 1.5,
    borderBottomColor: '#0B6820',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusTxt: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '900',
    lineHeight: 13,
    includeFontPadding: false,
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  utilBtn: {
    width: 27,
    height: 27,
    borderRadius: 13.5,
    backgroundColor: '#143880',
    borderWidth: 1.5,
    borderColor: '#F4C64E',
    borderBottomWidth: 3,
    borderBottomColor: '#081D4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilTxt: {
    color: '#FFE680',
    fontSize: 13.5,
    fontWeight: '900',
    lineHeight: 15,
    includeFontPadding: false,
  },
  closeBtn: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  closeImg: { width: 26, height: 26 },

  // Compact Centered Crimson-Gold Ribbon
  ribbonWrap: { alignItems: 'center', justifyContent: 'center', position: 'relative' },
  ribbonImg: { width: 186, height: 41 },
  ribbonTxtOverlay: {
    position: 'absolute',
    top: 0,
    right: 30,
    bottom: 5,
    left: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonTxt: {
    color: '#FFE880',
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: 1,
    includeFontPadding: false,
    textShadowColor: '#3E0308',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 1,
  },

  // Section container & diamond divider header
  sectionBlock: { alignItems: 'center', gap: 8 },
  sectionHeadRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sectionLine: { flex: 1, maxWidth: 56, height: 1.5, backgroundColor: '#7A242D' },
  sectionDiamond: {
    width: 4.5,
    height: 4.5,
    backgroundColor: '#E8B535',
    transform: [{ rotate: '45deg' }],
  },
  sectionTitle: {
    color: '#FAD141',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.4,
    includeFontPadding: false,
  },

  // Compact Two-Tone Solid Betting Cards
  cardsRow: { width: '100%', flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  cardWrap: { flex: 1, position: 'relative', paddingTop: 10 },
  cardWrapSelected: { transform: [{ translateY: -4 }] },
  multTag: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    zIndex: 10,
    borderWidth: 1.5,
    borderBottomWidth: 2,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  multTxt: { fontSize: 10, fontWeight: '900', includeFontPadding: false },
  betCard: {
    borderRadius: 12,
    borderWidth: 2,
    borderBottomWidth: 4.5,
    overflow: 'hidden',
  },
  betCardCenter: { minHeight: 126 },
  betCardSelected: { borderWidth: 2.5, borderBottomWidth: 4.5 },
  cardHeaderBand: {
    width: '100%',
    paddingTop: 12,
    paddingBottom: 4,
    paddingHorizontal: 3,
    alignItems: 'center',
    borderBottomWidth: 1.5,
    gap: 1,
  },
  cardHeaderBandCenter: { paddingTop: 14, paddingBottom: 5 },
  rangeTxt: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  rangeTxtSeven: { fontSize: 21, color: '#FFE680' },
  cardSubTxt: {
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    includeFontPadding: false,
  },
  cardBody: {
    width: '100%',
    paddingTop: 7,
    paddingBottom: 6,
    paddingHorizontal: 5,
    alignItems: 'center',
    gap: 4.5,
  },
  radioCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#1E0407',
    borderWidth: 1.8,
    borderTopWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleOn: {
    backgroundColor: '#16A34A',
    borderColor: '#FFFFFF',
    borderTopColor: '#76F0A3',
    borderBottomWidth: 2.5,
    borderBottomColor: '#0A5625',
  },
  checkTxt: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
    lineHeight: 15,
    includeFontPadding: false,
  },
  winLbl: {
    color: '#FDE68A',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.8,
    includeFontPadding: false,
  },
  winBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderRadius: 6,
    borderTopWidth: 1.5,
    borderTopColor: 'rgba(0,0,0,0.35)',
    paddingVertical: 3,
    paddingHorizontal: 3,
  },
  winCoin: { width: 12, height: 12 },
  winAmt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900', includeFontPadding: false },

  // Compact Wager controls
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 36,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#E8AC1A',
    borderWidth: 1.8,
    borderColor: '#FFF3B0',
    borderBottomWidth: 3.5,
    borderBottomColor: '#8F5B04',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTxt: {
    color: '#2B1100',
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 22,
    includeFontPadding: false,
  },
  betBox: {
    minWidth: 114,
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1B0306',
    borderRadius: 8,
    borderWidth: 1.8,
    borderColor: '#E5B23A',
    borderTopColor: '#9C7219',
    paddingHorizontal: 12,
  },
  betCoin: { width: 17, height: 17 },
  betTxt: { color: '#FFF6CE', fontSize: 15.5, fontWeight: '900', includeFontPadding: false },
  chipsRow: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', gap: 5 },
  chip: {
    flex: 1,
    paddingVertical: 5.5,
    borderRadius: 7,
    backgroundColor: '#250408',
    borderWidth: 1.2,
    borderColor: '#A8792A',
    borderBottomWidth: 2.5,
    borderBottomColor: '#120103',
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: '#F5BC26',
    borderColor: '#FFF4B8',
    borderBottomColor: '#A06905',
  },
  chipTxt: { color: '#FDE8B0', fontSize: 10.5, fontWeight: '900', includeFontPadding: false },
  chipTxtActive: { color: '#280F00' },

  // Compact Solid Walnut & Felt Roll Dice Tray
  trayWrap: { alignItems: 'center', position: 'relative', paddingBottom: 9 },
  trayOuter: {
    height: 92,
    borderRadius: 46,
    backgroundColor: '#4A1F0C',
    borderWidth: 2.5,
    borderColor: '#E8B535',
    borderBottomWidth: 6,
    borderBottomColor: '#240B03',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  trayPressed: { transform: [{ translateY: 2 }, { scale: 0.98 }] },
  rivet: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#F5C74C',
    borderBottomWidth: 1,
    borderBottomColor: '#7A5106',
  },
  trayInner: {
    height: 68,
    borderRadius: 34,
    backgroundColor: '#860C16',
    borderWidth: 1.5,
    borderColor: '#D9A62F',
    borderTopWidth: 4,
    borderTopColor: '#52050B',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
  },
  dieSlot: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  dieShadow: {
    position: 'absolute',
    bottom: 1,
    width: 30,
    height: 7,
    borderRadius: 15,
    backgroundColor: 'rgba(20, 2, 4, 0.55)',
  },
  dieImg: { width: 40, height: 40 },
  rollPlaque: {
    minWidth: 96,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#F2B51D',
    borderWidth: 1.8,
    borderColor: '#FFF2A6',
    borderBottomWidth: 3.5,
    borderBottomColor: '#9E6604',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rollPlaqueRolling: {
    backgroundColor: '#BA8516',
    borderColor: '#E6C973',
    borderBottomWidth: 2,
  },
  rollTitle: {
    color: '#2A1000',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
    includeFontPadding: false,
  },
  resultBadge: {
    position: 'absolute',
    bottom: -1,
    borderRadius: 999,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    paddingVertical: 2,
    minWidth: 68,
    alignItems: 'center',
  },
  resultBadgeHidden: { opacity: 0, borderColor: 'transparent', backgroundColor: 'transparent' },
  resultBadgeWin: { backgroundColor: '#116A35', borderColor: '#FFE46B' },
  resultBadgeLose: { backgroundColor: '#7A121C', borderColor: '#FCA5A5' },
  resultBadgeTxt: { color: '#FFFFFF', fontSize: 10, fontWeight: '900', includeFontPadding: false },

  // Compact Scoreboard Recent Rolls Strip
  historyWrap: {
    backgroundColor: '#240407',
    borderRadius: 12,
    borderWidth: 1.8,
    borderColor: '#C99528',
    borderBottomWidth: 4,
    borderBottomColor: '#120103',
    paddingHorizontal: 10,
    paddingTop: 7,
    paddingBottom: 5,
    gap: 6,
  },
  histTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  histLabel: {
    color: '#FAD141',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 1.1,
    includeFontPadding: false,
  },
  legendRow: { flexDirection: 'row', gap: 4 },
  legendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#140204',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#4E1B22',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  legendDot: { width: 6, height: 6, borderRadius: 3 },
  legendTxt: { color: '#FDE8B0', fontSize: 8.5, fontWeight: '900', includeFontPadding: false },
  histDivider: { width: '100%', height: 1, backgroundColor: '#561A22' },
  histRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  histCol: { alignItems: 'center', gap: 2 },
  histTile: {
    borderRadius: 8,
    borderWidth: 1.8,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  histTileLatest: { borderWidth: 2 },
  histTxt: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900', includeFontPadding: false },
  histTxtEmpty: { color: '#6E323A' },
  histTxtSeven: { color: '#2B1100' },
  latestArrow: {
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderBottomWidth: 4.5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#FACC15',
  },

  // Compact Solid Toast
  toastWrap: { position: 'absolute', top: 50, left: 24, right: 24, zIndex: 60, alignItems: 'center' },
  toastBox: {
    maxWidth: 290,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1.8,
    borderBottomWidth: 3.5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    elevation: 14,
  },
  toastWin: { backgroundColor: '#116A35', borderColor: '#FFE46B', borderBottomColor: '#073A1B' },
  toastLose: { backgroundColor: '#8F1622', borderColor: '#FCA5A5', borderBottomColor: '#4A080E' },
  toastInfo: { backgroundColor: '#143880', borderColor: '#F4C64E', borderBottomColor: '#081D4B' },
  toastIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  toastIconWin: { backgroundColor: '#16A34A' },
  toastIconLose: { backgroundColor: '#DC2626' },
  toastIconInfo: { backgroundColor: '#2563EB' },
  toastIconTxt: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900', lineHeight: 14, includeFontPadding: false },
  toastTitle: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900', includeFontPadding: false },
  toastSub: { color: '#FFF6CE', fontSize: 10.5, fontWeight: '800', marginTop: 1, includeFontPadding: false },

  // Compact Solid Modals
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  modalWrap: { width: '100%', maxWidth: 296, position: 'relative' },
  modalClose: { position: 'absolute', top: -9, right: -5, zIndex: 20 },
  modalShell: {
    backgroundColor: '#5C0810',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#F4C64E',
    borderBottomWidth: 4.5,
    borderBottomColor: '#2E0307',
    overflow: 'hidden',
  },
  modalHeader: {
    backgroundColor: '#3A0409',
    borderBottomWidth: 2,
    borderBottomColor: '#C99528',
    paddingVertical: 9,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  modalTitle: { color: '#FAD141', fontSize: 16.5, fontWeight: '900', letterSpacing: 0.5, includeFontPadding: false },
  modalBody: { padding: 12, gap: 10 },
  modalIntro: { color: '#FFE8E8', fontSize: 11.5, lineHeight: 16, textAlign: 'center', fontWeight: '600' },
  exTable: {
    flexDirection: 'row',
    backgroundColor: '#2E0408',
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#7A2E35',
    paddingVertical: 8,
    paddingHorizontal: 3,
  },
  exCol: { flex: 1, alignItems: 'center', gap: 2.5, paddingHorizontal: 2 },
  exSep: { borderLeftWidth: 1, borderLeftColor: '#7A2E35' },
  exHead: { fontSize: 10, fontWeight: '900', textAlign: 'center' },
  exWin: { color: '#6EE7B7', fontSize: 9.5, fontWeight: '900' },
  exAmt: { color: '#FFE89A', fontSize: 11, fontWeight: '900' },
  exMult: { color: '#6EE7B7', fontSize: 11, fontWeight: '900' },
  exDice: { flexDirection: 'row', gap: 3, marginVertical: 2 },
  exDie: { width: 20, height: 20 },
  exCoins: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900' },
  oddsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#2E0408',
    borderLeftWidth: 4,
    borderRadius: 7,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  oddsLbl: { color: '#FFE88A', fontSize: 12, fontWeight: '900' },
  oddsMid: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  oddsMult: { color: '#6EE7B7', fontSize: 12, fontWeight: '900' },
  modalFoot: { color: '#FAD5D5', fontSize: 10.5, lineHeight: 14.5, textAlign: 'center', fontWeight: '600' },
});
