// (v360) The exact length of a video (its number of frames and their rate) and of a sound (its number of samples at its own rate),
// read from the file itself. A WebM keeps whole milliseconds, so a 2-frame shot at 24 fps reads 0.084 s from its header; counted
// in frames it is 2 / 24 = 0.083333 s, and 46 shots then end on frame 928, not a few frames later. A WAV whose header the importer
// didn't understand had no length at all and was put on the timeline as a 4-second placeholder — now its samples are counted.
import { ALL_FORMATS, BlobSource, EncodedPacketSink, Input, UrlSource } from "mediabunny";
import type { Asset } from "@nooi/editor-core";
import { fileOf } from "../media/library";
import { at } from "../site";

const RATES = [24000 / 1001, 24, 25, 30000 / 1001, 30, 48, 50, 60000 / 1001, 60, 100, 120000 / 1001, 120];
/** a measured frame rate snapped to the closest usual one (within 0.6 %), else kept as measured */
export const snapRate = (r: number) => { let best = 0, d = 1; for (const x of RATES) { const k = Math.abs(r - x) / x; if (k < d) { d = k; best = x; } } return d < 0.006 ? best : Math.round(r * 1000) / 1000; };

/** the frame rate from n frames whose first and last start `span` seconds apart. Times kept in whole milliseconds can't tell 24
 *  from 23.976 over a short shot, so every usual rate that fits the times (within a millisecond at each end) counts, and among
 *  those the project's own rate wins, then a whole number, then the closest */
export function rateOf(n: number, span: number, avg: number, project?: number): number {
  if (n < 2 || !(span > 0)) return project || snapRate(avg || 30);
  const fits = RATES.filter((r) => Math.abs((n - 1) / r - span) <= 0.0015 + 1e-6);
  if (fits.length) { if (project && fits.some((r) => Math.abs(r - project) < 1e-3)) return project; const whole = fits.find((r) => Number.isInteger(r)); return whole ?? fits.sort((a, b) => Math.abs((n - 1) / a - span) - Math.abs((n - 1) / b - span))[0]; }
  return snapRate((n - 1) / span);
}
async function bytesOf(a: Asset): Promise<Blob | null> {
  if (a.src?.startsWith("local:")) { try { return (await fileOf(a)) || null; } catch { return null; } }
  if (!a.src) return null;
  try { const r = await fetch(at(a.src)); return r.ok ? await r.blob() : null; } catch { return null; }
}
/** what is exact about this file, or `{ unreadable }` with the reason when it can't be read at all */
export async function exactOf(a: Asset, projFps?: number): Promise<Partial<Asset> & { unreadable?: string } | null> {
  if (a.kind !== "video" && a.kind !== "audio") return null;
  const b = await bytesOf(a); if (!b) return { unreadable: "missing" };
  if (!b.size) return { unreadable: "empty" };
  const out: Partial<Asset> = {};
  try {
    const inp = new Input({ source: a.src?.startsWith("local:") ? new BlobSource(b) : new UrlSource(at(a.src)), formats: ALL_FORMATS });
    if (a.kind === "video") {
      const vt = await inp.getPrimaryVideoTrack();
      if (vt) { const st = await vt.computePacketStats(); const n = st.packetCount;
        let span = 0; try { const sink = new EncodedPacketSink(vt); const f0 = await sink.getFirstPacket(), f1 = await sink.getPacket(1e9); if (f0 && f1) span = f1.timestamp - f0.timestamp; } catch { /* */ }
        const fps = rateOf(n, span, st.averagePacketRate, projFps);
        if (n > 0 && fps > 0) { out.frames = n; out.fps = fps; out.duration = n / fps; } }
    }
  } catch { /* not a container mediabunny reads: the sound below may still be read */ }
  if (a.kind === "audio" || (a.kind === "video" && a.hasAudio !== false && !out.frames)) {
    try {
      const buf = await b.arrayBuffer(); const head = new DataView(buf.slice(0, 64));
      // a WAV's own rate from its header (also WAVE_FORMAT_EXTENSIBLE and 24/32-bit, which some importers miss)
      let rate = 0; if (buf.byteLength > 44 && head.getUint32(0, false) === 0x52494646 && head.getUint32(8, false) === 0x57415645) rate = head.getUint32(24, true);
      const ctx = new OfflineAudioContext(1, 1, rate >= 8000 && rate <= 192000 ? rate : 48000);
      const ab = await ctx.decodeAudioData(buf);
      if (a.kind === "audio") { out.samples = ab.length; out.rate = ab.sampleRate; out.duration = ab.length / ab.sampleRate; out.channels = ab.numberOfChannels; }
    } catch { if (a.kind === "audio") return { unreadable: "decode" }; }
  }
  return Object.keys(out).length ? out : a.kind === "video" ? { unreadable: "decode" } : null;
}
