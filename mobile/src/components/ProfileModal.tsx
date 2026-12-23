import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  NativeModules,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  computeLevelProgress,
  findAvatarOption,
  MAX_DISPLAY_NAME_LENGTH,
  ROYAL_AVATARS,
  sanitizeDisplayName,
  type PlayerProfileRecord,
  type PlayerStatsRecord,
} from '../db/schema';
import { useTranslation } from '../i18n/I18nContext';
import { SetStatusModal } from './SetStatusModal';

const RIBBON_RED = require('../assets/profile/ribbon_red.webp');
const ICON_GLOBE = require('../assets/profile/icon_globe.webp');
const ICON_COPY = require('../assets/profile/icon_copy.webp');
const ICON_PENCIL = require('../assets/profile/icon_pencil.webp');
const ICON_CLOSE_X = require('../assets/profile/icon_close_x.webp');
const STAT_WON = require('../assets/profile/stat_won.webp');
const STAT_LOST = require('../assets/profile/stat_lost.webp');
const STAT_STREAK = require('../assets/profile/stat_streak.webp');
const STAT_CAPTURE = require('../assets/profile/stat_capture.webp');
const STAT_KILLED = require('../assets/profile/stat_killed.webp');
const STAT_RATING = require('../assets/profile/stat_rating.webp');
const STAT_TROPHY = require('../assets/profile/stat_trophy.webp');
const TOP_COIN = require('../assets/home/top_coin_sparkle.webp');
const TOP_GEM = require('../assets/home/top_gem_sparkle.webp');
const ICON_GOOGLE = require('../assets/icon_google.webp');
const ICON_CLOUD_SAVE = require('../assets/icon_cloud_save.webp');
const ICON_CHANGE_DEVICE = require('../assets/icon_change_device.webp');

interface ProfileModalProps {
  visible: boolean;
  profile: PlayerProfileRecord | null;
  stats: PlayerStatsRecord;
  coins: number;
  diamonds: number;
  isDurableDb: boolean;
  onClose: () => void;
  onUpdateStatus: (statusText: string) => void;
  onUpdateProfile: (changes: { displayName?: string; avatarId?: string }) => boolean;
  onLinkGoogle: () => void;
  onOpenWallet: () => void;
  onAddCoins: () => void;
  onLogout: () => void;
}

function tryCopyToClipboard(value: string): boolean {
  try {
    const clip = NativeModules?.RNCClipboard ?? NativeModules?.Clipboard;
    if (clip?.setString) {
      clip.setString(value);
      return true;
    }
  } catch {
    // Graceful no-op when native Clipboard module isn't linked
  }
  return false;
}

/**
 * Compact, single-view royal "STATISTICS" profile card.
 * - Reads strictly separated `player_profile` & `player_stats`.
 * - Guest mode: small Google Sign-In button only (no Wallet or Sign Out clutter).
 * - Google mode: compact linked indicator + small Log Out button.
 */
export function ProfileModal({
  visible,
  profile,
  stats,
  coins,
  diamonds,
  onClose,
  onUpdateStatus,
  onUpdateProfile,
  onLinkGoogle,
  onAddCoins,
  onLogout,
}: ProfileModalProps) {
  const { t, fmtNum } = useTranslation();
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile?.display_name ?? '');
  const [avatarDraft, setAvatarDraft] = useState(profile?.avatar_id ?? ROYAL_AVATARS[0].id);
  const [editError, setEditError] = useState<string | null>(null);
  const [copiedFlag, setCopiedFlag] = useState(false);

  useEffect(() => {
    if (visible) {
      setNameDraft(profile?.display_name ?? '');
      setAvatarDraft(profile?.avatar_id ?? ROYAL_AVATARS[0].id);
      setEditingProfile(false);
      setEditError(null);
      setCopiedFlag(false);
    }
  }, [profile?.avatar_id, profile?.display_name, visible]);

  const avatar = findAvatarOption(editingProfile ? avatarDraft : profile?.avatar_id);
  const levelInfo = computeLevelProgress(stats.xp);
  const displayId = profile?.player_id ?? 'guest_local';
  const shortId = displayId.length > 20 ? displayId.slice(0, 20) : displayId;
  const isGuest = !profile || profile.auth_provider === 'guest';

  const handleCopyId = () => {
    tryCopyToClipboard(displayId);
    setCopiedFlag(true);
    setTimeout(() => setCopiedFlag(false), 1400);
  };

  const handleSaveProfileEdit = () => {
    const cleanName = sanitizeDisplayName(nameDraft);
    if (!cleanName) {
      setEditError('Name must be 2–20 characters.');
      return;
    }
    const ok = onUpdateProfile({ displayName: cleanName, avatarId: avatarDraft });
    if (ok) {
      setEditError(null);
      setEditingProfile(false);
    }
  };

  const statRows = [
    { key: 'won', label: t('profile.gamesWon'), value: stats.games_won, icon: STAT_WON },
    { key: 'lost', label: t('profile.gamesLost'), value: stats.games_lost, icon: STAT_LOST },
    {
      key: 'streak',
      label: t('profile.winStreak'),
      value: stats.win_streak,
      icon: STAT_STREAK,
      hint: stats.best_win_streak > 0 ? `${t('profile.best')} ${stats.best_win_streak}` : undefined,
    },
    { key: 'captured', label: t('profile.tokensCaptured'), value: stats.tokens_captured, icon: STAT_CAPTURE },
    { key: 'killed', label: t('profile.tokensKilled'), value: stats.tokens_killed, icon: STAT_KILLED },
    { key: 'rating', label: t('profile.performanceRating'), value: stats.performance_rating, icon: STAT_RATING },
    { key: 'tournaments', label: t('profile.tournamentsWon'), value: stats.tournaments_won, icon: STAT_TROPHY },
  ];

  return (
    <>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

          <View style={styles.cardWrap}>
            {/* Top Crimson-Gold STATISTICS Banner */}
            <View style={styles.ribbonWrap} pointerEvents="none">
              <Image source={RIBBON_RED} resizeMode="contain" style={styles.ribbonImg} />
              <Text style={styles.ribbonTitle}>{t('profile.title')}</Text>
            </View>

            {/* Close X Button */}
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityLabel="Close Profile"
              style={({ pressed }) => [styles.closeBtn, pressed && { transform: [{ scale: 0.92 }] }]}>
              <Image source={ICON_CLOSE_X} resizeMode="contain" style={styles.closeImg} />
            </Pressable>

            {/* Main Compact Gold-Trimmed Card (One View — No Scrolling Needed) */}
            <View style={styles.card}>
              {/* Sky-Blue Royal Header Section */}
              <View style={styles.heroHeader}>
                {/* Compact ID Strip */}
                <View style={styles.idRow}>
                  <Image source={ICON_GLOBE} resizeMode="contain" style={styles.globeImg} />
                  <Text style={styles.idText} numberOfLines={1}>
                    {shortId}
                  </Text>
                  <Pressable onPress={handleCopyId} hitSlop={8} style={styles.copyBtn}>
                    <Image source={ICON_COPY} resizeMode="contain" style={styles.copyImg} />
                  </Pressable>
                  {copiedFlag ? <Text style={styles.copiedTag}>{t('profile.copied')}</Text> : null}
                </View>

                {/* Avatar + Name + Currencies + Status */}
                <View style={styles.identityRow}>
                  <View
                    style={[
                      styles.avatarFrame,
                      { backgroundColor: avatar.bg, borderColor: avatar.ring },
                    ]}>
                    <View style={[styles.avatarInnerRing, { borderColor: avatar.accent }]}>
                      <Text style={styles.avatarInitial}>
                        {(profile?.display_name?.[0] ?? 'P').toUpperCase()}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.identityRight}>
                    <View style={styles.nameBanner}>
                      <Text style={styles.playerName} numberOfLines={1}>
                        {profile?.display_name ?? 'Player'}
                      </Text>
                      <View style={styles.miniBalances}>
                        <Pressable onPress={onAddCoins} style={styles.miniCoinPill}>
                          <Image source={TOP_COIN} resizeMode="contain" style={styles.miniIcon} />
                          <Text style={styles.miniVal}>{fmtNum(coins)}</Text>
                        </Pressable>
                        <View style={styles.miniCoinPill}>
                          <Image source={TOP_GEM} resizeMode="contain" style={styles.miniIcon} />
                          <Text style={styles.miniVal}>{fmtNum(diamonds)}</Text>
                        </View>
                      </View>
                    </View>

                    {/* Status Strip */}
                    <Pressable
                      onPress={() => setStatusModalOpen(true)}
                      style={({ pressed }) => [
                        styles.statusStrip,
                        pressed && { opacity: 0.88 },
                      ]}>
                      <Text
                        style={[
                          styles.statusText,
                          !profile?.status_text && styles.statusPlaceholder,
                        ]}
                        numberOfLines={1}>
                        {profile?.status_text || t('profile.addStatus')}
                      </Text>
                      <View style={styles.pencilBtn}>
                        <Image source={ICON_PENCIL} resizeMode="contain" style={styles.pencilImg} />
                      </View>
                    </Pressable>
                  </View>
                </View>
              </View>

              {/* Inline Edit Profile OR Compact Stats View */}
              {editingProfile ? (
                <View style={styles.editSection}>
                  <Text style={styles.editHeading}>EDIT PROFILE</Text>
                  <TextInput
                    value={nameDraft}
                    onChangeText={t => {
                      setNameDraft(t.slice(0, MAX_DISPLAY_NAME_LENGTH));
                      if (editError) {
                        setEditError(null);
                      }
                    }}
                    placeholder="Display name (2–20 chars)"
                    placeholderTextColor="#94A3B8"
                    maxLength={MAX_DISPLAY_NAME_LENGTH}
                    style={styles.nameInput}
                  />
                  {editError ? <Text style={styles.editError}>{editError}</Text> : null}
                  <Text style={styles.pickLabel}>AVATAR THEME</Text>
                  <View style={styles.avatarPickerRow}>
                    {ROYAL_AVATARS.map(opt => {
                      const active = avatarDraft === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => setAvatarDraft(opt.id)}
                          style={[
                            styles.avatarChip,
                            {
                              backgroundColor: opt.bg,
                              borderColor: active ? '#FFE074' : 'rgba(255,255,255,0.28)',
                            },
                            active && styles.avatarChipActive,
                          ]}>
                          <Text style={styles.avatarChipText}>
                            {(nameDraft.trim()[0] ?? profile?.display_name?.[0] ?? 'P').toUpperCase()}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={styles.editBtnRow}>
                    <Pressable onPress={() => setEditingProfile(false)} style={styles.editCancelBtn}>
                      <Text style={styles.editCancelText}>{t('common.cancel')}</Text>
                    </Pressable>
                    <Pressable onPress={handleSaveProfileEdit} style={styles.editSaveBtn}>
                      <Text style={styles.editSaveText}>{t('profile.save')}</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <>
                  {/* Compact Level & XP Bar */}
                  <View style={styles.xpWrap}>
                    <View style={styles.xpTopRow}>
                      <Text style={styles.levelRight}>
                        {t('profile.level')} {fmtNum(levelInfo.level)}
                      </Text>
                    </View>
                    <View style={styles.xpRow}>
                      <View style={styles.starBadge}>
                        <Text style={styles.starGlyph}>★</Text>
                      </View>
                      <View style={styles.xpTrack}>
                        <View
                          style={[
                            styles.xpFill,
                            { width: `${Math.max(4, Math.round(levelInfo.progress * 100))}%` },
                          ]}
                        />
                        <Text style={styles.xpLabel}>
                          {fmtNum(levelInfo.currentXp)}/{fmtNum(levelInfo.nextLevelXp)}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* 7 Tight Statistics Rows */}
                  <View style={styles.statsList}>
                    {statRows.map(row => (
                      <View key={row.key} style={styles.statRow}>
                        <Image source={row.icon} resizeMode="contain" style={styles.statIcon} />
                        <Text style={styles.statLabel} numberOfLines={1}>
                          {row.label}
                        </Text>
                        {row.hint ? (
                          <View style={styles.bestTag}>
                            <Text style={styles.bestTagText}>{row.hint}</Text>
                          </View>
                        ) : null}
                        <Text style={styles.statValue}>{fmtNum(row.value)}</Text>
                      </View>
                    ))}
                  </View>
                </>
              )}

              {/* Compact Auth Row: Guest -> small Google button | Google Linked -> small Log Out */}
              <View style={styles.syncWrap}>
                {isGuest ? (
                  <>
                    <View style={styles.syncMetaRow}>
                      <View style={styles.syncHalf}>
                        <Image source={ICON_CLOUD_SAVE} resizeMode="contain" style={styles.syncIcon} />
                        <Text style={styles.syncLabel}>{t('profile.saveData')}</Text>
                      </View>
                      <View style={styles.syncDot} />
                      <View style={styles.syncHalf}>
                        <Image source={ICON_CHANGE_DEVICE} resizeMode="contain" style={styles.syncIcon} />
                        <Text style={styles.syncLabel}>{t('profile.changeDevice')}</Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={onLinkGoogle}
                      style={({ pressed }) => [
                        styles.googleBtn,
                        pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                      ]}>
                      <Image source={ICON_GOOGLE} resizeMode="contain" style={styles.googleIcon} />
                      <Text style={styles.googleText}>{t('profile.continueGoogle')}</Text>
                    </Pressable>
                  </>
                ) : (
                  <View style={styles.loggedRow}>
                    <View style={styles.linkedInfo}>
                      <Image source={ICON_GOOGLE} resizeMode="contain" style={styles.googleIconSm} />
                      <Text style={styles.linkedText} numberOfLines={1}>
                        {profile?.email ?? 'Google Linked'}
                      </Text>
                    </View>
                    <Pressable
                      onPress={onLogout}
                      style={({ pressed }) => [
                        styles.logoutSmallBtn,
                        pressed && { opacity: 0.88, transform: [{ scale: 0.96 }] },
                      ]}>
                      <Text style={styles.logoutSmallText}>{t('profile.logOut')}</Text>
                    </Pressable>
                  </View>
                )}
              </View>

              {/* Compact Gold-Rimmed Edit Profile Button */}
              {!editingProfile ? (
                <Pressable
                  onPress={() => setEditingProfile(true)}
                  style={({ pressed }) => [
                    styles.editProfileBtn,
                    pressed && { opacity: 0.9, transform: [{ scale: 0.97 }] },
                  ]}>
                  <Image source={ICON_PENCIL} resizeMode="contain" style={styles.editBtnIcon} />
                  <Text style={styles.editProfileText}>{t('profile.editProfile')}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>

      <SetStatusModal
        visible={statusModalOpen}
        initialStatus={profile?.status_text ?? ''}
        onClose={() => setStatusModalOpen(false)}
        onSave={onUpdateStatus}
      />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 7, 20, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 326,
    position: 'relative',
    paddingTop: 22,
  },
  ribbonWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 48,
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonImg: {
    width: 222,
    height: 48,
  },
  ribbonTitle: {
    position: 'absolute',
    top: 9,
    color: '#FFE680',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.1,
    textShadowColor: '#58060D',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  closeBtn: {
    position: 'absolute',
    top: 10,
    right: -6,
    zIndex: 40,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeImg: {
    width: 28,
    height: 28,
  },
  card: {
    backgroundColor: '#051A48',
    borderRadius: 16,
    borderWidth: 1.8,
    borderColor: '#F4C64E',
    overflow: 'hidden',
    paddingBottom: 11,
    shadowColor: '#000',
    shadowOpacity: 0.62,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 16,
  },
  heroHeader: {
    backgroundColor: '#3A95F4',
    paddingTop: 24,
    paddingHorizontal: 9,
    paddingBottom: 9,
    borderBottomWidth: 1.5,
    borderBottomColor: '#FFE074',
  },
  idRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    gap: 5,
  },
  globeImg: {
    width: 17,
    height: 17,
  },
  idText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.3,
    backgroundColor: 'rgba(5, 26, 72, 0.38)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  copyBtn: {
    padding: 1,
  },
  copyImg: {
    width: 17,
    height: 17,
  },
  copiedTag: {
    color: '#063B18',
    backgroundColor: '#98F5A6',
    fontSize: 9,
    fontWeight: '900',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatarFrame: {
    width: 58,
    height: 60,
    borderRadius: 10,
    borderWidth: 2,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInnerRing: {
    flex: 1,
    width: '100%',
    borderRadius: 7,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  identityRight: {
    flex: 1,
    gap: 4,
  },
  nameBanner: {
    backgroundColor: '#0A47A6',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  playerName: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
  miniBalances: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  miniCoinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  miniIcon: {
    width: 13,
    height: 13,
  },
  miniVal: {
    color: '#FFF6CE',
    fontSize: 10.5,
    fontWeight: '900',
  },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 7,
    paddingLeft: 8,
    paddingRight: 3,
    height: 27,
    gap: 5,
    borderWidth: 1,
    borderColor: '#C5DCF8',
  },
  statusText: {
    flex: 1,
    color: '#0F172A',
    fontSize: 11,
    fontWeight: '700',
  },
  statusPlaceholder: {
    color: '#64748B',
    fontWeight: '600',
  },
  pencilBtn: {
    width: 21,
    height: 21,
    borderRadius: 5,
    backgroundColor: '#1E70F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pencilImg: {
    width: 12,
    height: 12,
  },
  editSection: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 8,
  },
  editHeading: {
    color: '#FFE680',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  nameInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  editError: {
    color: '#FCA5A5',
    fontSize: 10.5,
    fontWeight: '700',
  },
  pickLabel: {
    color: '#B8D4FF',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 2,
  },
  avatarPickerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  avatarChip: {
    width: 38,
    height: 38,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarChipActive: {
    transform: [{ scale: 1.07 }],
  },
  avatarChipText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  editBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  editCancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  editCancelText: {
    color: '#E2E8F0',
    fontSize: 11.5,
    fontWeight: '800',
  },
  editSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#19B83C',
  },
  editSaveText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '900',
  },
  xpWrap: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 6,
  },
  xpTopRow: {
    alignItems: 'flex-end',
    marginBottom: 1,
  },
  levelRight: {
    color: '#E5F0FF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  xpRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  starBadge: {
    width: 23,
    height: 23,
    borderRadius: 12,
    backgroundColor: '#F6C235',
    borderWidth: 1.5,
    borderColor: '#FFF3B0',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    marginRight: -8,
  },
  starGlyph: {
    color: '#5C3800',
    fontSize: 12,
    fontWeight: '900',
    marginTop: -1,
  },
  xpTrack: {
    flex: 1,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#020B26',
    borderWidth: 1.2,
    borderColor: '#2E62C4',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  xpFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#F4C64E',
    borderRadius: 7,
  },
  xpLabel: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  statsList: {
    paddingHorizontal: 10,
    gap: 3.5,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#092B72',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(108, 168, 255, 0.30)',
    paddingVertical: 3.5,
    paddingLeft: 6,
    paddingRight: 11,
    gap: 7,
  },
  statIcon: {
    width: 19,
    height: 19,
  },
  statLabel: {
    flex: 1,
    color: '#E9F2FF',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.35,
  },
  bestTag: {
    backgroundColor: 'rgba(244, 198, 78, 0.16)',
    borderColor: 'rgba(244, 198, 78, 0.45)',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 0.5,
  },
  bestTagText: {
    color: '#FFE074',
    fontSize: 8,
    fontWeight: '900',
  },
  statValue: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    minWidth: 22,
    textAlign: 'right',
  },
  syncWrap: {
    marginHorizontal: 10,
    marginTop: 8,
    backgroundColor: 'rgba(11, 46, 118, 0.52)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(110, 174, 255, 0.25)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 6,
  },
  syncMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncHalf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  syncIcon: {
    width: 15,
    height: 15,
  },
  syncLabel: {
    color: '#DCEBFF',
    fontSize: 10.5,
    fontWeight: '800',
  },
  syncDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#F4C64E',
  },
  googleBtn: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 16,
    gap: 7,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  googleIcon: {
    width: 15,
    height: 15,
  },
  googleText: {
    color: '#1F2937',
    fontSize: 11.5,
    fontWeight: '800',
  },
  loggedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  linkedInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  googleIconSm: {
    width: 15,
    height: 15,
  },
  linkedText: {
    flex: 1,
    color: '#B6FFC2',
    fontSize: 11,
    fontWeight: '800',
  },
  logoutSmallBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.20)',
    borderColor: 'rgba(248, 113, 113, 0.55)',
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4.5,
    paddingHorizontal: 12,
  },
  logoutSmallText: {
    color: '#FECACA',
    fontSize: 10.5,
    fontWeight: '900',
  },
  editProfileBtn: {
    marginTop: 9,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#1253B8',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#F4C64E',
    paddingVertical: 5.5,
    paddingHorizontal: 16,
  },
  editBtnIcon: {
    width: 13,
    height: 13,
  },
  editProfileText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
});
