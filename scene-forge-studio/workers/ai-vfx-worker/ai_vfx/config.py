"""Everything that can be set from outside, read once from the environment."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


def _int(name: str, default: int) -> int:
    v = os.environ.get(name, "").strip()
    return int(v) if v else default


def free_memory() -> float:
    """Gigabytes this process may still take: the machine's, or its container's (cgroup) if that is less."""
    def num(p: str, key: str = "") -> int | None:
        try:
            t = Path(p).read_text()
            return int(next(x.split()[1] for x in t.splitlines() if x.split()[0] == key)) if key else int(t)
        except (OSError, ValueError, StopIteration, IndexError):
            return None                      # ("max" = no limit)
    free = (num("/proc/meminfo", "MemAvailable:") or 1 << 40) * 1024
    for limit, used, stat, cache in (("memory.max", "memory.current", "memory.stat", "inactive_file"), ("memory/memory.limit_in_bytes", "memory/memory.usage_in_bytes", "memory/memory.stat", "total_inactive_file")):
        a, b = num(f"/sys/fs/cgroup/{limit}"), num(f"/sys/fs/cgroup/{used}")
        if a and b:
            free = min(free, a - b + (num(f"/sys/fs/cgroup/{stat}", cache) or 0))
    return free / 1e9


@dataclass(frozen=True)
class Settings:
    data_dir: Path = field(default_factory=lambda: Path(os.environ.get("DATA_DIR") or "/data"))
    models_dir: Path = field(default_factory=lambda: Path(os.environ.get("MODELS_DIR") or Path(__file__).resolve().parent.parent / "models"))
    mock: bool = field(default_factory=lambda: os.environ.get("LOCAL_MOCK") == "1")
    token: str = field(default_factory=lambda: os.environ.get("AI_VFX_TOKEN", ""))
    max_queue: int = field(default_factory=lambda: _int("MAX_QUEUE", 8))
    max_frames: int = field(default_factory=lambda: _int("MAX_FRAMES", 1800))
    max_pixels: int = field(default_factory=lambda: _int("MAX_PIXELS", 4096 * 2304))
    max_input_mb: int = field(default_factory=lambda: _int("MAX_INPUT_MB", 2048))
    job_timeout: int = field(default_factory=lambda: _int("JOB_TIMEOUT_S", 4 * 3600))
    threads: int = field(default_factory=lambda: _int("THREADS", 0))
    device: str = field(default_factory=lambda: os.environ.get("DEVICE") or "auto")
