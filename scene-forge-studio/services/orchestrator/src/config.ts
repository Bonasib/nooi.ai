// Every setting comes from the environment (infra/env.example lists them with what they do). A wrong one stops the start, with its name.
import os from "node:os"; import path from "node:path"; import { sha256 } from "./ids.ts";
export const MOCKABLE = ["ai_mask", "blender_render", "motion_composite"] as const;
export type Mockable = (typeof MOCKABLE)[number];
export interface EnvKey { account: string; hash: string; admin: boolean }
export type Config = ReturnType<typeof loadConfig>;
type Env = Record<string, string | undefined>;

export function loadConfig(env: Env = process.env) {
  const str = (k: string, d = "") => (env[k] ?? "").trim() || d;
  const num = (k: string, d: number, min = 0, max = Number.MAX_SAFE_INTEGER) => { const s = str(k); if (!s) return d; const n = Number(s); if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${k} must be a number from ${min} to ${max}`); return n; };
  const flag = (k: string, d = false) => { const s = str(k).toLowerCase(); if (!s) return d; if (["1", "true", "yes", "on"].includes(s)) return true; if (["0", "false", "no", "off"].includes(s)) return false; throw new Error(`${k} must be 1 or 0`); };
  const pick = <T extends string>(k: string, of: readonly T[], d: T): T => { const s = str(k, d) as T; if (!of.includes(s)) throw new Error(`${k} must be one of: ${of.join(", ")}`); return s; };
  const minutes = (k: string, d: number) => num(k, d, 0.001, 1440) * 60_000;
  const varDir = path.resolve(str("FORGE_VAR_DIR", "var"));

  // DRY_RUN=1 or LOCAL_MOCK=1: every heavy stage is stood in for. LOCAL_MOCK=blender_render,ai_mask: only these.
  const m = str("LOCAL_MOCK"), all = flag("DRY_RUN") || /^(1|true|all|yes|on)$/i.test(m), named = /^(0|false|no|off)?$/i.test(m) || all ? [] : m.split(",").map((s) => s.trim());
  for (const x of named) if (!MOCKABLE.includes(x as Mockable)) throw new Error(`LOCAL_MOCK: there is no stage called ${x} (${MOCKABLE.join(", ")}, or 1 for all)`);
  const mocked = new Set<Mockable>(all ? MOCKABLE : (named as Mockable[]));

  // FORGE_API_KEYS=account:key[:admin],…   the key itself (32 letters at least) or sha256:<its hash>
  const keys: EnvKey[] = str("FORGE_API_KEYS").split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
    const g = /^([A-Za-z0-9_][A-Za-z0-9_.-]{0,59}):(sha256:[0-9a-f]{64}|[A-Za-z0-9_-]{32,200})(:admin)?$/.exec(s); if (!g) throw new Error("FORGE_API_KEYS: each is account:key or account:key:admin, the key at least 32 letters or digits (or sha256:<hash>)");
    return { account: g[1]!, hash: g[2]!.startsWith("sha256:") ? g[2]!.slice(7) : sha256(g[2]!), admin: !!g[3] }; });
  const proxySecret = str("FORGE_PROXY_SECRET"); if (proxySecret && proxySecret.length < 32) throw new Error("FORGE_PROXY_SECRET must be at least 32 letters");
  const host = str("FORGE_HOST", "127.0.0.1"), local = host === "localhost" || host === "::1" || /^127\./.test(host), auth = keys.length || proxySecret ? "on" as const : "local" as const;
  if (auth === "local" && !local) throw new Error(`FORGE_HOST=${host} can be reached from other computers, so it needs a sign-in: set FORGE_API_KEYS or FORGE_PROXY_SECRET`);
  const databaseUrl = str("DATABASE_URL", "sqlite:" + path.join(varDir, "forge.db"));
  if (!/^(sqlite:|postgres(ql)?:\/\/)/.test(databaseUrl)) throw new Error("DATABASE_URL must start with sqlite: or postgresql://");
  const s3 = str("S3_ENDPOINT") ? { endpoint: str("S3_ENDPOINT").replace(/\/+$/, ""), bucket: str("S3_BUCKET"), key: str("S3_ACCESS_KEY"), secret: str("S3_SECRET_KEY"), region: str("S3_REGION", "us-east-1"), prefix: str("S3_PREFIX").replace(/^\/+|\/+$/g, "") } : null;
  if (s3 && !(s3.bucket && s3.key && s3.secret)) throw new Error("S3_ENDPOINT needs S3_BUCKET, S3_ACCESS_KEY and S3_SECRET_KEY too");
  const publicUrl = str("FORGE_PUBLIC_URL").replace(/\/+$/, ""); if (publicUrl && !/^https?:\/\//.test(publicUrl)) throw new Error("FORGE_PUBLIC_URL must start with http:// or https://");

  const pageUrl = str("FORGE_PAGE_URL", publicUrl).replace(/\/+$/, "");
  return {
    pageUrl, host, port: num("FORGE_PORT", 8800, 0, 65535), publicUrl, trustProxy: str("FORGE_TRUST_PROXY", "loopback"), webDir: path.resolve(str("FORGE_WEB_DIR", path.join(import.meta.dirname, "../../../apps/web-studio/dist"))), frameAncestors: str("FORGE_FRAME_ANCESTORS", "'self'"), origins: str("FORGE_ORIGINS").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean),
    varDir, workDir: path.join(varDir, "work"), databaseUrl, storage: s3 ? { kind: "s3" as const, ...s3 } : { kind: "local" as const, dir: path.resolve(str("FORGE_STORAGE_DIR", path.join(varDir, "storage"))) },
    auth: { mode: auth, keys, proxySecret, skewMs: num("FORGE_PROXY_SKEW_SECONDS", 60, 1, 3600) * 1000 }, secretKey: str("FORGE_SECRET_KEY"),
    startCredits: num("FORGE_START_CREDITS", 1000, 0, 1e9), rateLimit: num("FORGE_RATE_LIMIT", 600, 1), maxQueued: num("FORGE_MAX_QUEUED", 20, 1), maxRunningPerAccount: num("FORGE_MAX_RUNNING_PER_ACCOUNT", 2, 1),
    prices: { base: num("FORGE_PRICE_BASE", 1), composite: num("FORGE_PRICE_COMPOSITE", 0.25), blender: num("FORGE_PRICE_BLENDER", 0.02), mask: num("FORGE_PRICE_MASK", 0.5) },
    maxUpload: num("FORGE_MAX_UPLOAD_MB", 2048, 1) * 1048576, maxProjectBytes: num("FORGE_MAX_PROJECT_MB", 10240, 1) * 1048576, maxSeconds: num("FORGE_MAX_SECONDS", 1800, 1), maxPixels: num("FORGE_MAX_PIXELS", 4096 * 2304, 256), minFree: num("FORGE_MIN_FREE_MB", 1024) * 1048576,
    outputDays: num("FORGE_OUTPUT_DAYS", 7), linkMs: num("FORGE_LINK_HOURS", 24, 0.01) * 3_600_000,
    worker: { on: flag("FORGE_WORKER", true), concurrency: num("FORGE_CONCURRENCY", 1, 1, 64), leaseMs: num("FORGE_LEASE_SECONDS", 60, 1) * 1000, pollMs: num("FORGE_POLL_MS", 1000, 20), maxAttempts: num("FORGE_MAX_ATTEMPTS", 3, 1, 20), backoffMs: num("FORGE_BACKOFF_SECONDS", 5, 0) * 1000, backoffMaxMs: 300_000, shutdownMs: num("FORGE_SHUTDOWN_SECONDS", 20, 0) * 1000 },
    timeouts: { prep: minutes("FORGE_TIMEOUT_PREP", 10), ai_mask: minutes("FORGE_TIMEOUT_AI_MASK", 60), blender_render: minutes("FORGE_TIMEOUT_BLENDER", 240), motion_composite: minutes("FORGE_TIMEOUT_COMPOSITE", 120), audio_mix: minutes("FORGE_TIMEOUT_AUDIO", 30), upload: minutes("FORGE_TIMEOUT_UPLOAD", 30) },
    gpu: { provider: pick("FORGE_GPU_PROVIDER", ["none", "process", "docker"], str("BLENDER_PYTHON") || str("BLENDER_BIN") ? "process" : "none"), python: str("BLENDER_PYTHON"), blender: str("BLENDER_BIN"), pythonPath: str("BLENDER_PYTHONPATH"), script: path.resolve(str("BLENDER_SCRIPT", path.join(import.meta.dirname, "../../../workers/blender-headless/render_scene.py"))), device: pick("BLENDER_DEVICE", ["auto", "gpu", "cpu"], "auto"), threads: num("BLENDER_THREADS", 0, 0, 1024), docker: str("DOCKER_BIN", "docker"), image: str("BLENDER_IMAGE", "scene-forge-blender"), gpus: str("BLENDER_DOCKER_GPUS"), memory: str("BLENDER_MEMORY", "8g"), cpus: str("BLENDER_CPUS"), /** finished 3D frames, used again when nothing of them changed; 0 MB = none are kept */ cacheDir: path.resolve(str("BLENDER_CACHE_DIR", path.join(varDir, "cache", "blender"))), cacheMb: num("BLENDER_CACHE_MB", 4096, 0, 1e8) },
    vfx: { url: str("AI_VFX_URL").replace(/\/+$/, ""), token: str("AI_VFX_TOKEN"), /** the folder that is the worker's DATA_DIR, as this process sees it */ dataDir: path.resolve(str("AI_VFX_DATA_DIR", varDir)) },
    webhook: { allowPrivate: flag("WEBHOOK_ALLOW_PRIVATE"), attempts: num("WEBHOOK_ATTEMPTS", 8, 1, 20), backoffMs: num("WEBHOOK_BACKOFF_SECONDS", 10, 0) * 1000, timeoutMs: num("WEBHOOK_TIMEOUT_SECONDS", 10, 0.1) * 1000 },
    ffprobe: str("FFPROBE_PATH", "ffprobe"), ffmpeg: str("FFMPEG_PATH", "ffmpeg"), mocked, cpus: os.cpus().length,
  };
}
