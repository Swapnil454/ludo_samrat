# Mobile Ludo — Start-to-End Execution Roadmap

We execute **one batch at a time**, keeping each batch runnable, tested, and verified before moving to the next.

**Status legend:** `[ ]` Pending · `[/]` In Progress · `[x]` Done

---

## Batch 0 — Foundation & Contracts
**Goal:** Establish workspace skeleton, local infra, and shared protocol contracts.
- [x] Create monorepo folder layout (`backend/`, `mobile/`, `unity/`, `proto/`, `infra/`, `admin-web/`)
- [x] Write `infra/docker-compose.yml` (PostgreSQL 16 + Redis 7 + healthchecks)
- [x] Define `proto/ws_protocol.md` (WebSocket envelopes, intents, server events, error codes)
- [x] Define `proto/unity_bridge.md` (typed RN ↔ Unity commands & events contract)
- [x] Initialize Go module (`backend/go.mod`) & Windows PowerShell script (`backend/scripts/dev.ps1`)
- [x] Verify local toolchain versions (Go, Node, npm, Docker, Git, Java 21, Android SDK, Unity Hub)

**Done when:** Postgres & Redis run cleanly in Docker, `proto/` contracts are finalized, and Go project compiles.

---

## Batch 1 — Go Core Ludo Engine & Financial Ledger (No UI Yet)
**Goal:** Bulletproof game rules and zero-bug double-entry wallet/escrow before networking or UI.
- [x] Build pure deterministic `internal/game` Ludo engine:
  - Classic (4 tokens, 2/3/4 players) & Quick mode (2 tokens, first-to-win)
  - Entry roll rule (6 to exit base), extra turn on 6 / capture / home finish
  - Safe cells, captures back to base, triple-six penalty, exact home roll
  - Legal moves generator, auto-move selector (for timeouts/bots), win rank calculation, forfeit
  - Unit tests covering core rules & edge cases
- [x] Create PostgreSQL SQL migrations (`migrations/0001_init.up.sql` & `.down.sql`):
  - `users`, `user_devices`, `sessions`
  - `feature_flags`, `economy_configs` (seeded with `mode=virtual`, `real_money_enabled=false`)
  - `wallet_accounts`, `ledger_transactions`, `ledger_entries` (check constraints + append-only trigger)
  - `match_configs`, `matches`, `match_players`, `match_events`
  - Dormant RMG tables: `payment_orders`, `withdrawal_requests`, `kyc_submissions`
  - `inventory_items`, `user_inventory`, `friendships`, `reports`, `fraud_flags`, `audit_logs`
- [x] Configure `pgx/v5` pool + built-in Go SQL migration runner (`cmd/migrate`)
- [x] Implement `internal/wallet`: double-entry transfer, bonus grants, atomic match escrow lock, rake split + payout, exact-bucket refund, idempotency, Postgres `FOR UPDATE` repo + in-memory test repo
- [x] Implement `internal/payment` provider interface + `DisabledProvider` + `MockProvider`
- [x] Run `go test ./...` including concurrent double-spend & zero-sum ledger invariant tests

**Done when:** Rules engine passes all edge-case tests and concurrent wallet tests prove zero balance drift or double-spends.

---

## Batch 2 — Go REST API, Auth & Feature Flags
**Goal:** Complete HTTP API needed by the mobile app shell.
- [x] Build `cmd/api` with `chi`, structured `slog` logging, request ID, recovery, CORS, Redis rate limiter
- [x] Auth flows: Guest login + Email/OTP/Google placeholder hooks, JWT access + rotating refresh tokens (with reuse revocation), device binding, logout
- [x] `GET /v1/bootstrap` — remote `feature_flags`, `economy_configs`, geo check stub, min app version
- [x] Profile endpoints (`GET/PATCH /v1/me`, avatar selection)
- [x] Lobby endpoints (`GET /v1/lobby/tiers`, `GET /v1/lobby/active-match`)
- [x] Wallet endpoints (`GET /v1/wallet/balances`, `GET /v1/wallet/ledger`, `POST /v1/wallet/daily-claim`)
- [x] Dormant gated endpoints behind `real_money_enabled` flag (return `403 FEATURE_DISABLED` cleanly when off)
- [x] HTTP integration tests verifying auth, refresh rotation, daily claim, ledger, and dynamic feature-flag gating

**Done when:** Full auth → bootstrap → lobby → wallet flow works via automated tests / curl.

---

## Batch 3 — Go Authoritative Real-Time Game Server
**Goal:** Live concurrent 4-player multiplayer rooms with reconnects, bots, and escrow settlement.
- [x] Build `cmd/gameserver` with `coder/websocket` + pre-upgrade JWT auth + strict frame/JSON/allowlist validation + token-bucket rate limiters
- [x] Matchmaking queues + CSPRNG private room codes (`CREATE_PRIVATE`, `JOIN_PRIVATE`, `START_PRIVATE`)
- [x] Room actor goroutine per match:
  - Server-side CSPRNG dice + provably-fair commit-reveal hash (`server_seed_hash` / `server_seed`)
  - Strict intent validation (`ROLL_DICE`, `MOVE_TOKEN`, `SEND_EMOTE` allowlist)
  - Turn timer, auto-move, missed-turn skip limit, forfeit, bot fill
  - Seamless reconnect via `REJOIN_MATCH` → `ROOM_SNAPSHOT`
  - Persist `match_events` for replay
- [x] End-of-match atomic settlement via `internal/wallet` (zero coins minted in bot practice matches)
- [x] Build `cmd/worker` with stuck-escrow refund reconciler (`ReconcileStaleEscrows`)
- [x] Multi-bot concurrent load test: **50 concurrent 4-player matches (200 real WebSocket clients)**, security rejection suite, and reconciler test

**Done when:** Simulated bots complete full matches concurrently, survive mid-game disconnects, and reconcile 100% of coin pots accurately.

---

## Batch 4 — React Native CLI App Shell + Debug Multiplayer Client
**Goal:** Working mobile app talking to live Go backend before Unity bridge complexity.
- [x] Initialize React Native CLI (TypeScript) in `mobile/` (RN `0.89.1`, React `19.3.0`)
- [x] Setup navigation, state provider (`AppContext`), theme (`COLORS`/`SPACING`/`RADIUS`), remote config bootstrap
- [x] Screens: Splash/Auth, Lobby (prize pot tiers + private room create/join/start), Wallet & Ledger (with feature-gated RMG status card)
- [x] Single WebSocket client service inside RN (auth, heartbeat `PING`, exponential reconnect, auto `REJOIN_MATCH`, event bus)
- [x] Minimal interactive **15×15 2D Debug Board** screen (`DebugBoardScreen`) + canonical coordinate mapper (`boardLayout.ts`) + Jest tests
- [ ] Run end-to-end live playtest against running Postgres/Redis/Go servers (user to fill `backend/.env` and start infra)

**Done when:** End-to-end playable multiplayer Ludo runs on Android/iOS talking to real Go + Postgres + Redis.

---

## Batch 5 — Unity 3D Ludo Module (Standalone First)
**Goal:** Achieve flagship 3D visuals cleanly in Unity Editor before embedding into RN.
- [x] Setup Unity 6 LTS (`6000.7.1f1`) with URP (`Universal 3D`) + Android Build Support (`D:\Unity\Editors\6000.7.1f1`)
- [x] Build procedural PBR 3D board (`BoardBuilder3D.cs`: walnut slab, gold trim, dark marble, safe stars, corner yards, turn beacon)
- [x] Build 3D dice (`DiceController3D.cs`: ivory-gold pips, realistic arc/bounce tumble settling deterministically onto server-dictated face `1..6`)
- [x] Build 3D royal crown tokens (`TokenView3D.cs`: squash-stretch hops, capture knockback arc, home pop, pulsing legal halos)
- [x] Dynamic camera rig (`CameraRig3D.cs`: auto portrait/landscape framing, capture shake, victory orbit)
- [x] Procedural VFX & SFX manager (`VfxAndAudioManager.cs`: capture/home bursts, confetti, synthesized chimes)
- [x] Typed RN↔Unity bridge (`LudoBridge.cs`, `LudoProtocol.cs`, `LudoBoardLayout.cs`) + `LudoGameDirector.cs`
- [x] Build `MockEventDriver.cs` + 1-click Editor scene builder (`Tools → Ludo → Build 3D Scene`)
- [ ] Run in Unity Editor (`Tools → Ludo → Build 3D Scene` → Play) & verify console is clean + switch platform to Android

**Done when:** Standalone Unity match replay looks and feels high-end at steady 60 fps.

---

## Batch 6 — Hybrid React Native ↔ Unity Integration
**Goal:** Embed Unity 3D seamlessly inside the RN CLI app.
- [x] Install `@azesmway/react-native-unity` (`1.1.1`) + conditional Android Gradle wiring (`settings.gradle`, `build.gradle`)
- [x] Add 1-click Unity exporter (`LudoBuildExporter.cs`: `Tools → Ludo → Export Android UnityLibrary` → `ARM64` + `IL2CPP` + `ASTC`)
- [x] Implement typed RN ↔ Unity bridge (`bridgeProtocol.ts`, `unityEventBus.ts`, `UnityCommandQueue`) matching [unity_bridge.md](../proto/unity_bridge.md)
- [x] Build `UnityMatchView.tsx` (ready handshake queue, `AppState` pause/resume, Android back confirm, `TEARDOWN_MATCH`, floating RN HUD overlay, graceful 2D fallback)
- [x] Wire live WS events from `AppContext` into `unityEventBus` and mount `UnityMatchView` in `App.tsx`
- [x] Jest unit tests for bridge FIFO queueing & envelope validation + setup guide ([UNITY_HYBRID_SETUP.md](UNITY_HYBRID_SETUP.md))
- [ ] Export `unityLibrary` from Unity Editor & run 10+ match enter/exit RAM stability test on real ARM64 Android device

**Done when:** Players launch matches from RN lobby directly into live 3D Unity gameplay and return cleanly with updated coin balance.

---

## Batch 7 — Rich Features, Cosmetics & Social
**Goal:** Full consumer-grade feature set and retention loops.
- [x] Migration `0002_social_store.up.sql` (cosmetics catalog, `referrals`, `daily_quests`, `user_quest_progress`)
- [x] In-app 3D Store & Inventory (`GET /v1/store/items`, `POST /v1/store/buy`, `POST /v1/store/equip`) wired atomically through double-entry ledger & passed into Unity `INIT_MATCH`
- [x] Social: Friends list + request/accept (`GET /v1/friends`, `/request`, `/accept`)
- [x] Referrals: shareable code + redeem with self/duplicate guards & dual bonus grants (`/v1/referrals/me`, `/redeem`)
- [x] Leaderboards: Redis Sorted Sets (`lb:weekly:COIN`, `lb:alltime:COIN`) with Postgres fallback (`/v1/leaderboards`)
- [x] Push token registration endpoint (`POST /v1/devices/push-token`) ready for FCM/APNs credentials
- [x] React Native screens: `StoreScreen.tsx` & `SocialScreen.tsx` wired from `LobbyScreen`
- [ ] Optional future add-ons: R2 Addressables bundle upload, 2v2 Team mode, LiveKit/Agora voice chat, Spectator mode

**Done when:** Core retention, monetization (virtual), and social loops are complete and downloadable skins load from CDN.

---

## Batch 8 — Tournaments, Anti-Cheat, Admin Web & Real-Money Readiness
**Goal:** Production operations tooling, tournament play, and verified real-money gate.
- [x] Migration `0003_tournaments_admin.up.sql` (knockout tournaments, participants, brackets, fraud/audit indexes, 2 seeded virtual cups)
- [x] Tournament listing, join, and round-1 bracket generator (`internal/ops/tournaments.go`)
- [x] Anti-collusion detector (`internal/ops/anticheat.go`: shared device, shared IP, repeat opponent pairings, fast forfeit abuse)
- [x] RBAC-protected Admin REST API (`/v1/admin/overview`, `/feature-flags/{key}`, `/fraud-flags`, `/matches/{id}/replay`, `/users/{id}/ban`) with `audit_logs`
- [x] `admin-web/index.html` dark-royal ops dashboard (KPI cards, live feature-flag toggles with RMG warning dialog, fraud queue, replay viewer)
- [x] Complete RMG compliance checklist ([RMG_COMPLIANCE_CHECKLIST.md](RMG_COMPLIANCE_CHECKLIST.md))

**Done when:** Admins can monitor, replay, flag, and control the entire platform without code deploys.

---

## Batch 9 — Production Hardening, Scaling & Launch
**Goal:** Survive real traffic, low-end phones, and operational incidents.
- [x] Multi-stage non-root Go `Dockerfile` (`backend/Dockerfile`) building `api`, `gameserver`, `worker`, `migrate`
- [x] Production Compose stack (`infra/docker-compose.prod.yml`) with healthchecks, `migrate` gate, and env-driven secrets
- [x] GitHub Actions CI (`.github/workflows/ci.yml`) running `go vet`, `go build`, **`go test -race`**, `tsc --noEmit`, and Jest
- [x] PostgreSQL backup & zero-sum verification script (`infra/backup-db.ps1`)
- [x] Complete Production Launch Runbook ([PRODUCTION_LAUNCH.md](PRODUCTION_LAUNCH.md))
- [ ] Cloud deployment, real-device low-end Android QA pass, Sentry/Grafana alerts, and staged store rollout

**Done when:** Survives real traffic, low-end Android profiling, backup/restore drills, and staged store rollout.
