# After Effects pipeline: editorial paper and painterly action

One JSON file describes a film. From it come an After Effects project (master comp, scene precomps, camera rigs, impacts, markers), a cue sheet, a temp mix and a quick animatic. Two styles can be mixed in one film:

| Style | What it builds |
|---|---|
| `vox_editorial` | cream paper, dotted grid, highlighter wipes, curved arrows drawn by hand, torn paper and torn mattes, cut-outs with contact shadows, element cards, paper that moves on twelves |
| `painterly_action_fx` | elastic squash and stretch, whip-pans, a camera drop, freeze frames, flash and colour split, shards, ground cracks, slash arcs, embers, speed lines, smoke |

## Set up

1. After Effects 2023 (23.0) or later. Python 3.9 or later. FFmpeg for the mix and the animatic. Nothing to install with pip.
2. Keep the folder together: paths are always read from it, never from your computer's own folders.
3. Put your files here. Nothing stops when one is missing: a placeholder takes its place and the report names it.

| Folder | What | Names |
|---|---|---|
| `assets/images/` | cut-outs as PNG with a see-through background | as written in the spec |
| `assets/sfx/` | WAV, AIFF or MP3 | `<tag>.wav`: whoosh_fast, paper_tear, marker_pop, glass_shatter, ice_crack, sub_impact, chain_rattle, riser_whoosh, ui_click |
| `assets/vo/` | the recorded lines | `<id of the line>.wav` |

Fonts are PostScript names under `fonts` in the spec. The demo asks for Oswald, Playfair Display and Caveat (free on Google Fonts); without them After Effects uses its own and the report says so.

## Work with it

```sh
python3 tools/validate_spec.py examples/hybrid_demo.json --dry-run
python3 audio/build_audio_plan.py examples/hybrid_demo.json --synth-placeholders --run
python3 tools/preview_animatic.py examples/hybrid_demo.json
```

Then in After Effects: **File › Scripts › Run Script File…**, choose `ae/build_pipeline.jsx`, then the spec. To have the report saved beside the script, allow **Settings › Scripting & Expressions › Allow Scripts to Write Files**; otherwise it is only shown.

Without questions, from another script or the command line:

```js
var FORGE = { spec: "<full path>/examples/hybrid_demo.json", dryRun: false, mode: "update", silent: true };
$.evalFile("<full path>/ae/build_pipeline.jsx");   // the result is in FORGE_REPORT
```

`dryRun: true` changes nothing and lists what is missing. `mode: "update"` builds again in place. `mode: "version"` leaves the old build and makes `_v001`, `_v002`…

**Building again is safe.** What the script made is tagged in its comment and replaced. Layers, markers and effects on layers that *you* added stay. Changes you made *to the script's own layers* are replaced: duplicate the layer first (and clear the copy's comment), or use `version`.

## Times and places

Scene frames are counted on the master. Frames of elements and impacts are counted from their own scene. Places are parts of the picture: `x: 0.5, y: 0.5` is the middle, so the same spec works at 1080p, 4K or upright (`width`, `height`). Everything is described in `schemas/project_spec.schema.json`.

The expressions in `ae/expressions_library.js` can also be pasted into any property by hand: overshoot, elastic_in, decay_shake, velocity_kick, velocity_blur, marker_pulse, paper_boil, parallax.

## What is automatic, and what needs a person

| Automatic, the same every time | Yours to bring |
|---|---|
| comps, timing, keys, expressions, camera, markers | cut-outs and painted characters |
| simple shards, cracks, embers, smoke, arcs as layers to build on | the finished look of the painting |
| cue sheet, temp mix, ducking, pans, loudness | real sounds, recorded voices, music |

ExtendScript can't cut out a person, paint a frame, simulate glass or liquid in 3D, or make studio foley. The shatter and the smoke here are stand-ins with the right timing. The stand-in sounds are plain noise and sines; a stand-in voice line is a hum of the right length. The colour split uses *VR Chromatic Aberrations*; where that isn't installed, an adjustment layer waits at the right frames.

## Check before it goes out

1. `validate_spec.py --strict` says GO: no placeholders are left.
2. The first three seconds: are the words read, and do they give a reason to stay?
3. Step through every IMPACT marker: the hit, the flash, the freeze and the sound fall on one frame.
4. Fonts and edges: no replaced font in the report, no black edge during a shake or a whip-pan.
5. Listen once on a phone: every voice line is understood over the bed, and the mix is at its loudness (−14 LUFS in the demo).

## Tests

`python3 tests/test_kit.py` runs everything against a stand-in for After Effects' object model. It proves the logic (nothing twice, right frames, missing files), not how After Effects draws it: look at the first build yourself.
