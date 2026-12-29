// Takes jobs, one per place, and holds each by a lease it renews. Losing the lease, a cancel, a time limit and a shutdown all arrive as
// one abort signal, with its reason; whatever happened, the job's programs are stopped and its folder is deleted. Each try has a folder of
// its own (var/work/<job>/<try>), so one that lost its lease can never touch the files of the one that came after it.
import { EventEmitter } from "node:events"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { randomBytes } from "node:crypto"; import type { Config } from "./config.ts"; import { StageError, messageOf } from "./errors.ts"; import { sleep } from "./ids.ts"; import type { Log } from "./log.ts"; import { runPipeline, type Parts, type Report } from "./pipeline.ts"; import { stopLeftovers } from "./proc.ts"; import type { Claim, Store } from "./store.ts";
/** Within this process: a job was made (queued), changed (job:<id>), or is to stop (cancel:<id>). Other processes see it in the database. */
export const makeBus = () => new EventEmitter().setMaxListeners(0); export type Bus = ReturnType<typeof makeBus>;
class Stop extends Error { constructor(readonly why: "cancel" | "lost" | "shutdown") { super(why); } }
const JOB_DIR = /^job_[0-9a-f]{24}$/;
export const jobDir = (cfg: Pick<Config, "workDir">, id: string) => { if (!JOB_DIR.test(id)) throw new Error("not a job"); return path.join(cfg.workDir, id); };
/** A folder of a job that nobody runs: its programs are stopped, then it goes. */
export async function clearJobDir(cfg: Pick<Config, "workDir">, id: string) {
  const dir = jobDir(cfg, id); let n = 0; if (!fs.existsSync(dir)) return 0; const walk = async (d: string, deep: number): Promise<void> => { n += await stopLeftovers(d); if (deep) for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory() && e.name !== "assets") await walk(path.join(d, e.name), deep - 1); };
  await walk(dir, 3); await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 3 }); return n;
}

export class Worker {
  readonly id = `${os.hostname()}:${process.pid}:${randomBytes(4).toString("hex")}`; private stopping = new AbortController(); private hard = new AbortController(); private lanes: Promise<void>[] = []; private wake = new Set<() => void>();
  constructor(private cfg: Config, private store: Store, private parts: Parts, private log: Log, private bus: Bus = makeBus()) {}
  start() {
    fs.mkdirSync(this.cfg.workDir, { recursive: true, mode: 0o700 }); this.bus.on("queued", this.nudge); this.log.info("worker started", { worker: this.id, places: this.cfg.worker.concurrency, gpu: this.parts.gpu.name, masks: this.parts.roto.name, compositor: this.parts.compositor.name, storage: this.parts.storage.name });
    if (this.cfg.mocked.size) this.log.warn("MOCK MODE: these stages are stand-ins, their results are not real", { mocked: [...this.cfg.mocked] });
    this.lanes = Array.from({ length: this.cfg.worker.concurrency }, () => this.lane()); return this;
  }
  private nudge = () => { for (const w of this.wake) w(); };
  private async lane() {
    while (!this.stopping.signal.aborted) {
      let c: Claim | null = null; try { c = await this.store.claim(this.id); } catch (e) { this.log.error("the queue can't be read", { error: e }); await sleep(2000, this.stopping.signal); continue; }
      if (c) { await this.run(c).catch((e) => this.log.error("a job couldn't be ended; the reaper will", { job: c!.job.id, error: e })); continue; }
      const w = new AbortController(), up = () => w.abort(); this.wake.add(up); await sleep(this.cfg.worker.pollMs, AbortSignal.any([this.stopping.signal, w.signal])); this.wake.delete(up);
    }
  }
  /** No new jobs; those that run get `shutdownMs` to end, then go back to the queue. */
  async stop() { this.stopping.abort(); this.bus.off("queued", this.nudge); const all = Promise.allSettled(this.lanes), t = new AbortController(); await Promise.race([all.then(() => t.abort()), sleep(this.cfg.worker.shutdownMs, t.signal)]); this.hard.abort(new Stop("shutdown")); await all; this.log.info("worker stopped", { worker: this.id }); }

  async run(c: Claim) {
    const { job } = c, log = this.log.child({ job: job.id, trace_id: job.traceId, attempt: job.attempts }), end = new AbortController(), signal = AbortSignal.any([end.signal, this.hard.signal]), tag = `a${job.attempts}-${c.lease.split("#").pop()}`, dir = path.join(jobDir(this.cfg, job.id), tag), tell = () => this.bus.emit("job:" + job.id);
    const cancel = () => end.abort(new Stop("cancel")); this.bus.on("cancel:" + job.id, cancel); let now = { stage: job.stage, progress: 0, ms: job.stageMs }, alive = Date.now();
    const beat = async () => { try { const b = await this.store.beat(c, { stage: now.stage, progress: now.progress, stageMs: now.ms }); alive = Date.now(); if (!b.ours) end.abort(new Stop("lost")); else if (b.cancel) end.abort(new Stop("cancel")); tell(); }
      catch (e) { log.warn("the database doesn't answer", { error: messageOf(e) }); if (Date.now() - alive > this.cfg.worker.leaseMs) end.abort(new Stop("lost")); } };
    // often enough that two missed beats don't lose the lease, and a cancel asked in another process is heard soon
    let going = false; const timer = setInterval(() => { if (!going) { going = true; void beat().finally(() => (going = false)); } }, Math.max(50, Math.min(2000, this.cfg.worker.leaseMs / 4)));
    const report: Report = { stage: async (stage, ms) => { now = { stage, progress: now.progress, ms: { ...ms } }; await beat(); signal.throwIfAborted(); }, progress: (p) => { now.progress = Math.max(now.progress, p); }, say: (s, m) => this.store.say(job.id, s, m), mocked: (s) => this.store.mocked(job.id, s) };
    let outcome: { ok: Awaited<ReturnType<typeof runPipeline>> } | { error: unknown };
    log.info("job started", { mocked: job.mocked });
    try { const left = await clearJobDir(this.cfg, job.id); await this.parts.gpu.cleanup?.(job.id); if (left) log.warn("stopped programs of an earlier try", { programs: left }); fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); outcome = { ok: await runPipeline(this.cfg, this.parts, job, tag, dir, signal, report, log) }; }
    catch (error) { outcome = { error }; } finally { this.bus.off("cancel:" + job.id, cancel); }
    // (the lease is kept alive until the ending is written)
    const drop = () => this.parts.storage.remove(`outputs/${job.id}/${tag}/`).catch((e) => log.warn("an unused result couldn't be deleted", { error: messageOf(e) })); let status: string | null = null;
    try {
      const why = signal.aborted ? signal.reason : null;
      if ("ok" in outcome && !(why instanceof Stop && why.why === "lost")) status = await this.persist(log, () => this.store.finish(c, { status: "completed", ...(outcome as { ok: Awaited<ReturnType<typeof runPipeline>> }).ok }));
      else if (why instanceof Stop) status = why.why === "cancel" ? await this.persist(log, () => this.store.finish(c, { status: "cancelled" })) : why.why === "shutdown" ? await this.persist(log, () => this.store.release(c)) : null;
      else { const e = (outcome as { error: unknown }).error, s = e instanceof StageError ? e : new StageError("internal", "Something went wrong on the server", true, { cause: e }); log.error("stage failed", { code: s.code, retryable: s.retryable, error: s, cause: s.cause });
        status = await this.persist(log, () => (s.retryable ? this.store.retry(c, s) : this.store.finish(c, { status: "failed", code: s.code, message: s.message }))); }
      if (status !== "completed") await drop();
    } finally { clearInterval(timer); await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch((e) => log.warn("the job's folder couldn't be deleted", { error: messageOf(e) })); await fs.promises.rmdir(jobDir(this.cfg, job.id)).catch(() => {}); tell(); this.bus.emit("ended"); }
    if (status === null) log.warn("the lease was lost: another worker or the reaper ends this job"); else log.info("job ended", { status });
  }
  /** An ending is worth trying for a while; if the database stays away, the lease runs out and the reaper does it. */
  private async persist<T>(log: Log, f: () => Promise<T>): Promise<T> { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= 6) throw e; log.warn("the ending couldn't be written, again", { error: messageOf(e) }); await sleep(250 * 2 ** i); } }
}
