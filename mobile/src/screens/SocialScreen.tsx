import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '../app/AppContext';
import { apiClient, ApiError } from '../services/apiClient';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

type Tab = 'friends' | 'leaderboard' | 'referrals';

export function SocialScreen() {
  const { setScreen, refreshLobbyAndWallet } = useApp();
  const [tab, setTab] = useState<Tab>('leaderboard');
  const [friends, setFriends] = useState<Array<{ user_id: string; username: string; display_name: string; status: string }>>([]);
  const [leaders, setLeaders] = useState<Array<{ rank: number; user_id: string; display_name: string; score: number }>>([]);
  const [refCode, setRefCode] = useState('');
  const [refStats, setRefStats] = useState({ invited: 0, earned: 0, perRef: 500 });
  const [friendInput, setFriendInput] = useState('');
  const [redeemInput, setRedeemInput] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [fr, lb, rf] = await Promise.all([
        apiClient.getFriends(),
        apiClient.getLeaderboard('weekly'),
        apiClient.getReferralSummary(),
      ]);
      setFriends(fr.friends);
      setLeaders(lb.entries);
      setRefCode(rf.referral_code);
      setRefStats({ invited: rf.invited_count, earned: rf.total_earned, perRef: rf.reward_per_referral });
    } catch {
      // keep existing UI state
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddFriend = async () => {
    try {
      await apiClient.sendFriendRequest(friendInput.trim());
      setFriendInput('');
      setMsg('Friend request sent!');
      await loadAll();
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : 'Request failed');
    }
  };

  const handleAccept = async (uid: string) => {
    try {
      await apiClient.acceptFriendRequest(uid);
      setMsg('Friend accepted!');
      await loadAll();
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : 'Accept failed');
    }
  };

  const handleRedeem = async () => {
    try {
      const res = await apiClient.redeemReferral(redeemInput.trim().toUpperCase());
      setRedeemInput('');
      setMsg(`Redeemed +${res.reward} coins!`);
      await Promise.all([loadAll(), refreshLobbyAndWallet()]);
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : 'Invalid code');
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => setScreen('lobby')}>
          <Text style={styles.backText}>← Lobby</Text>
        </Pressable>
        <Text style={styles.title}>Social &amp; Ranks</Text>
        <View style={styles.spacer} />
      </View>

      <View style={styles.tabs}>
        {(['leaderboard', 'friends', 'referrals'] as Tab[]).map(t => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            style={[styles.tab, tab === t && styles.tabActive]}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      {msg ? <Text style={styles.msg}>{msg}</Text> : null}

      <ScrollView contentContainerStyle={styles.scroll}>
        {tab === 'leaderboard' ? (
          leaders.length === 0 ? (
            <Text style={styles.empty}>Play matches to climb the weekly pot leaderboard!</Text>
          ) : (
            leaders.map(l => (
              <View key={l.user_id} style={styles.rowCard}>
                <Text style={styles.rank}>#{l.rank}</Text>
                <Text style={styles.name}>{l.display_name}</Text>
                <Text style={styles.score}>🪙 {l.score}</Text>
              </View>
            ))
          )
        ) : null}

        {tab === 'friends' ? (
          <>
            <View style={styles.inputRow}>
              <TextInput
                value={friendInput}
                onChangeText={setFriendInput}
                placeholder="Username (e.g. guest_...)"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
                autoCapitalize="none"
              />
              <Pressable style={styles.goldBtn} onPress={handleAddFriend}>
                <Text style={styles.goldBtnText}>Add</Text>
              </Pressable>
            </View>
            {friends.length === 0 ? (
              <Text style={styles.empty}>No friends yet.</Text>
            ) : (
              friends.map(f => (
                <View key={f.user_id} style={styles.rowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{f.display_name}</Text>
                    <Text style={styles.sub}>@{f.username} • {f.status}</Text>
                  </View>
                  {f.status === 'pending_in' ? (
                    <Pressable style={styles.goldBtn} onPress={() => handleAccept(f.user_id)}>
                      <Text style={styles.goldBtnText}>Accept</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            )}
          </>
        ) : null}

        {tab === 'referrals' ? (
          <>
            <View style={styles.refCard}>
              <Text style={styles.sub}>YOUR REFERRAL CODE</Text>
              <Text style={styles.refCode}>{refCode || '—'}</Text>
              <Text style={styles.sub}>
                Earn +{refStats.perRef} coins per friend • Invited: {refStats.invited} • Earned: {refStats.earned}
              </Text>
            </View>
            <View style={styles.inputRow}>
              <TextInput
                value={redeemInput}
                onChangeText={t => setRedeemInput(t.toUpperCase())}
                placeholder="ENTER FRIEND CODE"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
                autoCapitalize="characters"
              />
              <Pressable style={styles.goldBtn} onPress={handleRedeem}>
                <Text style={styles.goldBtnText}>Redeem</Text>
              </Pressable>
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backText: { color: COLORS.gold, fontWeight: '700', fontSize: 14 },
  title: { color: COLORS.text, fontWeight: '800', fontSize: 17 },
  spacer: { width: 55 },
  tabs: { flexDirection: 'row', padding: SPACING.sm, gap: 6 },
  tab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  tabText: { color: COLORS.textMuted, fontSize: 11, fontWeight: '800' },
  tabTextActive: { color: COLORS.bg },
  msg: { color: COLORS.gold, textAlign: 'center', fontWeight: '700', fontSize: 12 },
  scroll: { padding: SPACING.md, gap: SPACING.sm },
  empty: { color: COLORS.textMuted, textAlign: 'center', marginTop: SPACING.md },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  rank: { color: COLORS.gold, fontWeight: '900', fontSize: 16, width: 36 },
  name: { color: COLORS.text, fontWeight: '800', fontSize: 15, flex: 1 },
  sub: { color: COLORS.textMuted, fontSize: 12 },
  score: { color: COLORS.gold, fontWeight: '800', fontSize: 14 },
  inputRow: { flexDirection: 'row', gap: SPACING.xs },
  input: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    color: COLORS.text,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  goldBtn: { backgroundColor: COLORS.gold, paddingHorizontal: 18, justifyContent: 'center', borderRadius: RADIUS.md },
  goldBtnText: { color: COLORS.bg, fontWeight: '800', fontSize: 13 },
  refCard: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.goldDark,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 8,
  },
  refCode: { color: COLORS.gold, fontSize: 28, fontWeight: '900', letterSpacing: 4 },
});
