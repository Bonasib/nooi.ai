// Settings come from the environment (never from the client). Docker Compose passes them; .env.example lists them.
import os from "node:os";
import path from "node:path";
const env = process.env;
export const CFG = {
  port: +(env.RENDER_PORT || 8790),
  host: env.RENDER_HOST || "127.0.0.1",
  // the nooi.ai server: who the user is, their plan and role (the token the browser already has is passed on)
  appUrl: (env.NOOI_APP_URL || "http://127.0.0.1:8080").replace(/\/$/, ""),
  databaseUrl: env.DATABASE_URL || "",           // empty → kept in memory (development and tests)
  redisUrl: env.REDIS_URL || "",                 // empty → an in-process queue
  mediaDir: path.resolve(env.MEDIA_DIR || "media"),            // the nooi.ai server's /media (shared on the VPS)
  uploadDir: path.resolve(env.UPLOAD_DIR || ".data/uploads"),
  renderDir: path.resolve(env.RENDER_DIR || ".data/renders"),
  publicMedia: env.PUBLIC_MEDIA_PREFIX || "/media/",
  publicRenders: env.PUBLIC_RENDER_PREFIX || "/render-api/files/",
  maxUpload: +(env.MAX_UPLOAD_MB || 4096) * 1024 * 1024,
  clamHost: env.CLAMAV_HOST || "", clamPort: +(env.CLAMAV_PORT || 3310),
  ffmpeg: env.FFMPEG_PATH || "ffmpeg",
  // the studio's engine in a browser without a window (browser.ts), for what the FFmpeg graph can't draw
  browser: env.RENDER_BROWSER !== "0",
  chromium: env.CHROMIUM_PATH || "",                       // empty → the usual places
  publicDir: path.resolve(env.PUBLIC_DIR || path.join(import.meta.dirname, "../../../../public")),   // the site's public folder (studio/render.html and its scripts, fonts)
  browserSandbox: env.RENDER_BROWSER_SANDBOX || "auto",    // auto: Chromium's sandbox when the machine allows it · require: never without · off
  browsers: Math.max(1, +(env.RENDER_BROWSERS || 1)),      // at the same time in one worker (each uses every core and ~1.5 GB at 1080p)
  browserMaxWork: +(env.RENDER_BROWSER_MAX_SECONDS || 600),   // the longest video, in seconds of 1080p at 30 fps (4K at 30 counts four times)
  browserSlow: +(env.RENDER_BROWSER_SLOW || 90),           // given up after this many seconds for each of those
  browserStallMs: +(env.RENDER_BROWSER_STALL_MS || 200_000),   // …or when no frame came for this long (one 3D frame may take 90 s)
  concurrency: +(env.RENDER_CONCURRENCY || Math.max(1, Math.floor(os.cpus().length / 2))),
  keepDays: +(env.RENDER_KEEP_DAYS || 7),
  beatMs: +(env.RENDER_BEAT_MS || 10_000),                 // a running render says it is alive this often…
  lostMs: +(env.RENDER_LOST_MS || 180_000),                // …and is given up when it hasn't for this long (its worker died)
  maxSeconds: +(env.RENDER_MAX_SECONDS || 1800),
  // how many renders one account may have waiting or running, by plan; the top plan goes first in the queue
  planLimit: JSON.parse(env.RENDER_PLAN_LIMITS || '{"free":1,"creator":1,"pro":2,"studio":3,"staff":4}') as Record<string, number>,
  planPriority: JSON.parse(env.RENDER_PLAN_PRIORITY || '{"studio":1,"staff":1,"pro":3,"creator":5,"free":8}') as Record<string, number>,
};
