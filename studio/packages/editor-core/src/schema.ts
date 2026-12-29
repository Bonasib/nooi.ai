// nooi Studio Editor — the project document. Times are seconds on the timeline unless named `src…` (seconds in the source file).
// Positions are fractions of the frame (0 = centre, ±0.5 = the edges), sizes are fractions of the frame height.
export const SCHEMA_VERSION = 1;

export type Id = string;
export type Bezier = [number, number, number, number];
export type Easing = "linear" | "easeIn" | "easeOut" | "easeInOut" | "hold" | { bezier: Bezier };
export interface Keyframe { t: number; v: number; ease?: Easing }   // t: seconds from the clip's start
export const KF_PROPS = ["x", "y", "scale", "rotation", "opacity", "volume"] as const;
export type KfProp = (typeof KF_PROPS)[number];
// (v294) keyframes for more than the transform: a colour value, an effect's amount (by the effect's id) or a title's letter spacing.
// They live in the same map, so split / trim / move / copy keep them like the others; the device preview and export animate them.
export const PARAM_COLORS = ["exposure", "contrast", "saturation", "temperature", "tint", "highlights", "shadows", "vibrance"] as const;
export type ParamKey = `color.${(typeof PARAM_COLORS)[number]}` | `fx.${string}` | "style.letterSpacing";
export type Keyframes = Partial<Record<KfProp | ParamKey, Keyframe[]>>;

export interface Transform {
  x: number; y: number; scale: number; rotation: number;   // rotation in degrees
  flipH: boolean; flipV: boolean;
  crop: [number, number, number, number];                  // left, top, right, bottom — fractions of the source
}
export const HUE_BANDS = ["red", "orange", "yellow", "green", "aqua", "blue", "purple", "magenta"] as const;
export type HueBand = (typeof HUE_BANDS)[number];
export interface ColorAdjust {
  exposure: number; contrast: number; saturation: number; temperature: number; tint: number;   // -1..1 (0 = untouched)
  highlights: number; shadows: number; vibrance: number;
  hsl: Record<HueBand, [number, number, number]>;            // hue shift, saturation, lightness per band (-1..1)
  // (v278) curves: the output level at 0, ¼, ½, ¾, 1 of the input (master then red, green, blue); colour wheels: lift, gamma, gain (r, g, b, -1..1)
  curves?: Curves | null;
  wheels?: Wheels | null;
}
export interface Curves { l: number[]; r: number[]; g: number[]; b: number[] }
export interface Wheels { lift: [number, number, number]; gamma: [number, number, number]; gain: [number, number, number] }
/** (v278) a clip's sound: three-band EQ (dB), a voice, a compressor that evens the level */
export interface AudioFx { eq: [number, number, number]; voice: string; comp: boolean }
export const BLEND_MODES = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "add", "difference", "softLight", "hardLight", "colorDodge", "colorBurn"] as const;
export type BlendMode = (typeof BLEND_MODES)[number];
export interface Effect { id: Id; type: string; enabled: boolean; params: Record<string, number | string | boolean> }

export type AssetKind = "video" | "image" | "audio" | "lut" | "font";
export interface Asset {
  id: Id; kind: AssetKind; name: string;
  src: string;                 // a URL, or "local:<key>" for a file kept on this device
  proxy?: string;              // a small copy for smooth preview (4K sources)
  w?: number; h?: number; duration?: number; fps?: number; hasAudio?: boolean; size?: number; mime?: string;
  frames?: number;             // (v360) the exact number of video samples (read from the file's own packets) — duration = frames / fps, never the container's padded length
  samples?: number; rate?: number;   // (v360) a sound's exact length in samples and its sample rate (48 kHz …)
  bin?: "matte" | null;        // (v360) a matte / mask file: kept in its own bin, never appended by "Append in order" or a cut list
  channels?: number;           // (v360) a sound's channel count (2 = stereo)
  unreadable?: string;         // (v360) why the file couldn't be read ("missing" | "empty" | "decode") — it shows Retry and Relink, never a placeholder
  folder?: Id | null; waveform?: number[]; thumb?: string; createdAt: number;
  strip?: string;              // a filmstrip picture (several frames side by side) for the timeline
  job?: string;                // the nooi.ai job that made it
  script?: string;             // (v300) the words an AI voice-over says — captions are timed from them, no speech-to-text
  offline?: string;            // (v355) brought in from another editor and not found yet: where that editor had the file (relink by name)
  orig?: { url: string; codec?: string; note?: string } | null;   // (v355) a pro camera / cinema file: the original kept on the server, `src` is its proxy
  smooth120?: string;          // (v357) the same video at 120 fps, its in-between frames made on nooi's server (motion-compensated) — used by 100+ fps exports
  alpha?: "stacked" | "own";   // (v234) a cut-out: a video with the picture on the top half and its mask (grey) below; "own": a picture with its own transparency
}
export interface Folder { id: Id; name: string; parent?: Id | null }

// anchor: a clip on another track attached to a frame of a main-track (V1) clip — `at` is that clip's source second (its local
// second for a title), so it stays on the same picture when V1 is trimmed, rippled or moved (spec §8.5 parentAnchorClipId)
export interface Anchor { clip: Id; at: number }
export interface ClipBase { id: Id; start: number; dur: number; name?: string; keyframes: Keyframes; transform: Transform; opacity: number; anchor?: Anchor | null;
  backdrop?: Id | null   // (v277) pro tools — motion blur (a share of one frame's time the shutter stays open, 0 = off) and following a tracked clip
  mblur?: number;
  split?: { g: Id; bg?: boolean } | null;   // (v370) made by "Split into layers": the layers of one picture or clip share g; bg = what was behind them
  follow?: { clip: Id; rot?: boolean; size?: boolean } | null;   // (v325) rot / size: turn and grow with a tracked hand
  lay?: import("./layers369").Lay369 | null;   // (v369) a piece of a layered scene: its depth and how it comes in
  was?: { a: Id; h: string } | null;   // (v376) how the clip was before its first edit (its file and a mark of its settings): different now = a green strip under it
  twin?: Id | null;   // (v357) a cut-out copy of another clip: drawn with that clip's place, moves, colour and effects, so the two never drift apart
}        // (v234) a background placed under that clip (a picked new background replaces it)
export interface MediaClip extends ClipBase {
  type: "media"; asset: Id;
  in: number;                  // source seconds at the clip's first frame (before reverse)
  speed: number;               // 0.1 … 10
  placed?: boolean;            // (v380) put in its own place by a layout: the room around it is on purpose, not black bars
  fillBg?: "blur" | null;      // (v298) the empty bars of a picture of another shape filled with the same picture, enlarged and blurred
  choppy?: number;            // (v317) stop motion: the picture changes only this many times a second (sound untouched)
  smooth?: boolean;            // (v295) slow motion mixed from neighbouring frames in the export (default on below 0.8×)
  reverse: boolean;
  freeze?: number | null;      // source second shown for the whole clip (a frozen frame)
  blend: BlendMode;
  volume: number;              // 0 … 2
  muted: boolean;
  fadeIn: number; fadeOut: number;
  color: ColorAdjust;
  effects: Effect[];
  fxOrder?: boolean;           // (v393) the effects are applied one after another in the list's order (unset: all at once, as always)
  brush?: import("./stack393").MotionBrush | null;   // (v393) parts of the picture that flow
  lut?: { asset: Id; amount: number } | null;
  denoise?: boolean;           // RNNoise on this clip's sound
  link?: Id | null;            // a detached sound remembers its video clip
  light?: [number, number, number] | null;   // (v234) the colour change made to match a new background (temperature, exposure, tint)
  // (v277) Filmora-16-class tools, all drawn by the WebGL compositor on the device
  matte?: TrackMatte | null;   // the clip on the track above (at the same moment) is this clip's matte and isn't drawn itself
  cmask?: ColorMask | null;    // a colour picked and changed alone
  pano?: Pano | null;          // a 360° (equirectangular) video seen through a normal camera
  track?: TrackPath | null;    // a part of the picture followed through the clip (others can follow it; "lock" keeps it still)
  // (v278) an adjustment layer (no picture of its own: its colour, LUT and effects change everything under it), the clip's sound,
  // the clips a nested clip was made from (un-nest puts them back), the asset it was steadied from
  adjust?: boolean;
  afx?: AudioFx | null;
  nested?: { tracks: { kind: TrackKind; clips: Clip[] }[]; start: number } | null;
  /** (v375) the versions made by "What's inside" (things in the clip replaced), the original first: off = where the version's second 0
   *  sits in the original's own seconds, so a version can be put in place at the same moment whatever was trimmed since */
  vers375?: { asset: Id; off: number; name?: string }[];
  steadyOf?: Id | null;
  rig?: LightRig | null;       // (v355) studio lights on this clip (an adjustment layer's rig lights everything under it)
}
/** (v355) one studio light. x, y: where it points on the picture (0..1 from the top-left); size: the pool's radius (share of the
 *  picture height); soft 0 hard … 1 very soft; angle: the side the light comes from (degrees, 0 = from the right, 90 = from above) */
export interface StudioLight { id: Id; type: LightType; on: boolean; color: string; kelvin?: number | null; intensity: number;
  x: number; y: number; size: number; soft: number; angle: number; anim?: LightAnim; speed?: number }
export type LightType = "softbox" | "fresnel" | "spot" | "ring" | "beauty" | "strip" | "rim" | "fill" | "window" | "blinds" | "neon" | "practical" | "under" | "top" | "flag";
export type LightAnim = "none" | "flicker" | "candle" | "pulse" | "police" | "strobe" | "tv" | "lightning";
/** ambient: how much of the shot's own light stays (1 = all of it, lower = the room goes dark so the lights read); haze: visible air */
export interface LightRig { on: boolean; ambient: number; haze: number; lights: StudioLight[]; setup?: string | null }
export interface TrackMatte { mode: "alpha" | "luma"; invert: boolean; feather?: number }   // feather (v393): 0 … 1, how soft its edge is
export interface ColorMask { on: boolean; hue: number; range: number; soft: number; minSat: number; hueShift: number; sat: number; exposure: number; invert: boolean; show: boolean }
export interface Pano { on: boolean; yaw: number; pitch: number; roll: number; fov: number; move: boolean; yaw2: number; pitch2: number; fov2: number }   // degrees
// box: the picked part (source fractions, from the top-left: x, y, w, h); pts: [local second, centre u, centre v] (source fractions)
export interface TrackPath { box: [number, number, number, number]; pts: [number, number, number][]; lock: number;
  // (v325) a hand followed by the device's hand finder: which point of it, and with each sample its turn (degrees) and size (the
  // wrist → middle-finger knuckle length, a share of the picture's width) — a clip that follows can turn and grow with it
  kind?: "box" | "hand"; point?: "palm" | "index" | "thumb" | "wrist"; rs?: [number, number][] }

export interface TextStyle {
  font: string; size: number; weight: number; italic: boolean;
  color: string; align: "start" | "center" | "end"; lineHeight: number; letterSpacing: number;
  stroke: { color: string; width: number } | null;
  shadow: { color: string; blur: number; x: number; y: number } | null;
  box: { color: string; opacity: number; pad: number; radius: number } | null;
  dir: "auto" | "rtl" | "ltr";
  // (v226) text effects: a two-colour fill (top → bottom), a 3D extrusion, a glow, a second outline outside the first
  gradient?: [string, string] | null;
  extrude?: { color: string; depth: number } | null;     // depth: a share of the letter height
  glow?: { color: string; blur: number } | null;         // blur: a share of the picture height
  outline2?: { color: string; width: number } | null;
  // (v332) words written between *stars* drawn in this colour (the stars aren't shown); unset = stars are ordinary letters
  accent?: string | null;
  accentFont?: string | null;   // (v359) the *accent* words in another font (an italic script, like a hand-written word in a bold title)
  // (v332) where the clip's place is: the middle of the text (default), or its start / end edge (left / right, mirrored in Arabic) —
  // so a title can sit by its edge, like a label next to a picture, whatever its length
  anchor?: "start" | "end" | null;
  // (v335) the line bent on an arc: 1 = a rainbow (the ends down), −1 = a smile (the ends up), 0 / unset = straight
  arc?: number | null;
  // (v380) letters pulled taller than they are (1 = as drawn), the widest line made this share of the frame's width whatever the
  // size, and the words of a line set apart across the frame
  stretch?: number | null;
  fitW?: number | null;
  spread?: number | null;
}
export interface TextAnim { type: string; dur: number }
// motion: a nooi Motion graphic drawn frame by frame from its template and props (the clip's text is then its name)
export interface MotionSpec { tpl: string; props: Record<string, unknown> }
export interface TextClip extends ClipBase { type: "text"; text: string; style: TextStyle; animIn: TextAnim; animOut: TextAnim; template?: string; motion?: MotionSpec | null }
export type Clip = MediaClip | TextClip;

export type TrackKind = "video" | "audio" | "text";
export interface Track { id: Id; kind: TrackKind; name: string; locked: boolean; muted: boolean; hidden: boolean; solo: boolean; clips: Clip[];
  duck?: number | null;   // (v278) how far this track is lowered under the voice tracks (0 = never, 1 = to silence); unset = the project's amount
}
export interface Transition { id: Id; track: Id; a: Id; b: Id; type: string; dur: number;
  align?: "center" | "start" | "end"; ease?: "linear" | "smooth" }   // (v393) where it sits on the cut (unset = around it) and how it moves
export interface Marker { id: Id; t: number; name: string; color: string }

export interface ExportSettings { preset: string; format: "mp4" | "webm" | "mov" | "gif" | "mp3" | "wav"; res: "720p" | "1080p" | "4k"; fps: number; quality: "high" | "medium" | "low";
  codec?: string | null;          // (v355) a cinema codec (CINE_CODECS); unset = the format's usual one
  size?: [number, number] | null; // (v355) a cinema frame (DCI 2K / 4K, flat, scope) instead of the project's shape at `res`
}
export interface Ducking { enabled: boolean; amount: number; voiceTracks: Id[] }

export interface Project {
  schema: number; id: Id; name: string; createdAt: number; updatedAt: number;
  width: number; height: number; fps: number; background: string;
  assets: Record<Id, Asset>; folders: Folder[];
  tracks: Track[];            // top to bottom as shown; the top video/text track is drawn over the ones under it
  transitions: Transition[]; markers: Marker[]; beats: number[];
  ducking: Ducking; export: ExportSettings;
  scenes369?: Record<Id, import("./layers369").Scene369>;   // (v369) layered scenes: one camera moving between pieces at different depths
  magnetic?: boolean;         // the magnetic main track: V1 closes its gaps and what is attached to it moves with it (default on)
}
