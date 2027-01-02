# Open-source parts inside nooi

What nooi ships from other projects, where it lives, and under which licence. The full licence texts are in
`public/editor131/LICENSES.txt` (served with the page).

## Video editor (v131)

| What | From | Licence | In nooi |
|---|---|---|---|
| 22 GPU transitions (GLSL) | [gl-transitions](https://github.com/gl-transitions/gl-transitions) 1.76.1 (npm `gl-transitions`) | MIT; each transition's author is kept in `transitions.json` | `public/editor131/transitions.json` — the shader code as published, with nooi names (`gl_push`, `gl_cube`…), each transition's defaults and parameter types. Run by `glRun131` in `public/index.html` (WebGL 1). |
| Country shapes for the animated maps | [Natural Earth](https://www.naturalearthdata.com/) 1:50m countries (public domain) through [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 (npm `world-atlas`) | ISC (world-atlas); Natural Earth is public domain | `studio/apps/web/public/map318.json` — the outer rings of every country, rounded to 0.1°, made once from `countries-50m.json`. Drawn by `studio/apps/web/src/motion/maps318.ts`. |
| 20 text motions | [Animate.css](https://github.com/animate-css/animate.css) 4.1.1 | MIT | Keyframes, durations and timing curves rewritten as data for the canvas (`AC131` in `public/index.html`); no CSS file is shipped. |
| 15 colour looks | [CSSgram](https://github.com/una/CSSgram) 0.1.3 | MIT | Each recipe's filter + colour / gradient layer + blend mode rewritten for the canvas (`EDX_LOOKS` additions in `public/index.html`) under nooi's own names (Linen, Sea breeze, Ember…). |
| 38 icons for banners and stickers (89 since v149: sticker groups) | [Material Symbols](https://github.com/google/material-design-icons) by Google, via npm `@material-symbols/svg-400` 0.48.1 (rounded, filled) | Apache-2.0 | `public/editor131/icons.json` — each icon's SVG path (viewBox `0 -960 960 960`), drawn with `Path2D`. |

Banners, stickers and their motion are nooi's own designs built on those icons; nothing else is copied from other
editors. The server's drag copy (`lib/scrub131.js`) uses the ffmpeg already on the server.

## Video editor export (v139)

| What | From | Licence | In nooi |
|---|---|---|---|
| Frame-exact video decoding and encoding in the browser (WebCodecs), MP4/WebM writing | [mediabunny](https://github.com/Vanilagy/mediabunny) 1.62.1 (npm `mediabunny`) | MPL-2.0 — used unmodified; its licence and source are in `node_modules/mediabunny` | Served as it is from `/vendor/mediabunny.mjs` (`server.js`); used by the editor's frame-by-frame export (`edRender139` in `public/index.html`). No mediabunny file is changed. |

## Video editor, combined (v140)

No code was copied. These three open editors were read for ideas only, and each idea was written again in nooi's own code:

| Idea | Seen in | Licence | In nooi |
|---|---|---|---|
| Tools in a few groups; subtitle files in and out (.srt / .vtt) | [OpenCut](https://github.com/OpenCut-app/OpenCut) | MIT | `G140`, `subsIn140` / `subsOut140` |
| Every AI tool in one place; LUT (.cube) and colour-by-colour (HSL) grading | [DonkeyCut](https://github.com/DonkeyCut/Donkey) | Apache-2.0 | `panel140`, `cube140`, `grade140` (own WebGL shader, own built-in looks) |
| One switch that cleans up voices | [Concat](https://github.com/jub0t/Concat) | AGPL-3.0 — idea only, none of its code | `vcBuild140` (Web Audio filters), `denoise140` (own spectral gate and FFT) |
| Sound waveforms on the timeline, snapping, keyframes on any setting, masks with soft edges, shapes (v141) | OpenCut | MIT | `paintWf141`, `snap141`, `edxMo` opacity/volume, `lySoft141`, `shDraw141` |
| A wide font library (v141) | DonkeyCut | Apache-2.0 | 38 more Google Fonts in `FONTS` |
| Generated shots beside the timeline; an assistant that edits by chat and keeps the conversation; guides over the preview (thirds, centre, safe margins, short-video keep-out) (v143) | DonkeyCut | Apache-2.0 | `media143`, `chat143`, `guides143` |
| The editor's layout — add panel on the left, details of the selection on the right, timeline across the bottom; on a phone a tool bar that turns into the selected clip's tools (v143) | CapCut (closed product) | Not open source — the common layout and public feature names only; no code, artwork or wording | `VIEWS.edit` (v143), `CTX143` |
| Dragging anything from the add panel onto the timeline or the picture; text styles as ready tiles; a background removed and something put behind; voices isolated; music that ducks under voices (v144) | CapCut (closed product) | Not open source — public feature names only; no code, artwork or wording | `DND144`, `TS144`, `bgRun144`, `iso144Run`, `duckGain144` (all our own code) |
| News tickers (a band with a label and crawling headlines) (v144) | TV news graphics in general | A common broadcast convention — no one's design copied | `TK144`, `tkDraw144` |
| Smootherstep easing for transitions, 6t⁵ − 15t⁴ + 10t³ (v144) | Ken Perlin's "improved noise" (2002) | A published mathematical formula | `ease144` |
| Removing a background on the device (v144) | the on-device AI model already in nooi (`laiModels().bg`, see the on-device AI rows) | as listed there | `bgRun144` (sampled frames, nearest mask per frame) |
| A pitch shifter from two delay lines whose delay ramps, each faded out as it jumps back (v145) | Chris Wilson's "Jungle" Web Audio demo | MIT — the method only, our own code | `pitch145` |
| Clip tools by name — crop, rotate, canvas, animations in & out, fades, voice changer, reverse, replace, extract audio (v145) | CapCut (closed product) | Public feature names only; no code, artwork or wording | `clipEdit145`, `anim145`, `vcFx145`, `rev145`, `rep145`, `xa145` |
| Reversing in short pieces joined last-first (bounded memory) (v145) | ffmpeg's own `reverse` / `areverse` filters (LGPL/GPL tool, run as a program) | used as a separate program, not linked | `lib/edit145.js` |
| Several items selected at once, groups, copy & paste on the timeline (v146) | DonkeyCut (Apache-2.0) and CapCut (closed product) | Ideas and feature names only — no code, artwork or wording copied | `sel146`, `group146`, `copy146`, `paste146` |
| Markers on the ruler and beat marks from the music (v146) | Common editor features (CapCut's "beat" marks among others) | Feature names only | `mkAdd146`, `beats146` |
| Finding the beat: loudness onsets, the tempo by autocorrelation with a gentle preference near 120 a minute, beats placed one period apart and nudged to the onset (v146) | Published beat-tracking methods (e.g. D. Ellis, "Beat Tracking by Dynamic Programming", 2007) | Methods from papers, our own simpler code | `beats146` |
| Stabilising video in two passes (motion measured, frames moved back along a smoothed path) (v147) | vid.stab (GPL-2.0) through ffmpeg's `vidstabdetect`/`vidstabtransform`; ffmpeg's own `deshake` as the fallback | Run as a separate program, not linked or copied | `lib/edit147.js` |
| Auto reframe, remove silences, stabilise — the tool names (v147) | CapCut and other editors (closed products) | Public feature names only; no code, artwork or wording | `reframe147`, `sil147`, `stab147` (our own code) |
| A clip's frames sent as one contact sheet and cut back into masks (v147) | Our own idea (as in v137's contact sheet for vision) | — | `bgEng147`, `bgSplit147` |
| AI agents that edit the editor's projects, several timelines in one project, a brush that paints the background-removal mask (v148) | [Concat](https://github.com/jub0t/Concat) (its feature list) | AGPL-3.0 — ideas only: none of its code read into, copied or reverse-engineered | `lib/edit148.js`, `op148`, `seqGo148`, `brush148` (our own code) |
| The agents' editor tools as MCP tools with JSON Schema inputs and a frame returned as image content (v148) | The Model Context Protocol specification | Open specification | `TOOLS148` in `lib/edit148.js` |
| Captions translated on the device: the browser's built-in translator (v149) | The Translator API (WICG Translation API, built into Chrome) | Web platform API — no code copied | `trBrowser149` |
| Captions translated by an on-device model when the browser has none (v149) | Opus-MT models (Helsinki-NLP, via Xenova/transformers.js ports) and M2M-100 (Meta, via Xenova) — downloaded by the visitor's browser from Hugging Face, not shipped | Opus-MT: CC-BY-4.0 · M2M-100: MIT · transformers.js: Apache-2.0 | `trModel149`, task `translate` in `public/local-ai-worker.js` |
| Motion-graphics ad scenes (logo reveal, light trails, app screen, big number, leaderboard, video call, skill map, kinetic words, end card) and a mixer with meters (v150) | The owner's example video (a spec ad made in a commercial editor) — looked at for what it shows only | Ideas only — our own drawings and code; no footage, artwork, logos or code from it or any product | `SC150`, `mgDraw150`, `public/editor150/plan.js`, `mixPanel150` |
| The phone editor as the whole screen (slim top bar, player, play row, timeline, tool bar at the foot; a tool's panel in the lower half), picture tiles for every choice, coloured lanes with icons and clip pictures (v151) | Filmora, CapCut, LumaFusion and Adobe Premiere Rush (closed products) — the owner's screenshots of them, looked at for their arrangement only | Ideas of layout only — no code, artwork, icons or wording copied; the icons are our own drawings | `studio151`, `P151`, `after151`, `tl146` wrapper |
| Frames, creative filters, directional cuts, camera moves, title motions, sounds per moment and an agent workflow for video (v152) | OpenMontage (calesthio/OpenMontage) | AGPL-3.0 — ideas from its public description only; none of its code was read, copied or linked | `FR152`, `F152`, `TR152`, `CAM152`, `TM152` |
| Sound roles per moment with presets (calm, crisp, minimal), a critic's review in lenses with a ship gate, typography motions (scramble, mask rise, slam, tracking) (v152) | cinetic (Leonxlnx/cinetic) | MIT — ideas only (names of techniques and the review idea); our own code and sounds | `PRESETS152`, `soundPass152`, `review152` in `public/editor152/studio.js`, `TM152` |
| Expert roles with a director who runs them in order; directional transitions (v152) | Cutia (msgbyte/cutia, a fork of OpenCut) | MIT — ideas only; our own code | `RL152`, `chat143` wrapper, `lib/review152.js`, `TR152` |
| Style kits, a slideshow-risk check and scene detection (v153) | OpenMontage (calesthio/OpenMontage) | AGPL-3.0 — ideas from its public description only; none of its code read | `KITS153`, `review152` slideshow check, `sceneCuts153`, `scenes153` |
| Stock-phrase and words-per-line checks, letter roll, typing cursor, shutter / split / whip-blur cuts, typing keys and a riser (v153) | cinetic (Leonxlnx/cinetic) | MIT — ideas only (technique names, taste rules); our own code | `stock153`, `TM152` roll/cursor, `trCompose152` wrapper, `PRESETS152` |
| Scene detection on the server (v153) | FFmpeg's `select` filter scene score | LGPL/GPL (FFmpeg, already used by the server as a separate program) | `scenes153` in `lib/studio153.js` |
| Stripe and PayPal marks in Admin → Payments (v192) | Simple Icons (simple-icons/simple-icons) | CC0-1.0 (icon data); the brands remain their owners' trademarks, shown only to say which provider a row is | `PAY_M191.stripe.svg`, `PAY_M191.paypal.svg` |
| Per-keyframe easing with a graph editor, colour wheels + curve + scopes, adjustment layers, shutter motion blur, a loudness meter, export presets, J K L shuttle, a one-tap polish (v193) | After Effects, Premiere Pro, DaVinci Resolve (closed products) — their public behaviour and feature names only | Ideas and names only — no code, artwork, icons or wording copied; our own code and drawings | `bez193`, `graph193`, `pass193`, `adjAdd193`, `loudness193`, `PRESETS193`, `shuttle193`, `polish193` |
| Loudness in LUFS (gated, K-weighted) (v193) | ITU-R BS.1770 (public standard); the K-weighting is approximated with two biquad filters | Public standard — our own implementation | `loudness193` |
| Cubic Bézier easing solved numerically (v193) | The CSS `cubic-bezier()` definition (public specification) | Public specification — our own code | `bez193` |
| Colour secondaries (RGB curves, hue curves, a qualifier, power windows), pre-comps, motion templates with fields, pen paths with trim / repeater / text on a path, per-track EQ · compressor · de-esser · gate · side-chain (v194) | DaVinci Resolve, After Effects, Premiere Pro (closed products) — their public behaviour and feature names only | Ideas and names only — no code, artwork, icons or wording copied; our own code and drawings | `pass194`, `track194`, `seqDraw194`, `TPL194`, `pathDraw194`, `fxChain194` |
| Window tracking by block matching (sum of absolute differences on a small luma copy) (v194) | A textbook motion-estimation method | Public method — our own code | `track194` |
| A Linkwitz-Riley 4th-order crossover for the de-esser (two cascaded Butterworth biquads a side) and the browser's built-in compressor make-up gain undone (v194) | Public audio-engineering practice; the Web Audio API | Public — our own code | `fxChain194`, `mkup194` |
| Colour engine logos on the result cards — Kling, Hailuo, MiniMax, Google, Gemini, Nano Banana, NVIDIA, Qwen, Hunyuan, PixVerse, Vidu, Luma, Stability, Sora, Doubao, DeepSeek, Claude (v203) | lobe-icons (lobehub/lobe-icons, npm `@lobehub/icons-static-svg` 1.101.0) | MIT (icon files); the brands remain their owners' trademarks, shown only to say which engine made a result | `LOGO_C203` |
| Motion effect names and layouts the owner asked for (Orbit, Chat Takeover, … Checklist; Totem Wall, Spread Rows, Iso Cascade, Wheel Carousel, Cascade Deck) and the looks of the owner's reference videos (v206) | The owner's list and attached videos; animos.app viewed as an idea only | Ideas only — every scene is drawn by our own canvas code; no code, assets or templates copied | `SC206`, `MG206`, `RC206` |
| A 3D object inside the video — chrome, glass, gold, clay or neon; a coin or a card with your picture (v209) | react-three-fiber (pmndrs/react-three-fiber) | MIT — the idea only (a real 3D scene as part of the picture); drawn with three.js r128, already shipped by the site, our own scene code | `o3dFrame209`, `obj3d209` |
| Moving 3D gradients — ten looks, as a scene or behind a person (v209) | shadergradient (ruucm/shadergradient) | MIT — the idea and the public parameter names (speed, strength, frequency, density, grain, three colours, plane / sphere / water); our own GLSL shader, none of its code read | `SG209`, `SGF209`, `sgDraw209` |
| Liquid glass that bends the video under it (v209) | liquid-glass-js (dashersw/liquid-glass-js) | MIT — the idea from its README (edge / rim / base layers, shape-aware normals, a Gaussian-style blur, tint); our own shader, none of its code read | `LGF209`, `glass209` |
| A logo or a word as liquid metal (v209) | liquid-logo (paper-design/liquid-logo) | PolyForm Shield 1.0.0 — not licensed for products that compete with it, so none of its code or shader was read or used; only the general idea "a logo as liquid chrome" | `LMF209`, `metMask209`, `metal209` (our own: a blurred alpha as height, a reflected striped studio, a melt-in reveal) |
| DJ effects (filter sweep, wobble, echo, flanger, phaser, lo-fi crush, telephone, beat repeat, tape stop) and beats (funk, disco, house, hip-hop, lo-fi, afrobeat) made on the device (v209) | Common audio-engineering practice; the Web Audio API | Public — our own code | `djChain209`, `djOffline209`, `beat209` |


## nooi Studio Editor (v219–v220, `studio/`)

| What | From | Licence | In nooi |
|---|---|---|---|
| Video/audio decoding and encoding in the browser | [mediabunny](https://github.com/Vanilagy/mediabunny) 1.65.0 + @mediabunny/mp3-encoder | MPL-2.0 (used unmodified as a library) | `apps/web/src/engine/export.ts` |
| UI | React 19, i18next / react-i18next | MIT | `apps/web` |
| Render service | Fastify 5 (+ rate-limit, websocket), @tus/server + @tus/file-store 2, BullMQ 6, ioredis, Prisma 7 + @prisma/adapter-pg, pg, tsx | MIT / Apache-2.0 | `services/render-api` |
| Server renders | FFmpeg (Debian package in the Docker image) | LGPL/GPL, run as a separate program | `services/render-api/Dockerfile` |
| Virus scan (optional) | ClamAV (`clamav/clamav` image) | GPL-2.0, its own container, talked to over the network | `infra/docker-compose.yml` |
| Desktop app | Tauri 2 + plugins shell / fs / dialog | MIT / Apache-2.0 | `apps/desktop` |
| FFmpeg inside the desktop app | [ffmpeg-static](https://github.com/eugeneware/ffmpeg-static) builds b6.1.1 (FFmpeg 6.1.1) | GPL-3.0 (libx264) — shipped as a separate program with its licence (`FFMPEG-LICENSE.txt`); source at ffmpeg.org | `apps/desktop/scripts/get-ffmpeg.mjs` |
| Phone apps | Capacitor 8 + @capacitor/filesystem, @capacitor/share | MIT | `apps/mobile` |

The editor's design, icons, words and code are nooi's own. Other editors were looked at for ideas of layout only.

## v372 3D product shots (nooi Studio)
- three.js 0.186.1 (MIT) — bundled in the editor (`studio/apps/web/src/scene3d`). The watch, the stones, the bottle and every shot are our own geometry and code; no outside 3D models or pictures.

## The nooi voice engine — speech to text on our own server (v368, named on the site since v374)

Not shipped in the package: `deploy/whisper.sh` downloads them onto the server. nooi's own part is `deploy/whisper-server.py` (the words of one
model laid over the times of the other, letter by letter), the check of a reading (`public/voice373/`, `lib/voice373.js`) and the site around it.

| What | From | Licence |
|---|---|---|
| Whisper large-v3-turbo / small — writes the words | [OpenAI Whisper](https://github.com/openai/whisper) | MIT |
| omnilingual-asr 300M CTC — hears when each word is said | [Meta omnilingual-asr](https://github.com/facebookresearch/omnilingual-asr) | Apache-2.0 |
| Silero VAD — finds the speech | [silero-vad](https://github.com/snakers4/silero-vad) | MIT |
| sherpa-onnx — runs them on the processor | [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Apache-2.0 |
| Anton, Lalezar, Geist, Geist Mono, IBM Plex Sans Arabic — the site's own type (`public/fonts`, v383) | see `public/fonts/LICENSES.txt` | OFL-1.1 |

## SceneForge — the motion studio (v388, `scene-forge-studio/`)

Free licences only: no paid service and no package with a commercial licence. Remotion is not used.

| What | From | Licence |
|---|---|---|
| Contracts | zod 4 · pydantic 2 (Python) | MIT |
| Compositor, text, timeline, motion blur, effects | our own WebGL2 code (`packages/motion-engine`) | — |
| Server frames | playwright-core + Chromium, run headless | Apache-2.0 · BSD-3-Clause |
| Server video and sound | FFmpeg, run as a separate program | LGPL / GPL |
| MP4 in the browser | WebCodecs + mp4-muxer 5.2.2 | MIT |
| 3D view and 3D worlds | three.js 0.188; every phone, desk, plant and mark is our own geometry | MIT |
| Page | React 19, Vite 8 | MIT |
| Phone pairing code | qrcode-generator 2.0.4 | MIT |
| Final 3D renders | Blender 5.3 (or the bpy module), run as a separate program in its own container | GPL-3.0 |
| People, hair, skin, clothes in a picture (`public/eyes404/people.onnx`) | MediaPipe selfie multiclass 256×256, Google (Apache-2.0) | storage.googleapis.com/mediapipe-models; turned into ONNX here, weights kept in 16 bits |
| Falling, piling and swinging layers in the motion studio (`scene-forge-studio`) | Rapier 2D and 3D `@dimforge/rapier2d-compat`, `@dimforge/rapier3d-compat` 0.19.3, Dimforge (Apache-2.0) | npm, unmodified |
| Kinds of sound (`public/eyes404/ears.onnx`, `names.json`) | YAMNet, Google (Apache-2.0); class names from AudioSet | the same; `library.json` is made by `packages/motion-engine/scripts/ears-lib.ts` |
| Masks, tracking, depth (weights downloaded, never committed) | BiRefNet_lite (MIT) · U²-Net, MODNet, EfficientSAM-Ti, Depth Anything V2 Small, SAM 2.1 tiny (Apache-2.0) · ONNX Runtime (MIT) | see `workers/ai-vfx-worker/MODELS.md` |
| Fonts | Geist, IBM Plex Sans Arabic, Anton, Lalezar; and (v399) Cairo, Tajawal, Amiri, Aref Ruqaa, Rakkas, Reem Kufi, Bebas Neue, Playfair Display, Space Grotesk, Caveat, Syne, Unbounded, Instrument Serif, IBM Plex Mono; and (v402) Inter, Outfit | OFL-1.1 |
| polygon-clipping (robust-predicates: Unlicense, splaytree: MIT) — joining and cutting shapes in the motion studio (v402) | mfogel/polygon-clipping | MIT |

Left out because of their licence: BRIA RMBG weights and Depth Anything V2 Base / Large (non-commercial), Redis 7.4 and later (Valkey instead).
n8n is not free software (Sustainable Use License): the studio only sends signed webhooks to one you run yourself.
- **mediabunny** 1.62.1 (MPL-2.0, unmodified) — also in the motion studio (`scene-forge-studio/apps/web-studio`): reads the pictures of a video one after another.
- **Music library** (`public/mus416`, v416) — FreePD.com tracks, CC0 1.0, kept at archive.org/details/freepd; each composer is named in `public/mus416/SOURCES.md`.
