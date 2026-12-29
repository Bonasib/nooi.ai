"""Frames made before, kept by what is in them. A frame's name is a hash of everything that can change it (render_scene.py: Frames), so a
frame that is found is the frame that would be drawn. Several renders may share one folder.

A frame is written under another name and renamed when it is whole; one that isn't whole all the same (the power went) is thrown away when
it is read. The least recently used go first once the folder is over its size. Nothing here ever fails a render: without the folder every
frame is simply drawn."""
from __future__ import annotations

import os
import shutil
import tempfile
import time
from pathlib import Path

HEAD, TAIL = b"\x89PNG\r\n\x1a\n", b"\0\0\0\0IEND\xaeB`\x82"
STALE = 3600   # seconds after which a frame that is still being written belongs to a render that died


def whole(p: Path) -> bool:
    try:
        with p.open("rb") as f:
            head = f.read(len(HEAD))
            f.seek(-len(TAIL), os.SEEK_END)
            return head == HEAD and f.read() == TAIL
    except OSError:
        return False


class FrameCache:
    def __init__(self, root: str, limit: int):
        self.root, self.limit, self.size, self.problem = Path(os.path.abspath(root)), limit, 0, None
        try:
            self.root.mkdir(parents=True, exist_ok=True)
            self.trim()
        except OSError as e:
            self.problem = f"frames can't be kept for later: {e.strerror}"

    def path(self, key: str) -> Path:
        return self.root / key[:2] / f"{key}.png"

    def has(self, key: str) -> bool:
        return whole(self.path(key))

    def get(self, key: str, to: Path) -> bool:
        """The kept frame copied to `to` (a copy: nobody can write into the kept one through it)."""
        p = self.path(key)
        try:
            if not whole(p):
                p.unlink(missing_ok=True)
                return False
            shutil.copyfile(p, to)
            if not whole(to):
                to.unlink(missing_ok=True)
                return False
        except OSError:              # another render cleared it just now
            to.unlink(missing_ok=True)
            return False
        try:
            os.utime(p)              # used now: it is the last to go
        except OSError:
            pass
        return True

    def put(self, key: str, frame: Path) -> None:
        if self.problem:
            return
        p, tmp = self.path(key), None
        try:
            size = frame.stat().st_size
            if size > self.limit or not whole(frame):
                return
            p.parent.mkdir(exist_ok=True)
            fd, name = tempfile.mkstemp(prefix=".tmp-", dir=p.parent)
            tmp = Path(name)
            with os.fdopen(fd, "wb") as out, frame.open("rb") as f:
                shutil.copyfileobj(f, out)
                out.flush()
                os.fsync(out.fileno())
            os.replace(tmp, p)
            tmp = None
            self.size += size
            if self.size > self.limit:
                self.trim()
        except OSError as e:         # the disk is full, say: this render goes on without keeping
            self.problem = f"frames can't be kept for later: {e.strerror}"
        finally:
            if tmp:
                tmp.unlink(missing_ok=True)

    def trim(self) -> None:
        """Counts what is there (other renders write too) and, over the limit, deletes the oldest down to nine tenths of it."""
        found, old = [], time.time() - STALE
        for p in self.root.glob("??/*"):
            try:
                s = p.stat()
                if p.name.startswith(".tmp-"):
                    if s.st_mtime < old:
                        p.unlink()
                elif p.suffix == ".png":
                    found.append((s.st_mtime_ns, s.st_size, p))
            except OSError:
                continue
        self.size = sum(x[1] for x in found)
        if self.size <= self.limit:
            return
        for _, size, p in sorted(found, key=lambda x: x[0]):
            if self.size <= self.limit * 0.9:
                break
            try:
                p.unlink()
            except FileNotFoundError:
                pass
            except OSError:
                continue
            self.size -= size
