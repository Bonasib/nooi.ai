"""The HTTP side: uvicorn server:app --host 0.0.0.0 --port 8810 (one process: the queue is in its memory)."""
from __future__ import annotations

import hmac
import logging
import shutil
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from ai_vfx.config import Settings
from ai_vfx.errors import WorkerError
from ai_vfx.jobs import Jobs
from ai_vfx.schemas import DepthJob, JobStatus, MaskJob
from ai_vfx.track import Sam2Tracker
from ai_vfx.weights import WEIGHTS

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("ai-vfx")


def create_app(s: Settings | None = None) -> FastAPI:
    s = s or Settings()

    @asynccontextmanager
    async def life(app: FastAPI):
        if s.mock:
            log.warning("LOCAL_MOCK=1: every mask and depth map is a drawing, not a model's work")
        if not s.data_dir.is_dir():
            raise RuntimeError(f"DATA_DIR {s.data_dir} isn't there")
        app.state.jobs = Jobs(s)
        yield
        app.state.jobs.close()

    async def allowed(request: Request):
        if s.token and not hmac.compare_digest(request.headers.get("authorization", "").encode(), f"Bearer {s.token}".encode()):
            raise WorkerError("not_allowed", "a token is needed", 401)

    app = FastAPI(title="ai-vfx-worker", version="1.0.0", lifespan=life)
    auth = [Depends(allowed)]

    @app.exception_handler(WorkerError)
    async def _e(_: Request, e: WorkerError):
        return JSONResponse({"error": {"code": e.code, "message": e.message}, "mocked": s.mock}, e.status, {"Retry-After": "30"} if e.status == 429 else None)

    @app.exception_handler(RequestValidationError)
    async def _v(_: Request, e: RequestValidationError):
        return JSONResponse({"error": {"code": "bad_request", "message": " · ".join(f"{'.'.join(str(p) for p in x['loc'][1:])}: {x['msg']}".lstrip(": ") for x in e.errors()[:6])}, "mocked": s.mock}, 422)

    @app.get("/health")
    def health():
        import onnxruntime as ort
        ffmpeg = bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))
        models = {k: {"label": w.label, "licence": w.licence, "present": w.present(s.models_dir)} for k, w in WEIGHTS.items()}
        models["sam2"]["present"] = Sam2Tracker.ready(s)
        gpu = s.device != "cpu" and "CUDAExecutionProvider" in ort.get_available_providers()
        ready = s.mock or all(models[k]["present"] for k in ("birefnet", "efficientsam", "depth"))
        return {"ok": ffmpeg and ready, "ffmpeg": ffmpeg, "device": "gpu" if gpu else "cpu", "models": models, "queue": len(app.state.jobs.wait), "running": app.state.jobs.running, "mocked": s.mock}

    @app.post("/v1/masks", status_code=202, dependencies=auth, response_model=JobStatus)
    def mask(job: MaskJob):
        return app.state.jobs.add("mask", job)

    @app.post("/v1/depth", status_code=202, dependencies=auth, response_model=JobStatus)
    def depth(job: DepthJob):
        return app.state.jobs.add("depth", job)

    @app.get("/v1/masks/{id}", dependencies=auth, response_model=JobStatus)
    @app.get("/v1/depth/{id}", dependencies=auth, response_model=JobStatus)
    def status(id: str):
        return app.state.jobs.get(id)

    @app.post("/v1/masks/{id}/cancel", dependencies=auth, response_model=JobStatus)
    @app.post("/v1/depth/{id}/cancel", dependencies=auth, response_model=JobStatus)
    def cancel(id: str):
        return app.state.jobs.cancel(id)

    return app


app = create_app()
