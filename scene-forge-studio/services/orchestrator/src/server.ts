import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import { pipeline } from "node:stream/promises"; import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify"; import multipart from "@fastify/multipart"; import rateLimit from "@fastify/rate-limit"; import { STAGES } from "@forge/contracts"; import { z } from "zod";
import { createKey, makeAuth, type Who } from "./auth.ts"; import { HttpError } from "./errors.ts"; import { inside, newId } from "./ids.ts"; import { redact } from "./log.ts"; import { mcp } from "./mcp.ts"; import { mimeOf } from "./media.ts"; import { checkUrl } from "./net.ts"; import { openapi } from "./openapi.ts"; import { Pairs } from "./pair.ts"; import * as S from "./service.ts"; import { seal, verifyLink } from "./sign.ts"; import type { Delivery } from "./store.ts"; import { reconcile } from "./upkeep.ts";
type P = { id: string; name: string; file: string };
const Account = z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.@:-]{0,132}$/), Hook = z.strictObject({ url: z.string().max(500).optional(), secret: z.string().min(16).max(200).optional(), ping: z.boolean().default(false), remove: z.boolean().default(false) });
const Grant = z.strictObject({ account: Account.optional(), credits: z.number().positive().max(1e9), note: z.string().max(300).default("") }), NewKey = z.strictObject({ account: Account, admin: z.boolean().default(false), name: z.string().max(100).default("") });
const SCHEMAS = path.join(import.meta.dirname, "../../../packages/contracts/schema");

export interface ServerOptions extends S.Ctx { nudgeWebhooks?: () => void }
export async function buildApp(c: ServerOptions): Promise<FastifyInstance> {
  const { cfg, store, log } = c, auth = makeAuth(cfg, store), secret = c.secret.toString("hex");
  const app = Fastify({ logger: false, trustProxy: cfg.trustProxy === "false" ? false : cfg.trustProxy.split(","), bodyLimit: 32 * 1024 * 1024, genReqId: (r) => { const t = /^00-([0-9a-f]{32})-/.exec(String(r.headers.traceparent ?? ""))?.[1] ?? String(r.headers["x-trace-id"] ?? ""); return /^[A-Za-z0-9_-]{8,64}$/.test(t) ? t : crypto.randomBytes(16).toString("hex"); } });
  app.removeContentTypeParser(["text/plain", "application/json"]); const parseJson = app.getDefaultJsonParser("error", "error"); app.addContentTypeParser("application/json", { parseAs: "string" }, (req, body, done) => { if (body === "") done(null, undefined); else parseJson(req, body as string, done); }); const who = new WeakMap<FastifyRequest, Who>(), me = (r: FastifyRequest) => who.get(r)!, boss = (r: FastifyRequest) => { if (!me(r).admin) throw new HttpError(403, "admin_only", "Only an administrator can do this."); return me(r); };
  /** Signed links (a finished file, an uploaded one) need no sign-in: the signature names this very address and until when. */
  const linked = (r: FastifyRequest) => { const q = r.query as { until?: string; sig?: string }; return (r.method === "GET" || r.method === "HEAD") && !!q?.sig && /^\/v1\/(jobs\/[^/]+\/files|projects\/[^/]+\/assets)\/[^/]+$/.test(r.url.split("?")[0]!) && verifyLink(secret, r.url.split("?")[0]!, String(q.until), String(q.sig)); };

  app.addHook("onRequest", async (req, reply) => {
    const file = /\/(files|assets)\/[^/?]+(\?|$)/.test(req.url) && req.url.startsWith("/v1/");
    reply.headers({ "x-trace-id": req.id, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cross-origin-opener-policy": "same-origin", "cross-origin-resource-policy": file ? "same-site" : "same-origin", "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
      "content-security-policy": file ? "default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src 'self'; sandbox" : `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' blob: data:${/^[\w.-]+(:\d+)?$/.test(req.headers.host ?? "") ? ` ws://${req.headers.host} wss://${req.headers.host}` : ""}; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors ${cfg.frameAncestors}` });
    if (req.url.startsWith("/v1/") || req.url.startsWith("/mcp")) { reply.header("cache-control", "no-store"); if (!linked(req)) who.set(req, await auth(req)); }
  });
  await app.register(rateLimit, { max: cfg.rateLimit, timeWindow: "1 minute", hook: "preHandler", keyGenerator: (r) => who.get(r)?.account ?? r.ip, allowList: (r) => /^\/(health|ready)$/.test(r.url), errorResponseBuilder: (_r, x) => new HttpError(429, "too_many_requests", `Too many requests. Try again in ${Math.ceil(x.ttl / 1000)} s.`) });
  await app.register(multipart, { limits: { files: 1, fields: 5, fieldSize: 10_000, fileSize: cfg.maxUpload, parts: 6 } });
  app.setErrorHandler((e: Error & { statusCode?: number; code?: string; more?: object }, req, reply) => {
    const own = e instanceof HttpError, n = own ? e.statusCode : e.statusCode && e.statusCode < 500 ? e.statusCode : 500; if (n >= 500) log.error("a request failed", { method: req.method, route: req.routeOptions.url, trace_id: req.id, status: n, error: e, cause: e.cause });
    void reply.code(n).send({ error: { code: own ? e.code : n < 500 ? "bad_request" : "server_error", message: n >= 500 && !own ? "Something went wrong on the server." : e.message, ...(own ? e.more : {}) }, traceId: req.id });
  });
  app.addHook("onResponse", async (req, reply) => { if (req.url.startsWith("/v1/") || req.url.startsWith("/mcp")) log.info("request", { method: req.method, route: req.routeOptions.url ?? "?", status: reply.statusCode, ms: Math.round(reply.elapsedTime), account: who.get(req)?.account, trace_id: req.id }); });

  // ---- is it alive · can it work
  const able = S.abilities(c); app.get("/health", async () => ({ ok: true, ...(await able()) }));
  app.get("/v1/presets", async () => ({ presets: await S.presets() }));
  app.get("/ready", async (_req, reply) => {
    const ask = async (f: () => Promise<unknown>) => { try { const r = await Promise.race([f(), new Promise((_o, no) => setTimeout(() => no(new Error("no answer")), 5000).unref())]); return typeof r === "string" ? r : null; } catch (e) { return String(redact((e as Error).message)).slice(0, 200); } };
    const [database, storage, compositor, blender, masks] = await Promise.all([ask(() => store.ping()), ask(() => c.parts.storage.check()), ask(() => c.parts.compositor.check()), ask(() => c.parts.gpu.check()), ask(() => c.parts.roto.check())]), s = (x: string | null) => (x ? { ok: false, why: x.replace(/(^|\s)\/[^\s,)]+/g, "$1…") } : { ok: true }), ok = !database && !storage;
    // (the database and the storage must be there; a missing Blender or AI worker only means those jobs can't be made)
    return reply.code(ok ? 200 : 503).send({ ok, database: { kind: store.db.kind, ...s(database) }, storage: { kind: c.parts.storage.name, ...s(storage) }, compositor: { kind: c.parts.compositor.name, ...s(compositor) }, blender: { kind: c.parts.gpu.name, ...s(blender) }, aiMasks: { kind: c.parts.roto.name, ...s(masks) }, mocked: [...cfg.mocked], jobs: database ? null : await store.counts() });
  });
  app.get("/v1/openapi.json", async () => openapi());
  app.get("/v1/schema", async () => ({ schemas: fs.readdirSync(SCHEMAS).filter((f) => /^\w+\.json$/.test(f)).map((f) => f.slice(0, -5)) }));
  app.get("/v1/schema/:name", async (req, reply) => { const { name } = req.params as P, f = /^\w{1,60}$/.test(name) && path.join(SCHEMAS, name + ".json"); if (!f || !fs.existsSync(f)) throw new HttpError(404, "not_found", "No such schema."); return reply.type("application/schema+json").send(fs.readFileSync(f, "utf8")); });
  app.get("/v1/me", async (req) => ({ account: me(req).account, admin: me(req).admin, credits: ((await store.balance(me(req).account)) ?? 0) / 1000, mocked: [...cfg.mocked], can: { blender: c.parts.gpu.configured, masks: c.parts.roto.configured }, limits: { uploadBytes: cfg.maxUpload, projectBytes: cfg.maxProjectBytes, seconds: cfg.maxSeconds, pixels: cfg.maxPixels, keepDays: cfg.outputDays }, stages: STAGES }));

  // ---- projects
  app.get("/v1/projects", async (req) => ({ projects: await store.projects(me(req).account) }));
  app.post("/v1/projects", async (req, reply) => reply.code(201).send(await S.createProject(c, me(req).account, req.body)));
  app.get("/v1/projects/:id", async (req) => S.pubProject(await S.project(c, me(req).account, (req.params as P).id)));
  app.put("/v1/projects/:id", async (req) => S.saveProject(c, me(req).account, (req.params as P).id, req.body));
  app.delete("/v1/projects/:id", async (req, reply) => { await S.deleteProject(c, me(req).account, (req.params as P).id); return reply.code(204).send(); });
  app.post("/v1/projects/:id/commands", async (req) => S.command(c, me(req).account, (req.params as P).id, Array.isArray(req.body) ? { commands: req.body } : req.body));
  app.get("/v1/projects/:id/assets", async (req) => { const id = (req.params as P).id; await S.project(c, me(req).account, id); return { assets: (await store.assets(id, me(req).account)).map((a) => S.pubAsset(c, a)) }; });
  app.post("/v1/projects/:id/assets", { config: { rateLimit: { max: Math.min(cfg.rateLimit, 120), timeWindow: "1 minute" } }, bodyLimit: cfg.maxUpload + 1048576 }, async (req, reply) => {
    const id = (req.params as P).id, account = me(req).account; await S.project(c, account, id); if (!req.isMultipart()) throw new HttpError(415, "not_multipart", "Send the file as multipart/form-data, in a field called file.");
    const free = fs.statfsSync(cfg.workDir); if (free.bavail * free.bsize < cfg.minFree) throw new HttpError(507, "disk_full", "The server has too little free space right now.");
    const dir = path.join(cfg.workDir, newId("up")); fs.mkdirSync(dir, { mode: 0o700 });
    try { const f = await req.file(); if (!f) throw new HttpError(400, "no_file", "There is no file in the request."); const tmp = path.join(dir, "file"); await pipeline(f.file, fs.createWriteStream(tmp, { flags: "wx", mode: 0o600 })); if (f.file.truncated) throw new HttpError(413, "too_large", `A file can be ${Math.round(cfg.maxUpload / 1048576)} MB at most.`);
      return await reply.code(201).send(await S.addAsset(c, account, id, tmp, f.filename)); } finally { await fs.promises.rm(dir, { recursive: true, force: true }); }
  });
  const sendFile = async (req: FastifyRequest, reply: FastifyReply, key: string, mime: string, name: string) => {
    const size = await c.parts.storage.size(key); if (size === null) throw new HttpError(404, "not_found", "The file isn't there any more."); const dl = (req.query as { download?: string }).download === "1"; reply.headers({ "accept-ranges": "bytes", "content-type": mime, "cache-control": "private, max-age=3600", "content-disposition": `${dl ? "attachment" : "inline"}; filename="${name.replace(/[^\x20-\x7e]|["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (x) => "%" + x.charCodeAt(0).toString(16))}` });
    const h = req.headers.range, m = h && /^bytes=(\d{0,15})-(\d{0,15})$/.exec(h); let r: { start: number; end: number } | undefined;
    if (m && (m[1] || m[2])) { const start = m[1] ? +m[1] : Math.max(0, size - +m[2]!), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1; if (start >= size || start > end) return reply.code(416).header("content-range", `bytes */${size}`).send(); r = { start, end }; reply.code(206).header("content-range", `bytes ${start}-${end}/${size}`); }
    reply.header("content-length", r ? r.end - r.start + 1 : size); return req.method === "HEAD" || !size ? reply.send() : reply.send(await c.parts.storage.read(key, r));
  };
  app.get("/v1/projects/:id/assets/:file", async (req, reply) => { const { id, file } = req.params as P, w = who.get(req), row = w ? await store.asset(id, w.account, file) : /^prj_[0-9a-f]{24}$/.test(id) && /^a_[0-9a-f]{24}\.\w{1,5}$/.test(file) ? { mime: mimeOf(file), original: file } : null; if (!row) throw new HttpError(404, "not_found", "No such file."); return sendFile(req, reply, `assets/${id}/${file}`, row.mime, row.original); });
  app.delete("/v1/projects/:id/assets/:file", async (req, reply) => { const { id, file } = req.params as P; await S.deleteAsset(c, me(req).account, id, file); return reply.code(204).send(); });

  // ---- the AI director
  app.post("/v1/ai/direct", { config: { rateLimit: { max: Math.min(cfg.rateLimit, 20), timeWindow: "1 minute" } } }, async (req, reply) => { const gone = new AbortController(); reply.raw.on("close", () => gone.abort()); return S.direct(c, req.body, gone.signal); });

  // ---- renders
  app.post("/v1/jobs/quote", async (req) => S.quote(c, me(req).account, req.body));
  app.post("/v1/jobs/render", async (req, reply) => { const k = req.headers["idempotency-key"], { job, again } = await S.render(c, me(req).account, Array.isArray(k) ? undefined : k, req.body, req.id); return reply.code(again ? 200 : 202).header("location", `/v1/jobs/${job.id}`).send(await S.pubJob(c, job)); });
  app.get("/v1/jobs", async (req) => { const q = req.query as { limit?: string; project?: string }, list = await store.jobs(me(req).account, { limit: Math.min(200, Math.max(1, Math.floor(Number(q.limit)) || 50)), project: q.project ? String(q.project) : undefined }); return { jobs: list.map((j) => ({ id: j.id, projectId: j.project, status: j.status, stage: j.stage, progress: j.progress, createdAt: j.createdAt, finishedAt: j.finishedAt, credits: { reserved: j.reservedM / 1000, charged: j.chargedM / 1000, refunded: j.refundedM / 1000 }, error: j.error, mocked: j.mocked })) }; });
  app.get("/v1/jobs/:id", async (req) => S.pubJob(c, await S.job(c, me(req).account, (req.params as P).id)));
  app.get("/v1/jobs/:id/result", async (req) => S.pubResult(c, await S.job(c, me(req).account, (req.params as P).id)));
  app.post("/v1/jobs/:id/cancel", async (req) => S.pubJob(c, await S.cancel(c, me(req).account, (req.params as P).id)));
  app.get("/v1/jobs/:id/files/:file", async (req, reply) => { const { id, file } = req.params as P, w = who.get(req), j = await store.job(id, w?.account), f = j?.status === "completed" && !j.filesGoneAt ? j.result?.files.find((x) => x.name === file) : undefined; if (!f) throw new HttpError(404, "not_found", "No such file."); return sendFile(req, reply, f.key, f.mime, f.name); });
  // live: Server-Sent Events. Changes in this process come at once; the row is also read every second, for a worker elsewhere.
  const streams = new Set<() => void>(); app.addHook("preClose", async () => { for (const s of streams) s(); });
  app.get("/v1/jobs/:id/events", async (req, reply) => {
    const { id } = req.params as P, account = me(req).account; await S.job(c, account, id); if (streams.size >= 500) throw new HttpError(503, "busy", "Too many are watching at once.");
    reply.hijack(); const res = reply.raw; for (const [k, v] of Object.entries(reply.getHeaders())) if (v !== undefined) res.setHeader(k, v as string); res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" });
    let last = "", over = false, busy = false, more = false; const end = () => { if (over) return; over = true; clearInterval(tick); clearInterval(ping); c.bus.off("job:" + id, push); streams.delete(end); res.end(); };
    const push = async () => { if (over) return; if (busy) { more = true; return; } busy = true; try { do { more = false; const j = await store.job(id, account); if (over) return; if (!j) return end(); const s = JSON.stringify(await S.pubJob(c, j)); if (s !== last) { last = s; res.write(`event: job\ndata: ${s}\n\n`); } if (["completed", "failed", "cancelled"].includes(j.status)) return end(); } while (more); } catch (e) { log.warn("a job can't be read for its watcher", { job: id, error: e }); } finally { busy = false; } };
    const tick = setInterval(push, 1000), ping = setInterval(() => res.write(": still here\n\n"), 15_000); streams.add(end); c.bus.on("job:" + id, push); res.on("close", end); res.on("error", end); void push();
  });

  // ---- webhooks (n8n, or anything that takes a POST)
  const hookView = async (account: string) => { const h = await store.hook(account); return { registered: !!h, url: h?.url ?? null, updatedAt: h?.updatedAt ?? null, deliveries: (await store.deliveries(account, 20)).map((d: Delivery) => ({ id: d.id, event: d.event, jobId: d.job, status: d.status, attempts: d.attempts, lastStatus: d.lastStatus, lastError: d.lastError, createdAt: d.createdAt, deliveredAt: d.deliveredAt, nextAt: d.status === "pending" ? d.nextAt : null })) }; };
  app.get("/v1/webhooks/n8n", async (req) => hookView(me(req).account));
  app.post("/v1/webhooks/n8n", { config: { rateLimit: { max: Math.min(cfg.rateLimit, 30), timeWindow: "1 minute" } } }, async (req) => {
    const b = S.parse(Hook, req.body ?? {}), account = me(req).account; let made: string | undefined; if (b.remove) { await store.deleteHook(account); return hookView(account); }
    if (b.url !== undefined) { checkUrl(b.url, cfg.webhook.allowPrivate); const was = await store.hook(account); if (b.secret || !was) { made = b.secret ? undefined : crypto.randomBytes(24).toString("base64url"); await store.setHook(account, b.url, seal(c.secret, b.secret ?? made!)); } else await store.setHook(account, b.url, was.secret); }
    else if (b.secret) { const was = await store.hook(account); if (!was) throw new HttpError(400, "bad_request", "Give the webhook's address too."); await store.setHook(account, was.url, seal(c.secret, b.secret)); }
    if (b.ping) { const h = await store.hook(account); if (!h) throw new HttpError(400, "bad_request", "Give the webhook's address first."); await store.addDelivery(account, "ping", h.url); c.nudgeWebhooks?.(); }
    return { ...(await hookView(account)), ...(made ? { secret: made, note: "Keep this secret now: it isn't shown again." } : {}) };
  });

  // ---- credits and keys
  app.get("/v1/credits", async (req) => ({ account: me(req).account, balance: ((await store.balance(me(req).account)) ?? 0) / 1000, ledger: await store.ledger(me(req).account, 100) }));
  app.post("/v1/credits/grant", async (req) => { const w = boss(req), b = S.parse(Grant, req.body), account = b.account ?? w.account, balance = await store.grant(account, b.credits, b.note); log.info("credits granted", { by: w.account, account, credits: b.credits, trace_id: req.id }); return { account, balance }; });
  app.post("/v1/credits/reconcile", async (req) => { boss(req); return reconcile(c); });
  app.get("/v1/keys", async (req) => { boss(req); return { keys: await store.keys() }; });
  app.post("/v1/keys", async (req, reply) => { const w = boss(req), b = S.parse(NewKey, req.body), k = await createKey(store, b.account, b.admin, b.name); log.info("an access was made", { by: w.account, id: k.id, account: k.account, admin: k.admin }); return reply.code(201).send(k); });
  app.delete("/v1/keys/:id", async (req, reply) => { boss(req); if (!(await store.revokeKey((req.params as P).id))) throw new HttpError(404, "not_found", "No such key."); return reply.code(204).send(); });

  // ---- a phone as the camera of the 3D view
  const pairs = new Pairs(cfg, log); app.server.on("upgrade", pairs.upgrade); app.addHook("preClose", async () => pairs.close());
  app.post("/v1/pair", { config: { rateLimit: { max: Math.min(cfg.rateLimit, 20), timeWindow: "1 minute" } } }, async (req, reply) => reply.code(201).send(pairs.open(me(req).account, cfg.pageUrl || `${req.protocol}://${req.host}`)));

  // ---- AI agents
  app.post("/mcp", async (req, reply) => { const gone = new AbortController(); reply.raw.on("close", () => gone.abort()); const r = await mcp(c, me(req).account, req.body, req.id, gone.signal); return r.body === undefined ? reply.code(r.code).send() : reply.code(r.code).send(r.body); });
  app.route({ method: ["GET", "DELETE"], url: "/mcp", handler: async (_req, reply) => reply.code(405).header("allow", "POST").send({ error: { code: "post_only", message: "This MCP server answers POST requests." } }) });

  // ---- the studio's page
  app.setNotFoundHandler(async (req, reply) => {
    const url = req.url.split("?")[0]!; if (!["GET", "HEAD"].includes(req.method) || /^\/(v1|mcp)(\/|$)/.test(url)) throw new HttpError(404, "not_found", "There is nothing at this address."); let rel: string; try { rel = decodeURIComponent(url).replace(/^\/+/, ""); } catch { throw new HttpError(400, "bad_request", "This address can't be read."); }
    const real = rel && !rel.split("/").some((s) => s.startsWith(".")) ? inside(cfg.webDir, rel) : null, file = real && fs.statSync(real).isFile() ? real : /\.[a-z0-9]{1,8}$/i.test(rel) ? null : inside(cfg.webDir, "index.html"); if (!file) throw new HttpError(404, "not_found", rel ? "There is nothing at this address." : "The studio's page isn't built yet (pnpm build).");
    return reply.code(200).headers({ "content-type": mimeOf(file), "content-length": fs.statSync(file).size, "cache-control": /\/assets\/.+-[\w-]{8,}\.\w+$/.test(file) ? "public, max-age=31536000, immutable" : "no-cache" }).send(req.method === "HEAD" ? undefined : fs.createReadStream(file));
  });
  return app;
}
