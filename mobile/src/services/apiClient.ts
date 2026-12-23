import { Platform } from 'react-native';
import { ENV } from '../config/env';
import type {
  BootstrapResponse,
  Currency,
  LedgerEntryView,
  MatchTier,
  TokenPair,
  User,
  UserBalances,
} from '../types/protocol';
import { sessionStorage } from './storage';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let refreshPromise: Promise<TokenPair | null> | null = null;

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ENV.REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function rawRequest<T>(
  path: string,
  options: RequestInit = {},
  authRequired = true,
  allowRetry = true,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };

  if (authRequired) {
    const tokens = sessionStorage.getTokens();
    if (!tokens?.access_token) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not signed in');
    }
    headers.Authorization = `Bearer ${tokens.access_token}`;
  }

  const res = await fetchWithTimeout(`${ENV.API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && authRequired && allowRetry) {
    const refreshed = await refreshTokensSingleFlight();
    if (refreshed) {
      return rawRequest<T>(path, options, true, false);
    }
  }

  const text = await res.text();
  let json: any = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      throw new ApiError(res.status, 'INVALID_RESPONSE', 'Malformed JSON from server');
    }
  }

  if (!res.ok) {
    const errCode = json?.error?.code ?? 'HTTP_ERROR';
    const errMsg = json?.error?.message ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, errCode, errMsg);
  }
  return json as T;
}

async function refreshTokensSingleFlight(): Promise<TokenPair | null> {
  if (refreshPromise) {
    return refreshPromise;
  }
  const current = sessionStorage.getTokens();
  if (!current?.refresh_token) {
    return null;
  }
  refreshPromise = (async () => {
    try {
      const data = await rawRequest<{ user: User; tokens: TokenPair }>(
        '/v1/auth/refresh',
        {
          method: 'POST',
          body: JSON.stringify({ refresh_token: current.refresh_token }),
        },
        false,
        false,
      );
      sessionStorage.setTokens(data.tokens);
      return data.tokens;
    } catch {
      sessionStorage.setTokens(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export const apiClient = {
  getBootstrap(): Promise<BootstrapResponse> {
    return rawRequest<BootstrapResponse>('/v1/bootstrap', { method: 'GET' }, false);
  },

  guestLogin(displayName: string): Promise<{ user: User; tokens: TokenPair }> {
    return rawRequest<{ user: User; tokens: TokenPair }>(
      '/v1/auth/guest',
      {
        method: 'POST',
        body: JSON.stringify({
          display_name: displayName.trim(),
          device: {
            device_id: sessionStorage.getDeviceId(),
            platform: Platform.OS === 'ios' ? 'ios' : 'android',
            app_version: ENV.APP_VERSION,
          },
        }),
      },
      false,
    );
  },

  logout(): Promise<{ ok: boolean }> {
    return rawRequest<{ ok: boolean }>('/v1/auth/logout', { method: 'POST' }, true);
  },

  getMe(): Promise<User> {
    return rawRequest<User>('/v1/me', { method: 'GET' }, true);
  },

  updateMe(payload: { display_name?: string; avatar_id?: string }): Promise<User> {
    return rawRequest<User>('/v1/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getLobbyTiers(currency?: Currency): Promise<{ currency: Currency; tiers: MatchTier[] }> {
    const q = currency ? `?currency=${encodeURIComponent(currency)}` : '';
    return rawRequest<{ currency: Currency; tiers: MatchTier[] }>(`/v1/lobby/tiers${q}`);
  },

  getActiveMatch(): Promise<{ active_match: { match_id: string; status: string; seat: number } | null }> {
    return rawRequest('/v1/lobby/active-match');
  },

  getBalances(): Promise<{ active_currency: Currency; COIN: UserBalances; [k: string]: any }> {
    return rawRequest('/v1/wallet/balances');
  },

  getLedger(currency: Currency = 'COIN', limit = 30, offset = 0): Promise<{ currency: Currency; entries: LedgerEntryView[] }> {
    return rawRequest(`/v1/wallet/ledger?currency=${encodeURIComponent(currency)}&limit=${limit}&offset=${offset}`);
  },

  claimDailyBonus(): Promise<{ credited: number; tx_id: string; balance: UserBalances }> {
    return rawRequest('/v1/wallet/daily-claim', { method: 'POST' });
  },

  createDepositIntent(amount: number, currency: Currency): Promise<Record<string, unknown>> {
    return rawRequest('/v1/wallet/deposits', {
      method: 'POST',
      body: JSON.stringify({ amount, currency }),
    });
  },

  virtualTopUp(amount: number): Promise<{ credited: number; tx_id: string; balance: UserBalances }> {
    return rawRequest('/v1/wallet/virtual-topup', {
      method: 'POST',
      body: JSON.stringify({ amount }),
    });
  },

  // ---- Batch 7: Store, Cosmetics, Friends, Referrals & Leaderboards ----
  getStoreItems(): Promise<{
    items: Array<{
      id: string;
      category: string;
      title: string;
      currency: Currency;
      price: number;
      is_default: boolean;
      owned: boolean;
      equipped: boolean;
    }>;
    loadout: { board_id: string; dice_id: string; token_id: string };
  }> {
    return rawRequest('/v1/store/items');
  },

  buyStoreItem(itemId: string): Promise<{ item: any; balance: UserBalances }> {
    return rawRequest('/v1/store/buy', {
      method: 'POST',
      body: JSON.stringify({ item_id: itemId }),
    });
  },

  equipStoreItem(itemId: string): Promise<{ loadout: { board_id: string; dice_id: string; token_id: string } }> {
    return rawRequest('/v1/store/equip', {
      method: 'POST',
      body: JSON.stringify({ item_id: itemId }),
    });
  },

  getFriends(): Promise<{
    friends: Array<{
      user_id: string;
      username: string;
      display_name: string;
      status: 'pending_in' | 'pending_out' | 'accepted';
    }>;
  }> {
    return rawRequest('/v1/friends');
  },

  sendFriendRequest(username: string): Promise<{ ok: boolean }> {
    return rawRequest('/v1/friends/request', {
      method: 'POST',
      body: JSON.stringify({ username }),
    });
  },

  acceptFriendRequest(userId: string): Promise<{ ok: boolean }> {
    return rawRequest('/v1/friends/accept', {
      method: 'POST',
      body: JSON.stringify({ user_id: userId }),
    });
  },

  getReferralSummary(): Promise<{
    referral_code: string;
    invited_count: number;
    total_earned: number;
    reward_per_referral: number;
  }> {
    return rawRequest('/v1/referrals/me');
  },

  redeemReferral(code: string): Promise<{ reward: number; balance: UserBalances }> {
    return rawRequest('/v1/referrals/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },

  getLeaderboard(period: 'weekly' | 'alltime' = 'weekly'): Promise<{
    entries: Array<{ rank: number; user_id: string; display_name: string; score: number }>;
  }> {
    return rawRequest(`/v1/leaderboards?period=${period}&limit=25`);
  },
};
