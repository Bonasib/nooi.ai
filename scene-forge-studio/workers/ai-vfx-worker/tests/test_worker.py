"""python -m pytest tests — the parts that need a model are skipped when its file isn't in models/ (download_models.py).
A generated clip: a patterned ball crossing a patterned wall, its true mask known, every frame carrying its own number in the corner."""
import json
import os
import signal
import subprocess
import sys
import time
from dataclasses import replace
from pathlib import Path

import cv2
import numpy as np
import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.environ.setdefault("DATA_DIR", "/tmp")
os.environ.setdefault("THREADS", "2")
from fastapi.testclient import TestClient  # noqa: E402

from ai_vfx.config import Settings  # noqa: E402
from ai_vfx.imgops import Flow, foreground, guided, steady  # noqa: E402
from ai_vfx.jobs import Jobs  # noqa: E402
from ai_vfx.track import Sam2Tracker  # noqa: E402
from ai_vfx.video import read_png  # noqa: E402
from ai_vfx.weights import WEIGHTS  # noqa: E402
from server import create_app  # noqa: E402

W, H, N = 480, 270, 16
MODELS = Settings().models_dir
real = lambda name: pytest.mark.skipif(not WEIGHTS[name].present(MODELS), reason=f"{name} isn't downloaded")  # noqa: E731


def texture(seed, h, w, base, amp):
    r = np.random.default_rng(seed)
    a = sum(cv2.resize(r.normal(0, 1, (max(2, h // k), max(2, w // k), 3)).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC) for k in (60, 24, 9))
    return np.clip(np.array(base, np.float32) + a * amp, 0, 255)


def truth(f, w=W, h=H):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy, r = w * (0.25 + 0.5 * f / (N - 1)), h * (0.55 + 0.08 * np.sin(f / 2)), h * 0.26
    return np.clip(r - np.hypot(xx - cx, yy - cy) + 0.5, 0, 1), cx, cy, r


def picture(f):
    wall, a = texture(1, H, W, (110, 118, 105), 13), truth(f)
    skin = texture(2, int(a[3] * 2) + 4, int(a[3] * 2) + 4, (205, 70, 45), 16)
    s = skin.shape[0]
    M = np.float32([[1, 0, a[1] - s / 2], [0, 1, a[2] - s / 2]])
    ball = cv2.warpAffine(skin, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ball *= np.clip(1.15 - 0.55 * np.hypot(xx - a[1] + a[3] * .4, yy - a[2] + a[3] * .4) / a[3] / 1.4, 0.35, 1.2)[..., None]       # lit from one side: a ball, not a disc
    img = wall * (1 - a[0][..., None]) + ball * a[0][..., None]
    for b in range(8):                         # the frame's number, one block a bit
        img[4:16, 4 + b * 14:16 + b * 14] = 255 if f >> b & 1 else 0
    return np.clip(img, 0, 255).astype(np.uint8)


def number(rgb):
    return sum((rgb[6:14, 6 + b * 14:14 + b * 14].mean() > 128) << b for b in range(8))


def encode(path, frames, *args):
    p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", "30000/1001", "-i", "-", *args, str(path)], stdin=subprocess.PIPE)
    for x in frames:
        p.stdin.write(x.tobytes())
    p.stdin.close()
    assert p.wait() == 0


@pytest.fixture(scope="session")
def data(tmp_path_factory):
    d = tmp_path_factory.mktemp("data")
    (d / "clips").mkdir()
    pics = [picture(f) for f in range(N)]
    encode(d / "clips" / "ball.mp4", pics, "-c:v", "libx264", "-bf", "3", "-g", "9", "-crf", "14", "-pix_fmt", "yuv420p")
    encode(d / "clips" / "كرة حمراء ١.webm", pics, "-c:v", "libvpx-vp9", "-crf", "14", "-b:v", "0", "-deadline", "realtime")
    # frames at uneven times: every one of them must come out once, none doubled
    encode(d / "clips" / "uneven.mkv", pics, "-vf", "setpts='(N+floor(N/3)*2)/(30000/1001)/TB'", "-fps_mode", "vfr", "-c:v", "libx264", "-pix_fmt", "yuv420p")
    encode(d / "clips" / "long.mp4", pics * 14, "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p")
    (d / "clips" / "notes.mp4").write_text("not a video")
    (d / "clips" / "list.mp4").write_text("#EXTM3U\n#EXTINF:1,\nfile:///etc/passwd\n")
    return d


def settings(data, **k):
    return replace(Settings(), data_dir=data, **k)


@pytest.fixture
def mock(data):
    with TestClient(create_app(settings(data, mock=True))) as c:
        yield c


@pytest.fixture(scope="session")
def live(data):
    with TestClient(create_app(settings(data, mock=False))) as c:
        yield c


def wait(c, r, kind="masks", limit=500):
    assert r.status_code == 202, r.text
    id, t = r.json()["id"], time.time()
    while time.time() - t < limit:
        s = c.get(f"/v1/{kind}/{id}").json()
        if s["status"] not in ("queued", "running"):
            return s
        time.sleep(0.1)
    raise AssertionError("took too long")


def clean(data):
    return not [p for p in data.rglob(".*") if ".tmp-" in p.name]


def masks(data, s):
    return [read_png(data / s["out_dir"] / (s["pattern"] % (s["first"] + i))) for i in range(s["frames"])]


def score(ms):
    out = []
    for f, m in enumerate(ms):
        a, g = m > 127, truth(f)[0] > 0.5
        out.append(np.count_nonzero(a & g) / np.count_nonzero(a | g))
    return np.array(out)


# ---- without a model
@pytest.mark.parametrize("clip", ["ball.mp4", "كرة حمراء ١.webm", "uneven.mkv"])
def test_frame_exact(mock, data, clip):
    s = wait(mock, mock.post("/v1/masks", json={"input": f"clips/{clip}", "out_dir": f"قناع/{clip}", "output": "rgba", "decontaminate": False}))
    assert (s["status"], s["frames"], s["width"], s["height"], s["mocked"], s["model"]) == ("completed", N, W, H, True, "mock"), s
    pics = masks(data, s)
    assert [number(p[..., :3]) for p in pics] == list(range(N)) and pics[0].shape == (H, W, 4)
    if clip != "uneven.mkv":
        assert abs(s["fps"] - 30000 / 1001) < 0.02
    names = sorted(p.name for p in (data / s["out_dir"]).iterdir())
    assert names == ["manifest.json", *[f"mask_{i:05d}.png" for i in range(N)]] and clean(data)
    assert json.loads((data / s["out_dir"] / "manifest.json").read_text("utf-8"))["mocked"] is True


def test_a_picture_and_grey(mock, data):
    cv2.imwrite(str(data / "clips" / "one.png"), picture(3))
    s = wait(mock, mock.post("/v1/masks", json={"input": "clips/one.png", "out_dir": "one"}))
    assert s["frames"] == 1 and masks(data, s)[0].shape == (H, W) and masks(data, s)[0].dtype == np.uint8


@pytest.mark.parametrize("bad", ["../secret", "/etc/passwd", "clips/../../x", "clips//ball.mp4", "clips\\ball.mp4", "./clips/ball.mp4", "link/passwd", ""])
def test_paths_stay_inside(mock, data, bad):
    if not (data / "link").exists():
        os.symlink("/etc", data / "link")
    for body in ({"input": bad, "out_dir": "x"}, {"input": "clips/ball.mp4", "out_dir": bad}):
        r = mock.post("/v1/masks", json=body)
        assert r.status_code == 422 and r.json()["error"]["code"] in ("bad_path", "bad_request") and str(data) not in r.text


@pytest.mark.parametrize("change,code", [
    ({"input": "clips/none.mp4"}, 404), ({"input": "clips/notes.mp4"}, 415), ({"input": "clips/list.mp4"}, 415), ({"out_dir": "clips"}, 409), ({"method": "track"}, 422), ({"method": "matting", "points": [{"at": [0.5, 0.5]}]}, 422),
    ({"method": "track", "box": [0.6, 0, 0.2, 1]}, 422), ({"feather": -1}, 422), ({"surprise": 1}, 422), ({"method": "track", "points": [{"at": [1.5, 0]}]}, 422), ({"model": "sam2"}, 422), ({"job_id": "../x"}, 422)])
def test_refusals(mock, change, code):
    r = mock.post("/v1/masks", json={"input": "clips/ball.mp4", "out_dir": "never", **change})
    assert r.status_code == code and r.json()["error"]["message"], r.text


def test_limits(data):
    for k, v in (("max_frames", 5), ("max_pixels", 1000), ("max_input_mb", 0)):
        with TestClient(create_app(settings(data, mock=True, **{k: v}))) as c:
            assert c.post("/v1/masks", json={"input": "clips/ball.mp4", "out_dir": "never"}).status_code == 413
    with TestClient(create_app(settings(data, mock=True, token="s3cret"))) as c:
        assert c.get("/v1/masks/x").status_code == 401 and c.get("/v1/masks/x", headers={"Authorization": "Bearer s3cret"}).status_code == 404 and c.get("/health").status_code == 200


def test_queue_cancel_and_the_same_job_twice(data):
    with TestClient(create_app(settings(data, mock=True, max_queue=2))) as c:
        body = lambda i: {"job_id": f"q{i}", "input": "clips/long.mp4", "out_dir": f"q/{i}"}  # noqa: E731
        assert c.post("/v1/masks", json=body(0)).status_code == 202
        while c.get("/v1/masks/q0").json()["stage"] != "edges":
            time.sleep(0.05)
        assert c.post("/v1/masks", json=body(1)).status_code == 202
        assert c.post("/v1/masks", json={**body(3), "out_dir": "q/1"}).status_code == 409                    # another one into its folder
        assert c.post("/v1/masks", json=body(2)).status_code == 202
        assert c.post("/v1/masks", json=body(1)).json()["id"] == "q1"                                          # the same request
        assert c.post("/v1/masks", json={**body(1), "feather": 3}).status_code == 409                         # another one with its name
        r = c.post("/v1/masks", json=body(3))
        assert r.status_code == 429 and r.headers["retry-after"]
        assert c.post("/v1/masks/q0/cancel").json()["status"] == "cancelled"                                   # the running one
        assert c.post("/v1/masks/q2/cancel").json()["status"] == "cancelled"                                   # a waiting one
        t = time.time()
        while c.get("/v1/masks/q1").json()["status"] == "queued":
            assert time.time() - t < 15
            time.sleep(0.05)
        assert not (data / "q/0").exists() and not (data / "q/2").exists()
    assert clean(data) and not (data / "q/1").exists()                                                          # closing the server ends the job too


def test_time_limit(data):
    with TestClient(create_app(settings(data, mock=True, job_timeout=1))) as c:
        s = wait(c, c.post("/v1/masks", json={"input": "clips/long.mp4", "out_dir": "late"}))
        assert s["status"] == "failed" and s["error"]["code"] == "timeout"
    assert clean(data) and not (data / "late").exists()


def test_missing_weights_are_said(data, tmp_path):
    with TestClient(create_app(settings(data, mock=False, models_dir=tmp_path))) as c:
        for path, body in (("masks", {}), ("masks", {"model": "modnet"}), ("masks", {"method": "track", "points": [{"at": [0.5, 0.5]}]}), ("depth", {})):
            r = c.post(f"/v1/{path}", json={"input": "clips/ball.mp4", "out_dir": "never", **body})
            assert r.status_code == 503 and "python download_models.py" in r.json()["error"]["message"]
        h = c.get("/health").json()
        assert h["ok"] is False and not any(m["present"] for m in h["models"].values())


def cli(data, *args, env=None, **k):
    return subprocess.Popen([sys.executable, str(ROOT / "cli.py"), "--data-dir", str(data), *args], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env={**os.environ, **(env or {})}, **k)


def test_cli(data):
    p = cli(data, "mask", "--input", "clips/ball.mp4", "--out-dir", "cli/a", env={"LOCAL_MOCK": "1"})
    out, err = p.communicate(timeout=60)
    lines = [json.loads(x) for x in out.splitlines()]
    assert p.returncode == 0 and lines[-1]["event"] == "done" and lines[-1]["frames"] == N and lines[-1]["mocked"] is True and "LOCAL_MOCK" in err
    p = cli(data, "mask", "--input", "clips/ball.mp4", "--out-dir", "cli/a", env={"LOCAL_MOCK": "1"})
    assert json.loads(p.communicate(timeout=60)[0].splitlines()[-1])["code"] == "out_dir_used" and p.returncode == 2
    p = cli(data, "mask", "--input", "clips/long.mp4", "--out-dir", "cli/b", env={"LOCAL_MOCK": "1"})
    for line in p.stdout:
        if json.loads(line).get("stage") == "edges":
            break
    p.send_signal(signal.SIGTERM)
    p.communicate(timeout=30)
    assert p.returncode == 143 and not (data / "cli/b").exists() and clean(data)


# ---- the image maths
def test_the_edge_finds_the_picture():
    rgb, true = picture(8), truth(8)[0]
    rough = cv2.GaussianBlur(true, (0, 0), 2)              # as soft as a network's answer scaled up
    mae = lambda a: np.abs(a - true).mean()  # noqa: E731
    assert mae(guided(rgb, rough, 4)) < 0.6 * mae(rough)


def test_one_wrong_frame_goes_away():
    flow, p = Flow(), [picture(f) for f in (6, 7, 8)]
    look, m = [flow.small(x) for x in p], [truth(f)[0] for f in (6, 7, 8)]
    wrong = m[1].copy()
    wrong[:, : int(truth(7)[1])] = 0                                   # half the ball missing for one frame
    fixed = steady(flow.warp(m[0], look[0], look[1]), wrong, flow.warp(m[2], look[2], look[1]))
    err = lambda a: np.abs(a - m[1]).mean()  # noqa: E731
    assert err(fixed) < 0.35 * err(wrong)
    assert err(steady(flow.warp(m[0], look[0], look[1]), m[1], flow.warp(m[2], look[2], look[1]))) < 0.004      # and a good one stays


def test_no_halo():
    a = cv2.GaussianBlur(truth(8)[0], (0, 0), 3)
    red, green = np.full((H, W, 3), (200, 40, 40), np.float32), np.full((H, W, 3), (20, 220, 60), np.float32)
    seen = (red * a[..., None] + green * (1 - a[..., None])).astype(np.uint8)
    edge = (a > 0.2) & (a < 0.8)
    before, after = np.abs(seen[edge] - red[edge]).mean(), np.abs(foreground(seen, a)[edge].astype(np.float32) - red[edge]).mean()
    assert after < 0.3 * before


# ---- with the real models
def report(name, s, iou):
    print(f"\n{name}: {s['model']} on {s['device']} — IoU mean {iou.mean():.4f}, worst {iou.min():.4f}, uncertain {s['uncertain']}")


@real("u2net")
def test_matting(live, data):
    s = wait(live, live.post("/v1/masks", json={"input": "clips/ball.mp4", "out_dir": "real/u2", "model": "u2net"}))
    assert s["status"] == "completed", s
    iou = score(masks(data, s))
    report("matting", s, iou)
    assert s["mocked"] is False and iou.mean() > 0.95 and iou.min() > 0.9
    s = wait(live, live.post("/v1/masks", json={"input": "clips/ball.mp4", "out_dir": "real/u2_4", "model": "u2net", "every": 4}))
    iou = score(masks(data, s))
    report("matting, every 4th frame", s, iou)
    assert iou.mean() > 0.93


@real("efficientsam")
def test_track_from_the_middle(live, data):
    f = 7
    _, x, y, _ = truth(f)
    s = wait(live, live.post("/v1/masks", json={"input": "clips/كرة حمراء ١.webm", "out_dir": "real/تتبع", "method": "track", "model": "efficientsam", "points": [{"frame": f, "at": [float(x / W), float(y / H)]}]}))
    assert s["status"] == "completed", s
    iou = score(masks(data, s))
    report("track, one point on frame 7", s, iou)
    assert iou.mean() > 0.95 and iou.min() > 0.9


@real("efficientsam")
def test_segment_one_place(live, data):
    cv2.imwrite(str(data / "clips" / "still.png"), cv2.cvtColor(picture(0), cv2.COLOR_RGB2BGR))
    _, x, y, r = truth(0)
    s = wait(live, live.post("/v1/masks", json={"input": "clips/still.png", "out_dir": "real/seg", "method": "segment", "box": [float(v) for v in ((x - r) / W, (y - r) / H, (x + r) / W, (y + r) / H)]}))
    assert score(masks(data, s))[0] > 0.95
    s = wait(live, live.post("/v1/masks", json={"input": "clips/still.png", "out_dir": "real/late", "method": "track", "model": "efficientsam", "points": [{"frame": 9, "at": [0.5, 0.5]}]}))
    assert s["status"] == "failed" and s["error"]["code"] == "bad_points" and clean(data)


@real("efficientsam")
def test_cancel_a_real_job(live, data):
    id = live.post("/v1/masks", json={"input": "clips/long.mp4", "out_dir": "real/stop", "method": "track", "model": "efficientsam", "points": [{"at": [0.25, 0.55]}]}).json()["id"]
    t = time.time()
    while live.get(f"/v1/masks/{id}").json()["progress"] < 0.035 and time.time() - t < 120:
        time.sleep(0.1)
    live.post(f"/v1/masks/{id}/cancel")
    t = time.time()
    while live.get("/health").json()["running"]:
        assert time.time() - t < 10
        time.sleep(0.1)
    assert clean(data) and not (data / "real/stop").exists() and live.get(f"/v1/masks/{id}").json()["status"] == "cancelled"


@real("depth")
def test_depth(live, data):
    """A ball before a wall: it is nearer, in every frame, and the wall's brightness doesn't pump."""
    encode(data / "clips" / "short.mp4", [picture(f) for f in range(5)], "-c:v", "libx264", "-crf", "14", "-pix_fmt", "yuv420p")
    s = wait(live, live.post("/v1/depth", json={"input": "clips/short.mp4", "out_dir": "real/depth", "bits": 16}), "depth")
    assert s["status"] == "completed" and s["pattern"] == "depth_%05d.png" and s["frames"] == 5, s
    d = [x.astype(np.float32) / 65535 for x in masks(data, s)]
    ball, wall = [np.median(x[truth(f)[0] > 0.9]) for f, x in enumerate(d)], [np.median(x[60:140, 380:]) for x in d]
    print(f"\ndepth: ball {np.round(ball, 2)} · wall {np.round(wall, 2)}")
    assert d[0].dtype == np.float32 and all(b > w + 0.15 for b, w in zip(ball, wall)) and np.ptp(wall) < 0.08


@pytest.mark.skipif(not Sam2Tracker.ready(Settings()), reason="SAM 2 (torch, sam2, its weights) isn't installed")
def test_sam2(live, data):
    encode(data / "clips" / "six.mp4", [picture(f) for f in range(6)], "-c:v", "libx264", "-crf", "14", "-pix_fmt", "yuv420p")
    _, x, y, _ = truth(3)
    s = wait(live, live.post("/v1/masks", json={"input": "clips/six.mp4", "out_dir": "real/sam2", "method": "track", "points": [{"frame": 3, "at": [float(x / W), float(y / H)]}]}))
    assert s["status"] == "completed" and s["model"] == "sam2.1_hiera_tiny", s
    iou = score(masks(data, s))
    report("track", s, iou)
    assert iou.min() > 0.93
