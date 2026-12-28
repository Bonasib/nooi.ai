# syntax=docker/dockerfile:1
# Masks and depth on the processor, or on an NVIDIA GPU (--build-arg ORT=onnxruntime-gpu, docker run --gpus all).
#   docker build -t scene-forge-ai-vfx .
#   docker run --rm -v $PWD/models:/models scene-forge-ai-vfx python download_models.py          (once; the only step that needs the network)
#   docker run -d -p 127.0.0.1:8810:8810 -v /srv/forge/data:/data -v $PWD/models:/models:ro scene-forge-ai-vfx
# The data folder must be writable by uid 10001.
FROM python:3.13-slim-bookworm
ARG ORT=onnxruntime
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 HOME=/tmp DATA_DIR=/data MODELS_DIR=/models NVIDIA_VISIBLE_DEVICES=all NVIDIA_DRIVER_CAPABILITIES=compute,utility
RUN --mount=type=tmpfs,target=/var/lib/apt/lists apt-get update && apt-get install -y --no-install-recommends ffmpeg tini
WORKDIR /worker
COPY requirements.txt .
RUN sed -i "s/^onnxruntime==/${ORT}==/" requirements.txt && pip install --no-cache-dir -r requirements.txt
COPY ai_vfx ai_vfx
COPY cli.py server.py download_models.py MODELS.md ./
RUN useradd --uid 10001 --no-create-home worker && mkdir -p /data /models && chown worker /data /models
USER worker
EXPOSE 8810
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8810/health', timeout=8)"]
ENTRYPOINT ["tini", "--"]
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8810", "--timeout-graceful-shutdown", "10"]
