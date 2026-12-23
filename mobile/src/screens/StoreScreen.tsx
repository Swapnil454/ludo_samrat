import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useApp } from '../app/AppContext';
import { apiClient, ApiError } from '../services/apiClient';
import { COLORS, RADIUS, SPACING } from '../ui/theme';

type Category = 'board' | 'dice' | 'token' | 'emote';

interface StoreItem {
  id: string;
  category: string;
  title: string;
  currency: string;
  price: number;
  is_default: boolean;
  owned: boolean;
  equipped: boolean;
}

export function StoreScreen() {
  const { balances, setScreen, refreshLobbyAndWallet, setLoadout } = useApp();
  const [items, setItems] = useState<StoreItem[]>([]);
  const [tab, setTab] = useState<Category>('board');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiClient.getStoreItems();
      setItems(res.items);
      setLoadout(res.loadout);
    } finally {
      setLoading(false);
    }
  }, [setLoadout]);

  useEffect(() => {
    load();
  }, [load]);

  const handleBuy = async (itemId: string) => {
    try {
      await apiClient.buyStoreItem(itemId);
      setToast('Purchased!');
      await Promise.all([load(), refreshLobbyAndWallet()]);
    } catch (err) {
      setToast(err instanceof ApiError ? err.message : 'Purchase failed');
    }
  };

  const handleEquip = async (itemId: string) => {
    try {
      const res = await apiClient.equipStoreItem(itemId);
      setLoadout(res.loadout);
      setToast('Equipped for next 3D match!');
      await load();
    } catch (err) {
      setToast(err instanceof ApiError ? err.message : 'Equip failed');
    }
  };

  const filtered = items.filter(i => i.category === tab);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={() => setScreen('lobby')}>
          <Text style={styles.backText}>← Lobby</Text>
        </Pressable>
        <Text style={styles.title}>3D Cosmetics Store</Text>
        <Text style={styles.coinText}>🪙 {balances?.total ?? 0}</Text>
      </View>

      <View style={styles.tabs}>
        {(['board', 'dice', 'token', 'emote'] as Category[]).map(cat => (
          <Pressable
            key={cat}
            onPress={() => setTab(cat)}
            style={[styles.tab, tab === cat && styles.tabActive]}>
            <Text style={[styles.tabText, tab === cat && styles.tabTextActive]}>
              {cat.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      {toast ? <Text style={styles.toast}>{toast}</Text> : null}

      <ScrollView contentContainerStyle={styles.scroll}>
        {loading ? (
          <ActivityIndicator color={COLORS.gold} />
        ) : (
          filtered.map(item => (
            <View key={item.id} style={styles.card}>
              <View style={styles.info}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemSub}>
                  {item.equipped
                    ? 'EQUIPPED'
                    : item.owned
                    ? 'OWNED'
                    : `${item.price} ${item.currency}`}
                </Text>
              </View>

              {item.equipped ? (
                <View style={styles.equippedPill}>
                  <Text style={styles.equippedText}>ACTIVE</Text>
                </View>
              ) : item.owned ? (
                <Pressable style={styles.equipBtn} onPress={() => handleEquip(item.id)}>
                  <Text style={styles.equipBtnText}>Equip</Text>
                </Pressable>
              ) : (
                <Pressable style={styles.buyBtn} onPress={() => handleBuy(item.id)}>
                  <Text style={styles.buyBtnText}>Buy {item.price}</Text>
                </Pressable>
              )}
            </View>
          ))
        )}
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
  coinText: { color: COLORS.gold, fontWeight: '800', fontSize: 14 },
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
  toast: { color: COLORS.gold, textAlign: 'center', fontWeight: '700', fontSize: 12, marginBottom: 4 },
  scroll: { padding: SPACING.md, gap: SPACING.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  info: { gap: 4 },
  itemTitle: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  itemSub: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  buyBtn: { backgroundColor: COLORS.gold, paddingHorizontal: 16, paddingVertical: 9, borderRadius: RADIUS.md },
  buyBtnText: { color: COLORS.bg, fontWeight: '800', fontSize: 13 },
  equipBtn: { backgroundColor: COLORS.surfaceElevated, borderColor: COLORS.gold, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 9, borderRadius: RADIUS.md },
  equipBtnText: { color: COLORS.gold, fontWeight: '800', fontSize: 13 },
  equippedPill: { backgroundColor: 'rgba(41,199,123,0.18)', borderColor: COLORS.success, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.pill },
  equippedText: { color: COLORS.success, fontWeight: '800', fontSize: 11 },
});
