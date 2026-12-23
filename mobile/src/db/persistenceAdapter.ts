/**
 * Pluggable Local Persistence Adapter
 *
 * Keeps our separated DB schema decoupled from the underlying storage engine:
 *  - Right now (zero APK rebuild): runs on a safe in-memory Map store.
 *  - To persist across app restarts / phone reboots: install
 *    `@react-native-async-storage/async-storage` (or `react-native-mmkv`),
 *    rebuild Android once, and call `setPersistenceAdapter(asyncStorageAdapter)`
 *    (or wire directly in app startup).
 */

export interface PersistenceAdapter {
  readonly engineName: string;
  readonly isDurable: boolean;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class InMemoryPersistenceAdapter implements PersistenceAdapter {
  readonly engineName = 'memory';
  readonly isDurable = false;
  private store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

let activeAdapter: PersistenceAdapter = new InMemoryPersistenceAdapter();

export function getPersistenceAdapter(): PersistenceAdapter {
  return activeAdapter;
}

export function setPersistenceAdapter(adapter: PersistenceAdapter): void {
  activeAdapter = adapter;
}
