// The whole service, put together. main.ts serves and works; worker-main.ts only works (as many of them as you like, on PostgreSQL).
import type { AddressInfo } from "node:net"; import { loadConfig, type Config } from "./config.ts"; import { makeLog, type Log } from "./log.ts"; import type { Parts } from "./pipeline.ts"; import { HttpRotoscope } from "./providers/ai.ts"; import { MotionEngineCompositor } from "./providers/compositor.ts"; import { makeGPU } from "./providers/gpu.ts"; import { MockCompositor, MockGPU, MockRotoscope } from "./providers/mocks.ts"; import { makeStorage } from "./providers/storage.ts"; import { buildApp } from "./server.ts"; import { pubJob, pubResult, secretKey, type Ctx } from "./service.ts"; import { openStore, type Delivery } from "./store.ts"; import { startUpkeep } from "./upkeep.ts"; import { Webhooks } from "./webhooks.ts"; import { makeBus, Worker } from "./worker.ts";
export function makeParts(cfg: Config): Parts {
  const m = cfg.mocked; return { storage: makeStorage(cfg.storage), gpu: m.has("blender_render") ? new MockGPU() : makeGPU(cfg.gpu), roto: m.has("ai_mask") ? new MockRotoscope() : new HttpRotoscope(cfg.vfx), compositor: m.has("motion_composite") ? new MockCompositor(cfg.ffmpeg) : new MotionEngineCompositor() };
}
export async function startService(o: { cfg?: Config; log?: Log; parts?: Partial<Parts>; http?: boolean } = {}) {
  const cfg = o.cfg ?? loadConfig(), log = o.log ?? makeLog({ service: "forge" }), store = await openStore(cfg, log), parts: Parts = { ...makeParts(cfg), ...Object.fromEntries(Object.entries(o.parts ?? {}).filter(([, v]) => v)) }, bus = makeBus(), ctx: Ctx = { cfg, store, parts, log, bus, secret: secretKey(cfg) };
  if (cfg.mocked.size) log.warn("MOCK MODE (DRY_RUN / LOCAL_MOCK): these stages are stand-ins, their results are not real", { mocked: [...cfg.mocked] });
  if (cfg.auth.mode === "local") log.warn("no sign-in is set up: only this computer is answered (FORGE_API_KEYS or FORGE_PROXY_SECRET change that)");
  const hooks = new Webhooks(cfg, store, ctx.secret, async (d: Delivery) => { const j = d.job ? await store.job(d.job) : null; if (!j) return { at: d.createdAt }; const { logs: _l, ...job } = await pubJob(ctx, j); return { at: j.finishedAt, projectId: j.project, job, result: j.status === "completed" && !j.filesGoneAt ? pubResult(ctx, j) : null }; }, log).start();
  bus.on("ended", () => hooks.nudge()); const upkeep = startUpkeep(ctx); await upkeep.first;
  const app = o.http === false ? null : await buildApp({ ...ctx, nudgeWebhooks: () => hooks.nudge() }); let url = ""; if (app) { await app.listen({ host: cfg.host, port: cfg.port }); const a = app.server.address() as AddressInfo; url = `http://${a.family === "IPv6" ? `[${a.address}]` : a.address}:${a.port}`; log.info("listening", { url, database: store.db.kind }); }
  const worker = cfg.worker.on ? new Worker(cfg, store, parts, log, bus).start() : null; let stopping: Promise<void> | null = null;
  // a process that only works tells the others what it can do, so the page's /health is right about it
  const fine = (p: { check(): Promise<string | null> }, s: "ai_mask" | "blender_render" | "motion_composite") => (cfg.mocked.has(s) ? Promise.resolve(false) : p.check().then((x) => x === null, () => false)), here = async () => { if (worker) await store.workerSeen(worker.id, { blender: await fine(parts.gpu, "blender_render"), masks: await fine(parts.roto, "ai_mask"), chromium: await fine(parts.compositor, "motion_composite") }); }, seen = app ? null : setInterval(() => void here().catch(() => {}), 20_000); if (!app) void here().catch(() => {});
  /** In this order: no new requests and jobs → what runs ends or goes back to the queue → the database is closed. */
  const stop = () => (stopping ??= (async () => { log.info("stopping"); 
    // (a connection whose answer ends just now isn't idle yet when the server closes: looked at again until all are gone)
    const began = Date.now(), idle = setInterval(() => { app?.server.closeIdleConnections(); if (Date.now() - began > cfg.worker.shutdownMs + 5000) app?.server.closeAllConnections(); }, 100);
    try { await Promise.all([app?.close(), worker?.stop()]); } finally { clearInterval(idle); } if (seen) { clearInterval(seen); if (worker) await store.workerGone(worker.id).catch(() => {}); } await upkeep.stop(); await hooks.stop(); await store.close(); log.info("stopped"); })());
  return { cfg, ctx, store, app, worker, hooks, url, stop };
}
/** For a program of its own: signals stop it gently, a second one at once; an error nobody caught ends it (the lease runs out, nothing is lost). */
export async function runForever(o: Parameters<typeof startService>[0]) {
  const log = makeLog({ service: "forge" }); let s: Awaited<ReturnType<typeof startService>>;
  try { s = await startService({ log, ...o }); } catch (e) { log.error(`can't start: ${(e as Error).message}`); process.exit(1); }
  let asked = false; for (const sig of ["SIGTERM", "SIGINT"] as const) process.on(sig, () => { if (asked) process.exit(1); asked = true; void s.stop().then(() => process.exit(0), (e) => { log.error("didn't stop cleanly", { error: e }); process.exit(1); }); });
  for (const ev of ["uncaughtException", "unhandledRejection"] as const) process.on(ev, (e: unknown) => { log.error(ev, { error: e }); process.exitCode = 1; void Promise.race([s.stop(), new Promise((ok) => setTimeout(ok, 5000))]).finally(() => process.exit(1)); });
}
