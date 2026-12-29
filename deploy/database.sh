#!/bin/bash
# v388: the site's data in PostgreSQL (the one the render service already runs, its own database "nooi_site").
#   bash /opt/nooi/deploy/database.sh            → what is on now, and whether both copies are the same (changes nothing)
#   bash /opt/nooi/deploy/database.sh mirror     → data/db.json stays the main copy, PostgreSQL gets the same at every save (start here)
#   bash /opt/nooi/deploy/database.sh main       → PostgreSQL is the main copy, data/db.json is written once a minute
#   bash /opt/nooi/deploy/database.sh off        → back to data/db.json alone (it is written whole at the stop; nothing is lost)
# Every change restarts the site once (about 5 seconds).
set -u
APP="${APP:-/opt/nooi}"; ENV="$APP/.env"; DIR="${RENDER_DIR:-/opt/nooi-render}"; RENV="$DIR/.env"; ACT="${1:-status}"
COMPOSE="$APP/studio/infra/docker-compose.yml"; PROJ=nooi-render; DB=nooi_site; DBPORT=5433
ok() { echo "  ✓ $*"; }; die() { echo "  ✗ $*"; exit 1; }
[ -f "$ENV" ] || die "$ENV not found"
get_env() { grep -E "^$1=" "$2" 2>/dev/null | tail -1 | cut -d= -f2-; }
put_env() { local f="$ENV" tmp; tmp="$(mktemp)"; chmod 600 "$tmp"; grep -vE "^$1=" "$f" > "$tmp"; [ -n "${2:-}" ] && printf '%s=%s\n' "$1" "$2" >> "$tmp"; cat "$tmp" > "$f"; rm -f "$tmp"; }
PORT="$(get_env PORT "$ENV")"; PORT="${PORT:-8080}"
dc() { RENDER_ENV_FILE="$RENV" docker compose -f "$COMPOSE" --env-file "$RENV" -p "$PROJ" "$@"; }
psql_() { dc exec -T postgres psql -U nooi -d "${2:-$DB}" -tAc "$1"; }
site_up() { for _ in $(seq 1 40); do curl -fsS --max-time 2 "http://127.0.0.1:$PORT/v1/health" >/dev/null 2>&1 && return 0; sleep 1; done; return 1; }
state() { local m; m="$(get_env SITE_DB_MODE "$ENV")"; [ -n "$(get_env SITE_DB_URL "$ENV")" ] && echo "${m:-mirror}" || echo off; }
restart() { cp "$ENV" "$ENV.bak.$(date +%s)"; "$@"; chmod 600 "$ENV"; systemctl restart nooi; }

NOW="$(state)"
case "$ACT" in
  status) echo "▶ the site's database: $NOW"
    if [ "$NOW" != off ]; then
      echo "  in PostgreSQL: $(psql_ "SELECT (SELECT count(*) FROM site_accounts)||' accounts · '||(SELECT count(*) FROM site_jobs)||' jobs · '||(SELECT count(*) FROM site_ledger)||' credit rows · save '||coalesce((SELECT v FROM site_meta WHERE k='saveN'),0)" 2>/dev/null || echo "can't be read")"
      echo "  in the file:   $(cd "$APP" && node -e 'const d=JSON.parse(require("fs").readFileSync("data/db.json","utf8")),u=Object.values(d.users);console.log(u.length+" accounts · "+u.reduce((n,x)=>n+Object.keys(x.jobs||{}).length,0)+" jobs · save "+(d.saveN||0))')"
      journalctl -u nooi --since "2 hours ago" --no-pager 2>/dev/null | grep -i "site database" | tail -5; echo "  the exact comparison runs every 10 minutes: Admin → Monitor"; fi; exit 0;;
  mirror|main)
    command -v docker >/dev/null && [ -f "$RENV" ] || die "the render service isn't set up — run first: bash $APP/deploy/render.sh"
    [ "$ACT" = main ] && [ "$NOW" = off ] && die "start with: bash $APP/deploy/database.sh mirror   (then main, once Admin → Monitor says both are the same)"
    PW="$(get_env PG_PASSWORD "$RENV")"; [ -n "$PW" ] || die "no PG_PASSWORD in $RENV"
    echo "▶ 1/3 PostgreSQL"; dc up -d postgres >/dev/null 2>&1 || die "couldn't start PostgreSQL — docker compose -p $PROJ logs --tail 50 postgres"
    for _ in $(seq 1 30); do dc exec -T postgres pg_isready -U nooi >/dev/null 2>&1 && break; sleep 1; done
    [ "$(psql_ "SELECT 1 FROM pg_database WHERE datname='$DB'" nooi_studio)" = 1 ] || psql_ "CREATE DATABASE $DB" nooi_studio >/dev/null || die "couldn't make the database"
    (exec 3<>/dev/tcp/127.0.0.1/$DBPORT) 2>/dev/null || die "PostgreSQL isn't reachable on 127.0.0.1:$DBPORT"; ok "database $DB ready (only from this server)"
    echo "▶ 2/3 the site"; BK="/var/backups/nooi/before-database-$(date +%F-%H%M%S).json"; mkdir -p /var/backups/nooi; cp "$APP/data/db.json" "$BK" && chmod 600 "$BK" && ok "a copy of the data first: $BK"
    change() { put_env SITE_DB_URL "postgresql://nooi:$PW@127.0.0.1:$DBPORT/$DB"; put_env SITE_DB_MODE "$ACT"; }; restart change
    site_up || { echo "  ✗ the site didn't answer — going back"; back() { put_env SITE_DB_URL ""; put_env SITE_DB_MODE ""; }; restart back; site_up; exit 1; }; ok "nooi restarted: $ACT"
    echo "▶ 3/3 check"; sleep 5; N="$(psql_ "SELECT count(*) FROM site_accounts")"; [ "${N:-0}" -gt 0 ] && ok "$N accounts in PostgreSQL" || die "nothing arrived yet — see: journalctl -u nooi -n 50 | grep 'site database'";;
  off) back() { put_env SITE_DB_URL ""; put_env SITE_DB_MODE ""; }; systemctl stop nooi; restart back; site_up && ok "back to data/db.json alone (PostgreSQL's copy stays where it is)" || die "the site didn't answer — journalctl -u nooi -n 50";;
  *) die "use: status · mirror · main · off";;
esac
