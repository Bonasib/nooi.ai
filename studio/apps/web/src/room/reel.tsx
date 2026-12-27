// (v380) Icons that are little films. The server packs a group's clips into ONE silent grid video (lib/examples365.js); one hidden
// video plays it and every tile paints its own cell, so twenty moving tiles cost one video. Nothing moves with reduced motion, off
// the screen or in a hidden tab; until the film is there the tile shows its drawing.
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { api } from "../api";
import { slow383 } from "../net383";
interface Sheet { src?: string; poster?: string; cols: number; rows: number; w: number; h: number; keys: string[] }
let sheets: Promise<Record<string, Sheet>> | null = null; const get = () => (sheets = sheets || api.req<Record<string, Sheet>>("/v1/examples365").catch((): Record<string, Sheet> => ({})));
type Cell = { c: HTMLCanvasElement; i: number }; const films = new Map<string, { v: HTMLVideoElement; s: Sheet; cells: Set<Cell>; raf: number; last: number }>();
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function film(k: string, s: Sheet) {
  let f = films.get(k); if (f) return f; const v = document.createElement("video"); v.muted = true; v.loop = true; v.playsInline = true; const still = slow383() && !!s.poster; v.preload = still ? "none" : "auto"; if (!still) v.src = s.src!; const pic = s.poster ? new Image() : null; if (pic) pic.src = s.poster!;   /* (v383) the still of the grid first; on a slow connection only that */ f = { v, s, cells: new Set(), raf: 0, last: -1 }; films.set(k, f); const F = f;
  const paint = () => { const from = v.readyState >= 2 ? v : pic?.complete && pic.naturalWidth ? pic : null; if (!from) return; const W = (from === v ? v.videoWidth : pic!.naturalWidth) / s.cols, H = (from === v ? v.videoHeight : pic!.naturalHeight) / s.rows; for (const x of F.cells) { const g = x.c.getContext("2d"); if (!g) continue; const cw = Math.max(160, Math.min(Math.round(W), Math.ceil((x.c.clientWidth * Math.min(2, devicePixelRatio || 1)) / 40) * 40)); if (x.c.width !== cw) { x.c.width = cw; x.c.height = Math.round((cw * H) / W); } g.imageSmoothingQuality = "high"; g.drawImage(from, (x.i % s.cols) * W, Math.floor(x.i / s.cols) * H, W, H, 0, 0, x.c.width, x.c.height); x.c.dataset.on = "1"; } };
  const step = () => { F.raf = 0; if (!F.cells.size || document.hidden) { v.pause(); return; } if (v.currentTime !== F.last) { F.last = v.currentTime; paint(); } F.raf = requestAnimationFrame(step); };
  const go = () => { if (F.cells.size && !document.hidden) { if (v.readyState < 2 || calm()) paint(); if (calm() || still) return; void v.play().catch(() => undefined); if (!F.raf) F.raf = requestAnimationFrame(step); } };
  v.onloadeddata = () => { paint(); go(); }; if (pic) pic.onload = () => paint(); document.addEventListener("visibilitychange", go); (F as unknown as { go: () => void }).go = go; return F;
}
/** one moving tile: cell `id` of the group `of`; children = the drawing shown until then (and when there is no film) */
export function Reel({ of, id, children }: { of: string; id: string; children?: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null); const [on, setOn] = useState(false);
  useEffect(() => { let cell: Cell | null = null, f: ReturnType<typeof film> | null = null, io: IntersectionObserver | null = null, live = true;
    const start = (n: number) => void get().then((all) => { if (live && !all[of] && n < 5) { setTimeout(() => { sheets = null; start(n + 1); }, 4000); return; }   // (v383) the server is still packing them (just updated)
      const s = all[of], i = s?.keys?.indexOf(id) ?? -1; if (!live || !s?.src || i < 0 || !ref.current) return; setOn(true); f = film(of, s); cell = { c: ref.current, i };
      io = new IntersectionObserver((e) => { if (!cell || !f) return; if (e[0].isIntersecting) { f.cells.add(cell); f.last = -1; (f as unknown as { go: () => void }).go(); } else f.cells.delete(cell); }); io.observe(ref.current); }); start(0);
    return () => { live = false; io?.disconnect(); if (cell && f) f.cells.delete(cell); }; }, [of, id]);
  return <span className={"reel" + (on ? " film" : "")} aria-hidden="true">{children}<canvas ref={ref} /></span>;
}
