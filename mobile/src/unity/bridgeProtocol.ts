import type { RoomSnapshot } from '../types/protocol';

/**
 * Typed bridge contract matching proto/unity_bridge.md and ludo/Assets/_Project/Scripts/Core/LudoProtocol.cs.
 * Target Unity GameObject name MUST remain "LudoBridge" / method "ReceiveMessage".
 */
export const UNITY_BRIDGE_OBJECT = 'LudoBridge';
export const UNITY_BRIDGE_METHOD = 'ReceiveMessage';

export type RNToUnityCommandType =
  | 'INIT_MATCH'
  | 'SET_TURN'
  | 'PLAY_DICE_ROLL'
  | 'PLAY_TOKEN_MOVE'
  | 'UPDATE_PLAYER_STATUS'
  | 'PLAY_EMOTE'
  | 'SHOW_MATCH_RESULT'
  | 'SET_AUDIO'
  | 'SET_PAUSED'
  | 'TEARDOWN_MATCH';

export type UnityToRNEventType =
  | 'UNITY_READY'
  | 'ASSET_LOAD_PROGRESS'
  | 'TAP_ROLL_DICE'
  | 'TAP_TOKEN'
  | 'ANIMATION_COMPLETE'
  | 'HAPTIC_EVENT'
  | 'UNITY_ERROR';

export interface RNToUnityEnvelope<T = Record<string, unknown>> {
  v: 1;
  type: RNToUnityCommandType;
  payload: T;
}

export interface UnityToRNEnvelope<T = Record<string, unknown>> {
  v: 1;
  type: UnityToRNEventType;
  payload: T;
}

export interface InitMatchCommand {
  my_seat: number;
  mode: string;
  theme_id: string;
  dice_skin_id: string;
  token_skin_id: string;
  sfx_enabled: boolean;
  haptics_enabled: boolean;
  snapshot: RoomSnapshot;
}

export function buildUnityCommand<T>(type: RNToUnityCommandType, payload: T): string {
  return JSON.stringify({
    v: 1,
    type,
    payload,
  });
}

export function parseUnityEvent(raw: string): UnityToRNEnvelope<any> | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<UnityToRNEnvelope<any>>;
    if (parsed.v !== 1 || typeof parsed.type !== 'string') {
      return null;
    }
    return {
      v: 1,
      type: parsed.type as UnityToRNEventType,
      payload: parsed.payload ?? {},
    };
  } catch {
    return null;
  }
}

/**
 * Buffers RN -> Unity messages until UNITY_READY is emitted so INIT_MATCH
 * and early TURN events are never dropped while Unity finishes booting.
 */
export class UnityCommandQueue {
  private ready = false;
  private queue: string[] = [];
  private sender: (json: string) => void;

  constructor(sender: (json: string) => void) {
    this.sender = sender;
  }

  isReady(): boolean {
    return this.ready;
  }

  pendingCount(): number {
    return this.queue.length;
  }

  send<T>(type: RNToUnityCommandType, payload: T): void {
    const json = buildUnityCommand(type, payload);
    if (!this.ready) {
      this.queue.push(json);
      return;
    }
    this.sender(json);
  }

  markReady(): void {
    this.ready = true;
    const pending = this.queue.splice(0, this.queue.length);
    for (const msg of pending) {
      this.sender(msg);
    }
  }

  reset(): void {
    this.ready = false;
    this.queue = [];
  }
}
