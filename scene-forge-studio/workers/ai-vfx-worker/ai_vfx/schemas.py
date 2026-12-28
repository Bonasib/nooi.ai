"""What a request may say (the same meaning as MaskRequest in packages/contracts/src/jobs.ts). Unknown keys are refused."""
from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Id = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,79}$")]
Rel = Annotated[str, StringConstraints(min_length=1, max_length=300)]
Unit = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Point(Strict):
    frame: int = Field(0, ge=0, le=36_000)
    at: tuple[Unit, Unit]
    keep: bool = True


class JobRequest(Strict):
    job_id: Id | None = None
    input: Rel
    out_dir: Rel


class MaskJob(JobRequest):
    method: Literal["matting", "segment", "track"] = "matting"
    model: Literal["auto", "birefnet", "u2net", "modnet", "efficientsam", "sam2"] = "auto"
    points: list[Point] = Field(default_factory=list, max_length=50)
    box: tuple[Unit, Unit, Unit, Unit] | None = None          # left, top, right, bottom — on the first point's frame, else on frame 0
    feather: float = Field(0, ge=0, le=50)                    # pixels of the clip
    output: Literal["grey", "rgba"] = "grey"
    decontaminate: bool = True                                 # rgba only: the old background's colour taken out of the edge
    smooth: bool = True                                        # over time
    refine: bool = True                                        # the edge, on the full-resolution frame
    every: int = Field(1, ge=1, le=8)                          # matting: the model looks at every n-th frame, optical flow carries the mask between

    @model_validator(mode="after")
    def _check(self):
        if self.box and (self.box[2] <= self.box[0] or self.box[3] <= self.box[1]):
            raise ValueError("box is left, top, right, bottom")
        prompted = bool(self.box or any(p.keep for p in self.points))
        if self.method != "matting" and not prompted:
            raise ValueError(f"{self.method} needs a box or at least one point to keep")
        if self.method == "matting" and (self.box or self.points):
            raise ValueError("matting finds the subject by itself — points and box are for segment and track")
        sam = self.model in ("efficientsam", "sam2")
        if self.model != "auto" and sam != (self.method != "matting"):
            raise ValueError(f"{self.model} isn't for {self.method}")
        if self.model == "sam2" and self.method == "segment":
            raise ValueError("sam2 is for track")
        if self.every > 1 and self.method != "matting":
            raise ValueError("every is for matting")
        return self


class DepthJob(JobRequest):
    bits: Literal[8, 16] = 8


class JobStatus(BaseModel):
    id: str
    kind: Literal["mask", "depth"]
    status: Literal["queued", "running", "completed", "failed", "cancelled"] = "queued"
    progress: float = 0
    stage: str | None = None
    out_dir: str
    pattern: str
    first: int = 0
    frames: int | None = None
    fps: float | None = None
    width: int | None = None
    height: int | None = None
    model: str | None = None
    device: str | None = None
    mocked: bool = False
    uncertain: list[int] = Field(default_factory=list)         # frames where the tracker wasn't sure
    error: dict | None = None
