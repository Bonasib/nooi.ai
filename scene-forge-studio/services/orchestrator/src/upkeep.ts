// What has to be put right by itself: jobs whose worker vanished, folders and finished files that are past their time.
import fs from "node:fs"; import path from "node:path"; import type { Log } from "./log.ts"; import type { Ctx } from "./service.ts"; import { clearJobDir } from "./worker.ts";
export async function reconcile(c: Pick<Ctx, "store" | "log" | "bus">) {
  const lost = await c.store.reap(); for (const j of lost) { c.log.warn("a job's worker vanished", { job: j.id, now: j.status }); c.bus.emit("job:" + j.id); } if (lost.some((j) => j.status === "queued")) c.bus.emit("queued");
  const books = await c.store.audit(); if (!books.ok) c.log.error("the books don't agree — nothing was changed", { books }); return { lost, books };
}
export async function sweep(c: Pick<Ctx, "cfg" | "store" | "parts" | "log">) {
  // folders of jobs that don't run (left by a kill): their programs are stopped first. Uploads and previews: after a day.
  let names: string[] = []; try { names = fs.readdirSync(c.cfg.workDir); } catch { /* none yet */ }
  const jobs = names.filter((n) => /^job_[0-9a-f]{24}$/.test(n)), run = new Set<string>(); for (let i = 0; i < jobs.length; i += 200) for (const x of await c.store.running(jobs.slice(i, i + 200))) run.add(x);
  for (const n of jobs) { const d = path.join(c.cfg.workDir, n); let age = 0; try { age = Date.now() - fs.statSync(d).mtimeMs; } catch { continue; } if (!run.has(n) && age > c.cfg.worker.leaseMs) { await clearJobDir(c.cfg, n); c.log.info("a left folder was deleted", { job: n }); } }
  for (const n of names.filter((x) => /^(up|pre)_[0-9a-f]{24}$/.test(x))) { const d = path.join(c.cfg.workDir, n); try { if (Date.now() - fs.statSync(d).mtimeMs > 864e5) fs.rmSync(d, { recursive: true, force: true }); } catch { /* gone */ } }
  if (c.cfg.outputDays > 0) for (const j of await c.store.oldFiles(Date.now() - c.cfg.outputDays * 864e5)) { await c.parts.storage.remove(`outputs/${j.id}/`); await c.store.filesGone(j.id); c.log.info("finished files past their time were deleted", { job: j.id }); }
}
export function startUpkeep(c: Pick<Ctx, "cfg" | "store" | "parts" | "log" | "bus">) {
  const say = (log: Log, what: string) => (e: unknown) => log.error(what, { error: e }); let busy = false; const every = Math.max(250, Math.min(30_000, c.cfg.worker.leaseMs / 2)); let n = 0;
  const round = async () => { if (busy) return; busy = true; try { await reconcile(c).catch(say(c.log, "reconcile failed")); if (n++ % Math.max(1, Math.round(600_000 / every)) === 0) { await sweep(c).catch(say(c.log, "cleaning failed")); await c.parts.gpu.recover?.().catch(say(c.log, "looking for left cloud machines failed")); } } finally { busy = false; } };
  const t = setInterval(round, every), first = round(); return { first, stop: async () => { clearInterval(t); await first; } };
}
