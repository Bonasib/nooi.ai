#!/usr/bin/env python3
"""Downloads the model weights, checks their sha256, and puts them in MODELS_DIR (default: models/ beside this file).

    python download_models.py                  the ones the worker uses by itself (about 390 MB)
    python download_models.py modnet depth     only these
    python download_models.py sam2             SAM 2.1's tracker (also needs: pip install torch torchvision sam2)
    python download_models.py --check          nothing is downloaded; the files that are there are checked
"""
from __future__ import annotations

import argparse
import hashlib
import os
import sys
import tempfile
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ai_vfx.config import Settings  # noqa: E402
from ai_vfx.weights import WEIGHTS, File  # noqa: E402


def sha(p: Path) -> str:
    with open(p, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def fetch(f: File, folder: Path) -> None:
    fd, tmp = tempfile.mkstemp(prefix=f".{f.name}.", dir=folder)
    h, n = hashlib.sha256(), 0
    try:
        with os.fdopen(fd, "wb") as out, urllib.request.urlopen(urllib.request.Request(f.url, headers={"User-Agent": "ai-vfx-worker"}), timeout=60) as r:
            while b := r.read(1 << 20):
                n += len(b)
                if n > f.size:
                    raise ValueError("bigger than it should be")
                h.update(b)
                out.write(b)
        if n != f.size or h.hexdigest() != f.sha256:
            raise ValueError(f"not the file we know (sha256 {h.hexdigest()}, {n} bytes)")
        os.chmod(tmp, 0o644)
        os.replace(tmp, folder / f.name)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def main() -> int:
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("names", nargs="*", metavar="model", help=" · ".join(WEIGHTS))
    a.add_argument("--check", action="store_true")
    o = a.parse_args()
    if bad := [n for n in o.names if n not in WEIGHTS]:
        a.error(f"no model called {bad[0]} — there are: {', '.join(WEIGHTS)}")
    folder = Settings().models_dir
    folder.mkdir(parents=True, exist_ok=True)
    failed = 0
    for w in [WEIGHTS[n] for n in o.names] or [w for w in WEIGHTS.values() if w.default]:
        for f in w.files:
            p = folder / f.name
            if p.is_file() and sha(p) == f.sha256:
                print(f"ok       {f.name}")
                continue
            if o.check:
                print(f"{'WRONG' if p.exists() else 'missing':8} {f.name}")
                failed += 1
                continue
            print(f"download {f.name}  {f.size / 1e6:.0f} MB  ({w.label}, {w.licence})", flush=True)
            try:
                fetch(f, folder)
            except (OSError, ValueError) as e:
                print(f"FAILED   {f.name}: {e}", file=sys.stderr)
                failed += 1
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
