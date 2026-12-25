import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiClient, ApiError } from '../services/apiClient';
import { localDb } from '../db/localDb';
import { createEmptyStats, type PlayerProfileRecord, type PlayerStatsRecord } from '../db/schema';
import { firebaseAuthService } from '../services/firebaseAuth';
import { sessionStorage } from '../services/storage';
import { gameWS, type WSStatus } from '../services/wsClient';
import { unityEventBus } from '../unity/unityEventBus';
import type {
  BootstrapResponse,
  MatchEndedPayload,
  MatchFoundPayload,
  MatchTier,
  RoomSnapshot,
  ServerEnvelope,
  User,
  UserBalances,
} from '../types/protocol';

export type ScreenName =
  | 'auth'
  | 'lobby'
  | 'wallet'
  | 'add_coins'
  | 'store'
  | 'social'
  | 'offline'
  | 'lucky7'
  | 'match'
  | 'online_matchmaking'
  | 'online_match';

export interface OnlineMatchMeta {
  gameMode: 'classic' | 'one_kill_win' | 'quick' | 'mask' | 'team_up_classic' | 'team_up_quick';
  entryFee: number;
  winPrize: number;
  opponentName: string;
  opponentAvatarIdx: number;
  opponentCoins: number;
  playerAvatarIdx: number;
  matchId?: string;
}

export interface OfflineMatchConfig {
  playType: 'computer' | 'pass_and_play';
  themeId: 'default' | 'nature' | 'royal' | 'emerald';
  mode: 'classic' | 'rush';
  playerColor: 'blue' | 'red' | 'green' | 'yellow';
  playerCount: 2 | 3 | 4 | 5 | 6;
  tokenStyle: 'classic' | 'hammer' | 'ninja' | 'mascot';
  pnpGameMode?: 'classic' | 'team_up' | 'quick';
  oneTokenOut?: boolean;
  customSeats?: Array<{ color: 'blue' | 'red' | 'green' | 'yellow' | 'orange' | 'purple'; name: string; isBot: boolean }>;
  onlineMeta?: OnlineMatchMeta;
}

export const DEFAULT_OFFLINE_CONFIG: OfflineMatchConfig = {
  playType: 'computer',
  themeId: 'default',
  mode: 'classic',
  playerColor: 'blue',
  playerCount: 2,
  tokenStyle: 'classic',
};

export interface EquippedLoadout {
  board_id: string;
  dice_id: string;
  token_id: string;
}

export interface ActiveEmote {
  seat: number;
  emoteId: string;
  key: number;
}

interface AppContextValue {
  screen: ScreenName;
  setScreen: (s: ScreenName) => void;
  goBack: () => boolean;
  bootstrap: BootstrapResponse | null;
  bootError: string | null;
  user: User | null;
  /** Strictly separated local DB profile slice (identity + status only). */
  profile: PlayerProfileRecord | null;
  /** Strictly separated local DB stats slice (streaks, wins, captures, XP). */
  stats: PlayerStatsRecord;
  localDiamonds: number;
  spendDiamonds: (amount: number) => boolean;
  addDiamonds: (amount: number) => number;
  isDurableDb: boolean;
  balances: UserBalances | null;
  tiers: MatchTier[];
  wsStatus: WSStatus;
  queuingConfigId: string | null;
  privateRoom: { room_code: string; config_id: string; match_id: string } | null;
  matchFound: MatchFoundPayload | null;
  roomSnapshot: RoomSnapshot | null;
  matchEnded: MatchEndedPayload | null;
  lastToast: string | null;
  lastEmote: ActiveEmote | null;
  busy: boolean;
  loadout: EquippedLoadout;
  offlineConfig: OfflineMatchConfig;
  setOfflineConfig: (cfg: OfflineMatchConfig) => void;
  addCoinsTarget: 'online' | 'local';
  openAddCoins: (target: 'online' | 'local') => void;
  setLoadout: (l: EquippedLoadout) => void;
  clearToast: () => void;
  refreshBootstrap: () => Promise<void>;
  guestLogin: (displayName: string) => Promise<void>;
  updateStatus: (statusText: string) => void;
  updateProfile: (changes: { displayName?: string; avatarId?: string }) => boolean;
  linkGoogleAccount: () => Promise<void>;
  recordMatchStats: (input: {
    matchId: string;
    mode: 'vs_computer' | 'pass_and_play' | 'online' | 'tournament';
    won: boolean;
    rank: number;
    tokensCaptured: number;
    tokensKilled: number;
    prizeCoins: number;
  }) => void;
  logout: () => Promise<void>;
  refreshLobbyAndWallet: () => Promise<void>;
  claimDailyBonus: () => Promise<void>;
  joinQueue: (configId: string) => void;
  cancelQueue: () => void;
  createPrivateRoom: (configId: string) => void;
  joinPrivateRoom: (roomCode: string) => void;
  startPrivateRoom: () => void;
  clearPrivateRoom: () => void;
  rollDice: () => void;
  moveToken: (tokenId: number) => void;
  sendEmote: (emoteId: string) => void;
  leaveMatch: () => void;
  dismissMatchResult: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [screen, setScreenState] = useState<ScreenName>('auth');
  const screenRef = useRef<ScreenName>('auth');
  const historyRef = useRef<ScreenName[]>([]);

  const setScreen = useCallback((next: ScreenName) => {
    const cur = screenRef.current;
    if (cur === next) {
      return;
    }
    if (next === 'lobby' || next === 'auth') {
      historyRef.current = [];
    } else if (historyRef.current[historyRef.current.length - 1] !== cur) {
      historyRef.current.push(cur);
    }
    screenRef.current = next;
    setScreenState(next);
  }, []);

  const goBack = useCallback((): boolean => {
    const cur = screenRef.current;
    if (historyRef.current.length > 0) {
      const prev = historyRef.current.pop()!;
      screenRef.current = prev;
      setScreenState(prev);
      return true;
    }
    if (cur !== 'lobby' && cur !== 'auth') {
      screenRef.current = 'lobby';
      setScreenState('lobby');
      return true;
    }
    return false;
  }, []);
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PlayerProfileRecord | null>(() => localDb.profile.get());
  const [stats, setStats] = useState<PlayerStatsRecord>(() => localDb.stats.get());
  const [localDiamonds, setLocalDiamonds] = useState<number>(() => localDb.wallet.get().diamonds);
  const [balances, setBalances] = useState<UserBalances | null>(null);
  const [tiers, setTiers] = useState<MatchTier[]>([]);
  const [wsStatus, setWsStatus] = useState<WSStatus>('disconnected');
  const [queuingConfigId, setQueuingConfigId] = useState<string | null>(null);
  const [privateRoom, setPrivateRoom] = useState<{ room_code: string; config_id: string; match_id: string } | null>(null);
  const [matchFound, setMatchFound] = useState<MatchFoundPayload | null>(null);
  const [roomSnapshot, setRoomSnapshot] = useState<RoomSnapshot | null>(null);
  const [matchEnded, setMatchEnded] = useState<MatchEndedPayload | null>(null);
  const [lastToast, setLastToast] = useState<string | null>(null);
  const [lastEmote, setLastEmote] = useState<ActiveEmote | null>(null);
  const [busy, setBusy] = useState(false);
  const [addCoinsTarget, setAddCoinsTarget] = useState<'online' | 'local'>('online');
  const [offlineConfig, setOfflineConfig] = useState<OfflineMatchConfig>(DEFAULT_OFFLINE_CONFIG);
  const [loadout, setLoadout] = useState<EquippedLoadout>({
    board_id: 'board_royal_wood',
    dice_id: 'dice_gold_ivory',
    token_id: 'token_crown_v1',
  });

  const openAddCoins = useCallback((target: 'online' | 'local') => {
    setAddCoinsTarget(target);
    setScreen('add_coins');
  }, []);

  const spendDiamonds = useCallback((amount: number): boolean => {
    const safeAmt = Math.max(0, Math.floor(amount));
    if (safeAmt === 0) {
      return true;
    }
    const cur = localDb.wallet.get();
    if (cur.diamonds < safeAmt) {
      return false;
    }
    const next = localDb.wallet.addDiamonds(-safeAmt);
    setLocalDiamonds(next.diamonds);
    return true;
  }, []);

  const addDiamonds = useCallback((amount: number): number => {
    const safeAmt = Math.max(0, Math.floor(amount));
    const next = localDb.wallet.addDiamonds(safeAmt);
    setLocalDiamonds(next.diamonds);
    return next.diamonds;
  }, []);

  const showToast = useCallback((msg: string) => {
    setLastToast(msg);
  }, []);

  const clearToast = useCallback(() => setLastToast(null), []);

  const refreshBootstrap = useCallback(async () => {
    try {
      setBootError(null);
      const data = await apiClient.getBootstrap();
      setBootstrap(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach server';
      setBootError(msg);
    }
  }, []);

  const refreshLobbyAndWallet = useCallback(async () => {
    if (!sessionStorage.getTokens()) {
      return;
    }
    try {
      const [balRes, tierRes] = await Promise.all([
        apiClient.getBalances(),
        apiClient.getLobbyTiers(),
      ]);
      setBalances(balRes.COIN);
      setTiers(tierRes.tiers);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to refresh data');
    }
  }, [showToast]);

  // Subscribe to single WebSocket manager events.
  useEffect(() => {
    const unsubStatus = gameWS.onStatus(setWsStatus);
    const unsubEvent = gameWS.onEvent((env: ServerEnvelope<any>) => {
      switch (env.type) {
        case 'WELCOME':
          if (env.payload?.active_match_id) {
            gameWS.setActiveMatchContext(env.payload.active_match_id, 0);
            gameWS.rejoinMatch(env.payload.active_match_id, 0);
          }
          break;

        case 'QUEUE_JOINED':
          setQueuingConfigId(env.payload.config_id);
          break;

        case 'QUEUE_LEFT':
          setQueuingConfigId(null);
          break;

        case 'PRIVATE_ROOM_CREATED':
          setPrivateRoom(env.payload);
          showToast(`Room code: ${env.payload.room_code}`);
          break;

        case 'MATCH_FOUND':
          setQueuingConfigId(null);
          setPrivateRoom(null);
          setMatchEnded(null);
          setMatchFound(env.payload as MatchFoundPayload);
          gameWS.setActiveMatchContext(env.payload.match_id, 0);
          // Refresh wallet right after escrow lock so deducted entry fee is immediately accurate.
          refreshLobbyAndWallet();
          // If user is on the matchmaking screen, let it play the treasure chest reveal
          // and navigate smoothly to 'online_match' (no abrupt screen jump!).
          if (screenRef.current !== 'online_matchmaking') {
            setScreen('online_match');
          }
          break;

        case 'ROOM_SNAPSHOT':
          setRoomSnapshot(env.payload as RoomSnapshot);
          gameWS.setActiveMatchContext(env.payload.match_id, env.payload.last_seq ?? 0);
          if (screenRef.current !== 'online_matchmaking') {
            setScreen('online_match');
          }
          break;

        case 'TURN_STARTED':
          setRoomSnapshot(prev =>
            prev
              ? {
                  ...prev,
                  current_seat: env.payload.seat,
                  phase: env.payload.phase,
                  pending_dice: 0,
                  legal_moves: [],
                  turn_deadline_ms: env.payload.turn_deadline_ms,
                }
              : prev,
          );
          unityEventBus.emit('SET_TURN', {
            seat: env.payload.seat,
            phase: env.payload.phase,
            legal_moves: [],
            turn_deadline_ms: env.payload.turn_deadline_ms,
            server_ts_ms: env.ts_ms,
          });
          break;

        case 'DICE_ROLLED':
          setRoomSnapshot(prev =>
            prev
              ? {
                  ...prev,
                  pending_dice: env.payload.value,
                  legal_moves: env.payload.legal_moves ?? [],
                  phase: env.payload.auto_skip ? 'awaiting_roll' : 'awaiting_move',
                  turn_deadline_ms: env.payload.turn_deadline_ms ?? prev.turn_deadline_ms,
                }
              : prev,
          );
          unityEventBus.emit('PLAY_DICE_ROLL', {
            seat: env.payload.seat,
            value: env.payload.value,
            legal_moves: env.payload.legal_moves ?? [],
            auto_skip: Boolean(env.payload.auto_skip),
            triple_six_penalty: Boolean(env.payload.triple_six_penalty),
          });
          if (env.payload.triple_six_penalty) {
            showToast('Triple 6! Turn forfeited.');
          } else if (env.payload.auto_skip) {
            showToast(`Rolled ${env.payload.value} — no legal moves`);
          }
          break;

        case 'TOKEN_MOVED':
          setRoomSnapshot(prev => {
            if (!prev) {
              return prev;
            }
            const captured = (env.payload.captured ?? []) as Array<{ seat: number; token_id: number }>;
            const nextPlayers = prev.players.map(p => {
              const tokens = [...p.tokens];
              if (p.seat === env.payload.seat) {
                tokens[env.payload.token_id] = env.payload.to_progress;
              }
              captured.forEach(cap => {
                if (cap.seat === p.seat) {
                  tokens[cap.token_id] = -1;
                }
              });
              return { ...p, tokens };
            });
            return {
              ...prev,
              players: nextPlayers,
              pending_dice: 0,
              legal_moves: [],
            };
          });
          unityEventBus.emit('PLAY_TOKEN_MOVE', {
            seat: env.payload.seat,
            token_id: env.payload.token_id,
            from_progress: env.payload.from_progress,
            to_progress: env.payload.to_progress,
            captured: env.payload.captured ?? [],
            reached_home: Boolean(env.payload.reached_home),
            extra_turn: Boolean(env.payload.extra_turn),
          });
          if ((env.payload.captured ?? []).length > 0) {
            showToast('Captured an opponent token!');
          } else if (env.payload.reached_home) {
            showToast('Token reached HOME!');
          }
          break;

        case 'PLAYER_STATUS':
          setRoomSnapshot(prev => {
            if (!prev) {
              return prev;
            }
            return {
              ...prev,
              players: prev.players.map(p =>
                p.seat === env.payload.seat && env.payload.status === 'forfeited'
                  ? { ...p, status: 'forfeited' }
                  : p,
              ),
            };
          });
          unityEventBus.emit('UPDATE_PLAYER_STATUS', {
            seat: env.payload.seat,
            status: env.payload.status,
          });
          break;

        case 'EMOTE_BROADCAST':
          setLastEmote({
            seat: env.payload.seat,
            emoteId: env.payload.emote_id,
            key: Date.now(),
          });
          unityEventBus.emit('PLAY_EMOTE', {
            seat: env.payload.seat,
            emote_id: env.payload.emote_id,
          });
          break;

        case 'MATCH_ENDED': {
          setMatchEnded(env.payload as MatchEndedPayload);
          gameWS.setActiveMatchContext(null, 0);
          const myRanking = (env.payload?.rankings ?? []).find(
            (r: { user_id?: string; rank?: number; payout?: number }) => r.user_id && r.user_id === user?.id,
          );
          if (myRanking) {
            const nextStats = localDb.stats.recordMatchOutcome({
              matchId: env.payload.match_id ?? `online_${Date.now()}`,
              mode: 'online',
              won: myRanking.rank === 1,
              rank: myRanking.rank ?? 2,
              tokensCaptured: 0,
              tokensKilled: 0,
              prizeCoins: myRanking.payout ?? 0,
            });
            setStats(nextStats);
          }
          unityEventBus.emit('SHOW_MATCH_RESULT', {
            rankings: env.payload.rankings ?? [],
            currency: env.payload.currency ?? 'COIN',
            reason: env.payload.reason ?? 'completed',
          });
          refreshLobbyAndWallet();
          break;
        }

        case 'ERROR':
          setQueuingConfigId(null);
          showToast(env.payload?.message ?? env.payload?.code ?? 'Server error');
          break;
      }
    });

    return () => {
      unsubStatus();
      unsubEvent();
    };
  }, [refreshLobbyAndWallet, showToast, setScreen, user?.id]);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  const guestLogin = useCallback(
    async (displayName: string) => {
      setBusy(true);
      try {
        const res = await apiClient.guestLogin(displayName);
        sessionStorage.setTokens(res.tokens);
        setUser(res.user);

        // Initialize cleanly separated local device DB tables on first Guest login
        const dbInit = localDb.initForGuest({
          playerId: res.user.id,
          username: res.user.username,
          displayName: res.user.display_name,
          deviceId: sessionStorage.getDeviceId(),
          starterCoins: 5000,
          starterDiamonds: 50,
        });
        setProfile(dbInit.profile);
        setStats(dbInit.stats);
        setLocalDiamonds(dbInit.wallet.diamonds);

        gameWS.connect(res.tokens.access_token);
        await refreshLobbyAndWallet();
        setScreen('lobby');
      } catch (err) {
        const msg = err instanceof ApiError ? err.message : 'Login failed';
        showToast(msg);
      } finally {
        setBusy(false);
      }
    },
    [refreshLobbyAndWallet, showToast],
  );

  const updateStatus = useCallback(
    (statusText: string) => {
      const updated = localDb.profile.updateStatus(statusText);
      if (updated) {
        setProfile(updated);
        showToast(updated.status_text ? 'Status saved!' : 'Status cleared');
      }
    },
    [showToast],
  );

  const updateProfile = useCallback(
    (changes: { displayName?: string; avatarId?: string }): boolean => {
      let next = localDb.profile.get();
      if (!next) {
        return false;
      }
      if (typeof changes.displayName === 'string') {
        const res = localDb.profile.updateDisplayName(changes.displayName);
        if (!res) {
          showToast('Name must be 2–20 characters.');
          return false;
        }
        next = res;
      }
      if (changes.avatarId) {
        const res = localDb.profile.updateAvatar(changes.avatarId);
        if (res) {
          next = res;
        }
      }
      setProfile(next);
      setUser(prev => (prev ? { ...prev, display_name: next!.display_name, avatar_id: next!.avatar_id } : prev));
      showToast('Profile updated!');
      return true;
    },
    [showToast],
  );

  const linkGoogleAccount = useCallback(async () => {
    try {
      const linked = await firebaseAuthService.linkGuestWithGoogle();
      const updated = localDb.profile.linkFirebaseAccount({
        firebaseUid: linked.firebaseUid,
        provider: 'google',
        email: linked.email,
        displayName: linked.displayName,
        photoUrl: linked.photoUrl,
      });
      if (updated) {
        setProfile(updated);
        showToast('Google account linked via Firebase!');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google linking unavailable');
    }
  }, [showToast]);

  const recordMatchStats = useCallback(
    (input: {
      matchId: string;
      mode: 'vs_computer' | 'pass_and_play' | 'online' | 'tournament';
      won: boolean;
      rank: number;
      tokensCaptured: number;
      tokensKilled: number;
      prizeCoins: number;
    }) => {
      const next = localDb.stats.recordMatchOutcome(input);
      setStats(next);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiClient.logout();
    } catch {
      // clear local state regardless
    }
    gameWS.disconnect();
    firebaseAuthService.signOut().catch(() => {});
    localDb.session.clear();
    sessionStorage.setTokens(null);
    setUser(null);
    setProfile(null);
    setStats(createEmptyStats());
    setBalances(null);
    setRoomSnapshot(null);
    setMatchFound(null);
    setMatchEnded(null);
    setQueuingConfigId(null);
    setPrivateRoom(null);
    setScreen('auth');
  }, []);

  const claimDailyBonus = useCallback(async () => {
    try {
      const res = await apiClient.claimDailyBonus();
      setBalances(res.balance);
      showToast(`Claimed +${res.credited} coins!`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Daily bonus unavailable');
    }
  }, [showToast]);

  const joinQueue = useCallback((configId: string) => {
    if (!gameWS.joinQueue(configId)) {
      showToast('Connecting to game server...');
    }
  }, [showToast]);

  const cancelQueue = useCallback(() => {
    gameWS.leaveQueue();
    setQueuingConfigId(null);
  }, []);

  const createPrivateRoom = useCallback((configId: string) => {
    gameWS.createPrivate(configId);
  }, []);

  const joinPrivateRoom = useCallback((roomCode: string) => {
    gameWS.joinPrivate(roomCode);
  }, []);

  const startPrivateRoom = useCallback(() => {
    gameWS.startPrivate();
  }, []);

  const clearPrivateRoom = useCallback(() => setPrivateRoom(null), []);

  const rollDice = useCallback(() => {
    if (roomSnapshot) {
      gameWS.rollDice(roomSnapshot.match_id);
    }
  }, [roomSnapshot]);

  const moveToken = useCallback(
    (tokenId: number) => {
      if (roomSnapshot) {
        gameWS.moveToken(roomSnapshot.match_id, tokenId);
      }
    },
    [roomSnapshot],
  );

  const sendEmote = useCallback(
    (emoteId: string) => {
      if (roomSnapshot) {
        gameWS.sendEmote(roomSnapshot.match_id, emoteId);
      }
    },
    [roomSnapshot],
  );

  const leaveMatch = useCallback(() => {
    if (roomSnapshot) {
      gameWS.leaveMatch(roomSnapshot.match_id);
    }
    gameWS.setActiveMatchContext(null, 0);
    setRoomSnapshot(null);
    setMatchFound(null);
    setMatchEnded(null);
    setScreen('lobby');
    refreshLobbyAndWallet();
  }, [refreshLobbyAndWallet, roomSnapshot]);

  const dismissMatchResult = useCallback(() => {
    setRoomSnapshot(null);
    setMatchFound(null);
    setMatchEnded(null);
    setScreen('lobby');
    refreshLobbyAndWallet();
  }, [refreshLobbyAndWallet]);

  const value = useMemo<AppContextValue>(
    () => ({
      screen,
      setScreen,
      goBack,
      bootstrap,
      bootError,
      user,
      profile,
      stats,
      localDiamonds,
      spendDiamonds,
      addDiamonds,
      isDurableDb: localDb.isDurable(),
      balances,
      tiers,
      wsStatus,
      queuingConfigId,
      privateRoom,
      matchFound,
      roomSnapshot,
      matchEnded,
      lastToast,
      lastEmote,
      busy,
      loadout,
      offlineConfig,
      setOfflineConfig,
      addCoinsTarget,
      openAddCoins,
      setLoadout,
      clearToast,
      refreshBootstrap,
      guestLogin,
      updateStatus,
      updateProfile,
      linkGoogleAccount,
      recordMatchStats,
      logout,
      refreshLobbyAndWallet,
      claimDailyBonus,
      joinQueue,
      cancelQueue,
      createPrivateRoom,
      joinPrivateRoom,
      startPrivateRoom,
      clearPrivateRoom,
      rollDice,
      moveToken,
      sendEmote,
      leaveMatch,
      dismissMatchResult,
    }),
    [
      screen, setScreen, goBack, bootstrap, bootError, user, profile, stats, localDiamonds, spendDiamonds, addDiamonds, balances, tiers, wsStatus, queuingConfigId,
      privateRoom, matchFound, roomSnapshot, matchEnded, lastToast, lastEmote, busy, loadout, offlineConfig, addCoinsTarget, openAddCoins,
      clearToast, refreshBootstrap, guestLogin, updateStatus, updateProfile, linkGoogleAccount, recordMatchStats, logout, refreshLobbyAndWallet,
      claimDailyBonus, joinQueue, cancelQueue, createPrivateRoom, joinPrivateRoom,
      startPrivateRoom, clearPrivateRoom, rollDice, moveToken, sendEmote, leaveMatch,
      dismissMatchResult,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
