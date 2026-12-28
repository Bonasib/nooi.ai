// Versions only go forward: never change one that has shipped, add the next. Amounts are thousandths of a credit (whole numbers: exact).
import type { Db } from "./driver.ts";
const TABLES = (serial: string) => [
  `CREATE TABLE accounts (id TEXT PRIMARY KEY, balance_m BIGINT NOT NULL DEFAULT 0 CHECK (balance_m >= 0), created_at BIGINT NOT NULL)`,
  `CREATE TABLE api_keys (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), hash TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0, name TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL, revoked_at BIGINT)`,
  `CREATE TABLE projects (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), name TEXT NOT NULL, version BIGINT NOT NULL, timeline TEXT NOT NULL, scene TEXT, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL)`,
  `CREATE INDEX projects_account ON projects(account, updated_at)`,
  `CREATE TABLE assets (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), project TEXT NOT NULL, file TEXT NOT NULL, original TEXT NOT NULL, mime TEXT NOT NULL, bytes BIGINT NOT NULL, sha256 TEXT NOT NULL, meta TEXT NOT NULL, created_at BIGINT NOT NULL)`,
  `CREATE UNIQUE INDEX assets_file ON assets(project, file)`,
  `CREATE TABLE jobs (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), project TEXT NOT NULL, trace_id TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('queued','running','completed','failed','cancelled')), stage TEXT, progress DOUBLE PRECISION NOT NULL DEFAULT 0,
    request TEXT NOT NULL, created_at BIGINT NOT NULL, started_at BIGINT, finished_at BIGINT, attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL, run_after BIGINT NOT NULL, lease_owner TEXT, lease_until BIGINT, cancel_requested INTEGER NOT NULL DEFAULT 0,
    reserved_m BIGINT NOT NULL, charged_m BIGINT NOT NULL DEFAULT 0, refunded_m BIGINT NOT NULL DEFAULT 0, stage_ms TEXT NOT NULL DEFAULT '{}', error_code TEXT, error_message TEXT, mocked TEXT NOT NULL DEFAULT '[]', result TEXT, files_gone_at BIGINT, webhook_url TEXT,
    CHECK (status IN ('queued','running') OR charged_m + refunded_m = reserved_m))`,
  `CREATE INDEX jobs_queue ON jobs(status, run_after, created_at)`, `CREATE INDEX jobs_account ON jobs(account, created_at)`,
  `CREATE TABLE job_logs (id ${serial}, job TEXT NOT NULL REFERENCES jobs(id), at BIGINT NOT NULL, stage TEXT, message TEXT NOT NULL)`, `CREATE INDEX job_logs_job ON job_logs(job, id)`,
  // the ledger: grant + · reserve − · refund + · commit 0 (what of the reserve was kept). balance = the sum of delta_m.
  `CREATE TABLE ledger (id ${serial}, account TEXT NOT NULL REFERENCES accounts(id), job TEXT REFERENCES jobs(id), kind TEXT NOT NULL CHECK (kind IN ('grant','reserve','commit','refund')), amount_m BIGINT NOT NULL CHECK (amount_m >= 0), delta_m BIGINT NOT NULL, balance_m BIGINT NOT NULL CHECK (balance_m >= 0), note TEXT NOT NULL DEFAULT '', at BIGINT NOT NULL,
    CHECK ((kind = 'grant' AND job IS NULL) OR (kind <> 'grant' AND job IS NOT NULL)), CHECK (delta_m = CASE kind WHEN 'reserve' THEN -amount_m WHEN 'commit' THEN 0 ELSE amount_m END))`,
  `CREATE UNIQUE INDEX ledger_once ON ledger(job, kind) WHERE job IS NOT NULL`, `CREATE INDEX ledger_account ON ledger(account, id)`,
  `CREATE TABLE idempotency (account TEXT NOT NULL REFERENCES accounts(id), key TEXT NOT NULL, body_hash TEXT NOT NULL, job TEXT NOT NULL, created_at BIGINT NOT NULL, PRIMARY KEY (account, key))`,
  `CREATE TABLE webhooks (account TEXT PRIMARY KEY REFERENCES accounts(id), url TEXT NOT NULL, secret TEXT NOT NULL, updated_at BIGINT NOT NULL)`,
  `CREATE TABLE webhook_deliveries (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), job TEXT, event TEXT NOT NULL, url TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('pending','delivered','dead')), attempts INTEGER NOT NULL DEFAULT 0, next_at BIGINT NOT NULL, last_status INTEGER, last_error TEXT, created_at BIGINT NOT NULL, delivered_at BIGINT)`,
  `CREATE TABLE workers (id TEXT PRIMARY KEY, seen_at BIGINT NOT NULL, can TEXT NOT NULL)`,   // processes that only work: what each can do
  `CREATE INDEX webhook_due ON webhook_deliveries(status, next_at)`,
];
const APPEND_ONLY = { sqlite: ["UPDATE", "DELETE"].map((x) => `CREATE TRIGGER ledger_no_${x.toLowerCase()} BEFORE ${x} ON ledger BEGIN SELECT RAISE(ABORT, 'the ledger is append-only'); END`),
  postgres: [`CREATE FUNCTION forge_ledger_append_only() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN RAISE EXCEPTION 'the ledger is append-only'; END $f$`, `CREATE TRIGGER ledger_append_only BEFORE UPDATE OR DELETE ON ledger FOR EACH ROW EXECUTE FUNCTION forge_ledger_append_only()`] };
export const MIGRATIONS: { version: number; name: string; sql: (kind: Db["kind"]) => string[] }[] = [
  { version: 1, name: "first", sql: (k) => [...TABLES(k === "sqlite" ? "INTEGER PRIMARY KEY AUTOINCREMENT" : "BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY"), ...APPEND_ONLY[k]] },
];
export async function migrate(db: Db): Promise<number[]> {
  return db.tx(async (q) => {
    if (db.kind === "postgres") await q.run("SELECT pg_advisory_xact_lock(7238401)");   // several processes may start at once
    await q.run("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, at BIGINT NOT NULL)");
    const have = new Set((await q.all("SELECT version FROM schema_migrations")).map((r) => r.version)), done: number[] = [], newest = MIGRATIONS.at(-1)!.version;
    if ([...have].some((v) => v > newest)) throw new Error(`the database is from a newer version of the studio (${Math.max(...have)}) than this program (${newest})`);
    for (const m of MIGRATIONS) if (!have.has(m.version)) { for (const s of m.sql(db.kind)) await q.run(s); await q.run("INSERT INTO schema_migrations (version, name, at) VALUES ($1, $2, $3)", [m.version, m.name, Date.now()]); done.push(m.version); }
    return done;
  });
}
