import { ENV } from '../config/env';
import type { ClientEnvelope, ServerEnvelope } from '../types/protocol';
import { sessionStorage } from './storage';

export type WSStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
type EventListener = (env: ServerEnvelope<any>) => void;
type StatusListener = (status: WSStatus) => void;

const MAX_BACKOFF_MS = 5000;
const HEARTBEAT_MS = 25000;

/**
 * Single authoritative WebSocket manager owned by React Native.
 * Unity never holds credentials or sockets — RN forwards verified events over the bridge.
 */
class GameWSClient {
  private ws: WebSocket | null = null;
  private status: WSStatus = 'disconnected';
  private token: string | null = null;
  private activeMatchId: string | null = null;
  private lastSeq = 0;
  private manuallyClosed = false;
  private attempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reqCounter = 0;

  private eventListeners = new Set<EventListener>();
  private statusListeners = new Set<StatusListener>();

  getStatus(): WSStatus {
    return this.status;
  }

  setActiveMatchContext(matchId: string | null, lastSeq = 0): void {
    this.activeMatchId = matchId;
    this.lastSeq = lastSeq;
  }

  onEvent(listener: EventListener): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  connect(accessToken: string): void {
    this.token = accessToken;
    this.manuallyClosed = false;
    this.attempt = 0;
    this.clearTimers();
    this.openSocket(false);
  }

  /** Immediately reconnects with the latest session token if not already OPEN or CONNECTING. */
  ensureConnected(): void {
    const latest = sessionStorage.getTokens()?.access_token ?? this.token;
    if (!latest) {
      return;
    }
    this.token = latest;
    this.manuallyClosed = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.attempt = 0;
    this.clearTimers();
    this.openSocket(this.status === 'reconnecting');
  }

  disconnect(): void {
    this.manuallyClosed = true;
    this.token = null;
    this.activeMatchId = null;
    this.lastSeq = 0;
    this.attempt = 0;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, 'client disconnect');
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  sendCommand(type: string, payload?: Record<string, unknown>, matchId?: string): string | null {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return null;
    }
    this.reqCounter += 1;
    const reqId = `rn_${Date.now()}_${this.reqCounter}`;
    const env: ClientEnvelope = {
      v: 1,
      type,
      req_id: reqId,
      ...(matchId ? { match_id: matchId } : {}),
      ...(payload ? { payload } : {}),
    };
    this.ws.send(JSON.stringify(env));
    return reqId;
  }

  joinQueue(configId: string): string | null {
    return this.sendCommand('JOIN_QUEUE', { config_id: configId });
  }

  leaveQueue(): string | null {
    return this.sendCommand('LEAVE_QUEUE');
  }

  createPrivate(configId: string): string | null {
    return this.sendCommand('CREATE_PRIVATE', { config_id: configId });
  }

  joinPrivate(roomCode: string): string | null {
    return this.sendCommand('JOIN_PRIVATE', { room_code: roomCode.trim().toUpperCase() });
  }

  startPrivate(): string | null {
    return this.sendCommand('START_PRIVATE');
  }

  rejoinMatch(matchId: string, lastSeq = 0): string | null {
    return this.sendCommand('REJOIN_MATCH', { match_id: matchId, last_seq: lastSeq });
  }

  rollDice(matchId: string): string | null {
    return this.sendCommand('ROLL_DICE', {}, matchId);
  }

  moveToken(matchId: string, tokenId: number): string | null {
    return this.sendCommand('MOVE_TOKEN', { token_id: tokenId }, matchId);
  }

  sendEmote(matchId: string, emoteId: string): string | null {
    return this.sendCommand('SEND_EMOTE', { emote_id: emoteId }, matchId);
  }

  leaveMatch(matchId: string): string | null {
    return this.sendCommand('LEAVE_MATCH', {}, matchId);
  }

  private openSocket(isReconnect: boolean): void {
    const latestToken = sessionStorage.getTokens()?.access_token ?? this.token;
    if (!latestToken) {
      return;
    }
    this.token = latestToken;
    this.setStatus(isReconnect ? 'reconnecting' : 'connecting');
    const url = `${ENV.WS_URL}?token=${encodeURIComponent(latestToken)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.attempt = 0;
      this.setStatus('connected');
      this.startHeartbeat();
      if (this.activeMatchId) {
        this.rejoinMatch(this.activeMatchId, this.lastSeq);
      }
    };

    ws.onmessage = ev => {
      if (typeof ev.data !== 'string') {
        return;
      }
      try {
        const parsed = JSON.parse(ev.data) as ServerEnvelope<any>;
        if (parsed.seq && parsed.match_id && parsed.match_id === this.activeMatchId) {
          this.lastSeq = Math.max(this.lastSeq, parsed.seq);
        }
        this.eventListeners.forEach(fn => fn(parsed));
      } catch {
        // ignore malformed server frame
      }
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };

    ws.onclose = () => {
      this.stopHeartbeat();
      this.ws = null;
      if (this.manuallyClosed || !this.token) {
        this.setStatus('disconnected');
        return;
      }
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    const delay = Math.min(500 * 2 ** this.attempt, MAX_BACKOFF_MS);
    this.attempt += 1;
    this.setStatus('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this.openSocket(true);
    }, delay);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingTimer = setInterval(() => {
      this.sendCommand('PING');
    }, HEARTBEAT_MS);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTimers(): void {
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private setStatus(status: WSStatus): void {
    if (this.status === status) {
      return;
    }
    this.status = status;
    this.statusListeners.forEach(fn => fn(status));
  }
}

export const gameWS = new GameWSClient();
