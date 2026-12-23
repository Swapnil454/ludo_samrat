# Mobile Ludo

Production-grade **3D multiplayer Ludo** platform with **virtual coin prize pots** and a **feature-flagged real-money architecture gate**.

- **Mobile App Shell:** React Native CLI (TypeScript)
- **3D Game Engine:** Unity (URP) embedded as a library
- **Backend:** Golang (`cmd/api`, `cmd/gameserver`, `cmd/worker`)
- **Databases:** PostgreSQL 16 (ACID double-entry ledger & matches) + Redis 7 (rooms, matchmaking, Pub/Sub, leaderboards)
- **Storage / CDN:** Cloudflare R2 / S3 (Unity Addressables & avatars)

## Documentation
- [Master Architecture](docs/ARCHITECTURE.md)
- [Execution Roadmap (Batches 0–9)](docs/ROADMAP.md)
- [WebSocket Protocol](proto/ws_protocol.md)
- [RN ↔ Unity Bridge Contract](proto/unity_bridge.md)

## Quick Start (Backend Skeleton)

1. Fill in your database and Redis URLs (and secrets) in `backend/.env` (template: `backend/.env.example`).
2. *(Optional)* Start local Postgres & Redis with Docker:
   ```powershell
   docker compose -f infra/docker-compose.yml up -d
   ```
3. Build & test the Go backend:
   ```powershell
   cd backend
   go build ./...
   go test -race ./...
   ```
4. Run services individually:
   ```powershell
   .\scripts\dev.ps1 api
   .\scripts\dev.ps1 gameserver
   .\scripts\dev.ps1 worker
   ```
