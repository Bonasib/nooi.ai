// A phone as the camera of the 3D view. The page asks for a room (POST /v1/pair, signed in) and opens `ws`; the phone opens /pair?code=…
// and joins with the code — six letters, ten minutes, one phone. Only one kind of message goes through, one way: phone → page,
//   {type:"pose", quaternion:[x,y,z,w], position?:[x,y,z]}
// From the server: {type:"joined", resume} to the phone (its way back after a lost connection) · {type:"phone", connected} to the page.
// Rooms live in this process's memory: with several API processes, the site in front must send a room's two ends to the same one.
import crypto from "node:crypto"; import type { IncomingMessage } from "node:http"; import type { Duplex } from "node:stream"; import { WebSocketServer, type WebSocket } from "ws"; import { z } from "zod"; import type { Config } from "./config.ts"; import { HttpError } from "./errors.ts"; import type { Log } from "./log.ts";
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ", Q = z.number().min(-1.001).max(1.001), At = z.number().min(-1e4).max(1e4);
export const Pose = z.strictObject({ type: z.literal("pose"), quaternion: z.tuple([Q, Q, Q, Q]).refine((q) => Math.abs(Math.hypot(...q) - 1) < 0.05, "not a rotation"), position: z.tuple([At, At, At]).optional() });
interface Room { account: string; code: string | null; codeUntil: number; desk: string; resume: string | null; page: WebSocket | null; phone: WebSocket | null; last: number }
const token = () => crypto.randomBytes(24).toString("base64url");
export class Pairs {
  readonly rooms = new Set<Room>(); private wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false }); private wrong = new Map<string, { n: number; until: number }>(); private timer: NodeJS.Timeout; private live = new WeakSet<WebSocket>();
  constructor(private cfg: Pick<Config, "publicUrl" | "origins">, private log: Log, private o = { codeMs: 600_000, idleMs: 1_800_000, tickMs: 15_000 }) { this.timer = setInterval(() => this.tick(), o.tickMs); this.timer.unref(); }
  open(account: string, base: string) {
    const mine = [...this.rooms].filter((r) => r.account === account); while (mine.length >= 3) this.end(mine.shift()!, "a newer room was opened"); if (this.rooms.size >= 1000) throw new HttpError(503, "busy", "Too many phones are connected right now.");
    let code: string; do code = Array.from({ length: 6 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(""); while ([...this.rooms].some((r) => r.code === code)); const now = Date.now(), room: Room = { account, code, codeUntil: now + this.o.codeMs, desk: token(), resume: null, page: null, phone: null, last: now }; this.rooms.add(room);
    const far = !/^https?:\/\/(localhost|127\.|\[::1\])/.test(base); return { code, url: `${base}/pair?code=${code}`, ws: `/v1/pair/ws?desk=${room.desk}`, expiresAt: room.codeUntil, ...(far && base.startsWith("https:") ? {} : { note: far ? "Phones only give their movement to an https:// page: put the studio behind HTTPS (FORGE_PAGE_URL)." : "This address works on this computer only. For a phone, set FORGE_PAGE_URL to an https:// address it can open." }) };
  }
  /** Browsers always say which page a WebSocket comes from: only our own. */
  private ours(req: IncomingMessage) { const o = req.headers.origin; if (typeof o !== "string") return false; try { const u = new URL(o); return u.host === req.headers.host || [this.cfg.publicUrl, ...this.cfg.origins].some((x) => x && new URL(x).origin === u.origin); } catch { return false; } }
  readonly upgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const no = (status: string) => { socket.on("error", () => {}); socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); }; let u: URL; try { u = new URL(req.url ?? "", "http://x"); } catch { return no("400 Bad Request"); } if (u.pathname !== "/v1/pair/ws") return no("404 Not Found"); if (!this.ours(req)) return no("403 Forbidden");
    const ip = req.socket.remoteAddress ?? "", now = Date.now(); for (const who of [ip, "*"]) { const w = this.wrong.get(who); if (w && w.until > now && w.n >= (who === "*" ? 600 : 60)) return no("429 Too Many Requests"); }
    const q = (k: string) => u.searchParams.get(k) ?? "", find = (f: (r: Room) => boolean) => [...this.rooms].find(f), desk = q("desk"), resume = q("resume"), code = q("code").toUpperCase(); let room: Room | undefined, page = false;
    if (desk) { room = find((r) => r.desk === desk); page = true; } else if (resume) room = find((r) => r.resume === resume); else if (/^[A-Z]{6}$/.test(code)) { room = find((r) => r.code === code && r.codeUntil > now); if (room) room.code = null; }
    if (!room) { for (const who of [ip, "*"]) { const w = this.wrong.get(who); this.wrong.set(who, w && w.until > now ? { n: w.n + 1, until: w.until } : { n: 1, until: now + 60_000 }); } return no("404 Not Found"); }
    const r = room; this.wss.handleUpgrade(req, socket, head, (ws) => this.join(r, ws, page));
  };
  private join(r: Room, ws: WebSocket, page: boolean) {
    const side = page ? "page" : "phone", old = r[side]; r[side] = ws; r.last = Date.now(); old?.close(4001, "opened again elsewhere"); this.live.add(ws); ws.on("pong", () => this.live.add(ws)); ws.on("error", () => {});
    const send = (to: WebSocket | null, m: object) => { if (to?.readyState === to?.OPEN) to?.send(JSON.stringify(m)); }; if (page) send(ws, { type: "phone", connected: !!r.phone }); else { r.resume = token(); send(ws, { type: "joined", resume: r.resume }); send(r.page, { type: "phone", connected: true }); }
    let from = Date.now(), n = 0, bad = 0;
    ws.on("message", (data, binary) => {
      const now = Date.now(); if (now - from >= 1000) { from = now; n = 0; } n++; if (n > 600) return ws.close(4008, "too many messages"); if (page) return; if (n > 60) return;   // (more than 60 a second: the rest is dropped)
      let p; try { p = binary ? null : Pose.safeParse(JSON.parse(data.toString())); } catch { p = null; } if (!p?.success) { if (++bad >= 10) ws.close(4000, "not a pose"); return; } r.last = now; if (r.page && r.page.bufferedAmount < 65_536) send(r.page, p.data);
    });
    ws.on("close", () => { if (r[side] !== ws) return; r[side] = null; if (!page) send(r.page, { type: "phone", connected: false }); });
  }
  private end(r: Room, why: string) { this.rooms.delete(r); r.page?.close(4002, why); r.phone?.close(4002, why); }
  private tick() { const now = Date.now(); for (const [k, w] of this.wrong) if (w.until < now) this.wrong.delete(k); for (const r of [...this.rooms]) { if (now - r.last > this.o.idleMs || (!r.page && !r.phone && r.codeUntil < now && now - r.last > 60_000)) { this.end(r, "nothing moved for a long time"); continue; } for (const ws of [r.page, r.phone]) if (ws) { if (!this.live.has(ws)) ws.terminate(); else { this.live.delete(ws); ws.ping(); } } } }
  close() { clearInterval(this.timer); for (const r of [...this.rooms]) this.end(r, "the server stops"); for (const ws of this.wss.clients) ws.terminate(); this.wss.close(); }
}
