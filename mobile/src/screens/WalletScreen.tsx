import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useApp } from '../app/AppContext';
import { apiClient } from '../services/apiClient';
import type { LedgerEntryView } from '../types/protocol';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

export function WalletScreen() {
  const { bootstrap, balances, setScreen, openAddCoins, claimDailyBonus, refreshLobbyAndWallet } = useApp();
  const [ledger, setLedger] = useState<LedgerEntryView[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await refreshLobbyAndWallet();
        const res = await apiClient.getLedger('COIN', 30, 0);
        if (mounted) {
          setLedger(res.entries);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshLobbyAndWallet]);

  const realMoneyOn = Boolean(bootstrap?.economy.real_money_enabled);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => setScreen('lobby')} style={styles.backBtn}>
          <Text style={styles.backText}>← Lobby</Text>
        </Pressable>
        <Text style={styles.title}>Wallet &amp; Ledger</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>Total Virtual Coins</Text>
          <Text style={styles.totalValue}>🪙 {balances?.total ?? 0}</Text>

          <View style={styles.buckets}>
            <View style={styles.bucketItem}>
              <Text style={styles.bucketLabel}>Bonus</Text>
              <Text style={styles.bucketVal}>{balances?.bonus ?? 0}</Text>
            </View>
            <View style={styles.bucketItem}>
              <Text style={styles.bucketLabel}>Winnings</Text>
              <Text style={styles.bucketVal}>{balances?.winnings ?? 0}</Text>
            </View>
            <View style={styles.bucketItem}>
              <Text style={styles.bucketLabel}>Deposit</Text>
              <Text style={styles.bucketVal}>{balances?.deposit ?? 0}</Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
            <Pressable style={[styles.claimBtn, { flex: 1 }]} onPress={() => openAddCoins('online')}>
              <Text style={styles.claimBtnText}>+ Add Coins</Text>
            </Pressable>
            <Pressable
              style={[styles.claimBtn, { flex: 1, backgroundColor: COLORS.surfaceElevated, borderColor: COLORS.gold, borderWidth: 1 }]}
              onPress={claimDailyBonus}>
              <Text style={[styles.claimBtnText, { color: COLORS.gold }]}>Daily Bonus</Text>
            </Pressable>
          </View>
        </View>

        {/* Feature-Gated Real-Money Section */}
        <View style={styles.gateCard}>
          <Text style={styles.gateTitle}>
            Real-Money Cash Wallet {realMoneyOn ? '(ACTIVE)' : '(GATED OFF)'}
          </Text>
          <Text style={styles.gateSub}>
            {realMoneyOn
              ? 'Server feature flag enabled: Deposits, Withdrawals, and KYC are active.'
              : 'Currently running in Virtual Coin mode. Controlled dynamically via server feature_flags.'}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Transaction History</Text>
        {loading ? (
          <ActivityIndicator color={COLORS.gold} />
        ) : ledger.length === 0 ? (
          <Text style={styles.empty}>No transactions yet.</Text>
        ) : (
          ledger.map(entry => {
            const positive = entry.amount_signed > 0;
            return (
              <View key={entry.id} style={styles.ledgerRow}>
                <View>
                  <Text style={styles.ledgerType}>{entry.tx_type.replace(/_/g, ' ').toUpperCase()}</Text>
                  <Text style={styles.ledgerMeta}>
                    {entry.bucket} • bal after {entry.balance_after}
                  </Text>
                </View>
                <Text style={[styles.ledgerAmt, { color: positive ? COLORS.success : COLORS.danger }]}>
                  {positive ? '+' : ''}
                  {entry.amount_signed}
                </Text>
              </View>
            );
          })
        )}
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
    padding: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  backBtn: { paddingVertical: 4, paddingRight: 8 },
  backText: { color: COLORS.gold, fontSize: 14, fontWeight: '700' },
  title: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  headerSpacer: { width: 60 },
  scroll: { padding: SPACING.md, gap: SPACING.md, paddingBottom: SPACING.xl },
  totalCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.goldDark,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.md,
  },
  totalLabel: { color: COLORS.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  totalValue: { color: COLORS.gold, fontSize: 34, fontWeight: '900' },
  buckets: { flexDirection: 'row', width: '100%', justifyContent: 'space-around' },
  bucketItem: { alignItems: 'center' },
  bucketLabel: { color: COLORS.textMuted, fontSize: 11 },
  bucketVal: { color: COLORS.text, fontSize: 16, fontWeight: '800', marginTop: 2 },
  claimBtn: {
    width: '100%',
    backgroundColor: COLORS.gold,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  claimBtnText: { color: COLORS.bg, fontWeight: '800', fontSize: 14 },
  gateCard: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  gateTitle: { color: COLORS.text, fontSize: 13, fontWeight: '800' },
  gateSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  sectionTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  empty: { color: COLORS.textMuted, fontSize: 13 },
  ledgerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  ledgerType: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  ledgerMeta: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  ledgerAmt: { fontSize: 16, fontWeight: '800' },
});
