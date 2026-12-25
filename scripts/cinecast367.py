"""v367: the ready characters on a film set. From each clean picture of a character: the person cut out of the plain wall (ISNet + a colour key
for the hair) and a small relief picture (R, G = which way the surface faces, B = how near it is) so light can move over the face.
  python3 scripts/cinecast367.py <folder with isnet-general-use.onnx and model-f6b98070.onnx (MiDaS 2.1)> [id …]
Writes public/cast/<id>/c-<view>.webp (picture + transparency) and n-<view>.webp (relief)."""
import sys, os, glob, cv2, numpy as np, onnxruntime as ort
D = sys.argv[1] + "/"; ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "cast"); O = ort.SessionOptions(); O.intra_op_num_threads = 2
ISN = ort.InferenceSession(D + "isnet-general-use.onnx", O, providers=["CPUExecutionProvider"]); MID = ort.InferenceSession(D + "model-f6b98070.onnx", O, providers=["CPUExecutionProvider"]); K = (0, 0)
def isnet(im):
    # room under the shoulders and at the sides, so a picture cut at its edge is not read as a soft edge
    h, w = im.shape[:2]; p = cv2.copyMakeBorder(im, 0, h // 6, 0, 0, cv2.BORDER_REPLICATE)
    x = cv2.resize(p, (1024, 1024), interpolation=cv2.INTER_CUBIC)[:, :, ::-1].astype(np.float32) / 255 - .5
    y = ISN.run(None, {ISN.get_inputs()[0].name: x.transpose(2, 0, 1)[None]})[0][0, 0]; y = (y - y.min()) / (y.max() - y.min() + 1e-6)
    return cv2.resize(y, (w, p.shape[0]), interpolation=cv2.INTER_CUBIC).clip(0, 1)[:h].astype(np.float32)
def midas(im):
    x = (cv2.resize(im, (384, 384), interpolation=cv2.INTER_CUBIC)[:, :, ::-1].astype(np.float32) / 255 - [.485, .456, .406]) / [.229, .224, .225]
    return MID.run(None, {MID.get_inputs()[0].name: x.astype(np.float32).transpose(2, 0, 1)[None]})[0].squeeze()
def cut(im, a, body=False):
    f = im.astype(np.float32); h, w = a.shape; sure = cv2.dilate(a, np.ones((15, 15))) < .02; sure[-6:] = 0
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); X = np.dstack([np.ones_like(xx), xx / w - .5, yy / h - .5])
    med = np.median(f[sure], 0) if sure.sum() > 400 else np.median(f[:12].reshape(-1, 3), 0); ok = sure & (np.abs(f - med).max(2) < 16)
    B = np.clip(X @ np.linalg.lstsq(X[ok][::7], f[ok][::7], rcond=None)[0], med - 14, med + 14) if ok.sum() > 3000 else np.broadcast_to(med, f.shape).astype(np.float32)
    d = np.abs(f - B).max(2); n = max(4., float(np.percentile(d[ok], 97))) if ok.sum() > 3000 else 6.
    core = cv2.erode((a > .97).astype(np.uint8), np.ones((5, 5)), borderValue=1); c = core.astype(np.float32); wc = cv2.GaussianBlur(c, K, 9) + 1e-4
    Fg = np.dstack([cv2.GaussianBlur(f[..., i] * c, K, 9) / wc for i in range(3)]); span = np.maximum(np.abs(Fg - B).max(2), 45)
    key = ((d - n) / (span * .72)).clip(0, 1); key = np.where(d > 95, np.maximum(key, ((d - 60) / 60).clip(0, 1)), key); gate = ((d - n) / 16).clip(0, 1)
    low = (yy > h * .72) & (a > .25) & (cv2.erode((d > n + 14).astype(np.uint8), np.ones((3, 3)), borderValue=1) > 0) & (d > n + 34); o = np.where((core > 0) | low, 1, np.maximum(np.where(a > .97, 1, a * gate), key))
    if body: t = ((yy / h - .86) / .04).clip(0, 1) * (a > .3); o = np.maximum(o, t * ((a - .35) / .4).clip(0, 1))   # white shoes on a white floor
    q, l = cv2.connectedComponents(cv2.dilate((o > .12).astype(np.uint8), np.ones((3, 3)))); keep = [i for i in np.unique(l[core > 0]) if i] if core.any() else []; o = np.where(np.isin(l, keep), o, 0).astype(np.float32)
    # closed inside: small holes that the wall's colour made in light clothes and grey hair
    s = cv2.morphologyEx((o > .5).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))); pad = cv2.copyMakeBorder((1 - s) * 255, 1, 0, 0, 0, cv2.BORDER_CONSTANT, value=255)
    cv2.floodFill(pad, np.zeros((h + 3, w + 2), np.uint8), (0, 0), 128); o = np.where(((pad[1:] == 255) & (a > .92)) | ((s > 0) & (a > .985)), 1, o).astype(np.float32); o = np.where(o > .985, 1, cv2.GaussianBlur(o, K, .7))
    G = np.minimum(((f - B * (1 - o[..., None])) / np.maximum(o[..., None], .25)).clip(0, 255), f + 4); t = ((1 - o) * 1.4).clip(0, 1)[..., None]
    G = G * (1 - t) + np.where(wc[..., None] > .004, np.minimum(G, Fg), G) * t
    return o, np.where(o[..., None] > .01, G, Fg * .6)
def relief(im, o, body):
    h, w = o.shape; m = midas(np.where(o[..., None] > .4, im, 128).astype(np.uint8)); z = cv2.resize(m, (w, h), interpolation=cv2.INTER_CUBIC); i = o > .6
    lo, hi = np.percentile(z[i], [2, 99]); z = ((z - lo) / (hi - lo + 1e-5)).clip(0, 1); dt = cv2.distanceTransform(cv2.copyMakeBorder((o > .5).astype(np.uint8), 0, 80, 0, 0, cv2.BORDER_REPLICATE), cv2.DIST_L2, 5)[:h]
    r = w * (.09 if body else .26); round_ = cv2.GaussianBlur(np.sqrt(np.clip(1 - (1 - np.clip(dt / r, 0, 1)) ** 2, 0, 1)).astype(np.float32), K, w / (90 if body else 26)); lum = cv2.GaussianBlur(cv2.cvtColor(im.astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32) / 255, K, w / 190)
    lum = lum - cv2.GaussianBlur(lum, K, w / 14); H = round_ * .5 + cv2.GaussianBlur(z, K, w / 80) * .7 + lum * .16; H = cv2.GaussianBlur((H * w * .34).astype(np.float32), K, w / 260)
    gx = cv2.Sobel(H, cv2.CV_32F, 1, 0, ksize=3) / 8; gy = cv2.Sobel(H, cv2.CV_32F, 0, 1, ksize=3) / 8; q = np.sqrt(gx * gx + gy * gy + 1); near = cv2.GaussianBlur((z * .6 + round_ * .4) * o, K, w / 60)
    return cv2.resize(np.dstack([near * 255, 127.5 - gy / q * 127.5, 127.5 - gx / q * 127.5]).clip(0, 255).astype(np.uint8), (w // 2, h // 2), interpolation=cv2.INTER_AREA)   # B near, G up, R right → stored as BGR
for d in sorted(glob.glob(ROOT + "/*/")):
    i = os.path.basename(d[:-1]); fs = sorted(glob.glob(d + "v-*.webp")) or ([d + "photo.jpg"] if os.path.exists(d + "photo.jpg") else [])
    if len(sys.argv) > 2 and i not in sys.argv[2:]: continue
    for f in fs:
        k = "photo" if f.endswith("photo.jpg") else os.path.basename(f)[2:-5]; body = k in ("front", "left", "back", "right"); im = cv2.imread(f); h, w = im.shape[:2]
        if k == "photo": im = cv2.resize(im[:w * 5 // 4], (640, 800), interpolation=cv2.INTER_AREA)
        elif body: im = cv2.resize(im, (480, round(h * 480 / w)), interpolation=cv2.INTER_AREA)
        o, G = cut(im, isnet(im), body); n = relief(im, o, body)
        cv2.imwrite(f"{d}c-{k}.webp", np.dstack([G, o * 255]).clip(0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84]); cv2.imwrite(f"{d}n-{k}.webp", n, [cv2.IMWRITE_WEBP_QUALITY, 86])
    print(i, len(fs), flush=True)
