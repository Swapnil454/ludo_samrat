import type { RNToUnityCommandType } from './bridgeProtocol';

export interface UnityDispatchItem {
  type: RNToUnityCommandType;
  payload: Record<string, unknown>;
}

type Listener = (item: UnityDispatchItem) => void;

/**
 * Lightweight event bus piping verified WebSocket game events from AppContext
 * directly into the mounted UnityMatchView bridge.
 */
class UnityEventBus {
  private listeners = new Set<Listener>();

  emit(type: RNToUnityCommandType, payload: Record<string, unknown>): void {
    this.listeners.forEach(fn => fn({ type, payload }));
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const unityEventBus = new UnityEventBus();
