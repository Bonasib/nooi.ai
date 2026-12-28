# The orchestrator: Node 22, Chromium, FFmpeg, fonts. Built from the scene-forge-studio folder:
#   docker build -f infra/Dockerfile -t scene-forge .                       the API, the page, 2D renders, sound
#   docker build -f infra/Dockerfile --target blender -t scene-forge-3d .   the same with Blender's Python module: a worker for 3D
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends chromium ffmpeg fonts-noto-core fonts-noto-color-emoji ca-certificates tini && rm -rf /var/lib/apt/lists/* \
 && corepack enable && COREPACK_HOME=/usr/local/corepack corepack prepare pnpm@10.28.0 --activate
ENV COREPACK_HOME=/usr/local/corepack
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @forge/motion-engine build \
 && if [ -f apps/web-studio/package.json ]; then pnpm --filter "./apps/web-studio" build; fi \
 && groupadd -g 10001 forge && useradd -u 10001 -g forge -m forge && mkdir -p /data && chown forge:forge /data
ENV NODE_ENV=production HOME=/tmp FORGE_HOST=0.0.0.0 FORGE_PORT=8800 FORGE_VAR_DIR=/data CHROMIUM_PATH=/usr/bin/chromium FORGE_NO_SANDBOX=1
VOLUME /data
WORKDIR /app/services/orchestrator

# Blender (GPL) as a program of its own beside ours; the same versions as workers/blender-headless/Dockerfile
FROM python:3.13-slim-bookworm AS bpy
COPY workers/blender-headless/requirements.txt /r.txt
RUN python -m venv /opt/bpy && /opt/bpy/bin/pip install --no-cache-dir -r /r.txt \
  "bpy @ https://download.blender.org/pypi/bpy/bpy-5.3.1-cp313-cp313-manylinux_2_28_x86_64.whl#sha256=840909a6f9295f38a9316372300cf2c98aa27831e1a75bf9e94d41c786c01177"
FROM base AS blender
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libegl1 libgl1-mesa-dri libgomp1 libxi6 libxxf86vm1 libxfixes3 libxrender1 libxkbcommon0 libsm6 libice6 libffi8 libsqlite3-0 && rm -rf /var/lib/apt/lists/*
COPY --from=bpy /usr/local /opt/python
COPY --from=bpy /opt/bpy /opt/bpy
RUN ln -sf /opt/python/bin/python3.13 /opt/bpy/bin/python && ln -sf python /opt/bpy/bin/python3 && sed -i 's#^home = .*#home = /opt/python/bin#' /opt/bpy/pyvenv.cfg && echo /opt/python/lib > /etc/ld.so.conf.d/python313.conf && ldconfig && /opt/bpy/bin/python -c "import bpy, pydantic; print(bpy.app.version_string)"
ENV BLENDER_PYTHON=/opt/bpy/bin/python NVIDIA_DRIVER_CAPABILITIES=compute,utility,graphics
USER forge
ENTRYPOINT ["tini", "--"]
CMD ["./node_modules/.bin/tsx", "src/worker-main.ts"]

FROM base AS orchestrator
USER forge
EXPOSE 8800
HEALTHCHECK --interval=30s --timeout=6s --start-period=30s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:8800/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
ENTRYPOINT ["tini", "--"]
CMD ["./node_modules/.bin/tsx", "src/main.ts"]
