// Every hour: renders older than RENDER_KEEP_DAYS (7) are deleted with their files, and so are unused preview copies and
// half-finished uploads. Uploaded media stays while UPLOAD_KEEP_DAYS is 0 (projects still use it).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CFG } from "./config";
import type { Store } from "./store";
import type { RenderQueue } from "./queue";

const oldFiles = (dir: string, days: number) => { const n: string[] = []; if (!days || !fs.existsSync(dir)) return n;
  for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); try { const s = fs.statSync(p); if (s.isFile() && Date.now() - s.mtimeMs > days * 864e5) { fs.unlinkSync(p); n.push(f); } } catch { /* */ } } return n; };

export async function cleanup(store: Store): Promise<{ renders: number; files: number }> {
  let renders = 0;
  for (const r of await store.expired(new Date())) { if (r.outputPath) try { fs.unlinkSync(r.outputPath); } catch { /* */ } await store.deleteRender(r.id); renders++; }
  // (a renderer that was killed leaves its work folder; Google's font files not used for a month)
  for (const [dir, own] of [[path.join(CFG.renderDir, "tmp"), ""], [os.tmpdir(), "nr-"]]) if (fs.existsSync(dir)) for (const d of fs.readdirSync(dir)) { if (!d.startsWith(own)) continue; const p = path.join(dir, d); try { if (Date.now() - fs.statSync(p).mtimeMs > 864e5) fs.rmSync(p, { recursive: true, force: true }); } catch { /* */ } }
  oldFiles(path.join(CFG.renderDir, "fonts"), 30);
  const files = oldFiles(path.join(CFG.renderDir, "proxies"), CFG.keepDays).length + oldFiles(path.join(CFG.uploadDir, "partial"), 2).length + oldFiles(CFG.uploadDir, +(process.env.UPLOAD_KEEP_DAYS || 0)).length;
  return { renders, files };
}
// v387: renders nobody is making any more. The worker died (out of memory, a restart) or the queue lost the job: the row said
// "running" for up to 7 days and counted against the person's limit, so they couldn't render again. BullMQ hands a dead worker's
// job to another worker once (within a minute); what is still silent after RENDER_LOST_MS ends with a plain reason.
export const LOST_MSG = "The render stopped before it was finished — export it again.";
export async function reap(store: Store, queue: RenderQueue): Promise<number> {
  let n = 0; const now = Date.now();
  for (const r of await store.unfinished()) {
    const seen = +new Date(r.beatAt || r.startedAt || r.createdAt);
    if (now - seen < CFG.lostMs || (r.status === "queued" && (await queue.has(r.id)))) continue;
    await queue.remove(r.id); await store.updateRender(r.id, { status: "failed", error: LOST_MSG, finishedAt: new Date() }); n++;
  }
  return n;
}
export function startCleanup(store: Store, queue?: RenderQueue): () => void {
  const run = () => void cleanup(store).catch(() => undefined);
  const t = setInterval(run, 3600_000); t.unref(); setTimeout(run, 10_000).unref();
  const go = () => { if (queue) void reap(store, queue).catch(() => undefined); }, w = setInterval(go, 30_000); w.unref(); setTimeout(go, 5_000).unref();
  return () => { clearInterval(t); clearInterval(w); };
}
