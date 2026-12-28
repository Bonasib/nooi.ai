// A project → one FFmpeg command (CPU, no GPU): used by the render service on the VPS and by the desktop app's own FFmpeg.
// What it draws: media clips (trim, speed, reverse, freeze, crop, flip, scale/position/rotation, opacity, fades, exposure/contrast/
// saturation/temperature, .cube LUTs, mono/sepia/invert/blur/vignette), titles as pictures the editor drew (correct Arabic joining),
// nooi Motion graphics as videos the editor drew frame by frame (v228), colour keys and cut-outs see-through (v234),
// transitions as cross-fades at the cut, and the sound (volume, fades, speed, mute/solo, ducking by a fixed amount under voices).
// Keyframes are sampled at their values at the clip's start (animated keyframes, text animations and the other effects are drawn by
// the editor's own export — the server is the fallback when a device can't encode).
import { clipEnd, duration } from "./timeline";
import type { MediaClip, Project, TextClip } from "./schema";
import { diffScreen, keyOf, rgbOf, screenAmt, screenOf, type Key } from "./key";
/** (v325) the colour-difference key as FFmpeg filters (the same sums as the preview): the matte as grey, shrunk, softened, levelled */
function diffMask325(k: Key): string[] {
  const sc = diffScreen(k) as 1 | 2, [kr, kg, kb] = rgbOf(k.color), ks = Math.max(0.04, screenAmt(sc, kr, kg, kb)), lo = k.sim * 2, w = Math.max(0.02, k.soft * 4);
  const A = sc === 1 ? "(g(X,Y)-max(r(X,Y),b(X,Y)))" : "(b(X,Y)-max(r(X,Y),g(X,Y)))", f = (v: number) => (+v.toFixed(4)).toString();
  const e = `255*clip(((1-${A}/(255*${f(ks)}))-${f(lo)})/${f(w)},0,1)`, cb = k.clipB || 0, cw = k.clipW ?? 1;
  const out = ["format=gbrp", `geq=r='${e}':g='${e}':b='${e}'`, "format=gray"];
  for (let i = 0; i < Math.round((k.choke || 0) * 2); i++) out.push("erosion");
  if ((k.edge || 0) > 0.02) out.push(`gblur=sigma=${f(0.6 + (k.edge || 0) * 1.6)}`);
  if (cb > 0 || cw < 1) out.push(`lut=c0='clip((val-${f(cb * 255)})*255/${f(Math.max(2.55, (cw - cb) * 255))},0,255)'`);
  return out;
}

// motions: a nooi Motion graphic drawn by the editor frame by frame into a video with its colour on top (over black) and its
// transparency as grey below it (any codec carries it); here the two halves become one see-through layer again
export interface RenderInput { project: Project; media: Record<string, string>; texts?: Record<string, string>; luts?: Record<string, string>; motions?: Record<string, string>;
  out: string; format: "mp4" | "webm" | "mov" | "gif" | "mp3" | "wav"; width: number; height: number; fps: number; quality?: "high" | "medium" | "low"; range?: [number, number];
  codec?: string | null }   // (v355) cinema codecs: prores422hq · prores4444 · prores422lt · dnxhrhq · dnxhr444 · hevc · hevc10
export interface Compiled { args: string[]; seconds: number; inputs: string[] }

const n = (x: number, d = 4) => String(Math.round(x * 10 ** d) / 10 ** d);
const even = (x: number) => Math.max(2, Math.round(x / 2) * 2);
function atempo(s: number): string { const out: string[] = []; let r = s; while (r > 2) { out.push("atempo=2"); r /= 2; } while (r < 0.5) { out.push("atempo=0.5"); r /= 0.5; } out.push("atempo=" + n(r)); return out.join(","); }

export function compile(R: RenderInput): Compiled {
  const p = R.project, [t0, t1] = R.range || [0, duration(p)], secs = Math.max(0.1, t1 - t0), W = even(R.width), H = even(R.height), fpsN = R.fps, fps = fpsRational(R.fps);
  const args: string[] = ["-y", "-hide_banner", "-loglevel", "error", "-nostdin"]; const inputs: string[] = []; const fv: string[] = []; const fa: string[] = [];
  const input = (path: string, pre: string[] = []) => { args.push(...pre, "-i", path); inputs.push(path); return inputs.length - 1; };
  const bg = p.background && /^#[0-9a-f]{6}$/i.test(p.background) ? p.background.slice(1) : "000000";
  fv.push(`color=c=0x${bg}:s=${W}x${H}:r=${fps}:d=${n(secs)}[base0]`);
  let base = "base0", k = 0;
  const solo = p.tracks.some((t) => t.solo);
  const voices = p.ducking.enabled ? p.tracks.filter((t) => p.ducking.voiceTracks.includes(t.id)).flatMap((t) => t.clips.map((c) => [c.start, clipEnd(c)] as [number, number])) : [];
  // pictures: the bottom track first
  for (let ti = p.tracks.length - 1; ti >= 0; ti--) {
    const tr = p.tracks[ti]; if (tr.hidden || tr.kind === "audio") continue;
    for (const c of tr.clips) {
      const s0 = Math.max(c.start, t0), s1 = Math.min(clipEnd(c), t1); if (s1 <= s0) continue;
      const trIn = p.transitions.find((x) => x.b === c.id), trOut = p.transitions.find((x) => x.a === c.id);
      const opacity = c.keyframes.opacity?.[0]?.v ?? c.opacity, scale = c.keyframes.scale?.[0]?.v ?? c.transform.scale, rot = c.keyframes.rotation?.[0]?.v ?? c.transform.rotation;
      const x = c.keyframes.x?.[0]?.v ?? c.transform.x, y = c.keyframes.y?.[0]?.v ?? c.transform.y;
      const lbl = "v" + k++; const chain: string[] = [];
      let src: number, from = "";
      if (c.type === "text" && (c as TextClip).motion) {
        const mv = R.motions?.[c.id]; if (!mv) continue;
        src = input(mv, ["-ss", n(Math.max(0, s0 - c.start)), "-t", n(s1 - s0 + 0.05)]); const mk = "m" + k;
        fv.push(`[${src}:v]split[${mk}a][${mk}b]`, `[${mk}a]crop=iw:ih/2:0:0,format=gbrp[${mk}c]`, `[${mk}b]crop=iw:ih/2:0:ih/2,format=gray[${mk}m]`);
        fv.push(`[${mk}c][${mk}m]alphamerge,unpremultiply=inplace=1[${mk}]`); from = `[${mk}]`;
        chain.push("setpts=PTS-STARTPTS", `fps=${fps}`, `scale=${W}:${H}`, "format=rgba");
        if (scale !== 1) chain.push(`scale=iw*${n(scale)}:ih*${n(scale)}`);
      } else if (c.type === "text") {
        const png = R.texts?.[c.id]; if (!png) continue;
        src = input(png, ["-loop", "1", "-framerate", String(fps), "-t", n(s1 - s0)]);
        chain.push(`scale=${W}:${H}`, "format=rgba");
        if (scale !== 1) chain.push(`scale=iw*${n(scale)}:ih*${n(scale)}`);
        const ti0 = Math.min((c as TextClip).animIn.dur, (s1 - s0) / 2), to0 = Math.min((c as TextClip).animOut.dur, (s1 - s0) / 2);
        if (ti0 > 0 && (c as TextClip).animIn.type !== "none") chain.push(`fade=t=in:st=0:d=${n(ti0)}:alpha=1`);
        if (to0 > 0 && (c as TextClip).animOut.type !== "none") chain.push(`fade=t=out:st=${n(s1 - s0 - to0)}:d=${n(to0)}:alpha=1`);
      } else {
        const m = c as MediaClip, a = p.assets[m.asset], path = R.media[m.asset]; if (!a || !path || a.kind === "audio") continue;
        const local0 = s0 - c.start, time: string[] = [], geom: string[] = [], colour: string[] = [];
        let inArgs: string[];
        if (a.kind === "image" || m.freeze != null) {
          src = input(path, inArgs = a.kind === "image" ? ["-loop", "1", "-framerate", String(fps), "-t", n(s1 - s0)] : ["-ss", n(m.freeze ?? 0), "-t", "0.1"]);
          if (m.freeze != null) time.push("trim=end_frame=1", `loop=loop=-1:size=1`, `trim=duration=${n(s1 - s0)}`, "setpts=N/(" + fps + ")/TB");
        } else {
          const srcA = m.reverse ? m.in + (m.dur - (s1 - c.start)) * m.speed : m.in + local0 * m.speed, len = (s1 - s0) * m.speed;
          src = input(path, inArgs = ["-ss", n(Math.max(0, srcA)), "-t", n(len + 0.05)]);
          if (m.reverse) time.push("reverse");
          time.push(`setpts=(PTS-STARTPTS)/${n(m.speed)}`, ...(m.choppy ? [`fps=${n(m.choppy)}`] : []), `fps=${fps}`);
        }
        const [cl, ct, cr, cb] = m.transform.crop; if (cl || ct || cr || cb) geom.push(`crop=iw*${n(1 - cl - cr)}:ih*${n(1 - ct - cb)}:iw*${n(cl)}:ih*${n(ct)}`);
        if (m.transform.flipH) geom.push("hflip"); if (m.transform.flipV) geom.push("vflip");
        geom.push(`scale=w='if(gt(iw/ih,${W}/${H}),${W},-2)':h='if(gt(iw/ih,${W}/${H}),-2,${H})'`);
        if (scale !== 1) geom.push(`scale=iw*${n(scale)}:-2`);
        const cc = m.color;
        if (cc.exposure || cc.contrast || cc.saturation) colour.push(`eq=brightness=${n(cc.exposure * 0.25)}:contrast=${n(1 + cc.contrast)}:saturation=${n(Math.max(0, 1 + cc.saturation))}`);
        if (cc.temperature) colour.push(`colortemperature=temperature=${Math.round(6500 - cc.temperature * 3000)}`);
        if (m.lut && R.luts?.[m.lut.asset]) colour.push(`lut3d=file='${R.luts[m.lut.asset].replace(/'/g, "")}'`);
        for (const e of m.effects) { if (!e.enabled) continue; const am = +(e.params.amount ?? 0.5);
          if (e.type === "mono") colour.push(`hue=s=${n(1 - am)}`); else if (e.type === "sepia") colour.push("colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131");
          else if (e.type === "invert") colour.push("negate"); else if (e.type === "blur") colour.push(`gblur=sigma=${n(am * 0.022 * Math.min(W, H))}`); else if (e.type === "vignette") colour.push(`vignette=angle=${n(0.3 + am * 0.6)}`);
          else if (e.type === "deblur") colour.push(`unsharp=3:3:${n(am * 1.1)}:3:3:0`, `unsharp=7:7:${n(am * 0.7)}:7:7:0`); }   // (v325) remove blur: fine + medium detail
        // (v234) a see-through part: a cut-out's mask (the bottom half), a colour key, or a picture's own transparency — made on a
        // copy of the picture beside the colour filters (which don't carry transparency), then joined back to it
        const key = keyOf(m), cut = a.alpha === "stacked" && a.kind === "video", own = a.kind === "image" && colour.length > 0;
        if (cut || key || own) {
          const mk = "k" + k;
          // (v280) the picture is placed (scaled) once, before the split: two scale filters on the branches gave ffmpeg 6 two
          // differently-timed inputs to alphamerge, and the whole render failed ("Error reinitializing filters")
          const pre = cut ? [] : geom, g2 = cut ? geom : [];
          fv.push(`[${src}:v]${[...time, ...pre, ...(own ? ["format=rgba"] : [])].join(",") || "null"},split[${mk}a][${mk}b]`);
          const spill = key && key.spill > 0 && screenOf(key.color) ? [`despill=type=${screenOf(key.color) === 1 ? "green" : "blue"}:mix=0.5:${screenOf(key.color) === 1 ? "green" : "blue"}=${n(-key.spill)}`] : [];
          fv.push(`[${mk}a]${[...(cut ? ["crop=iw:ih/2:0:0"] : []), ...g2, ...spill, ...colour, "format=rgba"].join(",")}[${mk}c]`);
          const mask = cut ?   // (a cut-out uses its own mask; a key on top of it is drawn by the editor's own export)
            ["crop=iw:ih/2:0:ih/2", ...g2, "format=gray"] : key && diffScreen(key) ? diffMask325(key) : key ? ["format=yuva444p", `chromakey=0x${key.color.slice(1).toUpperCase()}:${n(key.sim)}:${n(key.soft)}`, "alphaextract"] : ["alphaextract"];
          fv.push(`[${mk}b]${mask.join(",")}[${mk}m]`, `[${mk}c][${mk}m]alphamerge[${mk}]`); from = `[${mk}]`;
        } else {
          chain.push(...time, ...geom, ...colour, "format=rgba");
          // (v298) blurred background: the same picture from a second read of the file, enlarged to cover the frame, blurred and a little darker
          if (m.fillBg === "blur" && !rot) { const bs = input(path, inArgs), bl = "bg" + k;
            const crop = cl || ct || cr || cb ? [`crop=iw*${n(1 - cl - cr)}:ih*${n(1 - ct - cb)}:iw*${n(cl)}:ih*${n(ct)}`] : [];
            fv.push(`[${bs}:v]${[...time, ...crop, `scale=w='if(gt(iw/ih,${W}/${H}),-2,${Math.round(W * 1.08)})':h='if(gt(iw/ih,${W}/${H}),${Math.round(H * 1.08)},-2)'`, `crop=${W}:${H}`, `gblur=sigma=${n(0.044 * Math.min(W, H))}`, "eq=brightness=-0.045", "format=rgba", `setpts=PTS-STARTPTS+${n(s0 - t0)}/TB`].join(",")}[${bl}]`);
            const nb0 = "bgb" + k; fv.push(`[${base}][${bl}]overlay=x=0:y=0:eof_action=pass:enable='between(t,${n(s0 - t0)},${n(s1 - t0)})'[${nb0}]`); base = nb0; }
        }
        const fi = trIn ? trIn.dur / 2 : m.fadeIn, fo = trOut ? trOut.dur / 2 : m.fadeOut;
        // (v335) a transition through white or black dips the two pictures through that colour on the server too (the rest cross-fade)
        const dipIn = !from ? dip335(trIn?.type) : "", dipOut = !from ? dip335(trOut?.type) : "";
        if (fi > 0 && s0 === c.start) chain.push(`fade=t=in:st=0:d=${n(fi)}:alpha=${dipIn ? 0 : trIn || from ? 1 : 0}${dipIn ? ":color=" + dipIn : ""}`);
        if (fo > 0 && s1 === clipEnd(c)) chain.push(`fade=t=out:st=${n(s1 - s0 - fo)}:d=${n(fo)}:alpha=${dipOut ? 0 : trOut || from ? 1 : 0}${dipOut ? ":color=" + dipOut : ""}`);
      }
      if (rot) chain.push(`rotate=${n((rot * Math.PI) / 180)}:c=none:ow=rotw(${n((rot * Math.PI) / 180)}):oh=roth(${n((rot * Math.PI) / 180)})`);
      if (opacity < 1) chain.push(`colorchannelmixer=aa=${n(opacity)}`);
      chain.push(`setpts=PTS-STARTPTS+${n(s0 - t0)}/TB`);
      fv.push(`${from || `[${src}:v]`}${chain.join(",")}[${lbl}]`);
      const nb = "base" + k;
      fv.push(`[${base}][${lbl}]overlay=x=(W-w)/2+${n(x * W)}:y=(H-h)/2+${n(y * H)}:eof_action=pass:enable='between(t,${n(s0 - t0)},${n(s1 - t0)})'[${nb}]`);
      base = nb;
    }
  }
  // sound
  const sounds: string[] = []; let ak = 0;
  if (R.format !== "gif") for (const tr of p.tracks) {
    if (tr.kind === "text" || tr.muted || (solo && !tr.solo)) continue;
    for (const c of tr.clips) {
      if (c.type !== "media" || c.muted || c.freeze != null) continue; const a = p.assets[c.asset], path = R.media[c.asset]; if (!a || !path || a.kind === "image" || a.hasAudio === false) continue;
      const s0 = Math.max(c.start, t0), s1 = Math.min(clipEnd(c), t1); if (s1 <= s0) continue;
      const local0 = s0 - c.start, srcA = c.reverse ? c.in + (c.dur - (s1 - c.start)) * c.speed : c.in + local0 * c.speed;
      const idx = input(path, ["-ss", n(Math.max(0, srcA)), "-t", n((s1 - s0) * c.speed + 0.05)]);
      const ch: string[] = ["aresample=48000", "aformat=channel_layouts=stereo"]; if (c.reverse) ch.push("areverse");
      if (c.speed !== 1) ch.push(atempo(c.speed));
      let vol = c.keyframes.volume?.[0]?.v ?? c.volume; if (voices.length && !p.ducking.voiceTracks.includes(tr.id)) {
        const dk = voices.filter(([va, vb]) => vb > s0 && va < s1).map(([va, vb]) => `between(t,${n(Math.max(0, va - s0))},${n(vb - s0)})`).join("+");
        ch.push(`volume=${n(vol)}`); if (dk) ch.push(`volume='if(${dk},${n(1 - p.ducking.amount)},1)':eval=frame`); vol = 1;
      } else ch.push(`volume=${n(vol)}`);
      if (c.fadeIn > 0 && s0 === c.start) ch.push(`afade=t=in:st=0:d=${n(c.fadeIn)}`);
      if (c.fadeOut > 0 && s1 === clipEnd(c)) ch.push(`afade=t=out:st=${n(s1 - s0 - c.fadeOut)}:d=${n(c.fadeOut)}`);
      ch.push(`atrim=duration=${n(s1 - s0)}`, `adelay=${Math.round((s0 - t0) * 1000)}:all=1`);
      fa.push(`[${idx}:a]${ch.join(",")}[a${ak}]`); sounds.push(`[a${ak++}]`);
    }
  }
  const graph: string[] = [...(R.format === "mp3" || R.format === "wav" ? [] : fv)];
  const vout = R.format === "gif" ? "vgif" : "vout";
  if (R.format !== "mp3" && R.format !== "wav") {
    if (R.format === "gif") graph.push(...gifGraph(`[${base}]`, W, fpsN, vout));
    else graph.push(`[${base}]format=yuv420p[${vout}]`);
  }
  graph.push(...fa);
  if (sounds.length) graph.push(`${sounds.join("")}amix=inputs=${sounds.length}:duration=longest:normalize=0,apad,atrim=duration=${n(secs)}[aout]`);
  else if (R.format === "mp3" || R.format === "wav" || R.format !== "gif") { graph.push(`anullsrc=r=48000:cl=stereo,atrim=duration=${n(secs)}[aout]`); }
  args.push("-filter_complex", graph.join(";"));
  if (R.format === "gif") args.push("-map", `[${vout}]`);
  else if (R.format === "mp3" || R.format === "wav") args.push("-map", "[aout]");
  else args.push("-map", `[${vout}]`, "-map", "[aout]", "-r", String(fps));
  args.push(...outputArgs(R.format, R.quality, R.codec));
  args.push("-t", n(secs), R.out);
  return { args, seconds: secs, inputs };
}

/** the encoder's settings for a format and quality (or a cinema codec) — the same for a graph drawn by FFmpeg and for frames drawn by the
 *  studio's engine on the server */
export function outputArgs(format: RenderInput["format"], quality?: RenderInput["quality"], codec?: string | null): string[] {
  const crf = { high: [18, 30], medium: [21, 33], low: [26, 38] }[quality || "high"];
  if (format === "gif") return ["-loop", "0"];
  if (format === "mp3") return ["-c:a", "libmp3lame", "-b:a", "192k"];
  if (format === "wav") return ["-c:a", "pcm_s16le"];
  if (format === "webm") return ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", String(crf[1]), "-deadline", "good", "-cpu-used", "4", "-row-mt", "1", "-c:a", "libopus", "-b:a", "128k"];
  if (codec && CINE_ARGS[codec]) return CINE_ARGS[codec](crf[0]);
  if (format === "mov") return ["-c:v", "prores_ks", "-profile:v", "2", "-pix_fmt", "yuv422p10le", "-c:a", "pcm_s16le"];
  return ["-c:v", "libx264", "-preset", "veryfast", "-crf", String(crf[0]), "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "160k"];
}
/** a small looping GIF with a palette of its own, from the video labelled `from` */
export const gifGraph = (from: string, W: number, fps: number, to = "vgif") => [`${from}fps=${Math.min(15, fps)},scale=${Math.min(W, 480)}:-2:flags=lanczos,split[g1][g2]`, "[g1]palettegen=stats_mode=diff[pal]", `[g2][pal]paletteuse=dither=bayer:bayer_scale=3[${to}]`];
/** frames drawn by the studio's engine (raw RGBA on stdin, rows bottom → top as WebGL reads them) and the mixed sound → the file */
export function encodeArgs(o: { W: number; H: number; fps: number; seconds: number; sound: string | null; out: string; format: RenderInput["format"]; quality?: RenderInput["quality"]; codec?: string | null }): string[] {
  const fps = fpsRational(o.fps), head = ["-y", "-hide_banner", "-loglevel", "error"], snd = o.sound ? ["-f", "f32le", "-ar", "48000", "-ac", "2", "-i", o.sound] : ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"];
  const enc = outputArgs(o.format, o.quality, o.codec), end = ["-t", n(o.seconds), o.out];
  if (o.format === "mp3" || o.format === "wav") return [...head, "-nostdin", ...snd, ...enc, ...end];
  const inp = ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${o.W}x${o.H}`, "-r", fps, "-i", "pipe:0"];
  if (o.format === "gif") return [...head, ...inp, "-filter_complex", ["[0:v]vflip[v0]", ...gifGraph("[v0]", o.W, o.fps)].join(";"), "-map", "[vgif]", ...enc, ...end];
  // Rec. 709 on purpose (and written in the file): left alone, FFmpeg turns RGB into Rec. 601 and players show other colours
  const at = enc.indexOf("-pix_fmt"), pix = at >= 0 ? enc[at + 1] : "yuv420p", tags = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"];
  return [...head, ...inp, ...snd, "-map", "0:v", "-map", "1:a", "-vf", `vflip,scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=${pix},setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv`, "-r", fps, ...enc, ...tags, ...end];
}

// (v335) the transitions that pass through a colour: on the server they dip through it instead of a cross-fade
const DIP335: Record<string, string> = { white: "white", flash: "white", flareBurst: "white", filmFlash: "white", colorFlash: "white", burn: "white", black: "black", passBy: "black", smokeT: "black" };
export function dip335(type?: string): string { return (type && DIP335[type]) || ""; }

// (v355) the frame rates film and TV use: 23.976 / 29.97 / 59.94 are 24000/1001 … exactly
export function fpsRational(f: number): string { for (const b of [24, 30, 60, 48, 120]) if (Math.abs(f - (b * 1000) / 1001) < 0.005) return `${b * 1000}/1001`; return String(Math.round(f * 1000) / 1000); }
// (v355) cinema masters for editing, grading and delivery (the container follows: .mov for ProRes / DNxHR, .mp4 for HEVC)
const CINE_ARGS: Record<string, (crf: number) => string[]> = {
  prores422hq: () => ["-c:v", "prores_ks", "-profile:v", "3", "-vendor", "apl0", "-pix_fmt", "yuv422p10le", "-c:a", "pcm_s24le"],
  prores4444: () => ["-c:v", "prores_ks", "-profile:v", "4", "-vendor", "apl0", "-pix_fmt", "yuva444p10le", "-c:a", "pcm_s24le"],
  prores422lt: () => ["-c:v", "prores_ks", "-profile:v", "1", "-vendor", "apl0", "-pix_fmt", "yuv422p10le", "-c:a", "pcm_s24le"],
  dnxhrhq: () => ["-c:v", "dnxhd", "-profile:v", "dnxhr_hq", "-pix_fmt", "yuv422p", "-c:a", "pcm_s24le"],
  dnxhr444: () => ["-c:v", "dnxhd", "-profile:v", "dnxhr_444", "-pix_fmt", "yuv444p10le", "-c:a", "pcm_s24le"],
  hevc: (crf) => ["-c:v", "libx265", "-preset", "fast", "-crf", String(crf + 3), "-pix_fmt", "yuv420p", "-tag:v", "hvc1", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "192k"],
  hevc10: (crf) => ["-c:v", "libx265", "-preset", "fast", "-crf", String(crf + 2), "-pix_fmt", "yuv420p10le", "-profile:v", "main10", "-tag:v", "hvc1", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "256k"],
};
