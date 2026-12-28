// v388: publishing to X, LinkedIn and Snapchat with stand-ins for their APIs (the shapes from their official docs), and for every
// platform: a lost answer, a crash or a double tap never posts twice; nothing is posted after a time-out; errors in both languages.
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto"; import { spawn } from "node:child_process"; import { fileURLToPath } from "node:url";
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), PORT = 8388, B = `http://127.0.0.1:${PORT}`;
let bad = 0; const ok = (n, c, i) => { console.log((c ? "✓ " : "✗ ") + n + (c || i === undefined ? "" : " · " + JSON.stringify(i))); if (!c) bad++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await sleep(80); } return null; };
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const D = fs.mkdtempSync(path.join(os.tmpdir(), "nooi-v388s-")); for (const d of ["data", "media"]) fs.mkdirSync(D + "/" + d); for (const l of ["public", "node_modules"]) fs.symlinkSync(ROOT + "/" + l, D + "/" + l);
const vid = crypto.randomBytes(9_500_000), pic = crypto.randomBytes(40_000), big = crypto.randomBytes(31_000_000); fs.writeFileSync(D + "/media/clip.mp4", vid); fs.writeFileSync(D + "/media/pic.jpg", pic); fs.writeFileSync(D + "/media/big.mp4", big);

// ---- the platforms. lose = answer the create-post with a gateway's 502 after taking it · hang = never answer it · no = refuse it
let mode = {}, up = {}, snap = {}, refreshes = 0, ig = "IN_PROGRESS"; const made = {};
const parts = (b, type) => { const bd = Buffer.from("--" + /boundary=(.+)$/.exec(type)[1]), out = {}; let at = b.indexOf(bd); while (at >= 0) { const nx = b.indexOf(bd, at + bd.length); if (nx < 0) break; const seg = b.subarray(at + bd.length + 2, nx - 2), h = seg.indexOf("\r\n\r\n"); out[/name="(\w+)"/.exec(seg.subarray(0, h).toString())[1]] = seg.subarray(h + 4); at = nx; } return out; };
const srvUp = http.createServer((q, r) => { const bs = []; q.on("data", (c) => bs.push(c)); q.on("end", () => {
  const b = Buffer.concat(bs), u = new URL(q.url, "http://x"), P = u.pathname, me = `http://127.0.0.1:${srvUp.address().port}`, J = (c, o, h = {}) => { r.writeHead(c, { "content-type": "application/json", ...h }); r.end(o === undefined ? "" : JSON.stringify(o)); }, js = () => JSON.parse(b.toString() || "{}"), auth = q.headers.authorization || "";
  const create = (p, body, yes) => { if (mode[p] === "no") return J(403, { title: "Forbidden", detail: "You are not permitted. Bearer XTOK-secret-1 access_token=XTOK-secret-2" }); (made[p] = made[p] || []).push(body); if (mode[p] === "lose") { r.writeHead(502, { "content-type": "text/html" }); return r.end("<html>Bad gateway</html>"); } if (mode[p] === "hang") return; yes(); };
  // X
  if (P === "/2/oauth2/token") { const f = new URLSearchParams(b.toString()); if (f.get("grant_type") === "refresh_token") { refreshes++; if (f.get("refresh_token") !== "r1") return J(400, { error: "invalid_request" }); } return setTimeout(() => J(200, { access_token: "XTOK-secret-2", refresh_token: "r2", expires_in: 7200 }), 150); }
  if (P === "/2/media/upload/initialize") { up = { ...js(), seg: {} }; return J(200, { data: { id: "188", media_key: "13_188", expires_after_secs: 86400 } }); }
  if (P === "/2/media/upload/188/append") { const f = parts(b, q.headers["content-type"]); up.seg[+f.segment_index.toString()] = f.media; return J(200, { data: { expires_at: 1 } }); }
  if (P === "/2/media/upload/188/finalize") { up.poll = 0; return J(200, { data: { id: "188", size: 1, ...(up.media_category === "tweet_video" ? { processing_info: { state: "pending", check_after_secs: 1 } } : {}) } }); }
  if (P === "/2/media/upload" && u.searchParams.get("command") === "STATUS") return J(200, { data: { id: "188", processing_info: ++up.poll < 3 ? { state: "in_progress", check_after_secs: 1, progress_percent: 40 } : { state: "succeeded" } } });
  if (P === "/2/tweets") return create("x", { ...js(), key: q.headers["idempotency-key"], auth }, () => J(201, { data: { id: "tw" + made.x.length, text: "" } }));
  // LinkedIn
  if (P === "/oauth/v2/accessToken") return J(200, { access_token: "LTOK-secret", expires_in: 5184000 });
  if (P === "/v2/userinfo") return J(200, { sub: "abCdEf", name: "Sara" });
  if (P.startsWith("/rest/") && (!/^20\d{4}$/.test(q.headers["linkedin-version"] || "") || q.headers["x-restli-protocol-version"] !== "2.0.0")) return J(426, { message: "no version" });
  if (P === "/rest/videos" && u.searchParams.get("action") === "initializeUpload") { const o = js().initializeUploadRequest, n = o.fileSizeBytes, ins = []; for (let a = 0, i = 0; a < n; a += 4194304, i++) ins.push({ uploadUrl: `${me}/dms/v/${i}`, firstByte: a, lastByte: Math.min(n, a + 4194304) - 1 }); up = { owner: o.owner, seg: {} }; return J(200, { value: { video: "urn:li:video:C1", uploadInstructions: ins, uploadToken: "tok" } }); }
  if (P.startsWith("/dms/v/")) { up.seg[+P.slice(7)] = b; r.writeHead(200, { etag: `"part-${P.slice(7)}"` }); return r.end(); }
  if (P === "/rest/videos" && u.searchParams.get("action") === "finalizeUpload") { up.fin = js().finalizeUploadRequest; return J(200); }
  if (P === "/rest/images" && u.searchParams.get("action") === "initializeUpload") return J(200, { value: { image: "urn:li:image:I1", uploadUrl: me + "/dms/i" } });
  if (P === "/dms/i") { up.img = b; r.writeHead(201); return r.end(); }
  if (P.startsWith("/rest/videos/")) { up.asked = (up.asked || 0) + 1; return J(200, { status: up.asked < 2 ? "PROCESSING" : "AVAILABLE" }); }
  if (P.startsWith("/rest/images/")) return J(403, { message: "ACCESS_DENIED", status: 403 });   // a member's permission can't read
  if (P === "/rest/posts") return create("linkedin", js(), () => J(201, undefined, { "x-restli-id": "urn:li:share:" + made.linkedin.length }));
  // Snapchat
  if (P === "/login/oauth2/access_token") return J(200, { access_token: "STOK-secret", refresh_token: "sr", expires_in: 3600 });
  if (P === "/v1/public_profiles/my_profile") return J(200, { request_status: "SUCCESS", public_profile: { id: "prof-1", display_name: "Sara" } });
  if (P === "/v1/public_profiles/prof-1/media") { snap = { ...js(), seg: {} }; const w = "/us/v1/public_profiles/prof-1/media/m1/multipart-upload"; return J(200, { request_status: "SUCCESS", media_id: "m1", add_path: w, finalize_path: w }); }
  if (P.endsWith("/m1/multipart-upload")) { const f = parts(b, q.headers["content-type"]); if (f.action.toString() === "ADD") snap.seg[+f.part_number.toString()] = f.file; else snap.fin = true; return J(200, { request_status: "SUCCESS" }); }
  if (/prof-1\/(stories|spotlights)$/.test(P)) return create("snapchat", { ...js(), to: P.split("/").pop() }, () => J(200, { request_status: "SUCCESS", ...(P.endsWith("spotlights") ? { spotlight_id: "sp1" } : {}) }));
  // Meta
  if (/\/IG\/media$/.test(P)) return J(200, { id: "cont" }); if (/\/cont$/.test(P)) return J(200, { status_code: ig });
  if (/\/IG\/media_publish$/.test(P)) return create("instagram", b.toString(), () => J(200, { id: "ig" + made.instagram.length })); if (/\/PG\/feed$/.test(P)) return create("facebook", b.toString(), () => J(200, { id: "fb" }));
  J(404, { error: P });
}); });
await new Promise((k) => srvUp.listen(0, "127.0.0.1", k)); const U = `http://127.0.0.1:${srvUp.address().port}`;
const accounts = { x: { token: "XTOK-secret-1", refresh: "r1", expires: Date.now() - 1000 }, linkedin: { token: "LTOK-secret" }, snapchat: { token: "STOK-secret" }, instagram: { igUserId: "IG", token: "ITOK-secret" }, facebook: { pageId: "PG", token: "FTOK-secret" } };
const dbf = D + "/data/db.json", db = () => JSON.parse(fs.readFileSync(dbf)); fs.writeFileSync(dbf, JSON.stringify({ users: { local: { cid: "N-1", jobs: {}, posts: {}, accounts, credits: 5, ledger: [] } } }));
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(LLM_|ANTHROPIC|NVIDIA|OPENAI|KIE_|FAL_|GOOGLE|FIREBASE|NOOI_|MINIMAX|X_|LINKEDIN|SNAPCHAT|META_|SOCIAL_)/.test(k))), PORT, SECRET_KEY: "v".repeat(40), PUBLIC_BASE_URL: "https://nooi.test", NOOI_LAUNCH: "open", NV_AUTOCHECK: "false",
  X_API_BASE: U, LINKEDIN_API_BASE: U, LINKEDIN_AUTH_BASE: U, SNAPCHAT_API_BASE: U, SNAPCHAT_AUTH_BASE: U, META_GRAPH_BASE: U, SOCIAL_POLL_MS: "15", SOCIAL_POST_TIMEOUT_MS: "1500", POSTS_RECOVER_MS: "300" };
const KEYS = { X_CLIENT_ID: "xid", X_CLIENT_SECRET: "xs", LINKEDIN_CLIENT_ID: "lid", LINKEDIN_CLIENT_SECRET: "ls", SNAPCHAT_CLIENT_ID: "sid", SNAPCHAT_CLIENT_SECRET: "ss", SNAPCHAT_PROFILE_API: "1" };
let srv, out = ""; const start = async (extra = {}) => { srv = spawn("node", [ROOT + "/server.js"], { cwd: D, env: { ...env, ...extra } }); for (const s of [srv.stdout, srv.stderr]) s.on("data", (x) => (out += x)); return until(() => fetch(B + "/v1/health").then((r) => r.ok, () => false)); };
const stop = (sig) => new Promise((k) => { srv.once("exit", k); srv.kill(sig); });
const api = async (p, body, method) => (await fetch(B + p, { method: method || (body ? "POST" : "GET"), headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) })).json();
let n = 0; const M = (f) => "https://nooi.test/media/" + f;
const publish = async (platforms, o = {}) => { const id = o.id || "p" + ++n; const r = await api("/v1/posts", { caption: "Hello", hashtags: "", publishNow: true, at: new Date().toISOString(), ...o, id, platforms }); return { id: r.id, done: () => until(async () => { const p = (await api("/v1/posts")).posts.find((x) => x.id === r.id); return p.status !== "publishing" && p; }, 20000) }; };

ok("the server starts", await start(), out.slice(-500));
ok("no app keys: connecting answers 501, not set up", (await Promise.all(["x", "linkedin", "snapchat"].map((p) => fetch(`${B}/v1/oauth/${p}/start`, { redirect: "manual" }).then((r) => r.status)))).every((s) => s === 501));
await stop("SIGTERM"); await start({ ...KEYS, SNAPCHAT_PROFILE_API: "" }); ok("Snapchat stays off until its approval is said (SNAPCHAT_PROFILE_API=1)", (await fetch(B + "/v1/oauth/snapchat/start", { redirect: "manual" })).status === 501 && (await fetch(B + "/v1/oauth/x/start", { redirect: "manual" })).status === 302);
await stop("SIGTERM"); await start(KEYS);

// ---- X
let a = await (await publish(["x"], { mediaUrl: M("clip.mp4"), caption: "مرحباً من نووي" })).done();
ok("X: a video in pieces, its processing waited for, then the post", a.status === "published" && made.x.length === 1 && sha(Buffer.concat(Object.keys(up.seg).sort((p, q) => p - q).map((k) => up.seg[k]))) === sha(vid) && up.media_type === "video/mp4" && up.total_bytes === vid.length && up.poll === 3 && made.x[0].media.media_ids[0] === "188" && made.x[0].text === "مرحباً من نووي", a);
ok("X: the expired token was renewed once and the new refresh token kept", refreshes === 1 && made.x?.[0].auth === "Bearer XTOK-secret-2" && (await until(() => db().users.local.accounts.x.refresh === "r2")), refreshes);
a = await (await publish(["x"], { mediaUrl: M("pic.jpg") })).done(); ok("X: a picture", a.status === "published" && up.media_category === "tweet_image" && made.x.length === 2, a);
process.chdir(D); const { xLength, little } = await import(ROOT + "/social/publish388.js");
const L = [["سلام", 4], ["see https://nooi.ai/a/very/long/address/indeed?x=1 now", 31], ["go nooi.ai", 26], ["👨‍👩‍👧‍👦👍🏽🇸🇦", 6], ["你好", 4], ["© a", 3], ["v1.5 is out.Now", 15]].map(([t, w]) => [t, xLength(t), w]);
ok("X counts letters its way (Arabic 1, address 23, emoji 2, Chinese 2)", L.every((v) => v[1] === v[2]), L);
a = await (await publish(["x"], { caption: "a".repeat(281) })).done(); ok("X: too long → refused with the numbers, in both languages, nothing sent", a.status === "failed" && /281 of 280/.test(a.error) && /281 من 280/.test(a.errorAr) && made.x.length === 2, a);
mode.x = "no"; a = await (await publish(["x"])).done(); ok("a refusal says why and shows no token", a.status === "failed" && /not permitted/.test(a.error) && !/secret/.test(a.error + a.errorAr) && a.errorAr, a); mode = {};

// ---- LinkedIn
a = await (await publish(["linkedin"], { mediaUrl: M("clip.mp4"), title: "T", caption: "Hi (all) #nooi a_b" })).done(); const li = made.linkedin?.[0];
ok("LinkedIn: 3 parts with their ETags, finalised, then the post as the person", a.status === "published" && sha(Buffer.concat([0, 1, 2].map((k) => up.seg[k]))) === sha(vid) && String(up.fin.uploadedPartIds) === "part-0,part-1,part-2" && up.fin.uploadToken === "tok" && up.asked === 2 && li.author === "urn:li:person:abCdEf" && li.content.media.id === "urn:li:video:C1", [a, li]);
ok("LinkedIn: reserved letters escaped, hashtags kept", li && li.commentary === "Hi \\(all\\) #nooi a\\_b" && little("a # b *x*") === "a \\# b \\*x\\*", li && li.commentary);
a = await (await publish(["linkedin"], { mediaUrl: M("pic.jpg") })).done(); ok("LinkedIn: a picture, though its state can't be read with a member's permission", a.status === "published" && sha(up.img) === sha(pic) && made.linkedin[1].content.media.id === "urn:li:image:I1", a);

// ---- Snapchat
const plain = () => { const d = crypto.createDecipheriv("aes-256-cbc", Buffer.from(snap.key, "base64"), Buffer.from(snap.iv, "base64")); return Buffer.concat([d.update(Buffer.concat(Object.keys(snap.seg).sort((p, q) => p - q).map((k) => snap.seg[k]))), d.final()]); };
a = await (await publish(["snapchat"], { mediaUrl: M("big.mp4"), caption: "أهلاً" })).done();
ok("Snapchat: encrypted, in 2 pieces, finalised → Spotlight with its text and language", a.status === "published" && Object.keys(snap.seg).length === 2 && snap.fin && sha(plain()) === sha(big) && made.snapchat[0].to === "spotlights" && made.snapchat[0].description === "أهلاً" && made.snapchat[0].locale === "ar_SA", [a, made.snapchat]);
a = await (await publish(["snapchat"], { mediaUrl: M("pic.jpg") })).done(); ok("Snapchat: a picture → the story", a.status === "published" && snap.type === "IMAGE" && made.snapchat[1].to === "stories" && sha(plain()) === sha(pic), a);
{ const left = fs.readdirSync(D + "/media").filter((f) => !/^cast273-/.test(f)); ok("nothing of it left in the media folder", left.length === 3, left); }

// ---- lost answers, all platforms
for (const [p, m] of [["x", "lose"], ["linkedin", "hang"], ["snapchat", "lose"], ["facebook", "hang"], ["instagram", "lose"]]) { ig = "FINISHED"; mode = { [p]: m }; const c0 = (made[p] || []).length; a = await (await publish([p], { mediaUrl: p === "facebook" ? null : M("pic.jpg") })).done();
  ok(`${p}: a lost answer (${m}) → sent once, "look first" in both languages`, a && a.status === "failed" && made[p].length === c0 + 1 && /may be posted already/.test(a.error) && /ربما نُشر/.test(a.errorAr), [a, made[p].length - c0]); }
mode = {}; ig = "IN_PROGRESS"; let c0 = made.instagram.length; a = await (await publish(["instagram"], { mediaUrl: M("pic.jpg") })).done(); ok("Instagram still processing when the time is up → a clear failure, not published", a.status === "failed" && /still processing/.test(a.error) && made.instagram.length === c0, a); ig = "FINISHED";

// ---- one platform failed: publishing again posts only there · a double tap
mode = { x: "no" }; c0 = made.linkedin.length; let x0 = made.x.length; const post = { id: "again", caption: "Both" }; a = await (await publish(["linkedin", "x"], post)).done(); mode = {}; const a2 = await (await publish(["linkedin", "x"], post)).done();
ok("published again after one platform refused: only that one is sent", a.status === "published" && /X /.test(a.error) && !a2.error && made.linkedin.length === c0 + 1 && made.x.length === x0 + 1, [a, a2, made.linkedin.length - c0, made.x.length - x0]);
x0 = made.x.length; await Promise.all([publish(["x"], { id: "dbl", caption: "twice?" }), publish(["x"], { id: "dbl", caption: "twice?" })]); await sleep(1200); ok("a double tap posts once", made.x.length === x0 + 1, made.x.length - x0);

// ---- kill -9 at the worst moment: the post is on its way to X, the saved file still says "scheduled"
await api("/v1/posts", { id: "cr", caption: "Crash", platforms: ["x", "linkedin"], at: "2099-01-01T00:00:00Z", status: "scheduled" }); await until(() => Object.values(db().users.local.posts).some((p) => p.clientId === "cr")); await sleep(400);
const saved = JSON.parse(fs.readFileSync(dbf)); for (const p of Object.values(saved.users.local.posts)) if (p.clientId === "cr") p.at = "2020-01-01T00:00:00Z";
mode = { x: "hang" }; x0 = made.x.length; c0 = made.linkedin.length; await publish(["x", "linkedin"], { id: "cr", caption: "Crash" }); await until(() => made.x.length > x0); await stop("SIGKILL"); fs.writeFileSync(dbf, JSON.stringify(saved)); mode = {};
await start(KEYS); const cr = await until(async () => { const p = (await api("/v1/posts")).posts.find((q) => q.clientId === "cr"); return !["publishing", "scheduled"].includes(p.status) && p; }); await sleep(500);
ok("after the crash X isn't sent again, LinkedIn (not sent yet) goes on, and it is said", cr && made.x.length === x0 + 1 && made.linkedin.length === c0 + 1 && cr.status === "published" && /X's answer was lost/.test(cr.error), [cr, made.x.length - x0, made.linkedin.length - c0]);
await stop("SIGTERM"); await start(KEYS); await sleep(900); ok("another restart sends nothing", made.x.length === x0 + 1 && made.linkedin.length === c0 + 1); ok("the journal is emptied", fs.statSync(D + "/data/posts388.log").size === 0);

// ---- connecting
const con = async (p) => { const r = await fetch(`${B}/v1/oauth/${p}/start`, { redirect: "manual" }), to = new URL(r.headers.get("location")); const t = await (await fetch(`${B}/v1/oauth/${p}/callback?code=c&state=${to.searchParams.get("state")}`)).text(); return [to, t]; };
const cx = await con("x"), cl = await con("linkedin"), cs = await con("snapchat"); await until(() => db().users.local.accounts.snapchat.profileId);
ok("connect X (PKCE, media.write, offline), LinkedIn (who it is), Snapchat (its profile)", [cx, cl, cs].every((c) => /✓ Connected/.test(c[1])) && /media\.write/.test(cx[0].searchParams.get("scope")) && /offline\.access/.test(cx[0].searchParams.get("scope")) && cx[0].searchParams.get("code_challenge_method") === "S256" && cl[0].searchParams.get("scope") === "openid profile w_member_social" && db().users.local.accounts.linkedin.personId === "abCdEf" && cs[0].searchParams.get("scope") === "snapchat-profile-api" && db().users.local.accounts.snapchat.profileId === "prof-1", [cx[1], cl[1], cs[1]]);
ok("no token in the server's log", !/TOK-/.test(out), out.match(/.{40}TOK-.{10}/)?.[0]);
await stop("SIGKILL"); srvUp.closeAllConnections(); srvUp.close(); process.chdir(ROOT); fs.rmSync(D, { recursive: true, force: true });
console.log(bad ? `v388 social: ${bad} failed` : "v388 social: PASS"); process.exit(bad ? 1 : 0);
