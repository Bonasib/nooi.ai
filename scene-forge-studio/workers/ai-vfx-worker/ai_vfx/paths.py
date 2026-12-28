"""Relative paths only, resolved (links followed) and checked to be inside DATA_DIR."""
from __future__ import annotations

import os
from pathlib import Path

from .errors import WorkerError


def inside(root: Path, rel: str) -> Path:
    if rel.startswith(("/", "\\")) or "\\" in rel or "\0" in rel or any(p in ("", ".", "..") for p in rel.split("/")):
        raise WorkerError("bad_path", "a relative path inside DATA_DIR is needed")
    base = Path(os.path.realpath(root))
    real = Path(os.path.realpath(base / rel))
    if real == base or not real.is_relative_to(base):
        raise WorkerError("bad_path", "the path leaves DATA_DIR")
    return real


def input_file(root: Path, rel: str) -> Path:
    p = inside(root, rel)
    if not p.is_file():
        raise WorkerError("no_input", f"no file {rel}", 404)
    return p


def output_dir(root: Path, rel: str) -> Path:
    p = inside(root, rel)
    if p.exists() and (not p.is_dir() or any(p.iterdir())):
        raise WorkerError("out_dir_used", f"{rel} is there already and isn't empty", 409)
    return p
