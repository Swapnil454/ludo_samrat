import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '../app/AppContext';
import { localWallet } from '../game/localWallet';
import { apiClient, ApiError } from '../services/apiClient';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

const PRESETS = [500, 1000, 2500, 5000, 10000] as const;

export function AddCoinsScreen() {
  const { user, balances, addCoinsTarget, setScreen, refreshLobbyAndWallet, bootstrap } = useApp();
  const [target, setTarget] = useState<'online' | 'local'>(
    addCoinsTarget ?? (user ? 'online' : 'local'),
  );
  const [amountText, setAmountText] = useState('1000');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [localBal, setLocalBal] = useState(localWallet.getBalance());

  const realMoneyOn = Boolean(bootstrap?.economy.real_money_enabled);

  const handleAdd = async () => {
    const parsed = Number(amountText.trim());
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 100000) {
      setFeedback({ ok: false, text: 'Enter a whole amount between 1 and 100,000 coins.' });
      return;
    }

    if (target === 'local') {
      localWallet.creditPrize(parsed);
      setLocalBal(localWallet.getBalance());
      setFeedback({ ok: true, text: `Added +${parsed.toLocaleString()} Local Coins to your offline wallet!` });
      return;
    }

    if (!user) {
      setFeedback({ ok: false, text: 'Sign in first to add Online Server Coins.' });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiClient.virtualTopUp(parsed);
      await refreshLobbyAndWallet();
      setFeedback({
        ok: true,
        text: `Added +${res.credited.toLocaleString()} Coins! New Wallet Balance: ${res.balance.total.toLocaleString()}`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Unable to add coins right now',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable
          onPress={() => setScreen(target === 'local' ? 'offline' : user ? 'wallet' : 'auth')}
          style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.headerTitle}>Add Coins</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Hero Balance Banner */}
        <View style={styles.heroCard}>
          <Text style={styles.heroIcon}>🪙</Text>
          <Text style={styles.heroLabel}>
            {target === 'online' ? 'ONLINE WALLET BALANCE' : 'LOCAL OFFLINE WALLET'}
          </Text>
          <Text style={styles.heroAmount}>
            {(target === 'online' ? balances?.total ?? 0 : localBal).toLocaleString()}
          </Text>
          <Text style={styles.heroSub}>
            {realMoneyOn && target === 'online'
              ? 'Real-money mode active — uses approved payment gateway.'
              : 'Top up instantly to keep playing prize-pot tables!'}
          </Text>
        </View>

        {/* Wallet Selector */}
        {user ? (
          <View style={styles.segRow}>
            <Pressable
              style={[styles.segBtn, target === 'online' && styles.segActive]}
              onPress={() => {
                setTarget('online');
                setFeedback(null);
              }}>
              <Text style={[styles.segText, target === 'online' && styles.segTextActive]}>
                🌐 Online Wallet
              </Text>
            </Pressable>
            <Pressable
              style={[styles.segBtn, target === 'local' && styles.segActive]}
              onPress={() => {
                setTarget('local');
                setFeedback(null);
              }}>
              <Text style={[styles.segText, target === 'local' && styles.segTextActive]}>
                📱 Offline Wallet
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Quick Amount Presets */}
        <Text style={styles.sectionLabel}>Select Quick Amount</Text>
        <View style={styles.presetGrid}>
          {PRESETS.map(p => {
            const active = amountText === String(p);
            return (
              <Pressable
                key={p}
                onPress={() => setAmountText(String(p))}
                style={[styles.presetCard, active && styles.presetActive]}>
                <Text style={[styles.presetCoins, active && styles.presetCoinsActive]}>
                  +{p.toLocaleString()}
                </Text>
                <Text style={[styles.presetSub, active && styles.presetSubActive]}>COINS</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Custom Amount Input */}
        <Text style={styles.sectionLabel}>Or Enter Custom Amount</Text>
        <View style={styles.inputBox}>
          <Text style={styles.inputIcon}>🪙</Text>
          <TextInput
            value={amountText}
            onChangeText={t => setAmountText(t.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="Enter amount (1 - 100000)"
            placeholderTextColor={COLORS.textMuted}
            style={styles.input}
          />
        </View>

        {feedback ? (
          <View style={[styles.feedbackCard, feedback.ok ? styles.fbOk : styles.fbErr]}>
            <Text style={[styles.feedbackText, { color: feedback.ok ? COLORS.success : COLORS.danger }]}>
              {feedback.text}
            </Text>
          </View>
        ) : null}

        <Pressable
          disabled={busy}
          onPress={handleAdd}
          style={({ pressed }) => [styles.ctaBtn, pressed && styles.pressed, busy && styles.disabled]}>
          {busy ? (
            <ActivityIndicator color={COLORS.bg} />
          ) : (
            <Text style={styles.ctaText}>
              ADD +{Number(amountText || 0).toLocaleString()} COINS
            </Text>
          )}
        </Pressable>

        <Pressable
          style={styles.walletLink}
          onPress={() => setScreen(target === 'local' ? 'offline' : user ? 'wallet' : 'auth')}>
          <Text style={styles.walletLinkText}>
            {target === 'local'
              ? 'Return to Offline 3D Match Setup →'
              : 'View Wallet & Transaction History →'}
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: { paddingVertical: 4, paddingRight: 10 },
  backText: { color: COLORS.gold, fontWeight: '800', fontSize: 14 },
  headerTitle: { color: COLORS.text, fontWeight: '900', fontSize: 18 },
  spacer: { width: 60 },
  scroll: { padding: SPACING.md, gap: SPACING.md, paddingBottom: SPACING.xl },
  heroCard: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.gold,
    borderWidth: 1.5,
    borderRadius: 22,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 4,
  },
  heroIcon: { fontSize: 38 },
  heroLabel: { color: COLORS.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginTop: 4 },
  heroAmount: { color: COLORS.text, fontSize: 42, fontWeight: '900' },
  heroSub: { color: COLORS.textMuted, fontSize: 12, textAlign: 'center', marginTop: 4 },
  segRow: { flexDirection: 'row', gap: 10 },
  segBtn: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  segActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  segText: { color: COLORS.text, fontWeight: '700', fontSize: 13 },
  segTextActive: { color: COLORS.bg, fontWeight: '900' },
  sectionLabel: { color: COLORS.textMuted, fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  presetCard: {
    width: '30.5%',
    flexGrow: 1,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1.5,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  presetActive: { backgroundColor: 'rgba(245,185,66,0.18)', borderColor: COLORS.gold },
  presetCoins: { color: COLORS.text, fontSize: 17, fontWeight: '900' },
  presetCoinsActive: { color: COLORS.gold },
  presetSub: { color: COLORS.textMuted, fontSize: 10, fontWeight: '700', marginTop: 2 },
  presetSubActive: { color: COLORS.gold },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.goldDark,
    borderWidth: 1.5,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.md,
    gap: 10,
  },
  inputIcon: { fontSize: 22 },
  input: { flex: 1, color: COLORS.text, fontSize: 22, fontWeight: '900', paddingVertical: 14 },
  feedbackCard: { borderRadius: RADIUS.md, padding: SPACING.md, borderWidth: 1 },
  fbOk: { backgroundColor: 'rgba(41,199,123,0.12)', borderColor: COLORS.success },
  fbErr: { backgroundColor: 'rgba(242,92,84,0.12)', borderColor: COLORS.danger },
  feedbackText: { fontSize: 13, fontWeight: '800', textAlign: 'center' },
  ctaBtn: {
    backgroundColor: COLORS.gold,
    paddingVertical: 17,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    elevation: 6,
  },
  ctaText: { color: COLORS.bg, fontSize: 16, fontWeight: '900', letterSpacing: 1 },
  pressed: { opacity: 0.86 },
  disabled: { opacity: 0.6 },
  walletLink: { alignItems: 'center', paddingVertical: 8 },
  walletLinkText: { color: COLORS.gold, fontWeight: '700', fontSize: 13 },
});
