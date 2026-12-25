import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../app/AppContext';
import { localDb } from '../db/localDb';
import { useTranslation } from '../i18n/I18nContext';
import { apiClient } from '../services/apiClient';
import { gameWS } from '../services/wsClient';
import { formatLocalizedNumber } from '../i18n/formatNumber';

const HOME_BG = require('../assets/home/ludo_home_bg.webp');
const BG_CRIMSON_STAGE = require('../assets/themes/bg_online_crimson_stage.webp');
const LOGO_HERO = require('../assets/themes/logo_online_hero.webp');
const VS_3D = require('../assets/themes/vs_online_3d.webp');
const ICON_BACK_GOLD = require('../assets/themes/icon_back_gold.webp');
const ICON_MUSIC = require('../assets/settings/ic_music.webp');
const ICON_SPEAKER_ON = require('../assets/themes/icon_speaker_on.webp');
const ICON_SPEAKER_OFF = require('../assets/themes/icon_speaker_off.webp');
const STOPWATCH_GREEN = require('../assets/themes/stopwatch_green.webp');
const ICON_SEARCH = require('../assets/themes/icon_search_glass.webp');
const CHEST_GOLD = require('../assets/themes/chest_gold_open.webp');

const BADGES = {
  classic: require('../assets/themes/badge_online_classic.webp'),
  one_kill_win: require('../assets/themes/badge_online_onekill.webp'),
  quick: require('../assets/themes/badge_online_quick.webp'),
  mask: require('../assets/themes/badge_online_mask.webp'),
  team_up_classic: require('../assets/themes/badge_online_classic.webp'),
  team_up_quick: require('../assets/themes/badge_online_quick.webp'),
} as const;

export const ONLINE_AVATARS: readonly number[] = [
  require('../assets/themes/avatar_online_0.webp'),
  require('../assets/themes/avatar_online_1.webp'),
  require('../assets/themes/avatar_online_2.webp'),
  require('../assets/themes/avatar_online_3.webp'),
  require('../assets/themes/avatar_online_4.webp'),
  require('../assets/themes/avatar_online_5.webp'),
];

interface CandidatePlayer {
  id: string;
  name: string;
  avatarIdx: number;
  coins: number;
}

const FALLBACK_CANDIDATES: readonly CandidatePlayer[] = [
  { id: 'c1', name: 'BoopDarko', avatarIdx: 1, coins: 1400 },
  { id: 'c2', name: 'AaravKing', avatarIdx: 2, coins: 2850 },
  { id: 'c3', name: 'RiyaStar', avatarIdx: 5, coins: 3400 },
  { id: 'c4', name: 'VikramPro', avatarIdx: 3, coins: 4200 },
  { id: 'c5', name: 'KabirAce', avatarIdx: 4, coins: 1950 },
  { id: 'c6', name: 'RoyalTiger', avatarIdx: 0, coins: 5100 },
];

const SEARCH_SECONDS = 60;
const SLOT_SIZE = 108;
const MATCH_REVEAL_MS = 1850;

function formatTimer(sec: number, lang: 'en' | 'hi' | 'mr' | string): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  if (lang === 'mr') {
    return `${formatLocalizedNumber(Math.floor(s / 60), 'mr').padStart(2, '०')}:${formatLocalizedNumber(s % 60, 'mr').padStart(2, '०')}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Production-ready Online Matchmaking screen matching references:
 * - Searching state (media_1798204096233_a58d877b.jpg): deep crimson patterned bg, audio toggles,
 *   crowned LUDO logo, mode/entry summary table, Player VS continuous vertical slot-machine
 *   opponent auto-slider, green stopwatch 00:60 countdown with automatic 60s retry loop.
 * - Found state (media_1798204085587_8bea3f8f.jpg): locks opponent slot onto matched player
 *   and reveals glowing 3D golden treasure chest before launching the exact Ludo board!
 */
export function OnlineMatchmakingScreen() {
  const {
    profile,
    user,
    offlineConfig,
    setOfflineConfig,
    setScreen,
    goBack,
    tiers,
    wsStatus,
    joinQueue,
    cancelQueue,
    refreshLobbyAndWallet,
    matchFound,
    roomSnapshot,
  } = useApp();
  const { lang } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();

  const meta = offlineConfig.onlineMeta;
  const gameMode = meta?.gameMode ?? 'classic';
  const entryFee = meta?.entryFee ?? 1000;
  const winPrize = meta?.winPrize ?? 1900;
  const myName = profile?.display_name ?? user?.display_name ?? 'You';
  const myAvatarIdx = meta?.playerAvatarIdx ?? 0;

  const [secondsLeft, setSecondsLeft] = useState(SEARCH_SECONDS);
  const [retryCount, setRetryCount] = useState(1);
  const [phase, setPhase] = useState<'searching' | 'found'>('searching');
  const [candidates, setCandidates] = useState<readonly CandidatePlayer[]>(FALLBACK_CANDIDATES);
  const [matchedOpponent, setMatchedOpponent] = useState<CandidatePlayer | null>(null);
  const [musicOn, setMusicOn] = useState(() => localDb.settings.get().music_enabled);
  const [soundOn, setSoundOn] = useState(() => localDb.settings.get().audio_enabled);
  const [showInstantBtn, setShowInstantBtn] = useState(false);

  const mountedRef = useRef(true);
  const phaseRef = useRef<'searching' | 'found'>('searching');
  const sliderY = useRef(new Animated.Value(0)).current;
  const chestScale = useRef(new Animated.Value(0.35)).current;
  const chestOp = useRef(new Animated.Value(0)).current;
  const vsPulse = useRef(new Animated.Value(1)).current;
  const sliderLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isMr = lang === 'mr';
  const labels = useMemo(() => {
    const modeNames: Record<string, string> =
      lang === 'mr'
        ? { classic: 'क्लासिक', one_kill_win: 'वन किल विन', quick: 'क्विक', mask: 'मास्क', team_up_classic: 'टीम अप क्लासिक', team_up_quick: 'टीम अप क्विक' }
        : lang === 'hi'
        ? { classic: 'क्लासिक', one_kill_win: 'वन किल विन', quick: 'क्विक', mask: 'मास्क', team_up_classic: 'टीम अप क्लासिक', team_up_quick: 'टीम अप क्विक' }
        : { classic: 'Classic', one_kill_win: 'One Kill Win', quick: 'Quick', mask: 'Mask', team_up_classic: 'Team Up Classic', team_up_quick: 'Team Up Quick' };
    if (lang === 'mr') {
      return {
        title: 'ऑनलाईन मल्टीप्लेयर',
        modeCol: 'गेम मोड',
        entryCol: 'प्रवेशाची रक्कम',
        modeName: modeNames[gameMode] ?? 'क्लासिक',
        searching: 'प्लेयर्स शोधत आहे...',
        retrying: 'पुन्हा शोधत आहे',
        found: 'खेळाडू सापडला!',
        instantPlay: 'ऑफलाइन सराव (० कॉईन्स)',
        offlineHint: 'ऑनलाइन सर्व्हर ऑफलाइन आहे • सक्रिय खेळाडूंसाठी पुन्हा प्रयत्न सुरू',
      };
    }
    if (lang === 'hi') {
      return {
        title: 'ऑनलाइन मल्टीप्लेयर',
        modeCol: 'गेम मोड',
        entryCol: 'प्रवेश राशि',
        modeName: modeNames[gameMode] ?? 'क्लासिक',
        searching: 'प्लेयर्स खोजे जा रहे हैं...',
        retrying: 'फिर से खोजा जा रहा है',
        found: 'खिलाड़ी मिल गया!',
        instantPlay: 'ऑफलाइन अभ्यास (0 कॉइन्स)',
        offlineHint: 'सर्वर ऑफलाइन है • सक्रिय खिलाड़ियों की पुनः खोज जारी',
      };
    }
    return {
      title: 'ONLINE MULTIPLAYER',
      modeCol: 'GAME MODE',
      entryCol: 'ENTRY AMOUNT',
      modeName: modeNames[gameMode] ?? 'Classic',
      searching: 'Searching for players...',
      retrying: 'Retrying search',
      found: 'Opponent Found!',
      instantPlay: 'OFFLINE PRACTICE (0 COINS)',
      offlineHint: 'Server offline • auto-retrying every 60s',
    };
  }, [lang, gameMode]);

  // Select EXACT matching backend tier (strict mode + player_count + entry_fee — never silently downgrade stake!)
  const matchedTierId = useMemo(() => {
    const serverMode =
      gameMode === 'quick'
        ? 'quick'
        : gameMode === 'one_kill_win'
        ? 'one_kill_win'
        : gameMode === 'team_up_classic'
        ? 'team_up_classic'
        : gameMode === 'team_up_quick'
        ? 'team_up_quick'
        : 'classic';
    const enabled = tiers.filter(t => t.currency === 'COIN');
    const exact = enabled.find(
      t => t.mode === serverMode && t.player_count === offlineConfig.playerCount && t.entry_fee === entryFee,
    );
    if (exact) {
      return exact.id;
    }
    const byModeEntry = enabled.find(t => t.mode === serverMode && t.entry_fee === entryFee);
    return byModeEntry?.id ?? null;
  }, [tiers, gameMode, offlineConfig.playerCount, entryFee]);

  // Fetch real active players from backend leaderboard (merges cleanly with presets)
  const fetchActivePlayers = useCallback(async () => {
    try {
      const res = await apiClient.getLeaderboard('weekly');
      const live: CandidatePlayer[] = (res.entries ?? [])
        .filter(e => e.user_id !== user?.id && e.display_name)
        .slice(0, 10)
        .map((e, i) => ({
          id: e.user_id,
          name: e.display_name,
          avatarIdx: i % ONLINE_AVATARS.length,
          coins: Math.max(800, Math.round(e.score * 10 || entryFee * 1.4)),
        }));
      if (mountedRef.current && live.length >= 2) {
        setCandidates([...live, ...FALLBACK_CANDIDATES.slice(0, 3)]);
      }
    } catch {
      // Keep clean fallback candidates when server is unreachable
    }
  }, [user?.id, entryFee]);

  // Enqueue onto authoritative WebSocket matchmaking queue (reconnects immediately if needed)
  const enqueuedTierRef = useRef<string | null>(null);

  useEffect(() => {
    if (phase !== 'searching') {
      return;
    }
    if (wsStatus !== 'connected') {
      gameWS.ensureConnected();
      enqueuedTierRef.current = null;
      return;
    }
    if (!matchedTierId) {
      refreshLobbyAndWallet();
      return;
    }
    if (enqueuedTierRef.current !== matchedTierId) {
      enqueuedTierRef.current = matchedTierId;
      joinQueue(matchedTierId);
    }
  }, [phase, wsStatus, matchedTierId, joinQueue, refreshLobbyAndWallet]);

  // Initial mount: fetch active players, cleanup queue only on screen unmount
  useEffect(() => {
    mountedRef.current = true;
    fetchActivePlayers();
    refreshLobbyAndWallet();
    const hintTimer = setTimeout(() => {
      if (mountedRef.current) {
        setShowInstantBtn(true);
      }
    }, 3500);
    return () => {
      mountedRef.current = false;
      clearTimeout(hintTimer);
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
      }
      // Only leave the queue if we did NOT transition into a real matched game!
      if (phaseRef.current !== 'found') {
        cancelQueue();
      }
    };
  }, [fetchActivePlayers, refreshLobbyAndWallet, cancelQueue]);

  // Start / stop smooth continuous vertical opponent avatar slot-machine slider
  const loopList = useMemo(() => [...candidates, candidates[0]], [candidates]);

  useEffect(() => {
    if (phase !== 'searching') {
      sliderLoopRef.current?.stop();
      return;
    }
    const maxOffset = -candidates.length * SLOT_SIZE;
    sliderY.setValue(0);
    const loop = Animated.loop(
      Animated.timing(sliderY, {
        toValue: maxOffset,
        duration: candidates.length * 420,
        easing: Easing.linear,
        isInteraction: false,
        useNativeDriver: true,
      }),
    );
    sliderLoopRef.current = loop;
    loop.start();

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(vsPulse, { toValue: 1.12, duration: 550, useNativeDriver: true }),
        Animated.timing(vsPulse, { toValue: 0.96, duration: 550, useNativeDriver: true }),
      ]),
    );
    pulse.start();

    return () => {
      loop.stop();
      pulse.stop();
    };
  }, [phase, candidates.length, sliderY, vsPulse]);

  const retryQueue = useCallback(() => {
    if (wsStatus !== 'connected') {
      gameWS.ensureConnected();
      enqueuedTierRef.current = null;
      return;
    }
    if (!matchedTierId) {
      refreshLobbyAndWallet();
      return;
    }
    enqueuedTierRef.current = matchedTierId;
    joinQueue(matchedTierId);
  }, [wsStatus, matchedTierId, joinQueue, refreshLobbyAndWallet]);

  // True 60s countdown + automatic 60s retry loop
  useEffect(() => {
    if (phase !== 'searching') {
      return;
    }
    const id = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          // Auto-retry for another 60 seconds!
          setRetryCount(r => r + 1);
          fetchActivePlayers();
          retryQueue();
          return SEARCH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase, fetchActivePlayers, retryQueue]);

  // Transition helper: lock onto real matched opponent, show glowing golden chest,
  // then launch authoritative OnlineMatchScreen (NEVER hijacks to local bot board!)
  const triggerMatchFound = useCallback(
    (opp: CandidatePlayer, realMatchId: string) => {
      if (phaseRef.current === 'found') {
        return;
      }
      phaseRef.current = 'found';
      sliderLoopRef.current?.stop();
      setMatchedOpponent(opp);
      setPhase('found');
      chestScale.setValue(0.3);
      chestOp.setValue(0);
      Animated.parallel([
        Animated.spring(chestScale, { toValue: 1, friction: 5, tension: 75, useNativeDriver: true }),
        Animated.timing(chestOp, { toValue: 1, duration: 280, useNativeDriver: true }),
      ]).start();

      transitionTimerRef.current = setTimeout(() => {
        if (!mountedRef.current) {
          return;
        }
        setOfflineConfig({
          ...offlineConfig,
          onlineMeta: {
            gameMode,
            entryFee,
            winPrize,
            opponentName: opp.name,
            opponentAvatarIdx: opp.avatarIdx,
            opponentCoins: opp.coins,
            playerAvatarIdx: myAvatarIdx,
            matchId: realMatchId,
          },
        });
        setScreen('online_match');
      }, MATCH_REVEAL_MS);
    },
    [chestScale, chestOp, setOfflineConfig, offlineConfig, gameMode, entryFee, winPrize, myAvatarIdx, setScreen],
  );

  // React to authoritative server MATCH_FOUND immediately!
  useEffect(() => {
    if (!matchFound || phase === 'found') {
      return;
    }
    const remoteOpp = roomSnapshot?.players?.find(p => p.user_id !== user?.id);
    const matchedCand = remoteOpp ? candidates.find(c => c.id === remoteOpp.user_id) : undefined;
    const fallbackOpp = matchedCand ?? candidates[0] ?? FALLBACK_CANDIDATES[0];
    const opp: CandidatePlayer = {
      id: remoteOpp?.user_id ?? fallbackOpp.id,
      name: matchedCand?.name ?? fallbackOpp.name,
      avatarIdx: Math.abs((remoteOpp?.seat ?? fallbackOpp.avatarIdx) % ONLINE_AVATARS.length),
      coins: Math.round((matchFound.entry_fee || entryFee) * 1.4),
    };
    triggerMatchFound(opp, matchFound.match_id);
  }, [matchFound, roomSnapshot, phase, user?.id, candidates, entryFee, triggerMatchFound]);

  const handleBack = () => {
    cancelQueue();
    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
    }
    goBack();
  };

  const toggleMusic = () => {
    const next = !musicOn;
    setMusicOn(next);
    localDb.settings.update({ music_enabled: next });
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    localDb.settings.update({ audio_enabled: next });
  };

  const cardW = Math.min(screenW - 44, 336);
  const formattedEntry = formatLocalizedNumber(entryFee, lang);

  return (
    <View style={styles.root}>
      {/* Rich radial velvet ruby-crimson stage + faint patterned watermark */}
      <Image pointerEvents="none" source={BG_CRIMSON_STAGE} resizeMode="cover" fadeDuration={0} style={styles.fullFill} />
      <Image pointerEvents="none" source={HOME_BG} resizeMode="cover" fadeDuration={0} style={styles.bgWatermark} />

      {/* Top-Right Music & Sound Toggles */}
      <View style={[styles.audioRow, { top: Math.max(insets.top, 14) + 12 }]}>
        <Pressable onPress={toggleMusic} hitSlop={8} style={({ pressed }) => [styles.audioBtn, !musicOn && styles.audioBtnOff, pressed && styles.pressed]}>
          <Image source={ICON_MUSIC} resizeMode="contain" fadeDuration={0} style={styles.audioIcon} />
          {!musicOn ? <View style={styles.muteSlash} /> : null}
        </Pressable>
        <Pressable onPress={toggleSound} hitSlop={8} style={({ pressed }) => [styles.audioBtn, pressed && styles.pressed]}>
          <Image
            source={soundOn ? ICON_SPEAKER_ON : ICON_SPEAKER_OFF}
            resizeMode="contain"
            fadeDuration={0}
            style={styles.audioIcon}
          />
        </Pressable>
      </View>

      {/* Main Centered Matchmaking Stage */}
      <View style={styles.stage}>
        {/* Classic 3D Miniature Board + Pawns + Die + Crowned LUDO Hero Logo */}
        <View style={styles.logoWrap}>
          <Image source={LOGO_HERO} resizeMode="contain" fadeDuration={0} style={styles.logoHeroImg} />
        </View>

        {/* Golden Title */}
        <Text style={styles.mainTitle}>{labels.title}</Text>

        {/* Glass-Beveled Velvet-Ruby Mode & Entry Summary Table */}
        <View style={[styles.infoCard, { width: cardW }]}>
          <View style={styles.infoHeadRow}>
            <View pointerEvents="none" style={styles.infoHeadGloss} />
            <Text style={styles.infoHeadTxt}>{labels.modeCol}</Text>
            <View style={styles.colSep} />
            <Text style={styles.infoHeadTxt}>{labels.entryCol}</Text>
          </View>
          <View style={styles.infoBodyRow}>
            <View style={styles.infoModeCell}>
              <Image source={BADGES[gameMode]} resizeMode="contain" fadeDuration={0} style={styles.infoBadge} />
              <Text numberOfLines={1} style={styles.infoModeTxt}>
                {labels.modeName}
              </Text>
            </View>
            <View style={styles.colSepBody} />
            <View style={styles.infoEntryCell}>
              <Text style={styles.infoEntryTxt}>{formattedEntry}</Text>
            </View>
          </View>
        </View>

        {/* Player VS Opponent Auto-Slider Row */}
        <View style={[styles.vsRow, { width: cardW + 12 }]}>
          {/* Left: You */}
          <View style={styles.avatarCol}>
            <View style={styles.avatarOuterGlow}>
              <View style={styles.avatarFrame}>
                <Image source={ONLINE_AVATARS[myAvatarIdx]} resizeMode="cover" fadeDuration={0} style={styles.avatarImg} />
                <View pointerEvents="none" style={styles.avatarSheen} />
              </View>
            </View>
            <Text numberOfLines={1} style={styles.avatarName}>
              {myName}
            </Text>
          </View>

          {/* Center: Sculpted 3D Metallic Gold VS Flare OR Glowing Golden Treasure Chest */}
          <View style={styles.centerSlot}>
            {phase === 'searching' ? (
              <Animated.View style={[styles.vs3dWrap, { transform: [{ scale: vsPulse }] }]}>
                <Image source={VS_3D} resizeMode="contain" fadeDuration={0} style={styles.vs3dImg} />
              </Animated.View>
            ) : (
              <Animated.View style={[styles.chestWrap, { opacity: chestOp, transform: [{ scale: chestScale }] }]}>
                <Image source={CHEST_GOLD} resizeMode="contain" fadeDuration={0} style={styles.chestImg} />
              </Animated.View>
            )}
          </View>

          {/* Right: Vertical Auto-Slider OR Locked Matched Opponent */}
          <View style={styles.avatarCol}>
            <View style={styles.avatarOuterGlow}>
              <View style={styles.avatarFrame}>
                {phase === 'searching' ? (
                  <Animated.View style={{ transform: [{ translateY: sliderY }] }}>
                    {loopList.map((cand, idx) => (
                      <Image
                        key={`${cand.id}_${idx}`}
                        source={ONLINE_AVATARS[cand.avatarIdx]}
                        resizeMode="cover"
                        fadeDuration={0}
                        style={styles.sliderImg}
                      />
                    ))}
                  </Animated.View>
                ) : (
                  <Image
                    source={ONLINE_AVATARS[matchedOpponent?.avatarIdx ?? 1]}
                    resizeMode="cover"
                    fadeDuration={0}
                    style={styles.avatarImg}
                  />
                )}
                <View pointerEvents="none" style={styles.avatarSheen} />
              </View>
            </View>
            <Text numberOfLines={1} style={styles.avatarName}>
              {phase === 'searching' ? '???' : matchedOpponent?.name ?? 'BoopDarko'}
            </Text>
          </View>
        </View>

        {/* Stopwatch Countdown Pill (01:00 -> 00:00, auto-retry!) */}
        {phase === 'searching' ? (
          <>
            <View style={styles.timerComposite}>
              <View style={styles.timerPill}>
                <Text style={styles.timerTxt}>{formatTimer(secondsLeft, lang)}</Text>
              </View>
              <Image source={STOPWATCH_GREEN} resizeMode="contain" fadeDuration={0} style={styles.stopwatchImg} />
            </View>

            {/* Magnifying Glass Searching Status */}
            <View style={styles.statusRow}>
              <Image source={ICON_SEARCH} resizeMode="contain" fadeDuration={0} style={styles.searchIcon} />
              <Text style={styles.statusTxt}>
                {retryCount > 1 ? `${labels.retrying} #${retryCount}...` : labels.searching}
              </Text>
            </View>

            {/* Clear Offline Practice trigger (ZERO coins used — never pretends to be an online match!) */}
            {showInstantBtn && wsStatus !== 'connected' ? (
              <Pressable
                onPress={() => {
                  cancelQueue();
                  setOfflineConfig({
                    ...offlineConfig,
                    playType: 'computer',
                    mode: 'classic',
                    onlineMeta: undefined,
                  });
                  setScreen('offline');
                }}
                style={({ pressed }) => [styles.instantBtn, pressed && styles.pressed]}>
                <Text style={styles.instantBtnTxt}>{labels.instantPlay}</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <View style={styles.foundBanner}>
            <Text style={styles.foundTxt}>{labels.found}</Text>
          </View>
        )}
      </View>

      {/* Bottom-Left Gold-Blue U-Turn Back Button */}
      <Pressable
        onPress={handleBack}
        hitSlop={12}
        accessibilityLabel="Back"
        style={({ pressed }) => [
          styles.backBtn,
          { bottom: Math.max(insets.bottom, 14) + 10 },
          pressed && styles.pressed,
        ]}>
        <Image source={ICON_BACK_GOLD} resizeMode="contain" fadeDuration={0} style={styles.backImg} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#3E0205', position: 'relative' },
  fullFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  bgWatermark: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.09 },
  pressed: { opacity: 0.88, transform: [{ scale: 0.94 }] },

  audioRow: { position: 'absolute', right: 14, flexDirection: 'row', gap: 10, zIndex: 20 },
  audioBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0A3B86',
    borderWidth: 2.2,
    borderColor: '#F6C846',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 10,
    shadowColor: '#F5C438',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
  },
  audioBtnOff: { opacity: 0.72 },
  audioIcon: { width: 24, height: 24 },
  muteSlash: { position: 'absolute', width: 26, height: 3, borderRadius: 2, backgroundColor: '#EF4444', transform: [{ rotate: '-45deg' }] },

  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: -22 },

  logoWrap: { alignItems: 'center', marginBottom: 4 },
  logoHeroImg: { width: 256, height: 143 },

  mainTitle: {
    color: '#FFE15D',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.0,
    marginBottom: 14,
    includeFontPadding: false,
    textShadowColor: 'rgba(60, 0, 0, 0.95)',
    textShadowOffset: { width: 0, height: 2.5 },
    textShadowRadius: 5,
  },

  infoCard: {
    borderRadius: 12,
    backgroundColor: 'rgba(64, 5, 8, 0.78)',
    borderWidth: 1.4,
    borderColor: 'rgba(248, 204, 122, 0.42)',
    overflow: 'hidden',
    marginBottom: 30,
    elevation: 10,
  },
  infoHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(182, 34, 42, 0.62)',
    height: 35,
    position: 'relative',
    overflow: 'hidden',
  },
  infoHeadGloss: { position: 'absolute', top: 0, left: 0, right: 0, height: '48%', backgroundColor: 'rgba(255, 220, 210, 0.14)' },
  infoHeadTxt: { flex: 1, textAlign: 'center', color: '#FFFFFF', fontSize: 13, fontWeight: '900', letterSpacing: 0.45 },
  colSep: { width: 1, height: '100%', backgroundColor: 'rgba(255, 220, 180, 0.28)' },
  colSepBody: { width: 1, height: '68%', backgroundColor: 'rgba(255, 220, 180, 0.2)' },
  infoBodyRow: { flexDirection: 'row', alignItems: 'center', height: 56 },
  infoModeCell: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 8 },
  infoBadge: { width: 38, height: 38 },
  infoModeTxt: { color: '#FFE87A', fontSize: 15.5, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  infoEntryCell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  infoEntryTxt: { color: '#FFE87A', fontSize: 21, fontWeight: '900', letterSpacing: 0.5, textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },

  vsRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 30 },
  avatarCol: { width: SLOT_SIZE + 10, alignItems: 'center' },
  avatarOuterGlow: {
    padding: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 232, 168, 0.22)',
    shadowColor: '#F5C438',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.42,
    shadowRadius: 8,
    elevation: 12,
  },
  avatarFrame: {
    width: SLOT_SIZE,
    height: SLOT_SIZE,
    borderWidth: 2.6,
    borderColor: '#FFFFFF',
    borderRadius: 4,
    backgroundColor: '#1E293B',
    overflow: 'hidden',
    position: 'relative',
  },
  avatarImg: { width: SLOT_SIZE, height: SLOT_SIZE },
  sliderImg: { width: SLOT_SIZE, height: SLOT_SIZE },
  avatarSheen: { position: 'absolute', top: 0, left: 0, right: 0, height: '24%', backgroundColor: 'rgba(255,255,255,0.12)' },
  avatarName: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
    marginTop: 8,
    letterSpacing: 0.2,
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },

  centerSlot: { flex: 1, height: SLOT_SIZE, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  vs3dWrap: { width: 108, height: 108, alignItems: 'center', justifyContent: 'center' },
  vs3dImg: { width: 108, height: 108 },
  chestWrap: { width: 122, height: 122, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  chestImg: { width: 122, height: 122 },

  timerComposite: { flexDirection: 'row', alignItems: 'center', position: 'relative', paddingLeft: 28, marginBottom: 24 },
  timerPill: {
    minWidth: 118,
    height: 42,
    borderRadius: 11,
    backgroundColor: 'rgba(46, 3, 6, 0.85)',
    borderWidth: 1.6,
    borderColor: 'rgba(246, 200, 70, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 24,
    paddingRight: 16,
    elevation: 8,
  },
  timerTxt: { color: '#FFFFFF', fontSize: 19.5, fontWeight: '900', letterSpacing: 1.4, includeFontPadding: false, fontVariant: ['tabular-nums'] },
  stopwatchImg: { position: 'absolute', left: 0, width: 56, height: 56 },

  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 18 },
  searchIcon: { width: 22, height: 22 },
  statusTxt: { color: '#FFE8A3', fontSize: 14.5, fontWeight: '800', includeFontPadding: false, textShadowColor: 'rgba(0,0,0,0.75)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },

  instantBtn: {
    backgroundColor: 'rgba(54, 4, 8, 0.52)',
    borderWidth: 1.4,
    borderColor: 'rgba(246, 200, 70, 0.65)',
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 6.5,
  },
  instantBtnTxt: { color: '#FFE87A', fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },

  foundBanner: {
    backgroundColor: 'rgba(22, 163, 74, 0.92)',
    borderWidth: 2,
    borderColor: '#FFE87A',
    borderRadius: 999,
    paddingHorizontal: 28,
    paddingVertical: 9,
    elevation: 12,
  },
  foundTxt: { color: '#FFFFFF', fontSize: 16, fontWeight: '900', letterSpacing: 0.5 },

  backBtn: { position: 'absolute', left: 16, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  backImg: { width: 46, height: 46 },
});
