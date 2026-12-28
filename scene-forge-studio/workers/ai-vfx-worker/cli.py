#!/usr/bin/env python3
"""The worker without the server. Paths are relative to DATA_DIR (or --data-dir).

    python cli.py mask  --input clip.mp4 --out-dir masks/a                                       the main subject
    python cli.py mask  --input clip.mp4 --out-dir masks/b --method track --point 0,0.5,0.4      frame,x,y — add ",-" for "not this"
    python cli.py mask  --input clip.mp4 --out-dir masks/c --method track --box 0.2,0.1,0.6,0.9 --output rgba
    python cli.py depth --input clip.mp4 --out-dir depth/a --bits 16
    python cli.py run   < request.json                                                           {"kind": "mask" | "depth", …the HTTP body}

stdout is JSON lines only: progress · done · error. Exit codes: 0 done · 2 the request is wrong · 3 it failed · 4 a model or the GPU
is missing · 143 stopped (SIGTERM / SIGINT). Nothing half-made is left behind."""
from __future__ import annotations

import argparse
import json
import logging
import os
import signal
import sys
from dataclasses import replace
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pydantic import ValidationError  # noqa: E402

from ai_vfx.config import Settings  # noqa: E402
from ai_vfx.errors import WorkerError  # noqa: E402
from ai_vfx.schemas import DepthJob, MaskJob  # noqa: E402


class Stopped(BaseException):
    pass


def _stop(*_):
    raise Stopped


def request(a) -> dict:
    if a.what == "run":
        try:
            d = json.load(sys.stdin)
            return d if isinstance(d, dict) else {}
        except ValueError as e:
            raise WorkerError("bad_request", f"not JSON: {e}") from e
    d = {"kind": a.what, "input": a.input, "out_dir": a.out_dir}
    if a.what == "depth":
        return {**d, "bits": a.bits}
    pts = []
    for p in a.point:
        v = p.split(",")
        pts.append({"frame": v[0], "at": v[1:3], "keep": v[3:] != ["-"]})
    return {**d, "method": a.method, "model": a.model, "points": pts, "box": a.box.split(",") if a.box else None, "feather": a.feather, "output": a.output,
            "decontaminate": not a.no_decontaminate, "smooth": not a.no_smooth, "refine": not a.no_refine, "every": a.every}


def parse(d: dict) -> MaskJob | DepthJob:
    d = dict(d)
    kind = d.pop("kind", None)
    if kind not in ("mask", "depth"):
        raise WorkerError("bad_request", "kind is mask or depth")
    try:
        return (MaskJob if kind == "mask" else DepthJob).model_validate_json(json.dumps(d))
    except ValidationError as e:
        raise WorkerError("bad_request", " · ".join(f"{'.'.join(map(str, x['loc']))}: {x['msg']}".lstrip(": ") for x in e.errors()[:6])) from e


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--data-dir")
    p.add_argument("--tmp", help=argparse.SUPPRESS)
    sub = p.add_subparsers(dest="what", required=True)
    sub.add_parser("run")
    for k in ("mask", "depth"):
        q = sub.add_parser(k)
        q.add_argument("--input", required=True)
        q.add_argument("--out-dir", required=True)
        if k == "depth":
            q.add_argument("--bits", type=int, default=8)
        else:
            q.add_argument("--method", default="matting")
            q.add_argument("--model", default="auto")
            q.add_argument("--point", action="append", default=[], metavar="FRAME,X,Y[,-]")
            q.add_argument("--box", metavar="L,T,R,B")
            q.add_argument("--feather", type=float, default=0)
            q.add_argument("--output", default="grey")
            q.add_argument("--every", type=int, default=1)
            for f in ("decontaminate", "smooth", "refine"):
                q.add_argument(f"--no-{f}", action="store_true")
    a = p.parse_args()
    logging.basicConfig(stream=sys.stderr, level=logging.INFO, format="%(levelname)s %(message)s")
    out = os.dup(1)
    os.dup2(2, 1)                 # whatever a library prints goes to stderr
    say = lambda event, **d: os.write(out, (json.dumps({"event": event, **d}, ensure_ascii=False) + "\n").encode())  # noqa: E731
    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    s = Settings()
    if a.data_dir:
        s = replace(s, data_dir=Path(a.data_dir))
    try:
        job = parse(request(a))
        from ai_vfx.pipeline import run
        done = run(job, s, lambda **d: say("progress", **d), Path(a.tmp) if a.tmp else None)
        say("done", out_dir=job.out_dir, **done)
        return 0
    except WorkerError as e:
        say("error", code=e.code, message=e.message)
        return e.exit
    except Stopped:
        say("error", code="stopped", message="stopped")
        return 143
    except Exception as e:  # noqa: BLE001
        logging.exception("failed")
        say("error", code="failed", message=f"{type(e).__name__}: {e}"[:500])
        return 3


if __name__ == "__main__":
    sys.exit(main())
