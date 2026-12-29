# SceneForge Studio — تقرير التدقيق · Audit (v388, 28 Dec 2026)

كل نتيجة هنا من أمر شُغّل فعلاً في بيئة العمل. ما لم يُشغَّل مكتوب صراحة أنه لم يُشغَّل.
Every result here comes from a command that was really run. What wasn't run says so.

## 1. الملفات · Files (`scene-forge-studio/`)
```
./: package.json tsconfig.base.json
apps/web-studio/: index.html package.json tsconfig.json vite.config.ts
apps/web-studio/src/: Director.tsx Export.tsx Inspector.tsx Media.tsx Phone.tsx Preview.tsx Scene.tsx Timeline.tsx api.ts app.css export.ts files.ts i18n.ts jobs.ts main.tsx site.ts store.ts styles.ts ui.tsx
infra/: Dockerfile Dockerfile.dockerignore LICENSES.md README.md check.sh cleanup.sh docker-compose.yml env.example start.sh
packages/ai-adapters/: README.md package.json tsconfig.json
packages/ai-adapters/scripts/: frames.ts try.ts
packages/ai-adapters/src/: build.ts comfy.ts director.ts errors.ts index.ts masks.ts plan.ts presets.ts widths.ts
packages/contracts/: package.json tsconfig.json
packages/contracts/scripts/: json-schema.ts
packages/contracts/src/: common.ts index.ts jobs.ts scene.ts timeline.ts
packages/motion-engine/: package.json tsconfig.json vitest.config.ts
packages/motion-engine/src/: browser-media.ts commands.ts compositor.ts evaluate.ts index.ts math.ts raster.ts scene.ts shaders.ts
packages/motion-engine/src/server/: index.ts page.ts
services/orchestrator/: package.json tsconfig.json vitest.config.ts
services/orchestrator/src/: auth.ts config.ts errors.ts ids.ts index.ts log.ts main.ts mcp.ts media.ts migrate-main.ts net.ts openapi.ts pair.ts pipeline.ts plan.ts proc.ts server.ts service.ts sign.ts store.ts upkeep.ts webhooks.ts worker-main.ts worker.ts
services/orchestrator/src/db/: driver.ts migrations.ts postgres.ts sqlite.ts
services/orchestrator/src/providers/: ai.ts cloud.ts compositor.ts gpu.ts mocks.ts storage.ts
workers/ai-vfx-worker/: Dockerfile MODELS.md README.md cli.py download_models.py server.py
workers/ai-vfx-worker/ai_vfx/: __init__.py config.py errors.py imgops.py jobs.py models.py paths.py pipeline.py schemas.py track.py video.py weights.py
workers/blender-headless/: Dockerfile README.md render_scene.py scene_model.py text_shape.py
```
في الموقع نفسه: `lib/forge388.js` · `public/forge/` (الواجهة مبنية) · `deploy/forge.sh` · `.github/workflows/forge.yml` · `tests/v388_forge.mjs` · `tests/v388_forge_e2e.py`

## 2. التشغيل · Running it
```bash
cd scene-forge-studio
pnpm install
infra/start.sh                       # http://127.0.0.1:8800 — SQLite, this computer only
infra/check.sh                       # every check that can be made here, and what it skipped
pnpm -r typecheck && pnpm -r --workspace-concurrency=1 test
pnpm --filter @forge/web-studio build:site        # the page that nooi.ai serves (public/forge)

# with everything (a server): copy infra/env.example to infra/.env, fill it in, then
docker compose -f infra/docker-compose.yml --env-file infra/.env --profile blender --profile ai --profile llm up -d --build

# Blender and the AI worker, by hand
python workers/blender-headless/render_scene.py --scene-json scene.json --out-dir out     # needs bpy
cd workers/ai-vfx-worker && python download_models.py && DATA_DIR=/srv/data uvicorn server:app --port 8810
```
على خادم nooi: Actions ← **Motion studio server** ← `on` (أو `bash /opt/nooi/deploy/forge.sh`).

## 3. نتائج الاختبارات · Test results
| الجزء | النتيجة | ملاحظة |
|---|---|---|
| `packages/contracts` | ✅ 41/41 | منها تطابق Zod مع Pydantic |
| `packages/motion-engine` | ✅ 58/58 | المنحنيات، الأقنعة، الإطارات المرجعية، MP4 حقيقي، الصوت −14 LUFS |
| `packages/ai-adapters` | ✅ 71/71 | والمخرج جُرّب على Ollama حقيقي (المعالج فقط) |
| `services/orchestrator` | ✅ 63/63 | على SQLite وPostgreSQL حقيقي، مع `kill -9` في منتصف العمل |
| `apps/web-studio` | ✅ 27/27 | حاسوب 1440 بالإنجليزية وجوال 390 بالعربية |
| `workers/blender-headless` | ✅ 50/50 | bpy وبرنامج Blender، على المعالج |
| `workers/ai-vfx-worker` | ✅ 37 · ⏭ 1 | المتروك (SAM 2) نجح في بيئة منفصلة فيها PyTorch |
| الدخول من الموقع | ✅ 10/10 و8/8 | التوقيع، ورابط مغيَّر يُرفض، وMP4 حقيقي، والجوال كاميرا |
| `tsc --noEmit` · `docker compose config` · FFmpeg | ✅ | `infra/check.sh` |
| بناء صورة الخادم (orchestrator) وتشغيلها | ✅ | هنا وعلى خادم nooi (29 ديسمبر)؛ صورتا Blender والذكاء لم تُشغّلا |
| GPU · سحابة GPU · n8n حقيقي · ComfyUI حقيقي | ❌ لم يُجرَّب | بدائل اختبارية فقط |

**السرعة** (4 أنوية بلا بطاقة رسومات، والجهاز مشغول): 1080p نحو 0.44 ث للإطار، ومع ضبابية الحركة ×8 نحو 3 ث، و4K نحو 1.35 ث. أي أن 12 ثانية بـ30 إطاراً ≈ 2.6 دقيقة، ومع الضبابية ≈ 18 دقيقة.

## 4. القائمة · Checklist
### ✅ تم فعله والتحقق منه
- العقود (Zod + JSON Schema + Pydantic) ترفض أي حقل غير معروف.
- محرك واحد للمعاينة وتصدير المتصفح وتصدير الخادم: precomp، time remap، تجميد، سرعة، منحنيات بيزيه ونابض، أوضاع الدمج، طبقات الضبط، الأقنعة alpha/luma، ضوء خطي premultiplied، ضبابية الحركة في التصدير فقط، LUT وتصحيح اللون، نص عربي وإنجليزي، SVG، مناطق الأمان.
- واجهة واحدة: موشن، 3D خفيف (عدّاد FPS، تحذير الميزانية، مسارات Orbit وDolly وCrane وTrack)، وسائط مختلطة (12 أسلوباً)، مخرج، أوامر الوكيل، تراجع وإعادة، حفظ تلقائي.
- الواجهات البرمجية المطلوبة كلها، مع Idempotency-Key ومهل وإعادة محاولة بتراجع وtrace_id وأزمنة كل مرحلة.
- دفتر أرصدة حجز ← خصم أو رد، مرة واحدة حتى عند موت العامل.
- الأمان: لا خروج من مجلد المشروع، حدود الرفع وفحص النوع، روابط موقّعة تنتهي، Webhooks موقّعة HMAC ولا تُرسل إلى عناوين داخلية، لا أسرار في المستودع.
- المحاكاة لا تعمل إلا بـ`DRY_RUN` أو `LOCAL_MOCK`، مع تحذير في السجل و`mocked` في كل جواب.
- الجوال كاميرا برمز QR، والأسهم بديل عند غياب الحساس.
- ملف GLB يُضاف من صفحة المشهد ويظهر بشكله الحقيقي في المعاينة، بالموضع والحجم نفسيهما في رندر Blender، وتُعدّ مثلثاته في تحذير الميزانية. يبقى صندوق فقط أثناء الفتح أو عند تعذّره، مع ذكر السبب (الملفات المضغوطة بـDraco أو Meshopt لا تقرؤها المعاينة).
- إطارات Blender السابقة تُستعمل من جديد: لا يُرسم إلا ما تغيّر أو ما نقص بعد توقف، بحد أقصى للحجم (`BLENDER_CACHE_MB`، ‏4096) يحذف الأقدم.
- ضبابية الحركة داخل Blender: خيار في المشهد (مطفأ افتراضياً، الغالق 0–1)، جُرّب على Cycles وEEVEE بالمعالج.
### ❌ لم يُفعل بعد
- صورتا Blender والذكاء على خادم حقيقي، وأي تجربة على GPU.
- ربط أرصدة الاستوديو بأرصدة nooi: للاستوديو دفتره الخاص، والرصيد الابتدائي في `FORGE_START_CREDITS`.
### 🔀 مختلف عن المخطط
- React + Vite بدل Next.js، وThree.js مباشرة بدل R3F: صفحة ثابتة يخدمها الموقع نفسه بلا خادم إضافي.
- الطابور في قاعدة البيانات نفسها بدل Redis/BullMQ: Redis الحديث ليس برخصة حرة، والحجز والخصم في معاملة واحدة.
- n8n غير مضمّن لأن رخصته ليست حرة: الاستوديو يرسل إليه Webhooks ويستقبل منه.
- ملف الإعدادات اسمه `infra/env.example` بلا نقطة في أوله: قاعدة في إعدادات هذه الجلسة تمنع ملفات `.env*`.
- أوزان BRIA RMBG وDepth Anything Base/Large مرفوضة لرخصتها؛ البديل BiRefNet وU²-Net وEfficientSAM وDepth Anything Small.
### ⚠️ ناقص أو هش تقنياً
- النموذج المحلي الصغير (qwen3:4b) يعطي خططاً صالحة، لكن عربيته بسيطة ويخطئ المعنى أحياناً، ويستغرق 2–6 دقائق على المعالج.
- تتبع عنصر يختفي طويلاً أو يمر بجانب ما يشبهه قد يضيع بلا SAM 2؛ الإطارات المشكوك فيها تُذكر.
- عزل عنصر بجودة عالية (BiRefNet) يحتاج نحو 7 GB و24–33 ث للإطار على المعالج.
- Blender بجانب الموقع يحتاج خادماً بنحو 12 GB.
- غرف ربط الجوال في ذاكرة عملية واحدة: مع أكثر من عملية API يجب توجيه الطرفين إلى العملية نفسها.
