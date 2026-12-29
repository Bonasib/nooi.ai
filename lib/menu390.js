// v390: a film for the menu tools that have no single clip of their own. The film shows how the tool works: nooi's real clips
// (lib/ex365.json) play in their places and lib/menu390/<view>.webm — see-through, drawn once by scripts/menu390/make.py — lies over them.
// place = [field, option, [middle x, middle y, width] of the crop, [x, y, w, h] in the 360×270 film, "still" = one picture only, the second it starts at]
import path from "path";
import { fileURLToPath } from "url";
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "menu390");
export const FILMS390 = {
  explore: { still: .5, clips: [["type", "ad", [.5, .45, .6], [10, 24, 108, 222]], ["type", "trailer", [.5, .55, .6], [126, 24, 108, 222]], ["type", "food", [.5, .5, .6], [242, 24, 108, 222]]] },
  discover: { still: .3, clips: [["genre", "musical", [.5, .45, 1], [10, 10, 166, 148]], ["genre", "western", [.52, .4, .9], [10, 166, 166, 94], 0, 1.8], ["genre", "scifi", [.5, .38, .8], [184, 10, 166, 94]], ["type", "reel", [.5, .42, 1], [184, 112, 166, 148]]] },
  community204: { still: .5, clips: [["type", "music", [.47, .42, .8], [124, 16, 112, 150]], ["genre", "scifi", [.5, .42, .7], [12, 62, 104, 124]], ["style", "anim3d", [.5, .4, .8], [244, 82, 104, 118]]] },
  recipes: { still: 3, clips: [["type", "reel", [.5, .45, .7], [8, 44, 108, 160], "still"], ["type", "reel", [.5, .45, .7], [126, 44, 108, 160]], ["type", "reel", [.5, .45, .7], [244, 44, 108, 160]]] },
  board347: { still: 3, clips: [["genre", "western", [.52, .42, .8], [20, 24, 142, 106], "still", 2], ["lightk", "warm", [.5, .42, .8], [194, 24, 146, 82], "still"], ["type", "product", [.5, .5, .8], [20, 160, 142, 88], "still"], ["style", "watercolor", [.5, .45, .9], [194, 134, 146, 84], "still"]] },
  voice: { still: .4, clips: [["type", "avatar", [.5, .42, .95], [0, 0, 360, 270]]] },
  subs: { still: 1.5, clips: [["type", "doc", [.5, .45, .9], [0, 0, 360, 270]]] },
  board: { still: .5, clips: [["shot", "xwide", [.5, .5, .8], [14, 12, 160, 102]], ["shot", "full", [.5, .45, .8], [186, 12, 160, 102]], ["shot", "medium", [.5, .42, .9], [14, 140, 160, 102]], ["shot", "close", [.48, .45, 1], [186, 140, 160, 102]]] },
  hooks: { still: 1, clips: [["genre", "comedy", [.45, .4, .85], [0, 0, 360, 270]]] },
  plan: { still: 3, clips: [["type", "food", [.5, .5, .9], [13, 33, 80, 72]], ["type", "product", [.5, .5, .8], [183, 33, 80, 72]], ["type", "reel", [.5, .42, .8], [98, 110, 80, 72]], ["type", "realestate", [.5, .4, .9], [268, 110, 80, 72]], ["type", "ad", [.5, .45, .8], [183, 187, 80, 72]]] },
  calendar: { still: 3, clips: [["type", "ad", [.5, .45, .62], [18, 20, 142, 230]]] },
  vss: { still: 2, clips: [["genre", "action", [.5, .5, 1], [0, 0, 360, 270]]] },
};
export const over390 = (view) => path.join(DIR, view + ".webm");
/** ffmpeg arguments: the clips in their places, the drawing over them */
export function film390(view, files, out, SEC = 4) {
  const { clips } = FILMS390[view], f = [`color=c=0x14161b:s=360x270:r=24:d=${SEC}[b0]`], ins = files.flatMap((x) => ["-i", x]);
  clips.forEach(([, , [cx, cy, cw], [x, y, w, h], still, from = 0], i) => {
    const W = `min(iw*${cw},ih*${w}/${h})`, H = `${W}*${h}/${w}`;
    f.push(`[${i}:v]${from ? `trim=start=${from},setpts=PTS-STARTPTS,` : ""}${still ? "trim=end_frame=1," : ""}fps=24,crop=w='${W}':h='${H}':x='max(0,min(iw-ow,iw*${cx}-ow/2))':y='max(0,min(ih-oh,ih*${cy}-oh/2))',scale=${w}:${h}:flags=lanczos,setsar=1,tpad=stop_mode=clone:stop_duration=${SEC},trim=duration=${SEC},setpts=PTS-STARTPTS[c${i}]`, `[b${i}][c${i}]overlay=${x}:${y}[b${i + 1}]`);
  });
  f.push(`[${clips.length}:v]format=yuva420p,setpts=PTS-STARTPTS[o]`, `[b${clips.length}][o]overlay=0:0:format=auto,format=yuv420p[v]`);
  return [...ins, "-c:v", "libvpx-vp9", "-i", over390(view), "-filter_complex", f.join(";"), "-map", "[v]", "-an", "-t", String(SEC), "-c:v", "libx264", "-preset", "medium", "-crf", "25", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out];
}
