// v388: SceneForge — the motion studio (scene-forge-studio/, its own folder and packages) inside the site.
//  · /forge/ serves its page (built into public/forge: `pnpm --filter @forge/web-studio build:site`). It works alone: editing, 3D and
//    the export in the browser need no server.
//  · /forge-api/* → its server (the orchestrator, FORGE_API_URL). The customer is signed in HERE; the request goes on with their account
//    id signed (HMAC-SHA256, FORGE_PROXY_SECRET), and whatever sign-in or x-forge-* header the browser sent is dropped.
//  · not set up → 503 {code:"off"}; nothing is pretended.
import crypto from "crypto"; import http from "http"; import https from "https"; import net from "net"; import path from "path"; import fs from "fs"; import express from "express";
const setup = () => { const secret = process.env.FORGE_PROXY_SECRET || ""; if (!process.env.FORGE_API_URL || secret.length < 32) return null; try { const u = new URL(process.env.FORGE_API_URL); return /^https?:$/.test(u.protocol) ? { u, secret } : null; } catch { return null; } };
const OFF = { error: "The motion studio's server is not set up.", errorAr: "خادم استوديو الموشن غير مُعدّ.", code: "off" };
export const signForge = (secret, user, t, role = "") => crypto.createHmac("sha256", secret).update(`forge-proxy-v1\n${user}\n${t}\n${role}`).digest("hex");
const HOP = new Set(["authorization", "cookie", "connection", "keep-alive", "te", "trailer", "upgrade", "proxy-authorization", "x-dev-user"]);

export function proxyForge388(app, { requireUser, isOwner }) {
  const pass = (req, res) => {
    const c = setup(); if (!c) return res.status(503).json(OFF); const { u, secret } = c, headers = {};
    for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k) && !k.startsWith("x-forge-") && !k.startsWith("x-forwarded-")) headers[k] = v;
    Object.assign(headers, { host: u.host, "x-forwarded-host": req.headers.host || "", "x-forwarded-proto": req.protocol, "x-forwarded-for": req.ip });
    if (req.user) { const id = String(req.user.uid), t = Math.floor(Date.now() / 1000), role = isOwner(req.user) ? "admin" : ""; Object.assign(headers, { "x-forge-user": id, "x-forge-timestamp": String(t), "x-forge-signature": signForge(secret, id, t, role) }, role ? { "x-forge-role": role } : {}); }
    const up = (u.protocol === "https:" ? https : http).request({ protocol: u.protocol, hostname: u.hostname, port: u.port || undefined, method: req.method, path: u.pathname.replace(/\/$/, "") + req.url, headers }, (r) => {
      const h = { ...r.headers }; for (const k of Object.keys(h)) if (k.startsWith("access-control-") || k === "connection") delete h[k]; res.writeHead(r.statusCode || 502, h); r.pipe(res); r.on("error", () => res.destroy());
    });
    up.setTimeout(15 * 60_000, () => up.destroy(new Error("no answer"))); up.on("error", () => { if (!res.headersSent) res.status(502).json({ error: "The motion studio's server is not answering.", errorAr: "خادم استوديو الموشن لا يجيب.", code: "down" }); else res.destroy(); });
    res.on("close", () => { if (!res.writableFinished) up.destroy(); }); req.pipe(up);
  };
  app.use("/forge-api", (req, res, next) => {
    if (!setup()) return res.status(503).json(OFF); const p = req.path;
    if (req.method === "GET" && p === "/health") return pass(req, res);
    // a file's signed link carries its own proof (the server checks it): a <video> can't send a sign-in
    if (["GET", "HEAD"].includes(req.method) && req.query.sig && /^\/v1\/(jobs\/[^/]+\/files|projects\/[^/]+\/assets)\/[^/]+$/.test(p)) return pass(req, res);
    // its own keys, credit grants and agents' door stay on the server itself, never through the site
    if (!p.startsWith("/v1/") || /^\/v1\/(keys|credits\/(grant|reconcile))(\/|$)/.test(p)) return res.status(404).json({ error: "There is nothing at this address." });
    requireUser(req, res, () => pass(req, res)); void next;
  });
  const dir = path.resolve("public/forge");
  app.use((req, res, next) => (req.method === "GET" && req.path === "/forge" ? res.redirect(301, "/forge/" + (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "")) : next()));
  app.use("/forge/assets", (_req, res, next) => { res.set("Cache-Control", "public, max-age=31536000, immutable"); next(); }, express.static(path.join(dir, "assets"), { fallthrough: false, index: false }));
  app.get(["/forge/", "/forge/index.html", "/forge/pair"], (_req, res) => { const f = path.join(dir, "index.html"); if (!fs.existsSync(f)) return res.status(404).end(); res.set("Cache-Control", "no-cache"); res.sendFile(f); });
}
/** The phone's link (WebSocket) passes through as it is: the room's own code or token is its proof. */
export function proxyForgeUpgrade388(server) {
  server.on("upgrade", (req, sock, head) => {
    if (!String(req.url || "").startsWith("/forge-api/v1/pair/ws?")) return; const c = setup(); if (!c || c.u.protocol !== "http:") return sock.destroy(); const { u } = c;
    const up = net.connect(+(u.port || 80), u.hostname, () => { const l = [`GET ${u.pathname.replace(/\/$/, "")}${req.url.slice("/forge-api".length)} HTTP/1.1`]; for (let i = 0; i < req.rawHeaders.length; i += 2) { const k = req.rawHeaders[i].toLowerCase(); if (k === "host") l.push("Host: " + u.host); else if (!k.startsWith("x-forge-") && k !== "cookie" && k !== "authorization") l.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`); } up.write(l.join("\r\n") + "\r\n\r\n"); if (head?.length) up.write(head); up.pipe(sock); sock.pipe(up); });
    up.on("error", () => sock.destroy()); sock.on("error", () => up.destroy()); up.on("close", () => sock.destroy()); sock.on("close", () => up.destroy());
  });
}
