// A machine that exists only for one render. This file knows no company: it holds the part that must never go wrong —
//    write its name down → create → run → ALWAYS destroy (success, failure, cancel, time or money used up), and after a crash of ours,
//    destroy at the next start whatever is still written down.
// To use a provider: extend it and give `vendor` (the one place to write something). Until then it answers "not configured".
//    class MyCloud extends EphemeralCloudProvider { protected override readonly vendor = { create, run, destroy, list } }
import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import { StageError, messageOf } from "../errors.ts"; import { sleep, writeAtomic } from "../ids.ts"; import type { Log } from "../log.ts"; import type { GPUProvider, SceneTask } from "./gpu.ts";
export interface CloudVendor {
  /** Makes a machine with exactly this name (a tag is fine) and gives when it is ready. If it can end by itself after `lifeMs`, ask for that too. */
  create(o: { name: string; lifeMs: number; signal: AbortSignal }): Promise<{ id: string }>;
  /** Copies the task there, renders, brings the frames to t.outDir. */
  run(machine: { id: string; name: string }, t: SceneTask): Promise<{ framesDir: string; frames: number }>;
  /** By name, whether or not `create` ever answered. Destroying what isn't there is fine. Resolves only when it is really gone. */
  destroy(o: { name: string; id: string | null }): Promise<void>;
  /** The names of all machines of ours that exist now. */
  list(): Promise<string[]>;
}
export interface CloudLimits { /** no machine lives longer */ maxLifetimeMs: number; /** money for one render, in the vendor's currency */ maxCost: number; pricePerHour: number; journalDir: string; destroyTries?: number; destroyWaitMs?: number }
type Note = { name: string; id: string | null; jobId: string; at: number };

export abstract class EphemeralCloudProvider implements GPUProvider {
  readonly name: string = "cloud"; protected readonly vendor: CloudVendor | null = null; private live = new Set<string>();
  constructor(protected limits: CloudLimits, protected log: Log) { if (!(limits.maxLifetimeMs > 0 && limits.maxCost > 0 && limits.pricePerHour > 0)) throw new Error("a cloud machine needs a longest life, a price and a cost limit above zero"); }
  get configured() { return !!this.vendor; }
  async check() { return this.vendor ? null : "no cloud provider is written for it"; }
  /** What the money allows, never more than the longest life. */
  get lifeMs() { return Math.floor(Math.min(this.limits.maxLifetimeMs, (this.limits.maxCost / this.limits.pricePerHour) * 3_600_000)); }
  private file(name: string) { return path.join(this.limits.journalDir, name + ".json"); }

  async renderScene(t: SceneTask) {
    const v = this.vendor; if (!v) throw new StageError("cloud_not_configured", "No cloud machine is set up for 3D renders (not configured)");
    const name = `forge-${crypto.randomBytes(8).toString("hex")}`, note: Note = { name, id: null, jobId: t.jobId, at: Date.now() }; this.live.add(name);
    try { writeAtomic(this.file(name), JSON.stringify(note)); } catch (e) { this.live.delete(name); throw e; }   // before it exists: a crash between the two can't lose it
    const life = new AbortController(), timer = setTimeout(() => life.abort(new StageError("cloud_limit", "The cloud machine reached its time or cost limit")), this.lifeMs), signal = AbortSignal.any([t.signal, life.signal]);
    // a vendor's call that doesn't listen to the signal is not waited for: the machine is destroyed under it
    const cut = new Promise<never>((_ok, no) => signal.addEventListener("abort", () => no(signal.reason), { once: true })); cut.catch(() => {});
    try {
      signal.throwIfAborted(); const making = v.create({ name, lifeMs: this.lifeMs, signal }); making.catch(() => {}); const { id } = await Promise.race([making, cut]);
      note.id = id; writeAtomic(this.file(name), JSON.stringify(note)); const running = v.run({ id, name }, { ...t, signal }); running.catch(() => {}); return await Promise.race([running, cut]);
    } finally { clearTimeout(timer); await this.end(note).finally(() => this.live.delete(name)); }
  }
  /** Tried until it is gone. If it can't be: it stays written down, is said loudly, and recover() goes on with it. */
  private async end(n: Note): Promise<boolean> {
    const tries = this.limits.destroyTries ?? 6, wait = this.limits.destroyWaitMs ?? 2000;
    for (let i = 1; i <= tries; i++) try { await this.vendor!.destroy({ name: n.name, id: n.id }); fs.rmSync(this.file(n.name), { force: true }); return true; }
      catch (e) { this.log.error("a cloud machine could not be destroyed — it still costs money", { machine: n.name, try: i, error: messageOf(e) }); if (i < tries) await sleep(wait * 2 ** (i - 1)); }
    return false;
  }
  /** At the start and every few minutes: machines written down by a process that is gone, and ones of ours nobody knows. */
  async recover() {
    if (!this.vendor) return; let files: string[] = []; try { files = fs.readdirSync(this.limits.journalDir); } catch { /* none yet */ }
    for (const f of files.filter((x) => /^forge-[0-9a-f]{16}\.json$/.test(x))) { const name = f.slice(0, -5); if (this.live.has(name)) continue; let n: Note; try { n = JSON.parse(fs.readFileSync(path.join(this.limits.journalDir, f), "utf8")); } catch { n = { name, id: null, jobId: "", at: 0 }; }
      if (!this.sole && Date.now() - n.at < this.lifeMs + 60_000) continue;   // may be another living process's
      this.log.warn("destroying a cloud machine left behind", { machine: name }); await this.end({ ...n, name }); }
    if (this.sole) for (const name of await this.vendor.list()) if (/^forge-[0-9a-f]{16}$/.test(name) && !this.live.has(name)) { this.log.warn("destroying a cloud machine nobody knows", { machine: name }); await this.end({ name, id: null, jobId: "", at: 0 }); }
  }
  /** True when this is the only process that makes machines: then recover() needn't wait for their longest life. */
  protected readonly sole: boolean = true;
}
