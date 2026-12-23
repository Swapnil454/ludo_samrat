# Mobile Ludo — Master Production Architecture

> **Single source of truth** for the hybrid **React Native CLI + Unity 3D** client and **Golang** authoritative backend. Keep this document updated whenever a core architectural decision changes.

---

## 1. Locked Technical Decisions

| Layer | Choice | Notes |
|---|---|---|
| **Mobile App Shell** | React Native CLI (TypeScript) | Owns Auth, REST, Push, Wallet, Payments, Remote Flags, Lobby, Social, **and WebSocket lifecycle**. |
| **3D Game Engine** | Unity (LTS / Unity 6, URP) as a Library | Embedded via `@azesmway/react-native-unity` (Android AAR / iOS UnityFramework). Pure high-fps 3D presentation & input layer. |
| **Backend Language** | Golang | Single Go module (`backend/`), split into `api`, `gameserver`, and `worker` binaries. |
| **REST Framework** | `chi` (`net/http`) | Lightweight, idiomatic, context-aware. |
| **WebSocket Engine** | `coder/websocket` | Concurrent-safe, context-aware, goroutine actor per room. |
| **Primary Database** | PostgreSQL (`pgx/v5` + `sqlc` + `golang-migrate`) | ACID transactions, strict constraints, immutable double-entry ledger. |
| **In-Memory Store** | Redis (`go-redis/v9`) | Active room directory, matchmaking queues, Pub/Sub scaling, leaderboards, rate limiting, locks. |
| **Object Storage / CDN** | Cloudflare R2 (or AWS S3 + CDN) | Unity Addressables (3D boards, dice skins, tokens), avatars, cold replay archives. |
| **Admin Dashboard** | Next.js / React (Batch 8) | Operations, economy flags, replay debugger, anti-fraud, gated KYC/withdrawals. |
| **Economy Strategy** | **Virtual Coins first + Real-Money Gate** | Same ledger, escrow, rake, and provider interfaces from Day 1, switched via server-driven `feature_flags`. |

---

## 2. High-Level System Diagram

```mermaid
flowchart LR
  subgraph Client["Mobile Client (Hybrid)"]
    RN["React Native CLI\n(Auth, Lobby, Wallet, WS)"]
    Unity["Unity 3D URP\n(Board, Dice, Tokens, VFX)"]
    RN <-->|"Typed Local Bridge (<1 ms)"| Unity
  end

  subgraph Edge["Edge / CDN"]
    R2["Cloudflare R2 + CDN\n(3D Addressables, Avatars)"]
  end

  subgraph Backend["Golang Services"]
    API["cmd/api\n(REST: Auth, Wallet, Lobby, Admin)"]
    GS["cmd/gameserver\n(Authoritative WSS + Room Actors)"]
    WK["cmd/worker\n(Escrow Reconciler, Payouts, Jobs)"]
  end

  subgraph Data["Data Layer"]
    PG[("PostgreSQL\n(Ledger, Matches, Users, Flags)")]
    RD[("Redis\n(Queues, Presence, Pub/Sub, LB)")]
  end

  RN -->|"HTTPS"| API
  RN <-->|"WSS (Single Auth Session)"| GS
  Unity -->|"HTTPS Asset Bundles"| R2

  API --> PG
  API --> RD
  GS --> PG
  GS --> RD
  WK --> PG
  WK --> RD
```

### Why React Native Owns the WebSocket (Not Unity)
1. **Single auth & refresh-token stack** — no duplicating JWT refresh, TLS pinning, or session handling in both TS and C#.
2. **Smooth lifecycle & reconnection** — RN handles OS backgrounding, network switches, and push events reliably across Lobby ↔ Match.
3. **Clean testing** — Unity stays a pure 3D view driven by deterministic JSON commands; we can polish 3D graphics in Unity Editor using a mock event player with zero backend running.
4. **Negligible overhead** — Local RN ↔ Unity bridge calls take `< 1 ms`, completely invisible for turn-based Ludo.

---

## 3. Repository Layout

```text
mobile_Ludo/
├── docs/
│   ├── ARCHITECTURE.md      # This file
│   └── ROADMAP.md           # Phased start-to-end execution checklist (Batches 0–9)
├── proto/                   # Shared contracts: REST schemas, WS events, RN↔Unity bridge messages
├── backend/                 # Golang monorepo (single go.mod)
│   ├── cmd/
│   │   ├── api/             # REST server
│   │   ├── gameserver/      # WebSocket authoritative Ludo server
│   │   └── worker/          # Background reconciliation & scheduled jobs
│   ├── internal/
│   │   ├── config/          # Env vars + server-driven feature flag loader
│   │   ├── auth/            # JWT, refresh rotation, device binding, integrity hooks
│   │   ├── game/            # Pure deterministic Ludo rules engine (100% unit-tested)
│   │   ├── room/            # Room hub, actor goroutine, turn timers, reconnect, bots
│   │   ├── wallet/          # Double-entry ledger, escrow, rake, idempotency
│   │   ├── payment/         # Provider interface (virtual/mock now; real gateway adapter later)
│   │   ├── kyc/             # KYC state machine (dormant behind flag)
│   │   ├── social/          # Friends, invites, reactions, chat
│   │   ├── tournament/      # Knockout brackets (Batch 8)
│   │   ├── admin/           # Admin REST handlers + audit logging
│   │   └── store/           # Postgres (pgx/sqlc), Redis, R2 adapters
│   ├── migrations/          # SQL migrations (golang-migrate)
│   └── pkg/                 # CSPRNG, UUIDv7, slog wrapper, shared errors
├── mobile/                  # React Native CLI (TypeScript)
│   ├── src/
│   │   ├── app/             # Navigation, providers, remote config bootstrap
│   │   ├── features/        # auth, lobby, wallet, store, social, tournaments, profile, settings
│   │   ├── unity/           # Bridge wrapper, typed contracts, lifecycle hooks
│   │   ├── services/        # REST client, WS client, storage, push
│   │   └── ui/              # Theme, design system components
│   ├── android/
│   └── ios/
├── unity/                   # Unity 3D project (exportable as Android AAR & iOS Framework)
│   └── Assets/_Project/
│       ├── Scripts/         # Bridge, Board, DicePhysics, TokenMover, CameraRig, VFX, MockDriver
│       ├── Prefabs/
│       ├── Materials/
│       └── Addressables/
├── admin-web/               # Admin dashboard (Batch 8)
└── infra/                   # Docker Compose, CI/CD, deployment manifests
```

---

## 4. Database Architecture (PostgreSQL + Redis)

### 4.1 Core PostgreSQL Tables
- **Identity:** `users`, `user_devices`, `sessions` (rotating refresh tokens, device binding)
- **Feature Flags & Config:** `feature_flags`, `economy_configs`
- **Double-Entry Financial Ledger:**
  - `wallet_accounts` — unique on `(owner_type, owner_id, currency, bucket)`
    - `currency`: `COIN` (active now) | `INR` / `USD` (dormant)
    - `bucket`: `deposit` | `bonus` | `winnings` | `escrow` | `house_rake` | `external_clearing`
  - `ledger_transactions` — `id`, `tx_type`, `reference_type`, `reference_id`, `idempotency_key UNIQUE`, `metadata JSONB`, `created_at`
  - `ledger_entries` — **append-only** rows with `(transaction_id, account_id, amount_signed, balance_after)`. Every transaction's entries MUST sum to `0`.
- **Matches & Replays:**
  - `match_configs` — mode, player count, currency, entry fee, rake bps, turn timeout, enabled flag
  - `matches` — state machine (`waiting → escrowed → active → finished | aborted | refunded`), `server_seed_hash`, `server_seed` (revealed after match), `pot_total`, `rake_total`
  - `match_players` — seat, user/bot flag, finish rank, payout amount, disconnect/skip count
  - `match_events` — ordered `(match_id, seq, event_type, actor_id, payload JSONB, created_at)` for dispute audit & deterministic replay
- **Dormant Real-Money Tables (created in Batch 1, gated by flags):**
  - `payment_orders` (deposit intents & webhook state)
  - `withdrawal_requests` (manual/auto review queue)
  - `kyc_submissions` (status state machine: `unverified → pending → verified | rejected`)
- **Cosmetics & Social:** `inventory_items`, `user_inventory`, `friendships`, `reports`, `fraud_flags`, `audit_logs`

### 4.2 Redis Usage
- `room:{id}:meta` & `room:{id}:state` — hot state pointer, active node ID, reconnect token TTL
- `mm:queue:{config_id}` — matchmaking queues
- `lb:{period}:{currency}` — Sorted Sets for leaderboards
- `rl:{scope}:{key}` — sliding-window rate limits
- Pub/Sub channels — cross-node room messages & remote config invalidation broadcast

---

## 5. Economy, Escrow & Real-Money Feature Gate

### 5.1 Escrow Lifecycle (Identical for Coins & Real Money)
1. **Match Lock:** When all players are seated, one atomic Postgres transaction locks player `wallet_accounts` in sorted ID order (`SELECT ... FOR UPDATE` to prevent deadlocks), debits each entry fee into the match's `escrow` account, and transitions match status to `escrowed`.
2. **Match Finish:** Server calculates final ranks, computes rake in basis points (`rake_bps`), and atomically moves `escrow → house_rake` and `escrow → winner(s) winnings` with `idempotency_key = match:{id}:settle`.
3. **Crash / Abort Recovery:** `cmd/worker` scans stale `escrowed`/`active` matches past max TTL and atomically refunds `escrow → player source buckets`.

### 5.2 Feature Flag Contract (`GET /v1/bootstrap`)
The server returns flags at app launch and refreshes on foreground / config push:

```json
{
  "economy": {
    "mode": "virtual",
    "active_currency": "COIN",
    "real_money_enabled": false,
    "deposits_enabled": false,
    "withdrawals_enabled": false,
    "kyc_required": false,
    "geo_allowed": true
  },
  "features": {
    "tournaments_enabled": false,
    "voice_chat_enabled": false,
    "private_rooms_enabled": true,
    "store_enabled": true
  },
  "min_app_version": "1.0.0"
}
```

**Important compliance note:**
Building the backend ledger, payment interfaces, KYC state machine, and dormant UI components behind `feature_flags` gives you instant internal/staging toggling with zero schema or architecture rewrite. However, **Apple App Store and Google Play strictly prohibit disguising or remotely activating real-money gaming (RMG) to bypass app review.** When launching real-money mode publicly, keep it properly licensed, geo-fenced, KYC/tax-compliant, wired to an RMG-approved payment gateway, and submitted under the applicable store RMG policy (separate build or approved submission).

---

## 6. Authoritative Game Server & Provably Fair RNG

- **Goroutine-per-Room Actor:** Each active match runs in its own isolated goroutine processing a buffered command channel — zero lock contention inside a match.
- **No Client Trust:** Client only sends intents (`ROLL_DICE`, `MOVE_TOKEN`, `SEND_EMOTE`, `PING`). Server validates turn ownership, phase (`awaiting_roll` vs `awaiting_move`), and legal move list.
- **CSPRNG Dice:** Generated on server via `crypto/rand` (`math/big`). Pre-match server publishes `SHA-256(server_seed)`; post-match reveals `server_seed` so dice outcomes can be independently audited.
- **3D Dice Determinism:** Unity runs real physics tumbling **for visual polish**, ending cleanly on the exact face (`1..6`) dictated by the server's `DICE_ROLLED` event (using pre-computed torque/target-rotation blend so it looks 100% physical while staying server-authoritative).
- **Timers & Reconnects:** Server tracks `turn_deadline_ms`. Miss 1 turn → auto-move (or skip); miss 3 consecutive turns → forfeit/bot takeover (configurable per tier). Disconnected players can rejoin seamlessly via `ROOM_SNAPSHOT`.

---

## 7. Security & Anti-Cheat Checklist (Built Incrementally)

- Short-lived JWT access tokens + rotating opaque refresh tokens bound to device ID.
- TLS everywhere; certificate pinning added in Batch 9.
- Google Play Integrity API & Apple App Attest verification hooks.
- All financial writes protected by `idempotency_key` + double-entry balance invariant tests (`go test -race`).
- Collusion telemetry: device fingerprint, IP/ASN clustering, repeated opponent pairings, abnormal disconnect-loss rate → surfaced in Admin `fraud_flags`.
