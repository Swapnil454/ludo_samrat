import type { TokenPair } from '../types/protocol';

export interface SessionStorage {
  getTokens(): TokenPair | null;
  setTokens(tokens: TokenPair | null): void;
  getDeviceId(): string;
}

/**
 * In-memory session store for Batch 4 development.
 * Swap with react-native-keychain / encrypted MMKV in Batch 6/9 for persistent device storage.
 */
class InMemorySessionStorage implements SessionStorage {
  private tokens: TokenPair | null = null;
  private deviceId: string;

  constructor() {
    this.deviceId = `rn_${Math.random().toString(36).slice(2, 12)}`;
  }

  getTokens(): TokenPair | null {
    return this.tokens;
  }

  setTokens(tokens: TokenPair | null): void {
    this.tokens = tokens;
  }

  getDeviceId(): string {
    return this.deviceId;
  }
}

export const sessionStorage: SessionStorage = new InMemorySessionStorage();
