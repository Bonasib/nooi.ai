# blender-headless

A SceneGraph (JSON) → transparent PNG frames or an mp4, with Blender 5.3, headless. The contract is `scene_model.py`; the command, its
output and its exit codes are at the top of `render_scene.py`.

What the contract doesn't spell out:

- **Space**: Y up, right-handed, metres; Euler XYZ in degrees, the matrix of three.js. Camera and lights look along their own −Z.
  `focalLength` is on a frame 36 mm wide, whatever the picture's shape (three.js: `camera.filmGauge = 36; camera.setFocalLength(f)` on a
  landscape frame).
- **Primitives** have three.js's default sizes. A plane faces +Z. Text is centred on its node, faces +Z, `size` is the em, `extrude` the full depth.
- **Keys**: `ease` is the way from this key to the next. `hold` keeps the value until the next key. Bézier numbers are CSS's `cubic-bezier`.
  Before the first key and after the last, the value stays.
- **Lights**: a sun's `power` is W/m², the others' W (Blender's units, not three.js's candela). `size`: point/spot radius, area side, sun
  degrees. A spot may have `angle` (45°).
- **Background**: a colour is only seen, it lights nothing; an HDRI lights, and is seen when there is no colour. With `transparent` neither is seen.
- **Transparent PNGs** hold straight (not premultiplied) alpha. The view transform is AgX, so colours are not the hex values one to one.
- `opacity` can be animated on a glb only when the node has a `material` (it then replaces the file's own).
- `--fps` other than the scene's: the same movement in the same time, more or fewer frames; `--frames` counts the output's frames.
- **Motion blur** (`motionBlur`, off): what a track moves is smeared over `shutter` of a frame, around the frame's moment (0.5 = film's 180°);
  five places in it are worked out here. The end of a `hold` is a cut and isn't smeared. Opacity and light don't blur.
- **A glb** keeps its own size and place; its lights and cameras are left out and its animation isn't played (it stands in its first moment).
- **Kept frames** (`--cache-dir`, `--cache-max-mb` 4096): `frame_cache.py`. A frame's name is a hash of all that can change it — the scene as
  it is at that moment, the files by their contents, size, samples, engine, device, Blender's build, this program. So a scene that stands
  still is drawn once, a change at the end leaves the beginning, and a render that died goes on. Its manifest says how many were `reused`.

Security: nothing in a scene is executed; unknown keys are refused; files only by a relative path that stays inside `--assets-dir` (links
followed); a .glb that points to other files is refused. Run it with `--network none`.

Tests (real renders on the processor, about half a minute): `pip install -r requirements.txt pytest pillow` + bpy, then
`python -m pytest tests`. `UPDATE_GOLDEN=1` after a wanted change of the look. With the Blender program: see the top of `tests/test_render.py`.
stdout holds only JSON lines with the module; the Blender program needs `--quiet` for that.
