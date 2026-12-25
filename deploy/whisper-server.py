#!/usr/bin/env python3
"""Speech to text on this server (deploy/whisper.sh). Whisper writes the words; a second small model (omnilingual CTC) hears WHEN each
word is said, and the two are laid over each other letter by letter — so captions follow the voice word by word, in Arabic too.
Both run on the CPU with sherpa-onnx (Apache-2.0). Listens on 127.0.0.1 only; nothing leaves the server.

  POST /?lang=ar   (body: WAV, 16 kHz, one channel, 16 bit)  -> {"id"}
  GET  /j/<id>     -> {"state": "wait|run|done|failed", "progress", "lang", "words": [{"s","e","text"}], "error"}
  GET  /health     -> {"ok", "model", "loaded", "waiting"}

One recording at a time. The models are loaded when the first one comes and let go after IDLE seconds, so they hold no memory between jobs.
Usage: python3 whisper-server.py <models folder> <port>"""
import difflib, io, json, multiprocessing as mp, os, re, secrets, sys, threading, time, unicodedata, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DIR, PORT = (sys.argv + ["", "5320"])[1], int((sys.argv + ["", "5320"])[2] or 5320)
IDLE, THREADS, SR = int(os.environ.get("STT_IDLE", "300")), int(os.environ.get("STT_THREADS") or min(4, os.cpu_count() or 2)), 16000
MAX_SEC, CHUNK = int(os.environ.get("STT_MAX_SEC", "3700")), 25.0
LANGS = set("ar en fr es de it pt nl ru uk pl tr fa ur ps ku ckb he hi bn pa ta te ml mr gu kn ne si th vi id ms tl zh ja ko my km lo sv no da fi is et lv lt cs sk sl hr sr bs mk bg ro hu el sq az ka hy kk uz tg tk mn am so sw yo ha af ca gl eu cy".split())

def norm(c):
    c = unicodedata.normalize("NFKD", c.lower())
    c = "".join(x for x in c if not unicodedata.combining(x))
    return {"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ؤ": "و", "ئ": "ي"}.get(c, c)

def split_words(text):
    out = []
    for w in text.split():
        if re.search(r"[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]", w):   # scripts written without spaces: letter by letter
            for c in w:
                if out and not c.isalnum() and not unicodedata.combining(c): out[-1] += c
                elif out and unicodedata.combining(c): out[-1] += c
                else: out.append(c)
        elif out and not any(c.isalnum() for c in w): out[-1] += " " + w
        else: out.append(w)
    return out

def lay(words, toks, voiced):
    """each word of the text -> [start, end], from the letters the second model heard (time per letter); letters it heard otherwise
    are placed between their neighbours"""
    A, own = [], []
    for i, w in enumerate(words):
        for c in w:
            for x in norm(c):
                if x.isalnum(): A.append(x); own.append(i)
    B = [(x, t) for c, t in toks for x in norm(c) if x.isalnum()]
    a, b = voiced
    if not A: return [[a, b] for _ in words]
    T = [None] * len(A)
    if B:
        for i, j, n in difflib.SequenceMatcher(None, A, [x for x, _ in B], autojunk=False).get_matching_blocks():
            for k in range(n): T[i + k] = B[j + k][1]
    pts = [(-1 if T[0] is not None else 0, a)] + [(i, t) for i, t in enumerate(T) if t is not None] + [(len(A), b)]
    fixed, last = [], a
    for i, t in pts:
        last = max(last, min(b, t)); fixed.append((i, last))
    k = 0
    for i in range(len(A)):
        while fixed[k + 1][0] < i: k += 1
        (i0, t0), (i1, t1) = fixed[k], fixed[k + 1]
        T[i] = t0 + (t1 - t0) * (i - i0) / max(1, i1 - i0)
    out, at = [], 0
    for i, w in enumerate(words):
        ks = [k for k in range(at, len(own)) if own[k] == i] if own else []
        if ks: out.append([T[ks[0]], T[ks[-1]] + 0.12]); at = ks[-1] + 1
        else: out.append([out[-1][1] if out else a] * 2)
    for i, w in enumerate(out):
        nxt = out[i + 1][0] if i + 1 < len(out) else b + 0.15
        w[1] = max(w[0] + 0.06, min(nxt, max(w[1], w[0] + 0.12) if nxt - w[1] > 0.25 else nxt))
    return out

# ---- the models run in a process of their own: letting it go gives all the memory back
def worker(q, up):
    import numpy as np, sherpa_onnx as so
    try: os.nice(10)
    except OSError: pass
    f = lambda *p: os.path.join(DIR, *p)
    rec = {}
    def whisper(lang):
        if lang not in rec:
            rec.clear()
            rec[lang] = so.OfflineRecognizer.from_whisper(encoder=f("whisper", "encoder.onnx"), decoder=f("whisper", "decoder.onnx"), tokens=f("whisper", "tokens.txt"), language=lang, num_threads=THREADS)
        return rec[lang]
    ctc = so.OfflineRecognizer.from_omnilingual_asr_ctc(model=f("align", "model.int8.onnx"), tokens=f("align", "tokens.txt"), num_threads=THREADS)
    def vad(x):
        c = so.VadModelConfig(); c.silero_vad.model = f("silero_vad.onnx"); c.silero_vad.threshold = 0.4; c.silero_vad.min_silence_duration = 0.25
        c.silero_vad.min_speech_duration = 0.15; c.silero_vad.max_speech_duration = 20; c.sample_rate = SR; c.num_threads = 1
        v = so.VoiceActivityDetector(c, buffer_size_in_seconds=60); out = []
        def take():
            while not v.empty(): s = v.front; out.append((s.start / SR, (s.start + len(s.samples)) / SR)); v.pop()
        for i in range(0, len(x), 512): v.accept_waveform(x[i:i + 512]); take()
        v.flush(); take(); return out
    def decode(r, x):
        s = r.create_stream(); s.accept_waveform(SR, x); r.decode_stream(s); return s.result
    while True:
        jid, path, lang = q.get()
        try:
            with wave.open(path) as w: x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
            parts = []                                   # talking, in pieces of up to 25 s cut in the pauses
            for a, b in vad(x):
                if parts and b - parts[-1][0] <= CHUNK and a - parts[-1][1] < 2.5: parts[-1][1] = b
                else: parts.append([a, b])
            words, heard = [], {}
            for n, (a, b) in enumerate(parts):
                a0, b0 = max(0, a - 0.2), min(len(x) / SR, b + 0.2); y = x[int(a0 * SR):int(b0 * SR)]
                r = decode(whisper(lang or ""), y); text = r.text.strip(); g = str(r.lang or "").strip("<|>")
                ws = split_words(text)
                # words made up over a noise or a tune: far more letters than anyone can say in that time, or the same words again and again
                if ws and (len(text) / max(0.3, b - a) > 45 or (len(ws) > 12 and len(set(ws)) < len(ws) / 4)): ws = []
                if ws:
                    heard[g] = heard.get(g, 0) + b - a; c = decode(ctc, y); toks = [(t, a0 + s) for t, s in zip(c.tokens, c.timestamps)]
                    for w, (s, e) in zip(ws, lay(ws, toks, (a, b))): words.append({"s": round(s, 3), "e": round(e, 3), "text": w})
                up.put((jid, "run", (n + 1) / len(parts), None))
            up.put((jid, "done", 1, {"words": words, "lang": lang or (max(heard, key=heard.get) if heard else None)}))
        except Exception as e: up.put((jid, "failed", 0, str(e)[:200]))
        finally:
            try: os.remove(path)
            except OSError: pass

JOBS, LOCK, WAIT = {}, threading.Lock(), []
P = {"p": None, "q": None, "up": None}
TMP = os.environ.get("STT_TMP") or "/tmp"

def stop():
    if P["p"]: P["p"].kill(); P["p"].join(); P["p"] = None

def boss():
    ctx, last = mp.get_context("spawn"), time.time()
    while True:
        with LOCK: j = WAIT.pop(0) if WAIT else None
        if not j:
            if P["p"] and time.time() - last > IDLE: stop()
            with LOCK:
                for k in [k for k, v in JOBS.items() if time.time() - v["at"] > 3600 and v["state"] in ("done", "failed")]: del JOBS[k]
            time.sleep(0.2); continue
        if not P["p"] or not P["p"].is_alive():
            P["q"], P["up"] = ctx.Queue(), ctx.Queue(); P["p"] = ctx.Process(target=worker, args=(P["q"], P["up"]), daemon=True); P["p"].start()
        J = JOBS[j]; J["state"] = "run"; P["q"].put((j, J["path"], J["lang"])); beat = time.time()
        while J["state"] == "run":
            try: jid, st, pr, res = P["up"].get(timeout=1)
            except Exception:
                if not P["p"].is_alive(): J.update(state="failed", error="the speech model stopped (not enough memory?)")
                elif time.time() - beat > 300: stop(); J.update(state="failed", error="took too long")
                continue
            beat = time.time()
            if jid != j: continue
            J["progress"] = pr
            if st == "done": J.update(res); J["state"] = "done"
            elif st == "failed": J.update(state="failed", error=res)
        J["at"] = last = time.time()
        try: os.remove(J["path"])
        except OSError: pass

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, code, o):
        b = json.dumps(o, ensure_ascii=False).encode(); self.send_response(code); self.send_header("content-type", "application/json; charset=utf-8"); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path == "/health":
            try: model = open(os.path.join(DIR, "whisper", "name")).read().strip()
            except OSError: model = None
            return self.out(200 if model else 503, {"ok": bool(model), "model": model, "loaded": bool(P["p"] and P["p"].is_alive()), "waiting": len(WAIT)})
        j = JOBS.get(self.path[3:]) if self.path.startswith("/j/") else None
        self.out(200, {k: v for k, v in j.items() if k not in ("path", "at")}) if j else self.out(404, {"error": "no such job"})
    def do_POST(self):
        n = int(self.headers.get("content-length") or 0)
        if not 44 < n < MAX_SEC * SR * 2 + 4096: return self.out(413, {"error": "too long"})
        b = self.rfile.read(n)
        try:
            with wave.open(io.BytesIO(b)) as w: ok = (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (SR, 1, 2)
        except Exception: ok = False
        if not ok: return self.out(400, {"error": "a 16 kHz one-channel 16-bit WAV is needed"})
        m = re.search(r"[?&]lang=([a-z]{2,3})\b", self.path); lang = m[1] if m and m[1] in LANGS else ""
        with LOCK:
            if len(WAIT) >= 20: return self.out(429, {"error": "busy, please try again later"})
            j = secrets.token_hex(12); p = os.path.join(TMP, "nooi-stt-" + j + ".wav")
            with open(p, "wb") as f: f.write(b)
            JOBS[j] = {"state": "wait", "progress": 0, "lang": lang, "path": p, "at": time.time()}; WAIT.append(j)
        self.out(200, {"id": j})

if __name__ == "__main__":
    if not DIR: sys.exit(__doc__)
    threading.Thread(target=boss, daemon=True).start()
    print("speech to text on 127.0.0.1:%d" % PORT, flush=True); ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
