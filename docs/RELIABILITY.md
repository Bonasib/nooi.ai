# Reliability — how nooi.ai is kept working (v289)

A systems engineer's review of nooi.ai, Dec 2026: what was inspected, what was found, what is now in place, and what is still
open. Arabic summary at the end.

## 1. What was inspected

| Area | How |
|---|---|
| The way a change reaches the live site | `.github/workflows/deploy.yml`, `deploy/update.sh` |
| The test suite | ran every server test (`tests/*.mjs`, 27 files) and the most-used browser journeys; read `tests/run_all.sh` |
| The page's own script | parsed it with esbuild (a real parser), looked for functions declared twice and consts written again |
| Backups | `deploy/backup.sh`, `deploy/doctor.sh` |
| What the owner can see when something breaks | Admin, the check-up, the server log |

## 2. What was found

1. **The gate before going live checked almost nothing.** The Deploy workflow ran `node --check` on the server's files only.
   The page's own 4.4 MB script (`public/index.html`), the 3D World and the editor modules were never checked: one typo there
   would go live and every visitor would get an empty page. The server was never started before being sent.
2. **The test suite was never run automatically.** 261 steps exist, but only when someone ran them by hand. Several had quietly
   stopped matching the site:
   - `kie_e2e`: still expected a failed picture to move to another engine (that was removed on purpose in v272) and only one
     ready avatar (v273/v280 added the cast and The Gatos);
   - `v251_route`: still expected a video with sound to leave MiniMax (changed on purpose in v271);
   - `v219`: looked for the logo and the theme button in the editor's own bar (they moved to the site's bar in v232/v282);
   - `nvidia_e2e`: crashed while cleaning up after it passed;
   - `run_all.sh`'s syntax step read the wrong script — since v279 the first `<script>` in the page is the small language one,
     so the main script's syntax had not been checked by the suite either.
3. **A real bug the suite would have caught**: the lossless smart cut (`lib/smartcut245.js`, used when the editor cuts a video)
   lost the last 2 frames of every cut — `-shortest` cut the picture to the sound's last packet. Fixed: the picture is cut to
   exactly (b − a) × fps frames.
4. **Errors in visitors' browsers left no trace.** A script error on someone's phone was invisible to the owner.
5. **No one watched the live site from outside.** The site could be down for hours before anyone noticed.
6. **Backups stay on the server** unless `BACKUP_RCLONE_REMOTE` is set. If the server is lost, so are they.

## 3. What is in place now

| Layer | What | When |
|---|---|---|
| Static gate | `scripts/check.mjs` — every server file and browser module parses; the page's inline scripts parse; no function declared twice; esbuild's checks (a const written again, duplicate keys/cases, NaN comparisons…); translations up to date; JSON valid; **the server starts in its own folder and answers** `/v1/health`, the page, `/v1/config`, `/studio/`, security headers | every deploy (blocks it), every pull request, `npm run check` (without the start) |
| Server tests | every `tests/*.mjs` (stand-in engines, payments, MCP, agents…) | every pull request (`.github/workflows/checks.yml`) |
| Browser journeys | layout on phone/iPad/desktop, tiles, overlapping text, Home's box and results, result cards, the editor at `/studio`, the menu, the Library, the error reporter | every pull request |
| Full suite | all 262 steps in 10 parts side by side, one line per step in the run's summary (`scripts/suite.sh`, honest pass/fail per step — no hidden failures behind `tail`, no stop at the first one) | every night 01:23 UTC (`.github/workflows/suite.yml`), or by hand |
| Live watch | every 15 min from outside: health, the page, the editor, settings, robots.txt, answer time, HTTPS certificate days left; three failed tries → an issue on the repository (GitHub emails the owner), closed by itself when it comes back | `.github/workflows/live.yml` |
| Visitors' errors | each new script error in a visitor's browser is reported once (what, where, which page, browser family — no account, no address); grouped in Admin → Security → Errors on visitors' screens; owners emailed past 40 an hour | always (`lib/clienterr289.js`) |
| Check-up | `deploy/doctor.sh` now also says whether backups leave the server, and lists visitors' errors | when run |

Deploys still roll back by themselves if the new version fails its health check (`nooi-update`).

## 4. What the owner should do

1. **Off-site backups** (one time, ~10 minutes): on the server `curl https://rclone.org/install.sh | sudo bash`, then
   `rclone config` → a new remote (Google Drive, Backblaze B2, or S3), then add `BACKUP_RCLONE_REMOTE=<name>:nooi-backups` to
   `/opt/nooi/.env`. The nightly backup copies the data and the media there from then on. `deploy/doctor.sh` confirms it.
2. **Read the live-watch issues** — GitHub emails them. The first lines say what failed and what to run.
3. **Branch protection** (optional, GitHub → Settings → Branches → main): require the "Checks" workflow before a merge.

## 5. The first full run (v290)

The first nightly run on GitHub's machines: **224 of 262 steps passed, 38 failed.** Re-run in the sandbox, 9 of those only failed
on GitHub (the studio's own packages weren't installed, `| head` closed a pipe early, real web fonts, picture baselines made with
other fonts) — fixed in the workflow and in `scripts/suite.sh`. Of the other 29:
- **1 real defect fixed**: one refused job was counted twice in the owner's "engine out of credits" line (v272 left two reports).
- **8 tests brought up to date** with intended changes (more motion graphics since v242, new clip/colour/audio sections since
  v277/v278, the agents' box asking the text AI first since v285, the lime look since v285, the logo and theme button in the
  site's bar since v232/v282, the crew stage's agents standing shoulder to shoulder, the landing page's light theme since v242,
  the phone's bottom items since v253).
- **22 are listed in `tests/quarantine.txt`** with what was seen — they still run every night and are reported, but don't hide a
  new failure. Several are tests of things v272 removed on purpose (backup engines, the free backup voice); the rest need to be
  looked at one by one (some may be real faults: the classic editor's tools under the top bar, the 3D World's physics, the
  studio's layouts). Taking them off the list one by one is the backlog.

A failed step is now run once more before it counts; one that passes the second time is marked flaky in the summary.

## 6. Still open (known, not done here)

- **One JSON file for all data** (`data/db.json`). Fine for today's size; past a few thousand active accounts it should move to
  SQLite or Postgres (the studio's render service already uses Postgres).
- **The page is one 4.4 MB file** built in layers of wrappers. It works and is now checked on every change, but splitting it
  into modules with a build step would make changes safer and the page faster.
- **Real-service checks** still to do with real keys (see CLAUDE.md "Status"): each engine once, payments in sandbox, email
  delivery, social publishing.
- **Steps that are timing-sensitive** in a slow sandbox (the 3D World with a software GPU, the web fonts) — the nightly run on
  GitHub's machines will show whether they are stable there.

---

## ملخّص بالعربية

**ما وُجد:** فحص النشر كان يتأكد من ملفات الخادم فقط — سكربت الصفحة نفسها (4.4 ميجا) لم يُفحص قط، فخطأ واحد فيه يُظهر صفحة فارغة
لكل الزوار. مجموعة الاختبارات (261 خطوة) لم تكن تعمل تلقائياً، وبعضها توقّف عن مطابقة الموقع بصمت. ووُجد خطأ حقيقي: القصّ بلا
فقدان في المحرر كان يُسقط آخر إطارين من كل قصّة (أُصلح). أخطاء متصفحات الزوار لم تكن تُرى، ولا أحد يراقب الموقع من الخارج، والنسخ
الاحتياطية تبقى على الخادم نفسه.

**ما أُضيف:** بوابة فحص قبل كل نشر (كل الملفات + سكربت الصفحة + تشغيل الخادم فعلياً)، اختبارات تلقائية على كل طلب دمج، المجموعة
الكاملة كل ليلة على 10 أجزاء متوازية، مراقبة للموقع المباشر كل 15 دقيقة تفتح بلاغاً عند العطل وتغلقه عند العودة، وتسجيل أخطاء
شاشات الزوار في الإدارة ← الأمان.

**المطلوب منك:** ربط نسخة احتياطية خارج الخادم مرة واحدة (rclone + سطر في ‎.env) — التفاصيل في القسم 4.
