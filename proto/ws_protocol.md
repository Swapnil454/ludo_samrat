# WebSocket Protocol Contract (`v1`)

Transport: `WSS` JSON envelopes between **React Native CLI** and **Go `cmd/gameserver`**.
Path: `/v1/ws`
Auth: Short-lived JWT access token passed via `Authorization: Bearer <token>` header (preferred) or `?token=<jwt>` query param for environments without custom WS headers.

---

## 1. Shared Board Indexing (Canonical Across Go, RN & Unity)

- **Seats:** `0=RED`, `1=GREEN`, `2=YELLOW`, `3=BLUE` (in 2-player matches, seats `0` and `2` are used so players sit opposite each other).
- **Outer Loop:** `52` cells indexed `0..51` moving clockwise.
  - Seat start cells: `0 (RED)`, `13 (GREEN)`, `26 (YELLOW)`, `39 (BLUE)`
  - Safe cells (cannot be captured): `0, 8, 13, 21, 26, 34, 39, 47`
- **Token Logical `progress`:**
  - `-1` = in base (yard)
  - `0..50` = on outer loop → `global_cell = (seat * 13 + progress) % 52`
  - `51..55` = player's private colored home stretch
  - `56` = finished (home triangle)
- **Tokens per player:** `4` in `classic` mode (`token_id`: `0..3`), `1` (or `4` with faster win rule) in `quick` mode.

---

## 2. Envelope Format

### Client → Server (Command)
```json
{
  "v": 1,
  "type": "ROLL_DICE",
  "req_id": "cli-0193f...",
  "match_id": "0193f...",
  "payload": {}
}
```

### Server → Client (Event / Response)
```json
{
  "v": 1,
  "type": "DICE_ROLLED",
  "seq": 14,
  "match_id": "0193f...",
  "ts_ms": 1766340000123,
  "req_id": "cli-0193f...",
  "payload": {}
}
```
- `seq` strictly increases per match (`1, 2, 3...`) and matches `match_events.seq` in PostgreSQL.
- `req_id` echoes the client command ID when responding directly to a command.

---

## 3. Client → Server Commands

| `type` | `payload` | Description |
|---|---|---|
| `PING` | `{}` | Application-level heartbeat (optional alongside WS ping frames). |
| `JOIN_QUEUE` | `{ "config_id": "uuid" }` | Join matchmaking queue for a lobby tier. |
| `LEAVE_QUEUE` | `{}` | Cancel matchmaking before match locks. |
| `CREATE_PRIVATE` | `{ "config_id": "uuid" }` | Create private room & receive shareable room code. |
| `JOIN_PRIVATE` | `{ "room_code": "AB12CD" }` | Join an existing private room. |
| `START_PRIVATE` | `{}` | Host starts private room (fills empty seats with bots if allowed). |
| `REJOIN_MATCH` | `{ "match_id": "uuid", "last_seq": 12 }` | Reconnect to an active match; server replies with `ROOM_SNAPSHOT`. |
| `ROLL_DICE` | `{}` | Request server-authoritative dice roll on your turn. |
| `MOVE_TOKEN` | `{ "token_id": 2 }` | Move a token from the server-provided `legal_moves` list. |
| `SEND_EMOTE` | `{ "emote_id": "clap" }` | Send rate-limited reaction emote to room. |
| `LEAVE_MATCH` | `{}` | Voluntarily leave (forfeits if match is active). |

---

## 4. Server → Client Events

### Session & Matchmaking
| `type` | `payload` |
|---|---|
| `WELCOME` | `{ "user_id": "uuid", "server_ts_ms": 0, "active_match_id": "uuid|null" }` |
| `PONG` | `{ "server_ts_ms": 0 }` |
| `QUEUE_JOINED` | `{ "config_id": "uuid", "position_hint": 2 }` |
| `QUEUE_LEFT` | `{}` |
| `PRIVATE_ROOM_CREATED` | `{ "room_code": "AB12CD", "config_id": "uuid", "match_id": "uuid" }` |
| `MATCH_FOUND` | `{ "match_id": "uuid", "config_id": "uuid", "mode": "classic", "currency": "COIN", "entry_fee": 100, "pot_total": 400, "rake_total": 40, "server_seed_hash": "hex" }` |

### Gameplay & Room State
| `type` | `payload` |
|---|---|
| `ROOM_SNAPSHOT` | Full authoritative match state (players, tokens `progress`, current turn seat, phase, pending dice value, `legal_moves`, `turn_deadline_ms`, `server_seed_hash`, `last_seq`). |
| `TURN_STARTED` | `{ "seat": 0, "phase": "awaiting_roll", "turn_deadline_ms": 0, "consecutive_sixes": 0 }` |
| `DICE_ROLLED` | `{ "seat": 0, "value": 6, "legal_moves": [0, 1], "auto_skip": false, "triple_six_penalty": false, "nonce": 7, "turn_deadline_ms": 0 }` |
| `TOKEN_MOVED` | `{ "seat": 0, "token_id": 1, "from_progress": 5, "to_progress": 11, "dice_value": 6, "captured": [{ "seat": 2, "token_id": 0, "from_progress": 24 }], "reached_home": false, "extra_turn": true, "auto_moved": false }` |
| `TURN_TIMEOUT` | `{ "seat": 0, "missed_turns": 1, "forfeited": false }` |
| `PLAYER_STATUS` | `{ "seat": 0, "status": "connected|disconnected|bot_takeover|forfeited|finished" }` |
| `EMOTE_BROADCAST` | `{ "seat": 0, "emote_id": "clap" }` |
| `MATCH_ENDED` | `{ "match_id": "uuid", "reason": "completed|forfeit|aborted", "rankings": [{ "seat": 0, "user_id": "uuid", "rank": 1, "payout": 360 }], "server_seed": "hex_revealed" }` |

---

## 5. Error Envelope

```json
{
  "v": 1,
  "type": "ERROR",
  "req_id": "cli-0193f...",
  "ts_ms": 1766340000123,
  "payload": {
    "code": "NOT_YOUR_TURN",
    "message": "It is seat 2's turn"
  }
}
```

Standard error codes:
- `UNAUTHORIZED` — invalid or expired JWT
- `RATE_LIMITED` — too many commands/emotes
- `INVALID_PAYLOAD` — malformed JSON or missing required field
- `INSUFFICIENT_BALANCE` — cannot cover entry fee
- `MATCH_NOT_FOUND` — unknown or finished match/room code
- `NOT_YOUR_TURN` — actor does not own active seat
- `INVALID_PHASE` — e.g. `ROLL_DICE` while awaiting move
- `ILLEGAL_MOVE` — `token_id` not in `legal_moves`
- `FEATURE_DISABLED` — requested mode/flag disabled by server config
- `INTERNAL_ERROR` — unexpected server error (no sensitive details leaked)
