"""One job at a time, the others wait. Each runs in a process of its own (cli.py run): a cancel or a time limit really stops it, a
crash inside a network doesn't take the server along, and its memory comes back."""
from __future__ import annotations

import json
import logging
import os
import shutil
import signal
import subprocess
import sys
import threading
import time
import uuid
from collections import OrderedDict, deque
from pathlib import Path

from . import video
from .config import Settings
from .errors import WorkerError
from .paths import input_file, output_dir
from .schemas import DepthJob, JobStatus, MaskJob

log = logging.getLogger("ai-vfx")
CLI = Path(__file__).resolve().parent.parent / "cli.py"
KEEP = 500                       # finished jobs remembered
GRACE = 5                        # seconds a stopped job has to tidy up by itself


class Jobs:
    def __init__(self, s: Settings):
        self.s, self.all, self.wait = s, OrderedDict(), deque()
        self.lock = threading.Condition()
        self.running: str | None = None
        self.child: subprocess.Popen | None = None
        self.closing = False
        self.thread = threading.Thread(target=self._loop, name="jobs", daemon=True)
        self.thread.start()

    def add(self, kind: str, job: MaskJob | DepthJob) -> JobStatus:
        body = {"kind": kind, **job.model_dump(mode="json")}
        with self.lock:
            old = self.all.get(job.job_id) if job.job_id else None
            if old and old[1] == body and old[0].status in ("queued", "running", "completed"):
                return old[0].model_copy()                    # the same request again: the same job
            if old and old[0].status in ("queued", "running", "completed"):
                raise WorkerError("job_exists", f"another job is called {job.job_id}", 409)
        self._ready(kind, job)
        out = output_dir(self.s.data_dir, job.out_dir)
        video.probe(input_file(self.s.data_dir, job.input), self.s)
        st = JobStatus(id=job.job_id or uuid.uuid4().hex, kind=kind, out_dir=job.out_dir, pattern=f"{kind}_%05d.png", mocked=self.s.mock)
        with self.lock:
            if len(self.wait) >= self.s.max_queue:
                raise WorkerError("busy", f"{len(self.wait)} jobs are waiting already", 429)
            for x in [*self.wait, *([self.running] if self.running else [])]:
                if x == st.id:
                    raise WorkerError("job_exists", f"another job is called {st.id}", 409)
                if output_dir(self.s.data_dir, self.all[x][1]["out_dir"]) == out:
                    raise WorkerError("out_dir_used", "a waiting job writes there", 409)
            self.all.pop(st.id, None)
            self.all[st.id] = (st, body)
            self.wait.append(st.id)
            for k in [k for k, (x, _) in self.all.items() if x.status not in ("queued", "running")][:max(0, len(self.all) - KEEP)]:
                del self.all[k]
            self.lock.notify_all()
            return st.model_copy()

    def _ready(self, kind, job):
        """Missing weights are said now, not when the job's turn comes."""
        if self.s.mock:
            return
        from .models import matting_model, need
        from .track import Sam2Tracker
        if kind == "depth":
            need(self.s, "depth")
        elif job.method == "matting":
            need(self.s, job.model if job.model != "auto" else matting_model(self.s, "auto"))
        elif not (job.method == "track" and job.model in ("auto", "sam2") and Sam2Tracker.ready(self.s)):
            if job.model == "sam2":
                need(self.s, "sam2")
                raise WorkerError("model_missing", "SAM 2 needs PyTorch: pip install torch torchvision sam2", 503, 4)
            need(self.s, "efficientsam")

    def get(self, id: str) -> JobStatus:
        with self.lock:
            if id not in self.all:
                raise WorkerError("no_job", f"no job called {id}", 404)
            return self.all[id][0].model_copy(deep=True)

    def cancel(self, id: str) -> JobStatus:
        with self.lock:
            if id not in self.all:
                raise WorkerError("no_job", f"no job called {id}", 404)
            st = self.all[id][0]
            if st.status in ("queued", "running"):
                if id in self.wait:
                    self.wait.remove(id)
                st.status, st.stage = "cancelled", None
                if self.running == id and self.child:
                    self._stop(self.child)
            return st.model_copy(deep=True)

    def close(self):
        with self.lock:
            self.closing = True
            for id in [*self.wait, *([self.running] if self.running else [])]:
                self.all[id][0].status = "cancelled"
            self.wait.clear()
            if self.child:
                self._stop(self.child)
            self.lock.notify_all()
        self.thread.join(GRACE + 5)

    @staticmethod
    def _stop(p: subprocess.Popen):
        """Ask, then insist (the whole group: ffmpeg too)."""
        def send(sig):
            try:
                os.killpg(p.pid, sig)
            except ProcessLookupError:
                pass
        send(signal.SIGTERM)

        def insist():
            try:
                p.wait(GRACE)
            except subprocess.TimeoutExpired:
                send(signal.SIGKILL)
        threading.Thread(target=insist, daemon=True).start()

    def _loop(self):
        while True:
            with self.lock:
                while not self.wait and not self.closing:
                    self.lock.wait()
                if self.closing:
                    return
                id = self.wait.popleft()
                st, body = self.all[id]
                self.running, st.status = id, "running"
            try:
                self._one(st, body)
            except Exception as e:  # noqa: BLE001
                log.exception("job %s", id)
                with self.lock:
                    if st.status == "running":
                        st.status, st.error = "failed", {"code": "failed", "message": str(e)[:500]}
            with self.lock:
                self.running = self.child = None
                st.stage = None

    def _one(self, st: JobStatus, body: dict):
        out = output_dir(self.s.data_dir, body["out_dir"])
        tmp = out.parent / f".{out.name[:80]}.tmp-{uuid.uuid4().hex[:8]}"
        late = threading.Event()
        t0 = time.monotonic()
        try:
            with self.lock:
                if st.status != "running":
                    return
                p = self.child = subprocess.Popen([sys.executable, str(CLI), "--data-dir", str(self.s.data_dir), "--tmp", str(tmp), "run"], stdin=subprocess.PIPE,
                                                  stdout=subprocess.PIPE, start_new_session=True, env={**os.environ, "MODELS_DIR": str(self.s.models_dir), "LOCAL_MOCK": "1" if self.s.mock else "0"})
            p.stdin.write(json.dumps(body).encode())
            p.stdin.close()

            def limit():
                late.set()
                self._stop(p)
            timer = threading.Timer(self.s.job_timeout, limit)
            timer.start()
            last = {}
            try:
                for line in p.stdout:
                    try:
                        last = json.loads(line)
                    except ValueError:
                        continue
                    with self.lock:
                        for k in ("progress", "stage", "frames", "fps", "width", "height", "model", "device", "mocked", "uncertain"):
                            if k in last:
                                setattr(st, k, last[k])
                code = p.wait()
            finally:
                timer.cancel()
            with self.lock:
                if st.status != "running":
                    return
                if code == 0 and last.get("event") == "done":
                    st.status, st.progress = "completed", 1
                elif late.is_set():
                    st.status, st.error = "failed", {"code": "timeout", "message": f"stopped after {self.s.job_timeout} seconds"}
                else:
                    st.status = "failed"
                    st.error = {"code": last["code"], "message": last["message"]} if last.get("event") == "error" else {"code": "crashed", "message": f"the job's process ended with {code} (out of memory?)"}
            log.info("job %s %s in %.1fs", st.id, st.status, time.monotonic() - t0)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
