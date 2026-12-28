import { execFileSync, spawnSync } from "node:child_process"; import fs from "node:fs"; import net from "node:net"; import os from "node:os"; import path from "node:path"; import { TimelineGraph } from "@forge/contracts"; import { loadConfig } from "../src/config.ts"; import { startService } from "../src/index.ts"; import { makeLog } from "../src/log.ts"; import type { CompositeOptions, CompositeResult, Compositor } from "../src/providers/compositor.ts";
export const tmp = (n = "forge-test-") => fs.mkdtempSync(path.join(process.env.FORGE_TEST_TMP ?? os.tmpdir(), n)); export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const until = async <T>(f: () => Promise<T> | T, ms = 20_000, what: string | (() => string) = "it didn't happen"): Promise<NonNullable<T>> => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v as NonNullable<T>; if (Date.now() - t > ms) throw new Error(typeof what === "string" ? what : what()); await sleep(30); } };
export const KEY = { a: "a".repeat(40), b: "b".repeat(40), boss: "c".repeat(40) }, PROXY = "p".repeat(40);
export const freePort = () => new Promise<number>((ok) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = (s.address() as net.AddressInfo).port; s.close(() => ok(p)); }); });

/** A PostgreSQL of its own in a temporary folder (or TEST_PG_URL). null: there is none on this machine. */
export async function postgres(): Promise<{ url: string; stop(): void } | null> {
  if (process.env.TEST_PG_URL) return { url: process.env.TEST_PG_URL, stop() {} };
  const root = process.getuid?.() === 0, dirs = fs.existsSync("/usr/lib/postgresql") ? fs.readdirSync("/usr/lib/postgresql").sort().reverse().map((v) => `/usr/lib/postgresql/${v}/bin/`) : [], bin = ["", ...dirs].find((b) => spawnSync(b + "initdb", ["--version"]).status === 0); if (bin === undefined) return null;
  const T = tmp("forge-pg-"), D = T + "/pg", port = await freePort(), as = (cmd: string, args: string[]) => (root ? execFileSync("runuser", ["-u", "postgres", "--", cmd, ...args], { stdio: "ignore", cwd: "/" }) : execFileSync(cmd, args, { stdio: "ignore" }));
  fs.mkdirSync(D); fs.chmodSync(T, 0o755); if (root) execFileSync("chown", ["postgres", D]); as(bin + "initdb", ["-D", D, "-A", "trust", "-U", "forge", "-E", "UTF8", "--no-locale"]);
  as(bin + "pg_ctl", ["-D", D, "-w", "-l", D + "/log", "-o", `-p ${port} -k /tmp -c listen_addresses=127.0.0.1`, "start"]);
  return { url: `postgresql://forge@127.0.0.1:${port}/postgres`, stop() { as(bin + "pg_ctl", ["-D", D, "-w", "-m", "immediate", "stop"]); fs.rmSync(T, { recursive: true, force: true }); } };
}
/** A fresh database of that server for each test file part. */
export async function freshPg(url: string, name: string) { const { default: pg } = await import("pg"); const c = new pg.Client({ connectionString: url }); await c.connect(); await c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`); await c.query(`CREATE DATABASE ${name}`); await c.end(); const u = new URL(url); u.pathname = "/" + name; return u.href; }

/** TEST DOUBLE for @forge/motion-engine's renderTimeline (written in another package): writes small files, reports both of its stages. */
export class DoubleCompositor implements Compositor {
  readonly name = "test-double"; calls: CompositeOptions[] = []; seen: string[][] = []; wait = 0; fail: Error | null = null; short = 0; async check() { return null; }
  async render(o: CompositeOptions): Promise<CompositeResult> { this.calls.push(o); const ls = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? ls(path.join(d, e.name)) : [path.relative(o.assetsDir, path.join(d, e.name))])); this.seen.push(ls(o.assetsDir).sort());
    o.onProgress?.({ stage: "motion_composite", done: 1, of: 2 }); const t = Date.now(); while (Date.now() - t < this.wait) { o.signal?.throwIfAborted(); await sleep(10); } if (this.fail) throw this.fail; o.onProgress?.({ stage: "audio_mix", done: 0, of: 1 }); await sleep(15);
    const c = o.timeline.comps.find((k) => k.id === (o.comp ?? o.timeline.main))!, frames = (o.toFrame ?? c.durationFrames) - (o.fromFrame ?? 0) - this.short, file = o.format === "png" ? path.join(o.out, "frame_00000.png") : o.out; fs.writeFileSync(file, "0123456789".repeat(100)); return { files: [file], width: c.width, height: c.height, fps: c.fps, frames, seconds: frames / c.fps, loudness: -14 }; }
}
export const timeline = (more: object = {}) => TimelineGraph.parse({ schemaVersion: 1, id: "t", main: "main", comps: [{ id: "main", width: 640, height: 360, fps: 10, durationFrames: 20, layers: [{ id: "bg", type: "solid", color: "#112233", outFrame: 20 }] }], ...more });
export async function service(env: Record<string, string> = {}, parts: Parameters<typeof startService>[0] extends infer O ? NonNullable<O extends { parts?: infer P } ? P : never> : never = {}) {
  const dir = env.FORGE_VAR_DIR ?? tmp(), lines: string[] = [], cfg = loadConfig({ FORGE_VAR_DIR: dir, FORGE_PORT: "0", FORGE_POLL_MS: "50", FORGE_BACKOFF_SECONDS: "0.05", WEBHOOK_BACKOFF_SECONDS: "0.05", FORGE_MIN_FREE_MB: "1", FORGE_RATE_LIMIT: "100000", FORGE_API_KEYS: `alice:${KEY.a},bob:${KEY.b},boss:${KEY.boss}:admin`, FORGE_PROXY_SECRET: PROXY, FORGE_START_CREDITS: "100", PATH: process.env.PATH!, ...env });
  const comp = new DoubleCompositor(), s = await startService({ cfg, parts: { compositor: comp, ...parts }, log: makeLog({}, (l) => void lines.push(l)) });
  const call = async (method: string, url: string, body?: unknown, o: { key?: string | null; headers?: Record<string, string>; raw?: BodyInit } = {}) => { const r = await fetch(s.url + url, { method, headers: { ...(o.key === null ? {} : { authorization: "Bearer " + (o.key ?? KEY.a) }), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...o.headers }, body: o.raw ?? (body !== undefined ? JSON.stringify(body) : undefined) }), text = await r.text(); let j: any = null; try { j = JSON.parse(text); } catch { /* not JSON */ } return { status: r.status, body: j, text, headers: r.headers }; };
  const upload = (id: string, name: string, data: Buffer | string, key?: string) => { const f = new FormData(); f.append("file", new Blob([data as BlobPart]), name); return call("POST", `/v1/projects/${id}/assets`, undefined, { raw: f, key }); };
  const make = async (more: object = {}, key?: string) => (await call("POST", "/v1/projects", { name: "P", timeline: timeline(), ...more }, { key })).body.id as string;
  const request = (projectId: string, more: object = {}) => ({ schemaVersion: 1, projectId, timeline: timeline(), ...more }); let n = 0;
  const render = (body: object, idem = `key-${++n}-${Date.now()}`, key?: string) => call("POST", "/v1/jobs/render", body, { headers: { "idempotency-key": idem }, key });
  const ended = (id: string, key?: string) => until(async () => { const r = await call("GET", "/v1/jobs/" + id, undefined, { key }); return ["completed", "failed", "cancelled"].includes(r.body?.status) ? r.body : null; }, 40_000, () => "the job didn't end: " + id + lines.filter((l) => !l.includes(`"msg":"request"`)).slice(-9).join("\n"));
  return { ...s, dir, lines, comp, call, upload, make, request, render, ended, close: async () => { await s.stop(); fs.rmSync(dir, { recursive: true, force: true }); } };
}
export type Service = Awaited<ReturnType<typeof service>>;
