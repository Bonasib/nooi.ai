// (v360) Timecode from whole frames. A time is turned into a frame number once (floor with a small tolerance, so 74 frames
// stored as 3.083333 s read as frame 74, not 73) and the frame number is split into minutes : seconds : frames. The end of a
// timeline is exclusive: 928 frames at 24 fps read 00:38:16 — the frame that would come next, never 00:38:17 or 00:38:20.
// Rates like 29.97 count frames at the real rate and split them by the nominal 30 (non-drop-frame).
export const frameOf = (s: number, fps: number) => Math.max(0, Math.floor(s * fps + 1e-3));
export function tc360(s: number, fps = 30): string {
  const f = frameOf(s, fps), base = Math.max(1, Math.round(fps)); const sec = Math.floor(f / base), ff = f % base;
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return (h ? two(h) + ":" : "") + two(m) + ":" + two(x) + ":" + two(ff);
}
