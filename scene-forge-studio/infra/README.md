# Running the studio

**This computer, no Docker** — `infra/start.sh` → http://127.0.0.1:8800. SQLite and files in `var/`; without keys it answers this computer
only. 3D: `BLENDER_PYTHON=/path/to/venv/bin/python` (see `workers/blender-headless/requirements.txt` + bpy).

**A server** — copy `infra/env.example` to `infra/.env` (`chmod 600`), fill in `PG_PASSWORD` and `FORGE_API_KEYS` or `FORGE_PROXY_SECRET`, then
`docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build`. It listens on 127.0.0.1:8800: put a proxy with HTTPS in
front (it must pass `Upgrade` for `/v1/pair/ws`, not buffer `/v1/jobs/*/events`, and drop `x-forge-*` headers that come from outside).

`infra/check.sh` checks everything that can be checked here and says what it skipped · `infra/cleanup.sh` clears old leftovers (shows first).

## Behind a site that signs its people in
The site sends for its signed-in user `x-forge-user`, `x-forge-timestamp` (seconds), `x-forge-role` (`admin` or none) and
`x-forge-signature` = hex HMAC-SHA256(FORGE_PROXY_SECRET, `forge-proxy-v1\n<user>\n<timestamp>\n<role>`). Accounts are then `site:<user>`.

Inside nooi.ai (`lib/forge388.js`) the site has `FORGE_API_URL=http://127.0.0.1:8800` and the same `FORGE_PROXY_SECRET`; here
`FORGE_PUBLIC_URL=https://nooi.ai/forge-api` (links to files, and the origin the phone's WebSocket is allowed from) and
`FORGE_PAGE_URL=https://nooi.ai/forge`.

## n8n
A Webhook node (POST, "raw body" on), its address into `POST /v1/webhooks/n8n {"url": "…"}` — the answer holds the secret, once. Then a
Code node: `x-forge-signature` must be `v1=` + hex HMAC-SHA256(secret, `<x-forge-timestamp>.<raw body>`), the timestamp at most five
minutes old, and `x-forge-delivery` one that wasn't seen before (a repeated delivery keeps its id). `src/sign.ts` has `verifyWebhook`.
To start a render from n8n: an HTTP Request node to `/v1/jobs/render` with an API key and an `Idempotency-Key`, e.g. the execution's id.
An n8n in the same private network: `WEBHOOK_ALLOW_PRIVATE=1`.

## If something dies
A worker that is killed loses its lease after `FORGE_LEASE_SECONDS`; another one (or the next start) stops what it left running and tries the
job again, or ends it and gives the credits back — once. `POST /v1/credits/reconcile` does this at once and checks that every balance is the
sum of its ledger. Finished 3D frames stay in `cache/blender` (`BLENDER_CACHE_MB`), so the next try draws only the missing ones. Several workers: PostgreSQL, the same `FORGE_VAR_DIR` or S3, the same `FORGE_SECRET_KEY`.
Backup: the database, `storage/` and `secret.key`; `work/` and `cache/` never.
