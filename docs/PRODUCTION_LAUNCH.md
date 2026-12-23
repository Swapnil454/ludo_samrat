# Production Launch & Operations Runbook

## 1. Pre-Launch Security & Secrets
- [ ] Set `APP_ENV=production`, `LOG_FORMAT=json`, `LOG_LEVEL=info`.
- [ ] Replace `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` with freshly generated 64+ char secrets stored in a secrets manager (AWS Secrets Manager / Doppler / Vault).
- [ ] Restrict `CORS_ALLOWED_ORIGINS` strictly to your real HTTPS domain(s) (never `*`).
- [ ] Terminate TLS (`HTTPS` / `WSS`) via Cloudflare / Nginx / ALB in front of `api:8080` and `gameserver:8081`.
- [ ] Confirm `real_money_enabled = false` for virtual coin launch (see [RMG_COMPLIANCE_CHECKLIST.md](RMG_COMPLIANCE_CHECKLIST.md) before any future cash launch).

## 2. Database Integrity & Backups
- Schedule daily automated `pg_dump` backups (script: [backup-db.ps1](../infra/backup-db.ps1)) and test restore into a scratch DB monthly.
- Daily zero-sum invariant audit (MUST always equal `0` per currency):
  ```sql
  SELECT currency, SUM(balance) AS global_zero_sum FROM wallet_accounts GROUP BY currency;
  ```
- Confirm `cmd/worker` is running so stale escrowed matches auto-refund cleanly.

## 3. Scaling `gameserver` Horizontally
- Run multiple `gameserver` replicas with unique `GAMESERVER_NODE_ID`s.
- Route reconnects to the owning node (or via Redis Pub/Sub room broadcast when adding cross-node spectating/matchmaking).
- Use graceful SIGTERM drain before terminating nodes during deploys.

## 4. Mobile & Unity Release QA
- Run Unity **`Tools → Ludo → Export Android UnityLibrary`** (`ARM64` + `IL2CPP` + `ASTC`).
- Profile 10+ consecutive match enter/exit cycles on a **low-end Android phone (3–4 GB RAM)** — check FPS, thermal throttling, memory release after `TEARDOWN_MATCH`, and APK/AAB size.
- Roll out on Play Store via **Internal Testing → Closed Beta (10%) → Production staged rollout (20% → 50% → 100%)**.

## 5. Observability
- Monitor `/healthz` on `api:8080`, `gameserver:8081` (`active_rooms`), and `worker:8082`.
- Configure `SENTRY_DSN` in `backend/.env` and ship structured JSON logs to Loki/CloudWatch/Datadog.
- Alert on: HTTP 5xx spike, `active_rooms` drop to 0 unexpectedly, non-zero `global_zero_sum`, or `open_fraud_flags > 10`.
