// What is kept, and the rules that must hold whatever crashes when:
//  · credits only move together with the job they are for, in one transaction; a balance is never below zero (the database refuses it)
//  · a job's reserve ends exactly once, as commit + refund = reserve — whoever ends it: its worker, a cancel, or the reaper
//  · a running job belongs to one lease. Every write of a worker names its lease; one that lost it changes nothing
import { randomBytes } from "node:crypto"; import type { RenderRequest, Stage } from "@forge/contracts"; import type { Config } from "./config.ts"; import type { Db, Q, Row } from "./db/driver.ts"; import { migrate } from "./db/migrations.ts"; import { openPostgres } from "./db/postgres.ts"; import { openSqlite } from "./db/sqlite.ts"; import { HttpError } from "./errors.ts"; import { newId } from "./ids.ts"; import type { Log } from "./log.ts";

export type Status = "queued" | "running" | "completed" | "failed" | "cancelled";
export interface OutFile { name: string; key: string; bytes: number; sha256: string; mime: string }
export interface StoredResult { files: OutFile[]; width: number; height: number; fps: number; frames: number; seconds: number; loudness: number | null }
export interface Job { id: string; account: string; project: string; traceId: string; status: Status; stage: Stage | null; progress: number; request: RenderRequest; createdAt: number; startedAt: number | null; finishedAt: number | null; attempts: number; maxAttempts: number; runAfter: number; leaseOwner: string | null; leaseUntil: number | null; cancelRequested: boolean; reservedM: number; chargedM: number; refundedM: number; stageMs: Partial<Record<Stage, number>>; error: { code: string; message: string } | null; mocked: string[]; result: StoredResult | null; filesGoneAt: number | null }
export interface Project { id: string; account: string; name: string; version: number; timeline: unknown; scene: unknown | null; createdAt: number; updatedAt: number }
export interface AssetRow { id: string; account: string; project: string; file: string; original: string; mime: string; bytes: number; sha256: string; meta: Row; createdAt: number }
export interface Delivery { id: string; account: string; job: string | null; event: string; url: string; status: "pending" | "delivered" | "dead"; attempts: number; nextAt: number; lastStatus: number | null; lastError: string | null; createdAt: number; deliveredAt: number | null }
/** What a worker process of its own can really do. */
export interface Can { blender: boolean; masks: boolean; chromium: boolean }
export type Ending = { status: "completed"; result: StoredResult; chargeM: number } | { status: "failed"; code: string; message: string } | { status: "cancelled" };
/** A claimed job: `lease` is new for every claim, so an old worker can never write over a newer one. */
export type Claim = { job: Job; lease: string };
export const MILLI = 1000, toM = (credits: number) => Math.round(credits * MILLI), fromM = (m: number) => m / MILLI;

const job = (r: Row): Job => ({ id: r.id, account: r.account, project: r.project, traceId: r.trace_id, status: r.status, stage: r.stage, progress: r.progress, request: JSON.parse(r.request), createdAt: r.created_at, startedAt: r.started_at, finishedAt: r.finished_at, attempts: r.attempts, maxAttempts: r.max_attempts, runAfter: r.run_after, leaseOwner: r.lease_owner, leaseUntil: r.lease_until, cancelRequested: !!r.cancel_requested, reservedM: r.reserved_m, chargedM: r.charged_m, refundedM: r.refunded_m, stageMs: JSON.parse(r.stage_ms), error: r.error_code ? { code: r.error_code, message: r.error_message ?? "" } : null, mocked: JSON.parse(r.mocked), result: r.result ? JSON.parse(r.result) : null, filesGoneAt: r.files_gone_at });
const project = (r: Row): Project => ({ id: r.id, account: r.account, name: r.name, version: r.version, timeline: JSON.parse(r.timeline), scene: r.scene ? JSON.parse(r.scene) : null, createdAt: r.created_at, updatedAt: r.updated_at });
const asset = (r: Row): AssetRow => ({ id: r.id, account: r.account, project: r.project, file: r.file, original: r.original, mime: r.mime, bytes: r.bytes, sha256: r.sha256, meta: JSON.parse(r.meta), createdAt: r.created_at });
const delivery = (r: Row): Delivery => ({ id: r.id, account: r.account, job: r.job, event: r.event, url: r.url, status: r.status, attempts: r.attempts, nextAt: r.next_at, lastStatus: r.last_status, lastError: r.last_error, createdAt: r.created_at, deliveredAt: r.delivered_at });
const line = (q: Q, id: string, stage: string | null, message: string) => q.run("INSERT INTO job_logs (job, at, stage, message) VALUES ($1, $2, $3, $4)", [id, Date.now(), stage, message.slice(0, 500)]);

export async function openStore(cfg: Config, log: Log): Promise<Store> {
  const db = cfg.databaseUrl.startsWith("sqlite:") ? openSqlite(cfg.databaseUrl.slice(7)) : openPostgres(cfg.databaseUrl, log);
  const done = await migrate(db); if (done.length) log.info("database prepared", { kind: db.kind, migrations: done }); return new Store(db, cfg);
}

export class Store {
  constructor(readonly db: Db, private cfg: Pick<Config, "startCredits" | "maxQueued" | "maxRunningPerAccount" | "worker">) {}
  close() { return this.db.close(); }
  async ping() { await this.db.one("SELECT 1 AS ok"); }

  // ---- accounts and credits
  private known = new Set<string>();
  async account(id: string) { if (this.known.has(id)) return;
    await this.db.tx(async (q) => { const at = Date.now(), m = toM(this.cfg.startCredits);
      if ((await q.run("INSERT INTO accounts (id, balance_m, created_at) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING", [id, m, at])) && m) await q.run("INSERT INTO ledger (account, kind, amount_m, delta_m, balance_m, note, at) VALUES ($1, 'grant', $2, $2, $2, 'welcome', $3)", [id, m, at]); });
    if (this.known.size > 10_000) this.known.clear(); this.known.add(id); }
  async balance(id: string) { return (await this.db.one("SELECT balance_m FROM accounts WHERE id = $1", [id]))?.balance_m as number | undefined; }
  async ledger(id: string, limit = 100) { return (await this.db.all("SELECT id, job, kind, amount_m, delta_m, balance_m, note, at FROM ledger WHERE account = $1 ORDER BY id DESC LIMIT $2", [id, limit])).map((r) => ({ id: r.id as number, job: r.job as string | null, kind: r.kind as string, amount: fromM(r.amount_m), change: fromM(r.delta_m), balance: fromM(r.balance_m), note: r.note as string, at: r.at as number })); }
  async grant(id: string, credits: number, note = "") { await this.account(id); return this.db.tx(async (q) => { const m = toM(credits), r = (await q.one("UPDATE accounts SET balance_m = balance_m + $2 WHERE id = $1 RETURNING balance_m", [id, m]))!; await q.run("INSERT INTO ledger (account, kind, amount_m, delta_m, balance_m, note, at) VALUES ($1, 'grant', $2, $2, $3, $4, $5)", [id, m, r.balance_m, note.slice(0, 300), Date.now()]); return fromM(r.balance_m); }); }

  // ---- jobs: made, looked at
  async createJob(o: { account: string; key: string; bodyHash: string; request: RenderRequest; reserveM: number; traceId: string; mocked: string[] }): Promise<{ job: Job; again: boolean }> {
    return this.db.tx(async (q) => {
      const id = newId("job"), at = Date.now();
      // (the row of the same key from a request a moment earlier: PostgreSQL waits here until that one is decided)
      if (!(await q.run("INSERT INTO idempotency (account, key, body_hash, job, created_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (account, key) DO NOTHING", [o.account, o.key, o.bodyHash, id, at]))) {
        const was = (await q.one("SELECT body_hash, job FROM idempotency WHERE account = $1 AND key = $2", [o.account, o.key]))!;
        if (was.body_hash !== o.bodyHash) throw new HttpError(409, "idempotency_conflict", "This Idempotency-Key was already used for a different request.", { jobId: was.job });
        return { job: job((await q.one("SELECT * FROM jobs WHERE id = $1", [was.job]))!), again: true };
      }
      const paid = await q.one("UPDATE accounts SET balance_m = balance_m - $2 WHERE id = $1 AND balance_m >= $2 RETURNING balance_m", [o.account, o.reserveM]);
      if (!paid) throw new HttpError(402, "not_enough_credits", "Not enough credits for this render.", { needed: fromM(o.reserveM), balance: fromM((await q.one("SELECT balance_m FROM accounts WHERE id = $1", [o.account]))?.balance_m ?? 0) });
      // (after the account's row is locked, so the count is right with many requests at once)
      if (((await q.one("SELECT count(*) AS n FROM jobs WHERE account = $1 AND status IN ('queued','running')", [o.account]))!.n as number) >= this.cfg.maxQueued) throw new HttpError(429, "too_many_jobs", `At most ${this.cfg.maxQueued} renders can wait at once.`);
      await q.run("INSERT INTO jobs (id, account, project, trace_id, status, request, created_at, max_attempts, run_after, reserved_m, mocked, webhook_url) VALUES ($1, $2, $3, $4, 'queued', $5, $6, $7, $6, $8, $9, $10)", [id, o.account, o.request.projectId, o.traceId, JSON.stringify(o.request), at, this.cfg.worker.maxAttempts, o.reserveM, JSON.stringify(o.mocked), o.request.webhookUrl ?? null]);
      await q.run("INSERT INTO ledger (account, job, kind, amount_m, delta_m, balance_m, at) VALUES ($1, $2, 'reserve', $3, $4, $5, $6)", [o.account, id, o.reserveM, -o.reserveM, paid.balance_m, at]);
      await line(q, id, null, "waiting in the queue"); if (o.mocked.length) await line(q, id, null, `MOCK: ${o.mocked.join(", ")} will not really be done`);
      return { job: job((await q.one("SELECT * FROM jobs WHERE id = $1", [id]))!), again: false };
    });
  }
  async job(id: string, account?: string) { const r = await this.db.one("SELECT * FROM jobs WHERE id = $1", [id]); return r && (account === undefined || r.account === account) ? job(r) : null; }
  async jobs(account: string, o: { limit?: number; project?: string } = {}) { return (await this.db.all(`SELECT * FROM jobs WHERE account = $1 ${o.project ? "AND project = $3" : ""} ORDER BY created_at DESC, id DESC LIMIT $2`, [account, o.limit ?? 50, ...(o.project ? [o.project] : [])])).map(job); }
  async logs(id: string) { return (await this.db.all("SELECT at, stage, message FROM job_logs WHERE job = $1 ORDER BY id DESC LIMIT 200", [id])).reverse().map((r) => ({ at: r.at as number, stage: r.stage as string | null, message: r.message as string })); }
  async counts() { return Object.fromEntries((await this.db.all("SELECT status, count(*) AS n FROM jobs GROUP BY status")).map((r) => [r.status, r.n])) as Partial<Record<Status, number>>; }

  // ---- jobs: the queue
  async claim(worker: string): Promise<Claim | null> {
    return this.db.tx(async (q) => {
      const now = Date.now(), r = await q.one(`SELECT * FROM jobs j WHERE status = 'queued' AND run_after <= $1 AND (SELECT count(*) FROM jobs r WHERE r.account = j.account AND r.status = 'running') < $2 ORDER BY run_after, created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`, [now, this.cfg.maxRunningPerAccount]); if (!r) return null;
      const lease = `${worker}#${randomBytes(6).toString("hex")}`;
      const up = (await q.one("UPDATE jobs SET status = 'running', attempts = attempts + 1, lease_owner = $2, lease_until = $3, started_at = COALESCE(started_at, $4), stage = NULL, progress = 0, stage_ms = '{}', error_code = NULL, error_message = NULL WHERE id = $1 RETURNING *", [r.id, lease, now + this.cfg.worker.leaseMs, now]))!;
      await line(q, r.id, null, `started (try ${up.attempts} of ${up.max_attempts})`); return { job: job(up), lease };
    });
  }
  /** Still ours? And is it to stop? Also carries how far it is. */
  async beat(c: { job: { id: string }; lease: string }, p: { stage?: Stage | null; progress?: number; stageMs?: Job["stageMs"] } = {}): Promise<{ ours: boolean; cancel: boolean }> {
    const r = await this.db.one("UPDATE jobs SET lease_until = $3, stage = COALESCE($4, stage), progress = COALESCE($5, progress), stage_ms = COALESCE($6, stage_ms) WHERE id = $1 AND lease_owner = $2 AND status = 'running' RETURNING cancel_requested", [c.job.id, c.lease, Date.now() + this.cfg.worker.leaseMs, p.stage ?? null, p.progress ?? null, p.stageMs ? JSON.stringify(p.stageMs) : null]);
    return { ours: !!r, cancel: !!r?.cancel_requested };
  }
  /** A stage that turned out to be a stand-in (the AI worker says so itself). */
  async mocked(id: string, stage: string) { await this.db.tx(async (q) => { const r = await q.one("SELECT mocked FROM jobs WHERE id = $1 FOR UPDATE", [id]); if (!r) return; const m = new Set<string>(JSON.parse(r.mocked)); if (!m.has(stage)) await q.run("UPDATE jobs SET mocked = $2 WHERE id = $1", [id, JSON.stringify([...m, stage])]); }); }
  async say(id: string, stage: string | null, message: string) { await line(this.db, id, stage, message); }

  /** The one place a job ends. The row must be locked and not ended yet. */
  private async settle(q: Q, r: Row, end: Ending) {
    const at = Date.now(), charge = end.status === "completed" ? Math.max(0, Math.min(r.reserved_m, Math.round(end.chargeM))) : 0, back = r.reserved_m - charge;
    if (back > 0) { const a = (await q.one("UPDATE accounts SET balance_m = balance_m + $2 WHERE id = $1 RETURNING balance_m", [r.account, back]))!; await q.run("INSERT INTO ledger (account, job, kind, amount_m, delta_m, balance_m, at) VALUES ($1, $2, 'refund', $3, $3, $4, $5)", [r.account, r.id, back, a.balance_m, at]); }
    if (end.status === "completed") { const a = (await q.one("SELECT balance_m FROM accounts WHERE id = $1", [r.account]))!; await q.run("INSERT INTO ledger (account, job, kind, amount_m, delta_m, balance_m, at) VALUES ($1, $2, 'commit', $3, 0, $4, $5)", [r.account, r.id, charge, a.balance_m, at]); }
    await q.run("UPDATE jobs SET status = $2, finished_at = $3, lease_owner = NULL, lease_until = NULL, charged_m = $4, refunded_m = $5, progress = CASE WHEN $2 = 'completed' THEN 1 ELSE progress END, result = $6, error_code = $7, error_message = $8 WHERE id = $1", [r.id, end.status, at, charge, back, end.status === "completed" ? JSON.stringify(end.result) : null, end.status === "failed" ? end.code.slice(0, 60) : null, end.status === "failed" ? end.message.slice(0, 1000) : null]);
    await line(q, r.id, null, end.status === "completed" ? `done · ${fromM(charge)} credits, ${fromM(back)} given back` : end.status === "failed" ? `failed: ${end.message} · ${fromM(back)} credits given back` : `cancelled · ${fromM(back)} credits given back`);
    // the webhook is written down with the ending itself: it can't be forgotten
    if (end.status !== "cancelled") { const url = r.webhook_url ?? (await q.one("SELECT url FROM webhooks WHERE account = $1", [r.account]))?.url; if (url) await q.run("INSERT INTO webhook_deliveries (id, account, job, event, url, status, next_at, created_at) VALUES ($1, $2, $3, $4, $5, 'pending', $6, $6)", [newId("evt"), r.account, r.id, end.status, url, at]); }
  }
  /** What the job really ended as; null when this lease isn't its owner any more (someone else ends it). */
  async finish(c: Claim, end: Ending): Promise<Status | null> {
    return this.db.tx(async (q) => { const r = await q.one("SELECT * FROM jobs WHERE id = $1 FOR UPDATE", [c.job.id]); if (!r || r.status !== "running" || r.lease_owner !== c.lease) return null; const e: Ending = r.cancel_requested ? { status: "cancelled" } : end; await this.settle(q, r, e); return e.status; });
  }
  private backoff(attempt: number) { const w = this.cfg.worker, d = Math.min(w.backoffMaxMs, w.backoffMs * 2 ** Math.max(0, attempt - 1)); return Math.round(d * (0.5 + Math.random() / 2)); }
  /** Another try later; the last try, or a cancel meanwhile, ends the job instead. */
  async retry(c: Claim, why: { code: string; message: string }): Promise<Status | null> {
    return this.db.tx(async (q) => { const r = await q.one("SELECT * FROM jobs WHERE id = $1 FOR UPDATE", [c.job.id]); if (!r || r.status !== "running" || r.lease_owner !== c.lease) return null; return this.again(q, r, why); });
  }
  private async again(q: Q, r: Row, why: { code: string; message: string }): Promise<Status> {
    if (r.cancel_requested) { await this.settle(q, r, { status: "cancelled" }); return "cancelled"; }
    if (r.attempts >= r.max_attempts) { await this.settle(q, r, { status: "failed", code: why.code, message: why.message }); return "failed"; }
    const wait = this.backoff(r.attempts); await q.run("UPDATE jobs SET status = 'queued', lease_owner = NULL, lease_until = NULL, stage = NULL, progress = 0, run_after = $2, error_code = $3, error_message = $4 WHERE id = $1", [r.id, Date.now() + wait, why.code.slice(0, 60), why.message.slice(0, 1000)]);
    await line(q, r.id, null, `${why.message} · tried again in ${Math.max(1, Math.round(wait / 1000))} s`); return "queued";
  }
  /** The server is being stopped: back to the queue at once, and this try doesn't count. */
  async release(c: Claim): Promise<Status | null> {
    return this.db.tx(async (q) => { const r = await q.one("SELECT * FROM jobs WHERE id = $1 FOR UPDATE", [c.job.id]); if (!r || r.status !== "running" || r.lease_owner !== c.lease) return null; if (r.cancel_requested) { await this.settle(q, r, { status: "cancelled" }); return "cancelled"; }
      await q.run("UPDATE jobs SET status = 'queued', attempts = attempts - 1, lease_owner = NULL, lease_until = NULL, stage = NULL, progress = 0, run_after = $2 WHERE id = $1", [r.id, Date.now()]); await line(q, r.id, null, "the server is restarting; back in the queue"); return "queued"; });
  }
  async cancel(id: string): Promise<Job | null> {
    return this.db.tx(async (q) => { const r = await q.one("SELECT * FROM jobs WHERE id = $1 FOR UPDATE", [id]); if (!r) return null; if (r.status === "queued") await this.settle(q, r, { status: "cancelled" }); else if (r.status === "running" && !r.cancel_requested) { await q.run("UPDATE jobs SET cancel_requested = 1 WHERE id = $1", [id]); await line(q, id, r.stage, "asked to stop"); } return job((await q.one("SELECT * FROM jobs WHERE id = $1", [id]))!); });
  }
  /** Jobs whose worker went silent (killed, power cut): tried again, or ended with everything given back. Any process may do it, at any time. */
  async reap(): Promise<{ id: string; status: Status }[]> {
    const out: { id: string; status: Status }[] = [];
    for (;;) { const one = await this.db.tx(async (q) => { const r = await q.one("SELECT * FROM jobs WHERE status = 'running' AND lease_until < $1 ORDER BY lease_until LIMIT 1 FOR UPDATE SKIP LOCKED", [Date.now()]); return r ? { id: r.id as string, status: await this.again(q, r, { code: "worker_lost", message: "The worker stopped in the middle" }) } : null; }); if (!one) return out; out.push(one); }
  }
  /** Do the books agree? Each balance is the sum of its ledger; each ended job gave back or kept exactly what it reserved. Changes nothing. */
  async audit() {
    const balances = await this.db.all("SELECT a.id, a.balance_m, COALESCE(l.s, 0) AS sum_m FROM accounts a LEFT JOIN (SELECT account, SUM(delta_m) AS s FROM ledger GROUP BY account) l ON l.account = a.id WHERE a.balance_m <> COALESCE(l.s, 0)");
    const jobs = await this.db.all("SELECT j.id, j.status, j.reserved_m, l.res, l.back, l.kept FROM jobs j LEFT JOIN (SELECT job, SUM(CASE WHEN kind = 'reserve' THEN amount_m ELSE 0 END) AS res, SUM(CASE WHEN kind = 'refund' THEN amount_m ELSE 0 END) AS back, SUM(CASE WHEN kind = 'commit' THEN amount_m ELSE 0 END) AS kept FROM ledger WHERE job IS NOT NULL GROUP BY job) l ON l.job = j.id WHERE COALESCE(l.res, -1) <> j.reserved_m OR (j.status IN ('completed','failed','cancelled') AND l.back + l.kept <> j.reserved_m) OR (j.status IN ('queued','running') AND l.back + l.kept <> 0)");
    return { ok: !balances.length && !jobs.length, balances: balances.map((r) => ({ account: r.id, balance: fromM(r.balance_m), ledger: fromM(r.sum_m) })), jobs: jobs.map((r) => ({ id: r.id, status: r.status })) };
  }
  /** Ended jobs whose files are older than they are kept. */
  async oldFiles(before: number, limit = 100) { return (await this.db.all("SELECT * FROM jobs WHERE status = 'completed' AND files_gone_at IS NULL AND finished_at < $1 ORDER BY finished_at LIMIT $2", [before, limit])).map(job); }
  async filesGone(id: string) { await this.db.run("UPDATE jobs SET files_gone_at = $2 WHERE id = $1", [id, Date.now()]); }
  async running(ids: string[]) { if (!ids.length) return new Set<string>(); return new Set((await this.db.all(`SELECT id FROM jobs WHERE status = 'running' AND id IN (${ids.map((_, i) => "$" + (i + 1)).join(",")})`, ids)).map((r) => r.id as string)); }

  // ---- projects and their files
  async createProject(account: string, p: { name: string; timeline: unknown; scene: unknown | null }): Promise<Project> { const id = newId("prj"), at = Date.now(); await this.db.run("INSERT INTO projects (id, account, name, version, timeline, scene, created_at, updated_at) VALUES ($1, $2, $3, 1, $4, $5, $6, $6)", [id, account, p.name, JSON.stringify(p.timeline), p.scene ? JSON.stringify(p.scene) : null, at]); return { id, account, version: 1, createdAt: at, updatedAt: at, ...p }; }
  async project(id: string, account: string) { const r = await this.db.one("SELECT * FROM projects WHERE id = $1 AND account = $2", [id, account]); return r ? project(r) : null; }
  async projects(account: string, limit = 100) { return (await this.db.all("SELECT id, name, version, created_at, updated_at FROM projects WHERE account = $1 ORDER BY updated_at DESC, id LIMIT $2", [account, limit])).map((r) => ({ id: r.id as string, name: r.name as string, version: r.version as number, createdAt: r.created_at as number, updatedAt: r.updated_at as number })); }
  /** Only on the version it was made from: someone else's change in between is never lost. */
  async saveProject(id: string, account: string, version: number, p: { name: string; timeline: unknown; scene: unknown | null }): Promise<number> {
    const r = await this.db.one("UPDATE projects SET name = $4, timeline = $5, scene = $6, version = version + 1, updated_at = $7 WHERE id = $1 AND account = $2 AND version = $3 RETURNING version", [id, account, version, p.name, JSON.stringify(p.timeline), p.scene ? JSON.stringify(p.scene) : null, Date.now()]); if (r) return r.version;
    const now = await this.db.one("SELECT version FROM projects WHERE id = $1 AND account = $2", [id, account]); if (!now) throw new HttpError(404, "not_found", "No such project."); throw new HttpError(409, "version_conflict", "The project was changed meanwhile. Load it again and repeat your change.", { version: now.version });
  }
  async deleteProject(id: string, account: string) { return this.db.tx(async (q) => { if (!(await q.run("DELETE FROM projects WHERE id = $1 AND account = $2", [id, account]))) return false; await q.run("DELETE FROM assets WHERE project = $1 AND account = $2", [id, account]); return true; }); }
  async addAsset(a: Omit<AssetRow, "createdAt">, maxBytes: number): Promise<AssetRow> {
    return this.db.tx(async (q) => { const at = Date.now(); if (!(await q.one("SELECT id FROM projects WHERE id = $1 AND account = $2 FOR UPDATE", [a.project, a.account]))) throw new HttpError(404, "not_found", "No such project.");
      if (((await q.one("SELECT COALESCE(SUM(bytes), 0) AS n FROM assets WHERE project = $1", [a.project]))!.n as number) + a.bytes > maxBytes) throw new HttpError(413, "project_full", `The project's files are over ${Math.round(maxBytes / 1048576)} MB together.`);
      await q.run("INSERT INTO assets (id, account, project, file, original, mime, bytes, sha256, meta, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)", [a.id, a.account, a.project, a.file, a.original, a.mime, a.bytes, a.sha256, JSON.stringify(a.meta), at]); return { ...a, createdAt: at }; });
  }
  async assets(projectId: string, account: string) { return (await this.db.all("SELECT * FROM assets WHERE project = $1 AND account = $2 ORDER BY created_at, id", [projectId, account])).map(asset); }
  async asset(projectId: string, account: string, file: string) { const r = await this.db.one("SELECT * FROM assets WHERE project = $1 AND account = $2 AND file = $3", [projectId, account, file]); return r ? asset(r) : null; }
  async deleteAsset(projectId: string, account: string, file: string) { return !!(await this.db.run("DELETE FROM assets WHERE project = $1 AND account = $2 AND file = $3", [projectId, account, file])); }

  // ---- webhooks and keys
  async setHook(account: string, url: string, secret: string) { await this.db.run("INSERT INTO webhooks (account, url, secret, updated_at) VALUES ($1, $2, $3, $4) ON CONFLICT (account) DO UPDATE SET url = excluded.url, secret = excluded.secret, updated_at = excluded.updated_at", [account, url, secret, Date.now()]); }
  async hook(account: string) { const r = await this.db.one("SELECT url, secret, updated_at FROM webhooks WHERE account = $1", [account]); return r ? { url: r.url as string, secret: r.secret as string, updatedAt: r.updated_at as number } : null; }
  async deleteHook(account: string) { return !!(await this.db.run("DELETE FROM webhooks WHERE account = $1", [account])); }
  async addDelivery(account: string, event: string, url: string, jobId: string | null = null) { const id = newId("evt"), at = Date.now(); await this.db.run("INSERT INTO webhook_deliveries (id, account, job, event, url, status, next_at, created_at) VALUES ($1, $2, $3, $4, $5, 'pending', $6, $6)", [id, account, jobId, event, url, at]); return id; }
  async deliveries(account: string, limit = 50) { return (await this.db.all("SELECT * FROM webhook_deliveries WHERE account = $1 ORDER BY created_at DESC, id LIMIT $2", [account, limit])).map(delivery); }
  async delivery(id: string) { const r = await this.db.one("SELECT * FROM webhook_deliveries WHERE id = $1", [id]); return r ? delivery(r) : null; }
  /** One that is due, kept from the others for `holdMs`. A process that dies while sending: it is sent again (the same id tells). */
  async takeDelivery(holdMs: number) { return this.db.tx(async (q) => { const r = await q.one("SELECT * FROM webhook_deliveries WHERE status = 'pending' AND next_at <= $1 ORDER BY next_at, id LIMIT 1 FOR UPDATE SKIP LOCKED", [Date.now()]); return r ? delivery((await q.one("UPDATE webhook_deliveries SET attempts = attempts + 1, next_at = $2 WHERE id = $1 RETURNING *", [r.id, Date.now() + holdMs]))!) : null; }); }
  async deliveryDone(id: string, attempts: number, r: { status: "delivered" | "dead" | "pending"; code: number | null; error: string | null; nextAt?: number }) { await this.db.run("UPDATE webhook_deliveries SET status = $3, last_status = $4, last_error = $5, next_at = COALESCE($6, next_at), delivered_at = CASE WHEN $3 = 'delivered' THEN $7 ELSE NULL END WHERE id = $1 AND attempts = $2", [id, attempts, r.status, r.code, r.error?.slice(0, 300) ?? null, r.nextAt ?? null, Date.now()]); }
  async workerSeen(id: string, can: Can) { const at = Date.now(); await this.db.run("INSERT INTO workers (id, seen_at, can) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET seen_at = excluded.seen_at, can = excluded.can", [id, at, JSON.stringify(can)]); await this.db.run("DELETE FROM workers WHERE seen_at < $1", [at - 3_600_000]); }
  async workerGone(id: string) { await this.db.run("DELETE FROM workers WHERE id = $1", [id]); }
  async workers(): Promise<Can[]> { return (await this.db.all("SELECT can FROM workers WHERE seen_at > $1", [Date.now() - 60_000])).map((r) => JSON.parse(r.can)); }
  async addKey(k: { id: string; account: string; hash: string; admin: boolean; name: string }) { await this.db.run("INSERT INTO api_keys (id, account, hash, admin, name, created_at) VALUES ($1, $2, $3, $4, $5, $6)", [k.id, k.account, k.hash, +k.admin, k.name, Date.now()]); }
  async key(id: string) { const r = await this.db.one("SELECT id, account, hash, admin FROM api_keys WHERE id = $1 AND revoked_at IS NULL", [id]); return r ? { id: r.id as string, account: r.account as string, hash: r.hash as string, admin: !!r.admin } : null; }
  async keys() { return (await this.db.all("SELECT id, account, admin, name, created_at, revoked_at FROM api_keys ORDER BY created_at DESC LIMIT 500")).map((r) => ({ id: r.id, account: r.account, admin: !!r.admin, name: r.name, createdAt: r.created_at, revokedAt: r.revoked_at })); }
  async revokeKey(id: string) { return !!(await this.db.run("UPDATE api_keys SET revoked_at = $2 WHERE id = $1 AND revoked_at IS NULL", [id, Date.now()])); }
}
