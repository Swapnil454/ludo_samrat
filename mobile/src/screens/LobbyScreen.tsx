import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useApp } from '../app/AppContext';
import { DailyGiftHomeTile } from '../components/DailyGiftHomeTile';
import { DailyGiftModal } from '../components/DailyGiftModal';
import { FriendsLoginModal } from '../components/FriendsLoginModal';
import { HomeModeCard } from '../components/HomeModeCard';
import { Lucky7HomeTile } from '../components/Lucky7HomeTile';
import { OnlineModeModal, type OnlineGameModeId } from '../components/OnlineModeModal';
import { OnlineSetupModal } from '../components/OnlineSetupModal';
import {
  PassNPlayModeModal,
  type PassNPlayGameMode,
} from '../components/PassNPlayModeModal';
import { PassNPlayPlayersModal } from '../components/PassNPlayPlayersModal';
import { ProfileModal } from '../components/ProfileModal';
import {
  SelectGameModeModal,
  type ComputerGameMode,
} from '../components/SelectGameModeModal';
import { SelectThemeModal, type BoardThemeOption } from '../components/SelectThemeModal';
import { SelectTokenPlayerModal, type TokenStyleId } from '../components/SelectTokenPlayerModal';
import { SettingsModal } from '../components/SettingsModal';
import { SpinWheelHomeTile } from '../components/SpinWheelHomeTile';
import { SpinWheelModal } from '../components/SpinWheelModal';
import { TeamUpModeModal, type TeamUpGameMode, type TeamUpPlayerMode } from '../components/TeamUpModeModal';
import { TeamUpSetupModal } from '../components/TeamUpSetupModal';
import { localDb } from '../db/localDb';
import { computeLevelProgress, findAvatarOption } from '../db/schema';
import { getGiftRemainingMs } from '../game/dailyGiftEngine';
import { getRemainingCooldownMs } from '../game/spinWheelEngine';
import { useTranslation } from '../i18n/I18nContext';
import { sessionStorage } from '../services/storage';
import { gameWS } from '../services/wsClient';
import { SnowfallOverlay } from '../ui/SnowfallOverlay';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

const LUDO_HOME_BG = require('../assets/home/ludo_home_bg.webp');
const LUDO_SAMRAT_EMBLEM = require('../assets/ludo_samrat_emblem.webp');

// Custom glossy transparent WebP game-UI artwork (ZERO Android emojis!)
const BTN_TOURNAMENT = require('../assets/home/btn_tournament.webp');
const HEADER_BAR_BG = require('../assets/home/header_bar_bg.webp');
const TOP_GEAR = require('../assets/home/top_gear.webp');
const TOP_MAIL = require('../assets/home/top_mail.webp');
const TOP_CART = require('../assets/home/top_cart.webp');
const TOP_GEM_SPARKLE = require('../assets/home/top_gem_sparkle.webp');
const TOP_COIN_SPARKLE = require('../assets/home/top_coin_sparkle.webp');
const TOP_STAR_1 = require('../assets/home/top_star_1.webp');
const TOP_PLUS_GREEN = require('../assets/home/top_plus_green.webp');
const FOOTER_BAR_BG = require('../assets/home/footer_bar_bg.webp');
const NAV_HOME = require('../assets/home/nav_home_v2.webp');
const NAV_EVENT = require('../assets/home/nav_event_v2.webp');
const NAV_ADDA = require('../assets/home/nav_adda_v2.webp');
const NAV_INVENTORY = require('../assets/home/nav_inventory_v2.webp');
const NAV_SOCIAL = require('../assets/home/nav_social_v2.webp');

const EMBLEM_ASPECT = 887 / 842;

export function LobbyScreen() {
  const {
    user,
    profile,
    stats,
    localDiamonds,
    isDurableDb,
    balances,
    tiers,
    wsStatus,
    queuingConfigId,
    privateRoom,
    setScreen,
    setOfflineConfig,
    openAddCoins,
    claimDailyBonus,
    joinQueue,
    cancelQueue,
    createPrivateRoom,
    joinPrivateRoom,
    startPrivateRoom,
    clearPrivateRoom,
    updateStatus,
    updateProfile,
    refreshLobbyAndWallet,
    linkGoogleAccount,
    logout,
  } = useApp();

  const { t, fmtNum, lang } = useTranslation();
  const headerAvatar = findAvatarOption(profile?.avatar_id);
  const headerLevel = computeLevelProgress(stats.xp);
  const headerName = profile?.display_name ?? user?.display_name ?? 'Player';

  const { width: screenW, height: screenH } = useWindowDimensions();
  const isCompactH = screenH < 730;
  const isNarrowW = screenW < 360;

  const emblemW = Math.round(
    Math.min(screenW * (isCompactH ? 0.33 : 0.38), isCompactH ? 136 : 158),
  );
  const emblemH = Math.round(emblemW * EMBLEM_ASPECT);

  // Compact responsive button dimensions keeping the exact same design across all 5 cards
  const row3Gap = isNarrowW ? 7 : 10;
  const card3W = Math.floor((screenW - (isNarrowW ? 44 : 62) - row3Gap * 2) / 3);
  const card2W = Math.floor((screenW - (isNarrowW ? 82 : 112) - 16) / 2);
  const tourneyW = Math.round(Math.min(screenW * 0.40, 162));
  // Exact curved header geometry mapped from 1080x216 header_bar_bg.png
  const headerH = Math.round(screenW * (216 / 1080));
  const headerMainH = Math.round(headerH * (132 / 216));
  const scoopW = Math.round(screenW * (186 / 1080));
  const avatarSz = Math.round(headerMainH * 0.78);
  // Exact stepped footer bar geometry (slightly tighter/sleeker proportions)
  const footerBarH = Math.round(screenW * (174 / 1080));
  const footerHomeW = Math.round(screenW * (246 / 1080));

  const [tiersModalOpen, setTiersModalOpen] = useState(false);
  const [tiersModalTitle, setTiersModalTitle] = useState('Online Prize Pots');
  const [privateModalOpen, setPrivateModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [spinModalOpen, setSpinModalOpen] = useState(false);
  const [spinRemainingMs, setSpinRemainingMs] = useState<number>(() =>
    getRemainingCooldownMs(localDb.spin.get().next_free_spin_at),
  );
  const [giftModalOpen, setGiftModalOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [gameModeModalOpen, setGameModeModalOpen] = useState(false);
  const [tokenPlayerModalOpen, setTokenPlayerModalOpen] = useState(false);
  const [computerMode, setComputerMode] = useState<ComputerGameMode>('classic');
  const [selectedThemeId, setSelectedThemeId] = useState<BoardThemeOption['id']>('default');
  const [pnpModeModalOpen, setPnpModeModalOpen] = useState(false);
  const [pnpPlayersModalOpen, setPnpPlayersModalOpen] = useState(false);
  const [pnpGameMode, setPnpGameMode] = useState<PassNPlayGameMode>('classic');
  const [pnpTokenStyle, setPnpTokenStyle] = useState<TokenStyleId>('classic');
  const [onlineModeModalOpen, setOnlineModeModalOpen] = useState(false);
  const [onlineSetupModalOpen, setOnlineSetupModalOpen] = useState(false);
  const [onlineSelectedMode, setOnlineSelectedMode] = useState<OnlineGameModeId>('classic');
  const [teamUpModalOpen, setTeamUpModalOpen] = useState(false);
  const [teamUpSetupOpen, setTeamUpSetupOpen] = useState(false);
  const [teamUpPlayerMode, setTeamUpPlayerMode] = useState<TeamUpPlayerMode>('4p_online');
  const [teamUpGameMode, setTeamUpGameMode] = useState<TeamUpGameMode>('classic');
  const [friendsLoginModalOpen, setFriendsLoginModalOpen] = useState(false);
  const [giftRemainingMs, setGiftRemainingMs] = useState<number>(() =>
    getGiftRemainingMs(localDb.dailyGift.get().next_claim_at),
  );
  const [joinCode, setJoinCode] = useState('');

  // Subtle living float on centerpiece emblem
  const emblemFloat = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(emblemFloat, {
          toValue: -4,
          duration: 1850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(emblemFloat, {
          toValue: 3,
          duration: 1850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [emblemFloat]);

  const balance = balances?.total ?? 0;

  const handlePlayTier = (tierId: string, entryFee: number) => {
    setTiersModalOpen(false);
    if (entryFee > 0 && balance < entryFee) {
      openAddCoins('online');
      return;
    }
    joinQueue(tierId);
  };

  const handleJoinPrivate = () => {
    const clean = joinCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      return;
    }
    joinPrivateRoom(clean);
    setPrivateModalOpen(false);
    setJoinCode('');
  };

  const openTiers = (title: string) => {
    setTiersModalTitle(title);
    setTiersModalOpen(true);
  };

  const firstTier = tiers[0];

  return (
    <View style={styles.root}>
      {/* Layer 1: Approved Darker Low-Opacity Full-Bleed Ludo Background */}
      <Image source={LUDO_HOME_BG} resizeMode="cover" style={styles.bgImage} />
      <View pointerEvents="none" style={styles.bgTint} />

      {/* Layer 2: Ultra-Light GPU Parallax Falling Snow (~214 soft flakes, 3 WebP layers) */}
      <SnowfallOverlay />

      {/* Exact Curved Gold-Trimmed Stepped Royal Header Bar */}
      <View style={[styles.headerShell, { height: headerH }]}>
        <Image
          pointerEvents="none"
          source={HEADER_BAR_BG}
          resizeMode="stretch"
          style={{ position: 'absolute', top: 0, left: 0, width: screenW, height: headerH }}
        />

        {/* Left Avatar Scoop: double-beveled portrait + neon green dot + Star 1 + XP bar */}
        <Pressable
          onPress={() => setProfileModalOpen(true)}
          style={[styles.scoopZone, { width: scoopW, height: headerH }]}>
          <View style={[styles.avatarBevelOuter, { width: avatarSz, height: avatarSz }]}>
            <View style={[styles.avatarBevelInner, { backgroundColor: headerAvatar.bg }]}>
              <Text style={styles.avatarInitial}>
                {(headerName[0] ?? 'P').toUpperCase()}
              </Text>
            </View>
            {/* Bright neon-green live online indicator dot */}
            <View style={styles.onlineDot} />
          </View>

          <View style={styles.levelBarWrap}>
            <View style={styles.xpBarTrack}>
              <View
                style={[
                  styles.xpBarFill,
                  { width: `${Math.max(8, Math.round(headerLevel.progress * 100))}%` },
                ]}
              />
            </View>
            <Image source={TOP_STAR_1} resizeMode="contain" style={styles.starImg} />
          </View>
        </Pressable>

        {/* Right Main Row aligned strictly inside the straight blue header band */}
        <View
          style={[
            styles.headerRow,
            { left: scoopW + 2, height: headerMainH, width: screenW - scoopW - 6 },
          ]}>
          <Pressable
            onPress={() => setSettingsModalOpen(true)}
            accessibilityLabel={t('settings.title')}
            style={styles.hdrGearBtn}>
            <Image source={TOP_GEAR} resizeMode="contain" style={styles.hdrGearImg} />
          </Pressable>

          <Pressable onPress={claimDailyBonus} style={styles.hdrMailBtn}>
            <Image source={TOP_MAIL} resizeMode="contain" style={styles.hdrMailImg} />
          </Pressable>

          {/* Gem recessed dark-navy bar with overlapping sparkling diamond */}
          <Pressable
            onPress={() => setScreen('store')}
            style={styles.gemWrap}>
            <View style={styles.gemTrack}>
              <Text numberOfLines={1} style={styles.hdrVal}>
                {fmtNum(localDiamonds)}
              </Text>
              <Image source={TOP_PLUS_GREEN} resizeMode="contain" style={styles.hdrPlusImg} />
            </View>
            <Image source={TOP_GEM_SPARKLE} resizeMode="contain" style={styles.hdrGemImg} />
          </Pressable>

          {/* Coin recessed dark-navy bar with overlapping sparkling coin */}
          <Pressable
            onPress={() => openAddCoins('online')}
            style={styles.coinWrap}>
            <View style={styles.coinTrack}>
              <Text numberOfLines={1} style={styles.hdrVal}>
                {fmtNum(balance)}
              </Text>
              <Image source={TOP_PLUS_GREEN} resizeMode="contain" style={styles.hdrPlusImg} />
            </View>
            <Image source={TOP_COIN_SPARKLE} resizeMode="contain" style={styles.hdrCoinImg} />
          </Pressable>

          <Pressable onPress={() => setScreen('store')} style={styles.hdrCartBtn}>
            <Image source={TOP_CART} resizeMode="contain" style={styles.hdrCartImg} />
          </Pressable>
        </View>
      </View>

      {/* Main Home Arena */}
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.mainScroll,
          {
            paddingTop: isCompactH ? 2 : 5,
            paddingBottom: isCompactH ? 10 : 12,
            gap: isCompactH ? 4 : 6,
          },
        ]}>
        {/* Centered Hero LUDO सम्राट 3D Emblem */}
        <View style={styles.heroBand}>
          <Animated.View
            style={[
              styles.emblemWrap,
              { transform: [{ translateY: emblemFloat }] },
            ]}>
            <Image
              source={LUDO_SAMRAT_EMBLEM}
              resizeMode="contain"
              style={{ width: emblemW, height: emblemH }}
            />
          </Animated.View>
        </View>

        {/* Active Private Room Banner */}
        {privateRoom ? (
          <View style={styles.privateBanner}>
            <View>
              <Text style={styles.privateCode}>Room: {privateRoom.room_code}</Text>
              <Text style={styles.privateSub}>Share code or launch match</Text>
            </View>
            <View style={styles.privateActions}>
              <Pressable style={styles.privateStartBtn} onPress={startPrivateRoom}>
                <Text style={styles.privateStartText}>START</Text>
              </Pressable>
              <Pressable style={styles.privateCloseBtn} onPress={clearPrivateRoom}>
                <Text style={styles.privateCloseText}>✕</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Row 1: 3 IDENTICAL Unified Snow-Capped Royal Cards with Living Micro-Animations */}
        <View style={[styles.row3, { gap: row3Gap }]}>
          <View style={styles.cardCol}>
            <HomeModeCard
              variant="online"
              label={t('home.online')}
              width={card3W}
              height={Math.round(card3W * 0.76)}
              onPress={() => setOnlineModeModalOpen(true)}
            />
            <View style={styles.liveSub}>
              <View
                style={[
                  styles.liveDot,
                  { backgroundColor: wsStatus === 'connected' ? '#2EE58D' : '#FFB020' },
                ]}
              />
              <Text numberOfLines={1} style={styles.liveText}>
                {wsStatus === 'connected' ? t('lobby.livePots') : t('home.connecting')}
              </Text>
            </View>
          </View>

          <View style={styles.cardCol}>
            <HomeModeCard
              variant="teamup"
              label={t('home.teamUp')}
              width={card3W}
              height={Math.round(card3W * 0.76)}
              onPress={() => setTeamUpModalOpen(true)}
            />
            <View style={styles.liveSub}>
              <View style={[styles.liveDot, { backgroundColor: '#2EE58D' }]} />
              <Text numberOfLines={1} style={styles.liveText}>
                {t('home.pots2p4p')}
              </Text>
            </View>
          </View>

          <View style={styles.cardCol}>
            <HomeModeCard
              variant="friends"
              label={t('home.friends')}
              width={card3W}
              height={Math.round(card3W * 0.76)}
              onPress={() => setFriendsLoginModalOpen(true)}
            />
            <View style={styles.liveSub}>
              <View style={[styles.liveDot, { backgroundColor: '#2EE58D' }]} />
              <Text numberOfLines={1} style={styles.liveText}>
                {t('lobby.roomCode')}
              </Text>
            </View>
          </View>
        </View>

        {/* Row 2: 2 IDENTICAL Wider Snow-Capped Royal Cards matching Row 1 */}
        <View style={styles.row2}>
          <HomeModeCard
            variant="computer"
            label={t('home.computer')}
            width={card2W}
            height={Math.round(card2W * 0.58)}
            wide
            onPress={() => setThemeModalOpen(true)}
          />
          <HomeModeCard
            variant="passnplay"
            label={t('home.passNPlay')}
            width={card2W}
            height={Math.round(card2W * 0.58)}
            wide
            onPress={() => setPnpModeModalOpen(true)}
          />
        </View>

        {/* Tournament Dead-Center + Lucky 7 Bucket Pinned Cleanly on Left Side */}
        <View style={styles.tourneyRow}>
          <View style={styles.lucky7LeftAnchor}>
            <Lucky7HomeTile onPress={() => setScreen('lucky7')} />
          </View>

          <Pressable
            onPress={() => openTiers('Tournament & Prize Pots')}
            style={({ pressed }) => [styles.tourneyWrap, pressed && styles.pressed]}>
            <Image
              source={BTN_TOURNAMENT}
              resizeMode="contain"
              style={{ width: tourneyW, height: Math.round(tourneyW * (436 / 520)) }}
            />
            {lang !== 'en' ? (
              <View pointerEvents="none" style={styles.tourneyLangPill}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.tourneyLangText}>
                  {t('home.tournament')}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Bottom Action Row: DAILY 3D GIFT | SPIN WHEEL */}
        <View style={styles.bottomActionsRow}>
          <DailyGiftHomeTile
            label={t('home.free')}
            subLabel={
              giftRemainingMs === 0
                ? t('home.free')
                : giftRemainingMs >= 3600_000
                  ? `${Math.ceil(giftRemainingMs / 3600_000)}H`
                  : `${Math.max(1, Math.ceil(giftRemainingMs / 60_000))}M`
            }
            ready={giftRemainingMs === 0}
            onPress={() => setGiftModalOpen(true)}
          />

          <SpinWheelHomeTile
            label={t('home.spin')}
            ready={spinRemainingMs === 0}
            onPress={() => setSpinModalOpen(true)}
          />
        </View>
      </ScrollView>

      {/* Exact Reference Stepped 5-Tab Bottom Navigation Bar with Glossy 3D Icons */}
      <View style={[styles.footerShell, { height: footerBarH + 10 }]}>
        <Image
          pointerEvents="none"
          source={FOOTER_BAR_BG}
          resizeMode="stretch"
          style={[styles.footerBgImg, { width: screenW, height: footerBarH }]}
        />

        <View style={[styles.footerRow, { height: footerBarH + 10 }]}>
          <Pressable style={[styles.navSlotHome, { width: footerHomeW }]}>
            <Image source={NAV_HOME} resizeMode="contain" style={styles.navIconHome} />
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.navLblHome}>
              HOME
            </Text>
          </Pressable>

          <Pressable onPress={() => openTiers('Prize Pot Events')} style={styles.navSlot}>
            <Image source={NAV_EVENT} resizeMode="contain" style={styles.navIconEvent} />
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.navLbl}>
              EVENT
            </Text>
          </Pressable>

          <Pressable onPress={() => setScreen('social')} style={styles.navSlot}>
            <View style={styles.addaWrap}>
              <Image source={NAV_ADDA} resizeMode="contain" style={styles.navIconAdda} />
              <View style={styles.newBadge}>
                <Text style={styles.newBadgeTxt}>NEW</Text>
              </View>
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.navLbl}>
              ADDA
            </Text>
          </Pressable>

          <Pressable onPress={() => setScreen('store')} style={styles.navSlot}>
            <Image source={NAV_INVENTORY} resizeMode="contain" style={styles.navIconInv} />
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.navLbl}>
              INVENTORY
            </Text>
          </Pressable>

          <Pressable onPress={() => setScreen('social')} style={styles.navSlot}>
            <Image source={NAV_SOCIAL} resizeMode="contain" style={styles.navIconSocial} />
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.navLbl}>
              SOCIAL
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Online Prize Pot Tables Modal */}
      <Modal visible={tiersModalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{tiersModalTitle}</Text>
              <Pressable onPress={() => setTiersModalOpen(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.tierList}>
              {tiers.length === 0 ? (
                <Text style={styles.emptyText}>
                  No online lobbies available right now. Play Offline 3D anytime!
                </Text>
              ) : (
                tiers.map(tier => {
                  const canAfford = tier.entry_fee === 0 || balance >= tier.entry_fee;
                  return (
                    <View key={tier.id} style={styles.tierCard}>
                      <View style={styles.tierTop}>
                        <Text style={styles.tierTag}>
                          {tier.mode.toUpperCase()} • {tier.player_count}P
                        </Text>
                        <Text style={styles.tierPot}>
                          Pot {tier.pot_total.toLocaleString()}
                        </Text>
                      </View>
                      <Text style={styles.tierTitle}>{tier.title}</Text>
                      <Text style={styles.tierMeta}>
                        Win {tier.winner_prize.toLocaleString()} • Entry{' '}
                        {tier.entry_fee.toLocaleString()} {tier.currency}
                      </Text>
                      <View style={styles.tierBtns}>
                        <Pressable
                          onPress={() => handlePlayTier(tier.id, tier.entry_fee)}
                          style={[styles.playBtn, !canAfford && styles.playBtnRefill]}>
                          <Text style={styles.playBtnText}>
                            {canAfford ? t('lobby.playNow') : t('lobby.addCoins')}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setTiersModalOpen(false);
                            createPrivateRoom(tier.id);
                          }}
                          style={styles.hostBtn}>
                          <Text style={styles.hostBtnText}>{t('lobby.host')}</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Private Room Modal */}
      <Modal visible={privateModalOpen} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.dialogCard}>
            <Text style={styles.modalTitle}>{t('lobby.friendsTitle')}</Text>
            <Text style={styles.dialogSub}>Enter a 6-character room code or create a room.</Text>
            <TextInput
              value={joinCode}
              onChangeText={t => setJoinCode(t.toUpperCase())}
              placeholder="6-CHAR CODE"
              placeholderTextColor="rgba(164,192,232,0.55)"
              autoCapitalize="characters"
              maxLength={6}
              style={styles.codeInput}
            />
            <View style={styles.dialogBtns}>
              <Pressable onPress={handleJoinPrivate} style={styles.playBtn}>
                <Text style={styles.playBtnText}>{t('lobby.joinRoom')}</Text>
              </Pressable>
              {firstTier ? (
                <Pressable
                  onPress={() => {
                    setPrivateModalOpen(false);
                    createPrivateRoom(firstTier.id);
                  }}
                  style={styles.hostBtn}>
                  <Text style={styles.hostBtnText}>Create</Text>
                </Pressable>
              ) : null}
            </View>
            <Pressable onPress={() => setPrivateModalOpen(false)} style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>{t('common.close')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Royal STATISTICS Profile Modal (reads separated `player_profile` & `player_stats`) */}
      <ProfileModal
        visible={profileModalOpen}
        profile={profile}
        stats={stats}
        coins={balance}
        diamonds={localDiamonds}
        isDurableDb={isDurableDb}
        onClose={() => setProfileModalOpen(false)}
        onUpdateStatus={updateStatus}
        onUpdateProfile={updateProfile}
        onLinkGoogle={linkGoogleAccount}
        onOpenWallet={() => {
          setProfileModalOpen(false);
          setScreen('wallet');
        }}
        onAddCoins={() => {
          setProfileModalOpen(false);
          openAddCoins('online');
        }}
        onLogout={() => {
          setProfileModalOpen(false);
          logout();
        }}
      />

      {/* Royal Settings Modal (Audio, Music, Vibration, 15 Languages, Privacy, Support, Rules) */}
      <SettingsModal
        visible={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        onOpenStore={() => setScreen('store')}
      />

      {/* Realistic 3D Coin & Premium Spin Wheel Modal */}
      <SpinWheelModal
        visible={spinModalOpen}
        onClose={() => setSpinModalOpen(false)}
        onCooldownChange={setSpinRemainingMs}
      />

      {/* Daily 3D Purple Gift Box Modal (strict 24h cooldown + streak rewards) */}
      <DailyGiftModal
        visible={giftModalOpen}
        onClose={() => setGiftModalOpen(false)}
        onStateChange={setGiftRemainingMs}
      />

      {/* Play With Computer Step 1: Select Theme */}
      <SelectThemeModal
        visible={themeModalOpen}
        onClose={() => setThemeModalOpen(false)}
        onNext={chosenTheme => {
          setSelectedThemeId(chosenTheme);
          setThemeModalOpen(false);
          setGameModeModalOpen(true);
        }}
      />

      {/* Play With Computer Step 2: Select Game Mode (Classic / Rush) */}
      <SelectGameModeModal
        visible={gameModeModalOpen}
        initialMode={computerMode}
        onBack={() => {
          setGameModeModalOpen(false);
          setThemeModalOpen(true);
        }}
        onNext={chosenMode => {
          setComputerMode(chosenMode);
          setGameModeModalOpen(false);
          setTokenPlayerModalOpen(true);
        }}
      />

      {/* Play With Computer Step 3: Choose Token / Color & Player Count */}
      <SelectTokenPlayerModal
        visible={tokenPlayerModalOpen}
        isRush={computerMode === 'rush'}
        onBack={() => {
          setTokenPlayerModalOpen(false);
          setGameModeModalOpen(true);
        }}
        onPlay={({ color, tokenStyle, playerCount }) => {
          setTokenPlayerModalOpen(false);
          setOfflineConfig({
            playType: 'computer',
            themeId: selectedThemeId,
            mode: computerMode,
            playerColor: color,
            playerCount,
            tokenStyle,
          });
          setScreen('offline');
        }}
      />

      {/* Pass N Play Step 1: Choose Token & Game Mode (Classic / Team Up / Quick) */}
      <PassNPlayModeModal
        visible={pnpModeModalOpen}
        initialMode={pnpGameMode}
        initialTokenStyle={pnpTokenStyle}
        onBack={() => setPnpModeModalOpen(false)}
        onNext={({ gameMode, tokenStyle }) => {
          setPnpGameMode(gameMode);
          setPnpTokenStyle(tokenStyle);
          setPnpModeModalOpen(false);
          setPnpPlayersModalOpen(true);
        }}
      />

      {/* Pass N Play Step 2: Select Color, Name, Player Count (2P/3P/4P), Bots & Play */}
      <PassNPlayPlayersModal
        visible={pnpPlayersModalOpen}
        gameMode={pnpGameMode}
        tokenStyle={pnpTokenStyle}
        onBack={() => {
          setPnpPlayersModalOpen(false);
          setPnpModeModalOpen(true);
        }}
        onPlay={({ seats, oneTokenOut }) => {
          setPnpPlayersModalOpen(false);
          const firstColorRaw = seats[0]?.color ?? 'blue';
          const firstColor = firstColorRaw === 'orange' || firstColorRaw === 'purple' ? 'blue' : firstColorRaw;
          const count = (
            seats.length === 2 || seats.length === 3 || seats.length === 5 || seats.length === 6
              ? seats.length
              : 4
          ) as 2 | 3 | 4 | 5 | 6;
          setOfflineConfig({
            playType: 'pass_and_play',
            themeId: selectedThemeId,
            mode: 'classic',
            playerColor: firstColor,
            playerCount: count,
            tokenStyle: pnpTokenStyle,
            pnpGameMode,
            oneTokenOut,
            customSeats: seats,
          });
          setScreen('offline');
        }}
      />

      {/* Online Mode Modal (Step 1) — shows authoritative PostgreSQL wallet balance */}
      <OnlineModeModal
        visible={onlineModeModalOpen}
        coins={balances?.total ?? 0}
        diamonds={localDiamonds}
        onBack={() => setOnlineModeModalOpen(false)}
        onNext={mode => {
          setOnlineSelectedMode(mode);
          setOnlineModeModalOpen(false);
          setOnlineSetupModalOpen(true);
        }}
      />

      {/* Online Setup Modal (Step 2) — authoritative PostgreSQL wallet balance */}
      <OnlineSetupModal
        visible={onlineSetupModalOpen}
        coins={balances?.total ?? 0}
        diamonds={localDiamonds}
        onBack={() => {
          setOnlineSetupModalOpen(false);
          setOnlineModeModalOpen(true);
        }}
        onNext={setup => {
          if (!sessionStorage.getTokens()) {
            Alert.alert(
              'Sign In Required',
              'Connect to the game server via your device internet to play online. Offline practice uses 0 coins.',
            );
            return;
          }
          if (wsStatus !== 'connected') {
            gameWS.ensureConnected();
            refreshLobbyAndWallet();
          }
          if ((balances?.total ?? 0) < setup.entryFee) {
            Alert.alert(
              'Insufficient Coins',
              `You need ${setup.entryFee.toLocaleString()} online coins for this table.`,
            );
            return;
          }
          setOnlineSetupModalOpen(false);
          setOfflineConfig({
            playType: 'computer',
            themeId: 'default',
            mode: 'classic',
            playerColor: setup.color,
            playerCount: setup.playerCount === 4 ? 4 : 2,
            tokenStyle: setup.tokenStyle,
            onlineMeta: {
              gameMode: onlineSelectedMode,
              entryFee: setup.entryFee,
              winPrize: setup.winPrize,
              opponentName: 'Finding…',
              opponentAvatarIdx: 1,
              opponentCoins: Math.round(setup.entryFee * 1.4),
              playerAvatarIdx: 0,
            },
          });
          setScreen('online_matchmaking');
        }}
      />

      {/* Team Up Mode Modal (Step 1) */}
      <TeamUpModeModal
        visible={teamUpModalOpen}
        onBack={() => setTeamUpModalOpen(false)}
        onNext={sel => {
          setTeamUpPlayerMode(sel.playerMode);
          setTeamUpGameMode(sel.gameMode);
          setTeamUpModalOpen(false);
          setTeamUpSetupOpen(true);
        }}
      />

      {/* Team Up Prize & Token Setup Modal (Step 2) */}
      <TeamUpSetupModal
        visible={teamUpSetupOpen}
        playerMode={teamUpPlayerMode}
        gameMode={teamUpGameMode}
        coins={balances?.total ?? 0}
        diamonds={localDiamonds}
        onBack={() => {
          setTeamUpSetupOpen(false);
          setTeamUpModalOpen(true);
        }}
        onPlay={setup => {
          if (!sessionStorage.getTokens()) {
            Alert.alert(
              'Sign In Required',
              'Connect to the game server via your device internet to play online Team Up.',
            );
            return;
          }
          if (wsStatus !== 'connected') {
            gameWS.ensureConnected();
          }
          refreshLobbyAndWallet();
          if ((balances?.total ?? 0) < setup.entryFee) {
            Alert.alert(
              'Insufficient Coins',
              `You need ${setup.entryFee.toLocaleString()} online coins for this Team Up table.`,
            );
            return;
          }
          setTeamUpSetupOpen(false);
          setOfflineConfig({
            playType: 'computer',
            themeId: 'default',
            mode: 'classic',
            playerColor: setup.color,
            playerCount: 4,
            tokenStyle: setup.tokenStyle,
            onlineMeta: {
              gameMode: setup.gameMode === 'quick' ? 'team_up_quick' : 'team_up_classic',
              entryFee: setup.entryFee,
              winPrize: setup.winEach,
              opponentName: 'Finding Team…',
              opponentAvatarIdx: 1,
              opponentCoins: setup.entryFee,
              playerAvatarIdx: 0,
            },
          });
          setScreen('online_matchmaking');
        }}
      />

      {/* Friends Login Modal */}
      <FriendsLoginModal
        visible={friendsLoginModalOpen}
        onClose={() => setFriendsLoginModalOpen(false)}
        onFacebookPress={() => {
          setFriendsLoginModalOpen(false);
          setPrivateModalOpen(true);
        }}
        onGooglePress={() => {
          setFriendsLoginModalOpen(false);
          linkGoogleAccount();
        }}
        onPlayGamesPress={() => {
          setFriendsLoginModalOpen(false);
          setPrivateModalOpen(true);
        }}
      />

      {/* Matchmaking Queue Overlay */}
      <Modal visible={Boolean(queuingConfigId)} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.dialogCard}>
            <ActivityIndicator size="large" color={COLORS.gold} />
            <Text style={styles.modalTitle}>{t('lobby.findingPlayers')}</Text>
            <Text style={styles.dialogSub}>Locking seat &amp; prize pot</Text>
            <Pressable onPress={cancelQueue} style={styles.logoutBtn}>
              <Text style={styles.logoutText}>{t('lobby.cancelQueue')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#050B18' },
  bgImage: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  bgTint: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'transparent' },

  // Exact Curved Gold-Trimmed Stepped Royal Header Bar
  headerShell: {
    width: '100%',
    position: 'relative',
    zIndex: 20,
  },
  scoopZone: {
    position: 'absolute',
    left: 0,
    top: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 4,
  },
  avatarBevelOuter: {
    borderRadius: 9,
    backgroundColor: '#E5EEF8',
    padding: 2,
    borderWidth: 1,
    borderColor: '#4E6B94',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.45,
    shadowRadius: 3,
    elevation: 4,
  },
  avatarBevelInner: {
    flex: 1,
    borderRadius: 6,
    backgroundColor: '#1E5CC4',
    borderWidth: 1,
    borderColor: '#0B2B66',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { color: '#FFFFFF', fontWeight: '900', fontSize: 18 },
  onlineDot: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#16FF1F',
    borderWidth: 1.5,
    borderColor: '#0A3B00',
  },
  levelBarWrap: {
    width: '78%',
    height: 18,
    marginTop: 2,
    justifyContent: 'center',
    paddingLeft: 9,
  },
  xpBarTrack: {
    width: '100%',
    height: 9,
    borderRadius: 5,
    backgroundColor: '#0B2D6D',
    borderWidth: 1,
    borderColor: '#E5C056',
    overflow: 'hidden',
  },
  xpBarFill: {
    width: '18%',
    height: '100%',
    backgroundColor: '#3B9EFF',
  },
  starImg: {
    position: 'absolute',
    left: -4,
    top: -2,
    width: 22,
    height: 22,
  },
  headerRow: {
    position: 'absolute',
    top: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 12,
    paddingLeft: 10,
  },
  hdrGearBtn: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hdrMailBtn: {
    width: 28,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    marginRight: 6,
  },
  hdrGearImg: { width: 22, height: 22 },
  hdrMailImg: { width: 26, height: 21 },
  gemWrap: {
    width: 74,
    height: 28,
    justifyContent: 'center',
    paddingLeft: 11,
    marginHorizontal: 3,
  },
  gemTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    backgroundColor: '#041345',
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#1D4A9C',
    height: 22,
    paddingLeft: 12,
    paddingRight: 2,
    gap: 5,
  },
  hdrGemImg: {
    position: 'absolute',
    left: -2,
    width: 25,
    height: 25,
    transform: [{ rotate: '-14deg' }],
  },
  coinWrap: {
    width: 96,
    height: 28,
    justifyContent: 'center',
    paddingLeft: 11,
    marginHorizontal: 3,
  },
  coinTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    backgroundColor: '#041345',
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#1D4A9C',
    height: 22,
    paddingLeft: 14,
    paddingRight: 2,
    gap: 5,
  },
  hdrCoinImg: {
    position: 'absolute',
    left: -3,
    width: 26,
    height: 26,
  },
  hdrVal: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 12,
    includeFontPadding: false,
    textAlign: 'right',
  },
  hdrPlusImg: {
    width: 18,
    height: 18,
  },
  hdrCartBtn: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
    marginRight: 2,
  },
  hdrCartImg: { width: 24, height: 24 },

  // Main layout
  mainScroll: { flexGrow: 1, justifyContent: 'space-between', alignItems: 'center' },
  heroBand: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  emblemWrap: { alignItems: 'center', justifyContent: 'center', flex: 1 },

  // Active private room banner
  privateBanner: {
    width: '92%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(6, 26, 64, 0.92)',
    borderColor: '#F7C443',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  privateCode: { color: '#FFE07A', fontWeight: '900', fontSize: 13 },
  privateSub: { color: '#9FC2EB', fontSize: 10 },
  privateActions: { flexDirection: 'row', gap: 6 },
  privateStartBtn: { backgroundColor: '#F7C443', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 7 },
  privateStartText: { color: '#08142C', fontWeight: '900', fontSize: 11 },
  privateCloseBtn: { backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7 },
  privateCloseText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11 },

  // 3 + 2 Custom 3D button rows
  row3: { width: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end' },
  cardCol: { alignItems: 'center', gap: 2 },
  liveSub: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveText: {
    color: '#A7F3C4',
    fontSize: 9.5,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  row2: { width: '100%', flexDirection: 'row', gap: 12, justifyContent: 'center', alignItems: 'center' },

  // Tournament dead-center with Lucky 7 anchored cleanly on left
  tourneyRow: {
    width: '100%',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  lucky7LeftAnchor: {
    position: 'absolute',
    left: 16,
    zIndex: 5,
  },

  // Bottom Daily Gift / Spin row
  bottomActionsRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },

  // Exact Reference Stepped 5-Tab Bottom Navigation Bar
  footerShell: {
    width: '100%',
    position: 'relative',
    justifyContent: 'flex-end',
    zIndex: 25,
  },
  footerBgImg: {
    position: 'absolute',
    bottom: 0,
    left: 0,
  },
  footerRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  navSlotHome: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 5.5,
    height: '100%',
  },
  navSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 5.5,
    height: '100%',
  },
  navIconHome: { width: 45, height: 45, marginBottom: -1 },
  navIconEvent: { width: 40, height: 40, marginBottom: -2 },
  addaWrap: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  navIconAdda: { width: 42, height: 42, marginBottom: -1 },
  navIconInv: { width: 39, height: 39, marginBottom: -1 },
  navIconSocial: { width: 40, height: 40, marginBottom: -2 },
  newBadge: {
    position: 'absolute',
    top: 6,
    left: -13,
    backgroundColor: '#EC1E79',
    borderRadius: 3.5,
    paddingHorizontal: 3,
    paddingVertical: 0.5,
    borderWidth: 0.8,
    borderColor: '#FFAED2',
    elevation: 4,
  },
  newBadgeTxt: {
    color: '#FFFFFF',
    fontSize: 6.8,
    fontWeight: '900',
    letterSpacing: 0.2,
    includeFontPadding: false,
  },
  navLblHome: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.45,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  navLbl: {
    color: '#FFFFFF',
    fontSize: 9.2,
    fontWeight: '900',
    letterSpacing: 0.3,
    includeFontPadding: false,
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  pressed: { opacity: 0.9, transform: [{ scale: 0.95 }] },

  // Modals
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 10, 26, 0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '78%',
    backgroundColor: '#0A2552',
    borderColor: '#F7C443',
    borderWidth: 2,
    borderRadius: 20,
    padding: SPACING.md,
    gap: 10,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { color: '#FFE07A', fontSize: 18, fontWeight: '900' },
  modalClose: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', paddingHorizontal: 6 },
  tierList: { gap: 10, paddingBottom: 6 },
  emptyText: { color: '#B5CBE8', textAlign: 'center', fontSize: 13, paddingVertical: 16 },
  tierCard: {
    backgroundColor: 'rgba(4, 20, 48, 0.9)',
    borderColor: '#2E62B0',
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  tierTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tierTag: { color: '#9FC2EB', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  tierPot: { color: '#FFE07A', fontSize: 13, fontWeight: '900' },
  tierTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  tierMeta: { color: '#9FC2EB', fontSize: 11.5 },
  tierBtns: { flexDirection: 'row', gap: 8, marginTop: 6 },
  playBtn: {
    flex: 1,
    backgroundColor: '#F7C443',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  playBtnRefill: { backgroundColor: '#18A873' },
  playBtnText: { color: '#08142C', fontWeight: '900', fontSize: 13 },
  hostBtn: {
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 10,
    borderColor: '#5B88CC',
    borderWidth: 1,
    backgroundColor: '#113770',
  },
  hostBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12.5 },

  dialogCard: {
    width: '100%',
    maxWidth: 324,
    backgroundColor: '#0A2552',
    borderColor: '#F7C443',
    borderWidth: 2,
    borderRadius: 20,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 10,
  },
  dialogSub: { color: '#B5CBE8', fontSize: 12, textAlign: 'center' },
  codeInput: {
    width: '100%',
    backgroundColor: '#041430',
    borderColor: '#F7C443',
    borderWidth: 1.5,
    borderRadius: 10,
    color: '#FFE07A',
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 6,
    paddingVertical: 10,
  },
  dialogBtns: { width: '100%', flexDirection: 'row', gap: 8 },
  logoutBtn: {
    width: '100%',
    backgroundColor: 'rgba(242, 92, 84, 0.2)',
    borderColor: COLORS.danger,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  logoutText: { color: '#FFD2D4', fontWeight: '800', fontSize: 13 },
  cancelLink: { paddingVertical: 4 },
  cancelLinkText: { color: '#9FC2EB', fontWeight: '700', fontSize: 12.5 },

  // Tournament localized label badge
  tourneyWrap: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  tourneyLangPill: {
    position: 'absolute',
    bottom: 2,
    backgroundColor: '#061B4A',
    borderWidth: 1.5,
    borderColor: '#F4C64E',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 1.5,
    maxWidth: '92%',
  },
  tourneyLangText: {
    color: '#FFE680',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
    includeFontPadding: false,
  },
});
