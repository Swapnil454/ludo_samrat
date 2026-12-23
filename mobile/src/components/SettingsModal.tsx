import React, { useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from '../i18n/I18nContext';
import { safeVibrate } from '../utils/haptics';
import { LanguagePickerModal } from './LanguagePickerModal';

const RIBBON_RED = require('../assets/profile/ribbon_red.webp');
const ICON_CLOSE_X = require('../assets/profile/icon_close_x.webp');
const IC_SFX = require('../assets/settings/ic_sfx.webp');
const IC_MUSIC = require('../assets/settings/ic_music.webp');
const IC_VIBRATE = require('../assets/settings/ic_vibrate.webp');
const IC_SLASH = require('../assets/settings/ic_slash.webp');
const ICON_GLOBE = require('../assets/profile/icon_globe.webp');

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenStore: () => void;
}

const SUPPORT_EMAIL = 'support@deployra.com';

/**
 * Cohesive Royal "SETTINGS" Modal:
 * - Sculpted solid crimson-gold top ribbon matching STATISTICS & SET STATUS
 * - Recessed dark-navy rounded control strips with live ON/OFF status dots
 * - Glossy beveled champagne-gold action pills aligned on one clean right edge
 * - Safe haptics wrapper so missing VIBRATE permission on older APKs never crashes
 */
export function SettingsModal({ visible, onClose, onOpenStore }: SettingsModalProps) {
  const { settings, languageOption, updateSettings, t } = useTranslation();
  const [langModalOpen, setLangModalOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<'faq' | 'rules' | null>(null);

  const toggleAudio = () => {
    updateSettings({ audio_enabled: !settings.audio_enabled });
    safeVibrate(18, settings.vibration_enabled);
  };

  const toggleMusic = () => {
    updateSettings({ music_enabled: !settings.music_enabled });
    safeVibrate(18, settings.vibration_enabled);
  };

  const toggleVibration = () => {
    const next = !settings.vibration_enabled;
    updateSettings({ vibration_enabled: next });
    safeVibrate(26, next);
  };

  const togglePrivacy = () => {
    const next = settings.search_privacy === 'public' ? 'private' : 'public';
    updateSettings({ search_privacy: next });
    safeVibrate(18, settings.vibration_enabled);
  };

  const handleComposeEmail = async () => {
    const url = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('LUDO Samrat Support')}`;
    try {
      const can = await Linking.canOpenURL(url);
      if (can) {
        await Linking.openURL(url);
      } else {
        Alert.alert('Support Email', `Email us anytime at:\n${SUPPORT_EMAIL}`);
      }
    } catch {
      Alert.alert('Support Email', `Email us anytime at:\n${SUPPORT_EMAIL}`);
    }
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

          <View style={styles.cardWrap}>
            {/* Cohesive Solid Crimson-Gold Ribbon Header */}
            <View style={styles.ribbonWrap} pointerEvents="none">
              <Image source={RIBBON_RED} resizeMode="contain" style={styles.ribbonImg} />
              <Text style={styles.ribbonTitle}>{t('settings.title').toUpperCase()}</Text>
            </View>

            {/* Solid Red Close X */}
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityLabel="Close Settings"
              style={({ pressed }) => [styles.closeBtn, pressed && { transform: [{ scale: 0.92 }] }]}>
              <Image source={ICON_CLOSE_X} resizeMode="contain" style={styles.closeImg} />
            </Pressable>

            <View style={styles.card}>
              {/* Top Quick-Toggle Trio: Audio • Music • Vibration */}
              <View style={styles.trioCard}>
                <Pressable
                  onPress={toggleAudio}
                  accessibilityLabel={t('settings.audio')}
                  style={({ pressed }) => [styles.trioItem, pressed && styles.pressed]}>
                  <View style={[styles.circleBtn, !settings.audio_enabled && styles.circleBtnOff]}>
                    <Image source={IC_SFX} resizeMode="contain" style={styles.circleIcon} />
                    {!settings.audio_enabled ? (
                      <Image source={IC_SLASH} resizeMode="contain" style={styles.slashOverlay} />
                    ) : null}
                  </View>
                  <Text style={styles.trioLabel} numberOfLines={1}>
                    {t('settings.audio')}
                  </Text>
                  <View
                    style={[
                      styles.statePill,
                      settings.audio_enabled ? styles.stateOn : styles.stateOff,
                    ]}>
                    <Text style={styles.stateText}>
                      {settings.audio_enabled ? t('settings.on') : t('settings.off')}
                    </Text>
                  </View>
                </Pressable>

                <View style={styles.trioDivider} />

                <Pressable
                  onPress={toggleMusic}
                  accessibilityLabel={t('settings.music')}
                  style={({ pressed }) => [styles.trioItem, pressed && styles.pressed]}>
                  <View style={[styles.circleBtn, !settings.music_enabled && styles.circleBtnOff]}>
                    <Image source={IC_MUSIC} resizeMode="contain" style={styles.circleIcon} />
                    {!settings.music_enabled ? (
                      <Image source={IC_SLASH} resizeMode="contain" style={styles.slashOverlay} />
                    ) : null}
                  </View>
                  <Text style={styles.trioLabel} numberOfLines={1}>
                    {t('settings.music')}
                  </Text>
                  <View
                    style={[
                      styles.statePill,
                      settings.music_enabled ? styles.stateOn : styles.stateOff,
                    ]}>
                    <Text style={styles.stateText}>
                      {settings.music_enabled ? t('settings.on') : t('settings.off')}
                    </Text>
                  </View>
                </Pressable>

                <View style={styles.trioDivider} />

                <Pressable
                  onPress={toggleVibration}
                  accessibilityLabel={t('settings.vibration')}
                  style={({ pressed }) => [styles.trioItem, pressed && styles.pressed]}>
                  <View
                    style={[styles.circleBtn, !settings.vibration_enabled && styles.circleBtnOff]}>
                    <Image source={IC_VIBRATE} resizeMode="contain" style={styles.circleIcon} />
                    {!settings.vibration_enabled ? (
                      <Image source={IC_SLASH} resizeMode="contain" style={styles.slashOverlay} />
                    ) : null}
                  </View>
                  <Text style={styles.trioLabel} numberOfLines={1}>
                    {t('settings.vibration')}
                  </Text>
                  <View
                    style={[
                      styles.statePill,
                      settings.vibration_enabled ? styles.stateOn : styles.stateOff,
                    ]}>
                    <Text style={styles.stateText}>
                      {settings.vibration_enabled ? t('settings.on') : t('settings.off')}
                    </Text>
                  </View>
                </Pressable>
              </View>

              {/* Recessed Setting Rows */}
              <View style={styles.rowsWrap}>
                {/* Language Selector */}
                <View style={styles.rowCard}>
                  <View style={styles.rowLeft}>
                    <Image source={ICON_GLOBE} resizeMode="contain" style={styles.rowIcon} />
                    <Text style={styles.rowLabel} numberOfLines={1}>
                      {t('settings.language')}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setLangModalOpen(true)}
                    style={({ pressed }) => [styles.pillBtnWide, pressed && styles.pressed]}>
                    <View pointerEvents="none" style={styles.pillGloss} />
                    <Text style={styles.pillText} numberOfLines={1}>
                      {languageOption.nativeLabel.split(' (')[0]}
                    </Text>
                    <Text style={styles.chevron}>▾</Text>
                  </Pressable>
                </View>

                {/* Search Privacy */}
                <View style={styles.rowCard}>
                  <Text style={styles.rowLabel} numberOfLines={1}>
                    {t('settings.searchPrivacy')}
                  </Text>
                  <Pressable
                    onPress={togglePrivacy}
                    style={({ pressed }) => [
                      styles.pillBtn,
                      settings.search_privacy === 'private' && styles.pillBtnAlt,
                      pressed && styles.pressed,
                    ]}>
                    <View pointerEvents="none" style={styles.pillGloss} />
                    <Text style={styles.pillText}>
                      {settings.search_privacy === 'public'
                        ? t('settings.public')
                        : t('settings.private')}
                    </Text>
                  </Pressable>
                </View>

                {/* Themes & Store */}
                <View style={styles.rowCard}>
                  <Text style={styles.rowLabel} numberOfLines={1}>
                    {t('settings.themes')}
                  </Text>
                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenStore();
                    }}
                    style={({ pressed }) => [styles.pillBtn, pressed && styles.pressed]}>
                    <View pointerEvents="none" style={styles.pillGloss} />
                    <Text style={styles.pillText}>{t('settings.select')}</Text>
                  </Pressable>
                </View>

                <View style={styles.rowCard}>
                  <Text style={styles.rowLabel} numberOfLines={1}>
                    {t('settings.store')}
                  </Text>
                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenStore();
                    }}
                    style={({ pressed }) => [styles.pillBtn, pressed && styles.pressed]}>
                    <View pointerEvents="none" style={styles.pillGloss} />
                    <Text style={styles.pillText}>{t('settings.view')}</Text>
                  </Pressable>
                </View>

                {/* Support */}
                <View style={styles.rowCard}>
                  <Text style={styles.rowLabel} numberOfLines={1}>
                    {t('settings.support')}
                  </Text>
                  <View style={styles.btnPair}>
                    <Pressable
                      onPress={() => setInfoModal('faq')}
                      style={({ pressed }) => [styles.pillBtnSm, pressed && styles.pressed]}>
                      <View pointerEvents="none" style={styles.pillGloss} />
                      <Text style={styles.pillText}>{t('settings.faq')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={handleComposeEmail}
                      style={({ pressed }) => [styles.pillBtnSm, pressed && styles.pressed]}>
                      <View pointerEvents="none" style={styles.pillGloss} />
                      <Text style={styles.pillText}>{t('settings.compose')}</Text>
                    </Pressable>
                  </View>
                </View>

                {/* Game Rules */}
                <View style={styles.rowCard}>
                  <Text style={styles.rowLabel} numberOfLines={1}>
                    {t('settings.game')}
                  </Text>
                  <Pressable
                    onPress={() => setInfoModal('rules')}
                    style={({ pressed }) => [styles.pillBtn, pressed && styles.pressed]}>
                    <View pointerEvents="none" style={styles.pillGloss} />
                    <Text style={styles.pillText}>{t('settings.rules')}</Text>
                  </Pressable>
                </View>
              </View>

              <Text style={styles.footerBrand}>LUDO सम्राट • deployra</Text>
            </View>
          </View>
        </View>
      </Modal>

      {/* Nested 15-Language Picker Modal */}
      <LanguagePickerModal visible={langModalOpen} onClose={() => setLangModalOpen(false)} />

      {/* Compact FAQ / Rules Info Modal */}
      <Modal
        visible={infoModal !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setInfoModal(null)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setInfoModal(null)} />
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>
              {infoModal === 'faq' ? t('settings.faq') : t('settings.rules')}
            </Text>
            {infoModal === 'faq' ? (
              <Text style={styles.infoBody}>
                • Guest profile &amp; stats are kept in cleanly separated local tables.{'\n'}
                • Link Google (once Firebase is configured) to sync across devices.{'\n'}
                • Coins are virtual free-to-play tokens; real-money mode stays disabled behind server config.{'\n'}
                • Contact: {SUPPORT_EMAIL}
              </Text>
            ) : (
              <Text style={styles.infoBody}>
                • Roll a 6 to bring a token out of your yard.{'\n'}
                • Rolling a 6, capturing a rival token, or reaching Home grants an extra turn.{'\n'}
                • Three consecutive 6s forfeit your turn.{'\n'}
                • Star squares are safe zones — tokens there cannot be captured.{'\n'}
                • First player to bring all tokens Home wins the pot!
              </Text>
            )}
            <Pressable onPress={() => setInfoModal(null)} style={styles.infoCloseBtn}>
              <Text style={styles.pillText}>{t('common.close')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 7, 20, 0.80)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  cardWrap: {
    width: '100%',
    maxWidth: 294,
    position: 'relative',
    paddingTop: 19,
  },
  ribbonWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 43,
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonImg: {
    width: 194,
    height: 42,
  },
  ribbonTitle: {
    position: 'absolute',
    top: 8,
    color: '#FFE680',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
    textShadowColor: '#58060D',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  closeBtn: {
    position: 'absolute',
    top: 9,
    right: -5,
    zIndex: 40,
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeImg: {
    width: 24,
    height: 24,
  },
  card: {
    backgroundColor: '#051C52',
    borderRadius: 15,
    borderWidth: 1.8,
    borderColor: '#F4C64E',
    overflow: 'hidden',
    paddingTop: 26,
    paddingHorizontal: 10,
    paddingBottom: 8,
    shadowColor: '#000',
    shadowOpacity: 0.65,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 7 },
    elevation: 16,
  },
  trioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#082A75',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(244, 198, 78, 0.30)',
    paddingVertical: 7,
    paddingHorizontal: 4,
    marginBottom: 7,
  },
  trioItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 2,
  },
  trioDivider: {
    width: 1,
    height: 44,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  circleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#0E48B0',
    borderWidth: 1.5,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  circleBtnOff: {
    backgroundColor: '#072258',
    borderColor: 'rgba(248, 113, 113, 0.62)',
  },
  circleIcon: {
    width: 17,
    height: 17,
  },
  slashOverlay: {
    position: 'absolute',
    width: 22,
    height: 22,
  },
  trioLabel: {
    color: '#E5F0FF',
    fontSize: 9.2,
    fontWeight: '800',
    textAlign: 'center',
  },
  statePill: {
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  stateOn: {
    backgroundColor: 'rgba(25, 184, 60, 0.28)',
    borderWidth: 1,
    borderColor: '#5CF27E',
  },
  stateOff: {
    backgroundColor: 'rgba(220, 38, 38, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(252, 165, 165, 0.58)',
  },
  stateText: {
    color: '#FFFFFF',
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.35,
  },
  rowsWrap: {
    gap: 4.5,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#092B72',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(116, 174, 255, 0.24)',
    paddingVertical: 4,
    paddingLeft: 10,
    paddingRight: 4,
    gap: 6,
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowIcon: {
    width: 15,
    height: 15,
  },
  rowLabel: {
    flex: 1,
    color: '#E6F1FF',
    fontSize: 11,
    fontWeight: '800',
  },
  btnPair: {
    flexDirection: 'row',
    gap: 4,
  },
  pillBtn: {
    width: 82,
    height: 23,
    backgroundColor: '#0E48B2',
    borderRadius: 999,
    borderWidth: 1.2,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  pillBtnAlt: {
    backgroundColor: '#1E2F6B',
    borderColor: '#93C5FD',
  },
  pillBtnWide: {
    minWidth: 96,
    maxWidth: 120,
    height: 23,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#0E48B2',
    borderRadius: 999,
    borderWidth: 1.2,
    borderColor: '#F4C64E',
    paddingHorizontal: 9,
    overflow: 'hidden',
    position: 'relative',
  },
  pillBtnSm: {
    width: 58,
    height: 23,
    backgroundColor: '#0E48B2',
    borderRadius: 999,
    borderWidth: 1.2,
    borderColor: '#F4C64E',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  pillGloss: {
    position: 'absolute',
    top: 1,
    left: 7,
    right: 7,
    height: '40%',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  pillText: {
    color: '#FFE88A',
    fontSize: 10,
    fontWeight: '900',
  },
  chevron: {
    color: '#FFE88A',
    fontSize: 10.5,
    fontWeight: '900',
    marginTop: -1,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.96 }],
  },
  footerBrand: {
    color: 'rgba(180, 206, 245, 0.50)',
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 7,
    letterSpacing: 0.6,
  },
  infoCard: {
    width: '100%',
    maxWidth: 310,
    backgroundColor: '#051C52',
    borderRadius: 14,
    borderWidth: 1.8,
    borderColor: '#F4C64E',
    padding: 16,
    gap: 10,
  },
  infoTitle: {
    color: '#FACC15',
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'center',
  },
  infoBody: {
    color: '#E2EEFF',
    fontSize: 12.2,
    lineHeight: 19,
    fontWeight: '600',
  },
  infoCloseBtn: {
    alignSelf: 'center',
    backgroundColor: '#0E48B2',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#F4C64E',
    paddingVertical: 6,
    paddingHorizontal: 22,
    marginTop: 4,
  },
});
