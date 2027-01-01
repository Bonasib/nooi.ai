// Takes a film apart away from the page: every thing on it followed from its first picture to its last, put in order, and what no shape can say
// painted out of strokes. The work itself is `Apart` of the engine; this only carries pictures to it and answers back.
import { Apart, type Painting, type Pic } from "@forge/motion-engine/painter";
let W = 0, H = 0, A: Apart; const out = self as unknown as { postMessage: (m: unknown, t?: Transferable[]) => void }, pic = (b: ArrayBuffer): Pic => ({ w: W, h: H, d: new Uint8ClampedArray(b) });
type Ask = { start?: { w: number; h: number; fps: number; live?: boolean }; pic?: ArrayBuffer; seen?: boolean; who?: { f: number; m: Uint8Array | null }; ready?: boolean; paint?: { f: number; pic: ArrayBuffer }; files?: boolean; judge?: { f: number; film: ArrayBuffer; drawn: ArrayBuffer }; drop?: boolean; beside?: { f: number; film: ArrayBuffer; drawn: ArrayBuffer }; rest?: boolean };
const reads = () => A.shots.map((s) => s.read);
self.onmessage = async (ev: MessageEvent<Ask>) => { const m = ev.data; try {
  if (m.start) { W = m.start.w; H = m.start.h; A = new Apart(W, H, m.start.fps, m.start.live); return; }
  if (m.pic) return out.postMessage(A.look(pic(m.pic)));
  if (m.seen) return out.postMessage({ shots: A.seen() });
  if (m.who) { if (m.who.m) A.who(m.who.f, m.who.m); return out.postMessage({ ok: true }); }
  if (m.ready) { const need = A.ready(); return out.postMessage({ reads: reads(), need }); }
  if (m.paint) { A.paint(m.paint.f, pic(m.paint.pic)); return out.postMessage({ ok: true }); }
  if (m.files) { const files: Painting[] = await A.files(); return out.postMessage({ files }, files.map((q) => q.file.buffer as ArrayBuffer)); }
  if (m.judge) { A.judge(m.judge.f, pic(m.judge.film), pic(m.judge.drawn)); return out.postMessage({ ok: true }); }
  if (m.drop) { const changed = A.drop(); return out.postMessage({ changed, reads: reads() }); }
  if (m.beside) { A.beside(m.beside.f, pic(m.beside.film), pic(m.beside.drawn)); return out.postMessage({ ok: true }); }
  if (m.rest) { const need = A.rest(); return out.postMessage({ reads: reads(), need, tally: A.tally() }); }
} catch (x) { out.postMessage({ wrong: (x as Error).message }); } };
