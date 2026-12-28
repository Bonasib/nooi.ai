# ai-vfx-worker

Masks (rotoscoping) and depth maps for a clip, as numbered pictures, frame for frame. Everything runs on this machine; the only download is
`download_models.py`. Models and licences: [MODELS.md](MODELS.md).

```bash
python3.13 -m venv .venv && .venv/bin/pip install -r requirements.txt      # and ffmpeg
.venv/bin/python download_models.py                                         # about 570 MB into models/, checked by sha256
DATA_DIR=/srv/forge/data .venv/bin/uvicorn server:app --port 8810           # one process: the queue lives in it
DATA_DIR=/srv/forge/data .venv/bin/python cli.py mask --input clip.mp4 --out-dir masks/a      # or without the server (see cli.py)
```

## HTTP

| | |
|---|---|
| `POST /v1/masks` | → 202 with the job. `input`, `out_dir` (relative to `DATA_DIR`), `job_id?`, `method`, `points`, `box`, `feather`, and the options below |
| `POST /v1/depth` | → 202. `input`, `out_dir`, `job_id?`, `bits` 8 or 16 |
| `GET /v1/masks/{id}` · `GET /v1/depth/{id}` | `status` queued · running · completed · failed · cancelled, `progress` 0…1, `stage`, `frames`, `fps`, `width`, `height`, `pattern` (`mask_%05d.png`), `first`, `model`, `device`, `uncertain`, `error {code, message}`, `mocked` |
| `POST /v1/masks/{id}/cancel` (also under depth) | stops it within seconds; nothing is left on the disk |
| `GET /health` | device, which models are present, the queue |

Errors are `{"error": {"code", "message"}, "mocked"}`: 404 no such file or job · 409 the name or the folder is taken · 413 over a limit · 415 not a
video · 422 a wrong request · 429 the queue is full · 503 a model isn't downloaded (the message has the command), or too little memory.
The same `job_id` with the same request is the same job. Jobs are remembered until the server restarts; a finished folder has a `manifest.json`.

**method**

- `matting` — the main subject, found by itself. `model`: `auto` (BiRefNet on a GPU or with 9 GB of free memory, else U²-Net), `birefnet`, `u2net`,
  `modnet` (people, fastest). `every` 2…8: the network looks at every n-th frame only, optical flow carries the mask between.
- `track` — one object, shown with `points` (`{frame, at: [x, y], keep}`, parts of the picture) and/or a `box` (`[left, top, right, bottom]`, on the
  first point's frame). It is followed forwards and backwards from there. One point may mean a part (a face, not the person): give two points or a box.
- `segment` — the same points in every frame, without following: a picture, or something that stays in its place.

`output`: `grey` (white = keep; use it as a luma mask) or `rgba` (the subject cut out, straight alpha; `decontaminate` takes the old background's
colour out of the edge). `feather` is in pixels. `smooth` (over time) and `refine` (the edge, on the full-resolution frame) are on.

**What follows the object.** With PyTorch and SAM 2 installed (`pip install torch torchvision sam2`, `download_models.py sam2`) `track` uses SAM 2.1's own
memory tracker. Without them it is not SAM 2: EfficientSAM is asked in every frame with a box and points read from the last mask, carried by
optical flow. It has no memory of the object's looks — hidden for more than a moment, or crossing something just like it, it can be lost. Frames
where it wasn't sure are listed in `uncertain`; a point on such a frame puts it right.

**Depth** is relative (white = near), without a unit, evened over the whole clip so it doesn't pump.

## Settings

`DATA_DIR` (/data) · `MODELS_DIR` · `AI_VFX_TOKEN` (then every /v1 call needs `Authorization: Bearer …`) · `DEVICE` auto, cpu, gpu · `THREADS` (all) ·
`MAX_QUEUE` 8 · `MAX_FRAMES` 1800 · `MAX_PIXELS` 9437184 · `MAX_INPUT_MB` 2048 · `JOB_TIMEOUT_S` 14400 · `LOCAL_MOCK=1` draws an ellipse instead of using a
model: it warns in the log and every answer says `"mocked": true`.

Seconds a frame for the network alone on a busy 4-core server (peak memory): MODNet 1.3 (0.5 GB) · U²-Net about 2 · EfficientSAM 3–4 (1 GB) ·
depth 6 (0.9 GB) · SAM 2.1 tiny 9 · BiRefNet_lite 24–33 (7 GB). Smoothing and edges come on top.

## Tests

`pip install pytest httpx`, then `python -m pytest tests -s`. Real models run when their files are in `models/`; the numbers are printed.
