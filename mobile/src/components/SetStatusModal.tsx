import React, { useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MAX_STATUS_LENGTH, RECOMMENDED_STATUSES, sanitizeStatusText } from '../db/schema';
import { useTranslation } from '../i18n/I18nContext';

const RIBBON_RED = require('../assets/profile/ribbon_red.webp');
const ICON_CLOSE_X = require('../assets/profile/icon_close_x.webp');

interface SetStatusModalProps {
  visible: boolean;
  initialStatus: string;
  onClose: () => void;
  onSave: (statusText: string) => void;
}

/**
 * Royal "SET STATUS" dialog inspired by the reference screenshot:
 * - Sculpted crimson-gold ribbon header + glossy red X close button
 * - Validated 0/100 text input box
 * - Selectable Recommended Status speech-bubble presets with checkbox
 * - Glossy emerald SAVE button writing straight to separated local DB `player_profile`
 */
export function SetStatusModal({
  visible,
  initialStatus,
  onClose,
  onSave,
}: SetStatusModalProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(initialStatus);

  useEffect(() => {
    if (visible) {
      setDraft(initialStatus);
    }
  }, [initialStatus, visible]);

  const trimmedLen = draft.length;

  const handleSave = () => {
    const clean = sanitizeStatusText(draft);
    onSave(clean);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.cardWrap}>
          {/* Sculpted Top Ribbon */}
          <View style={styles.ribbonWrap} pointerEvents="none">
            <Image source={RIBBON_RED} resizeMode="contain" style={styles.ribbonImg} />
            <Text style={styles.ribbonTitle}>{t('status.title')}</Text>
          </View>

          {/* Glossy Red Close X */}
          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityLabel="Close Set Status"
            style={styles.closeBtn}>
            <Image source={ICON_CLOSE_X} resizeMode="contain" style={styles.closeImg} />
          </Pressable>

          {/* Main Gold-Framed Royal Sapphire Panel */}
          <View style={styles.panel}>
            {/* White Multi-line Input Box with 0/100 counter */}
            <View style={styles.inputBox}>
              <TextInput
                value={draft}
                onChangeText={t => setDraft(t.slice(0, MAX_STATUS_LENGTH))}
                placeholder={t('status.placeholder')}
                placeholderTextColor="#94A3B8"
                multiline
                maxLength={MAX_STATUS_LENGTH}
                textAlignVertical="top"
                style={styles.input}
              />
              <Text style={styles.counter}>
                {trimmedLen}/{MAX_STATUS_LENGTH}
              </Text>
            </View>

            {/* Recommended Status Presets */}
            <Text style={styles.sectionLabel}>{t('status.recommended')}</Text>
            <ScrollView
              showsVerticalScrollIndicator={false}
              style={styles.presetScroll}
              contentContainerStyle={styles.presetList}>
              {RECOMMENDED_STATUSES.map(preset => {
                const selected = draft.trim() === preset;
                return (
                  <Pressable
                    key={preset}
                    onPress={() => setDraft(preset)}
                    style={({ pressed }) => [
                      styles.bubbleOuter,
                      selected && styles.bubbleOuterSelected,
                      pressed && styles.bubblePressed,
                    ]}>
                    <View style={styles.bubbleInner}>
                      <View style={[styles.checkBox, selected && styles.checkBoxSelected]}>
                        {selected ? <Text style={styles.checkMark}>✓</Text> : null}
                      </View>
                      <Text style={styles.bubbleText} numberOfLines={1}>
                        {preset}
                      </Text>
                    </View>
                    {/* Speech-bubble tail on bottom-right */}
                    <View style={[styles.bubbleTail, selected && styles.bubbleTailSelected]} />
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Glossy Emerald SAVE Button */}
            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [styles.saveBtn, pressed && styles.saveBtnPressed]}>
              <View style={styles.saveGloss} pointerEvents="none" />
              <Text style={styles.saveText}>{t('profile.save')}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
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
    maxWidth: 290,
    position: 'relative',
    paddingTop: 19,
  },
  ribbonWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 44,
    zIndex: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonImg: {
    width: 198,
    height: 43,
  },
  ribbonTitle: {
    position: 'absolute',
    top: 8,
    color: '#FFE680',
    fontSize: 14.5,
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
    width: 25,
    height: 25,
  },
  panel: {
    backgroundColor: '#051A48',
    borderRadius: 14,
    borderWidth: 1.8,
    borderColor: '#F4C64E',
    paddingTop: 29,
    paddingHorizontal: 11,
    paddingBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.62,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 16,
  },
  inputBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1.2,
    borderColor: '#D6E4F8',
    paddingHorizontal: 9,
    paddingTop: 6,
    paddingBottom: 16,
    minHeight: 56,
    position: 'relative',
  },
  input: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '600',
    minHeight: 32,
    padding: 0,
  },
  counter: {
    position: 'absolute',
    right: 7,
    bottom: 4,
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
  },
  sectionLabel: {
    color: '#BFD9FF',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.75,
    marginTop: 10,
    marginBottom: 6,
  },
  presetScroll: {
    maxHeight: 168,
  },
  presetList: {
    gap: 6.5,
    paddingBottom: 2,
    paddingRight: 6,
  },
  bubbleOuter: {
    backgroundColor: '#146EF5',
    borderRadius: 9,
    borderWidth: 1.2,
    borderColor: '#67AEFF',
    paddingVertical: 6.5,
    paddingHorizontal: 9,
    position: 'relative',
  },
  bubbleOuterSelected: {
    backgroundColor: '#1E82FF',
    borderColor: '#FFE074',
  },
  bubblePressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  bubbleInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: '#0A3378',
    borderWidth: 1.5,
    borderColor: '#8BC3FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxSelected: {
    backgroundColor: '#16B857',
    borderColor: '#E6FFEF',
  },
  checkMark: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    marginTop: -1,
  },
  bubbleText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.28)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  bubbleTail: {
    position: 'absolute',
    right: -6,
    bottom: 6,
    width: 12,
    height: 12,
    backgroundColor: '#146EF5',
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: '#67AEFF',
    transform: [{ rotate: '-45deg' }],
  },
  bubbleTailSelected: {
    backgroundColor: '#1E82FF',
    borderColor: '#FFE074',
  },
  saveBtn: {
    marginTop: 11,
    alignSelf: 'center',
    minWidth: 104,
    paddingVertical: 7,
    paddingHorizontal: 22,
    borderRadius: 999,
    backgroundColor: '#19B83C',
    borderWidth: 1.6,
    borderColor: '#A9FFAC',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  saveBtnPressed: {
    transform: [{ scale: 0.96 }],
    opacity: 0.92,
  },
  saveGloss: {
    position: 'absolute',
    top: 2,
    left: 10,
    right: 10,
    height: '44%',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.26)',
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.85,
    textShadowColor: 'rgba(0,60,12,0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
