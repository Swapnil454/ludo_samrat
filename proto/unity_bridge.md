# React Native ↔ Unity 3D Bridge Contract (`v1`)

Transport: JSON messages passed locally over `@azesmway/react-native-unity` (`postMessage` RN → Unity, `onUnityMessage` Unity → RN).

**Golden rule:** Unity holds **zero credentials, zero wallet logic, and zero network sockets**. React Native owns the WebSocket connection and sends verified authoritative events into Unity; Unity renders high-fps 3D visuals and emits user input intents back up to React Native.

---

## 1. Envelope Format

```json
{
  "v": 1,
  "type": "PLAY_DICE_ROLL",
  "payload": {}
}
```

Uses the exact same canonical board indexing (`seat: 0..3`, `progress: -1..56`, outer cells `0..51`) defined in [`ws_protocol.md`](ws_protocol.md).

---

## 2. React Native → Unity Commands

| `type` | `payload` | Description |
|---|---|---|
| `INIT_MATCH` | `{ "my_seat": 0, "mode": "classic", "theme_id": "royal_wood", "dice_skin_id": "gold_ivory", "token_skin_id": "crown_v1", "sfx_enabled": true, "haptics_enabled": true, "snapshot": <ROOM_SNAPSHOT> }` | Load theme/skins and hydrate entire 3D board cleanly. |
| `SET_TURN` | `{ "seat": 0, "phase": "awaiting_roll|awaiting_move", "legal_moves": [0, 2], "turn_deadline_ms": 0, "server_ts_ms": 0 }` | Activate turn spotlight, countdown ring, and highlight clickable tokens (or dice). |
| `PLAY_DICE_ROLL` | `{ "seat": 0, "value": 4, "legal_moves": [0, 2], "auto_skip": false, "triple_six_penalty": false }` | Trigger 3D tumbling physics dice animation landing **deterministically on `value`**. |
| `PLAY_TOKEN_MOVE` | `{ "seat": 0, "token_id": 2, "from_progress": 5, "to_progress": 9, "captured": [{ "seat": 1, "token_id": 0, "from_progress": 22 }], "reached_home": false, "extra_turn": false }` | Animate hop path, capture knockback + VFX, home celebration. |
| `UPDATE_PLAYER_STATUS` | `{ "seat": 0, "status": "connected|disconnected|bot_takeover|forfeited|finished" }` | Show status badge / avatar dim / bot icon in 3D HUD overlay if shown. |
| `PLAY_EMOTE` | `{ "seat": 0, "emote_id": "clap" }` | Display floating 3D emote / reaction burst over player seat. |
| `SHOW_MATCH_RESULT` | `{ "rankings": [{ "seat": 0, "rank": 1, "payout": 360 }], "currency": "COIN", "reason": "completed" }` | Trigger winner camera sweep + confetti; RN overlay renders claim/rematch actions. |
| `SET_AUDIO` | `{ "sfx_enabled": true, "haptics_enabled": true }` | Update audio/haptic preferences live. |
| `SET_PAUSED` | `{ "paused": true }` | Pause animations/audio cleanly when OS backgrounds app. |
| `TEARDOWN_MATCH` | `{}` | Release temporary VFX/assets and reset scene before RN unmounts view. |

---

## 3. Unity → React Native Events

| `type` | `payload` | Description |
|---|---|---|
| `UNITY_READY` | `{ "bridge_version": 1, "scene": "LudoBoard3D" }` | Sent once scene finishes booting; RN waits for this before calling `INIT_MATCH`. |
| `ASSET_LOAD_PROGRESS` | `{ "theme_id": "royal_wood", "percent": 75 }` | Optional progress when loading Addressables bundles. |
| `TAP_ROLL_DICE` | `{}` | Player tapped the 3D dice/tray; RN forwards `ROLL_DICE` over WS. |
| `TAP_TOKEN` | `{ "token_id": 2 }` | Player tapped a highlighted 3D token; RN forwards `MOVE_TOKEN` over WS. |
| `ANIMATION_COMPLETE` | `{ "anim": "dice_roll|token_move|match_result" }` | Allows RN to sequence/queue rapid server events cleanly without skipping animations. |
| `HAPTIC_EVENT` | `{ "kind": "light|medium|heavy|success|error" }` | Triggers native RN haptic feedback (consistent across iOS & Android). |
| `UNITY_ERROR` | `{ "code": "ASSET_FAILED", "message": "...", "fatal": false }` | Error telemetry forwarded to Sentry/logger in RN. |

---

## 4. 3D Dice Determinism Contract
- When `PLAY_DICE_ROLL` arrives with `value = 4`, Unity executes a real rigid-body tumble inside the board cup/tray for ~0.7–1.0s.
- During the final landing window, Unity smoothly settles the dice orientation (or applies pre-mapped face rotation mapping to the visible top face) so the **top-facing value always equals `payload.value`**, regardless of device frame rate.
- Unity emits `ANIMATION_COMPLETE { "anim": "dice_roll" }` right after the face settles.

---

## 5. Lifecycle Safety Checklist (Enforced in Batch 6)
- Queue RN → Unity messages until `UNITY_READY` is received.
- RN handles hardware back button (opens leave-match confirmation modal rather than killing Unity process).
- On match exit, call `TEARDOWN_MATCH` and clean up native listeners to avoid memory leaks across 10+ consecutive matches.
