"""v366: ten clean pictures of every ready character, cut from its own character sheet (public/cast/<id>/sheet.jpg):
front, left, back, right (whole body) and neutral, threeq, smile, surprise, closed, ah (face). The sheet's words and lines are
taken out. Also writes body.jpg and smile.jpg again (the old cuts showed bits of the words and of the next picture).
Needs opencv-python-headless 4 (the face finder). Run: python3 scripts/castviews366.py [out folder for a contact sheet]"""
import cv2, glob, numpy as np, os, sys
BODY = ["front", "left", "back", "right"]; FACE = ["neutral", "threeq", "smile", "surprise", "closed", "ah"]
root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "cast")

eyes = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
def facemid(c, f):
    g = cv2.cvtColor(c, cv2.COLOR_BGR2GRAY); r = eyes.detectMultiScale(g, 1.05, 4, minSize=(90, 90)); col = f[:int(len(f) * .55)].sum(axis=0).astype(float)
    if len(r): x, y, w, h = max(r, key=lambda q: q[2]); return x + w / 2, y + h / 2
    xs = np.arange(len(col)); return float((xs * col).sum() / max(1, col.sum())), len(f) * .45

def one(path):
    im = cv2.imread(path); H, W = im.shape[:2]; d = os.path.dirname(path)
    blur = cv2.GaussianBlur(im, (3, 3), 0).astype(int)
    # what isn't backdrop: far from the backdrop's colour beside it (a wide median of the light pixels)
    bg = cv2.medianBlur(cv2.resize(im, (W // 8, H // 8), interpolation=cv2.INTER_AREA), 31); bg = cv2.resize(bg, (W, H)).astype(int)
    corner = np.median(im[80:600, 6:40].reshape(-1, 3), axis=0).astype(int)
    fg = (np.abs(blur - corner).max(axis=2) > 26).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg[:690], connectivity=8)
    big = sorted([i for i in range(1, n) if st[i][3] > 330 and st[i][2] < 420], key=lambda i: st[i][0])
    assert len(big) == 4, (path, [tuple(st[i]) for i in range(1, n) if st[i][3] > 200])
    out = {}
    # every body stands on the same floor and is as tall: a head or shoes that the backdrop's colour cut off belong to it
    Y0, Y1 = min(st[i][1] for i in big), max(st[i][1] + st[i][3] for i in big); Y1 = min(Y1, 640); box = {}
    for i in big:
        x, y, w, h = st[i][:4]
        for j in range(1, n):
            a, b, c, e = st[j][:4]
            if j != i and j not in big and st[j][4] > 60 and (e > 26 or b > 480) and a > x - 6 and a + c < x + w + 6 and b >= Y0 - 4 and b + e <= Y1 + 4: lab[lab == j] = i
        box[i] = (x, Y0, w, Y1 - Y0)
    person = np.isin(lab, big).astype(np.uint8); near = cv2.dilate(person, np.ones((9, 9), np.uint8))
    junk = np.zeros((H, W), np.uint8); junk[:690] = ((fg[:690] > 0) & (near == 0)).astype(np.uint8)
    junk = cv2.dilate(junk, np.ones((9, 9), np.uint8)); junk[:690][person > 0] = 0
    for name, i in zip(BODY, big):
        x, y, w, h = box[i]; ch = h + 54; cw = int(ch * 9 / 16); cw = max(cw, w + 24); cx = x + w // 2; y0 = y - 28
        ys = np.clip(np.arange(y0, y0 + ch), max(0, y - 5), y + h + 7); xs = np.clip(np.arange(cx - cw // 2, cx - cw // 2 + cw), 0, W - 1)
        c = im[np.ix_(ys, xs)].copy(); m = junk[np.ix_(ys, xs)]
        m2 = m.copy()
        for o in big:   # a neighbour's arm in the picture goes too
            if o != i: m2 |= cv2.dilate((lab == o).astype(np.uint8), np.ones((9, 9), np.uint8))[np.ix_(np.clip(ys, 0, 689), xs)]
        if m2.any(): c = cv2.inpaint(c, m2, 5, cv2.INPAINT_TELEA)
        out[name] = cv2.resize(c, (540, round(540 * c.shape[0] / c.shape[1])), interpolation=cv2.INTER_LANCZOS4)
    # the faces: heads are separate from each other in the upper part of the row
    band = fg[700:830].copy(); col = band.sum(axis=0).astype(float); feet = max(st[i][1] + st[i][3] for i in big)
    # the panels are even: the six heads by the best shift of an even comb
    best = None
    for pw in np.arange(236, 262, 1.0):
        for x0 in np.arange(-6, W - pw * 6 + 7, 2.0):
            e = [min(W - 1, max(0, int(round(x0 + pw * k)))) for k in range(7)]
            gap = sum(col[max(0, a - 6):a + 7].mean() for a in e); mid = sum(col[int(a + pw * .3):int(a + pw * .7)].mean() for a in e[:6])
            s = mid - 1.6 * gap
            if best is None or s > best[0]: best = (s, e)
    e = best[1]
    # rows: from just over the highest hair down to where the shoulders are cut
    rows = fg[:, e[2] + 20:e[3] - 20].mean(axis=1); r = 720
    while r > feet + 34 and rows[r] > .02 and rows[r] < .98: r -= 1
    top = r; b = 900
    while b < H - 4 and rows[b] > .2: b += 1
    for k, name in enumerate(FACE):
        a, z = e[k] + 11, e[k + 1] - 11; y0 = max(top - 8, feet + 30); y1 = b - 6; w = z - a; h = min(y1 - y0, int(w * 1.3)); y0 = y1 - h if name else y0
        # the thin line between two panels, when it falls inside: cut past it
        g = np.abs(np.diff(im[y0:y0 + int(h * .8), a:z].astype(int), axis=1)).max(axis=2); g = np.median(g, axis=0)
        L = [t for t in range(14) if g[t] > 5]; R = [t for t in range(14) if g[len(g) - 1 - t] > 5]
        a += (max(L) + 3) if 0 < len(L) < 7 else 0; z -= (max(R) + 3) if 0 < len(R) < 7 else 0
        # the face in the middle: the same room on both sides of the eyes (found in the picture, else the head's own middle), 4:5
        cx, cy = facemid(im[y0:y1, a:z], fg[y0:y1, a:z]); half = int(min(cx, z - a - cx)); half = max(half, int((z - a) * .455))
        x0 = int(np.clip(a + cx - half, a, z - 2 * half)); ch = min(y1 - y0, int(2 * half * 1.25))
        yt = int(np.clip(y0 + cy - ch * .46, y0, y1 - ch)); c = im[yt:yt + ch, x0:x0 + 2 * half]
        out[name] = cv2.resize(c, (480, 600), interpolation=cv2.INTER_LANCZOS4) if ch >= 2 * half * 1.2 else cv2.resize(c, (480, round(480 * c.shape[0] / c.shape[1])), interpolation=cv2.INTER_LANCZOS4)
    # the sheet without its words, name and number (it goes to the engines as a reference)
    sh = im.copy(); t = junk.copy(); feety = max(st[i][1] + st[i][3] for i in big); t[:max(0, Y0 - 5)] = 0
    top_ = im[max(0, Y0 - 4)][None].repeat(max(0, Y0 - 4), 0); sh[:max(0, Y0 - 4)] = cv2.GaussianBlur(top_, (0, 0), 9) if Y0 > 4 else sh[:0]
    m = np.zeros((H, W), np.uint8); m[max(0, Y0 - 5):feety] = t[max(0, Y0 - 5):feety]
    if m.any(): sh = cv2.inpaint(sh, m, 5, cv2.INPAINT_TELEA)
    gap = (feety + 8, max(feety + 9, top - 4)); base = sh[feety + 6].copy(); sh[gap[0]:gap[1]] = cv2.GaussianBlur(base[None], (0, 0), 9)
    sh[b - 3:] = corner; cv2.imwrite(f"{d}/sheet-clean.jpg", sh, [cv2.IMWRITE_JPEG_QUALITY, 88])
    for k, c in out.items(): cv2.imwrite(f"{d}/v-{k}.webp", c, [cv2.IMWRITE_WEBP_QUALITY, 84])
    cv2.imwrite(f"{d}/body.jpg", out["front"], [cv2.IMWRITE_JPEG_QUALITY, 88]); cv2.imwrite(f"{d}/smile.jpg", out["smile"], [cv2.IMWRITE_JPEG_QUALITY, 88])
    return out

rowsout = []
for f in sorted(glob.glob(root + "/*/sheet.jpg")):
    o = one(f); r = np.full((260, 10 * 150, 3), 255, np.uint8)
    for k, n in enumerate(BODY + FACE):
        c = o[n]; s = min(146 / c.shape[1], 256 / c.shape[0]); c = cv2.resize(c, None, fx=s, fy=s, interpolation=cv2.INTER_AREA); r[2:2 + c.shape[0], k * 150 + 2:k * 150 + 2 + c.shape[1]] = c
    rowsout.append(r); print(os.path.basename(os.path.dirname(f)), "ok")
if len(sys.argv) > 1:
    for i in range(0, 20, 10): cv2.imwrite(f"{sys.argv[1]}/views{i // 10}.png", np.vstack([np.hstack([rowsout[j], rowsout[j + 5]]) for j in range(i, i + 5)]))
