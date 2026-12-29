# The render worker: Blender 5.3.1 as its Python module, on the processor or an NVIDIA GPU (docker run --gpus all).
#   docker build -t scene-forge-blender .
#   docker run --rm --gpus all --network none -v $PWD/job:/job scene-forge-blender --scene-json /job/scene.json --assets-dir /job/assets --out-dir /job/out
FROM python:3.13-slim-bookworm
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 HOME=/tmp \
    NVIDIA_VISIBLE_DEVICES=all NVIDIA_DRIVER_CAPABILITIES=compute,utility,graphics
# ffmpeg for mp4 · the libraries Blender links to · EGL (EEVEE needs it, with a GPU or Mesa's software one) · fonts for every text
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libgl1 libegl1 libgl1-mesa-dri libgomp1 libxi6 libxxf86vm1 libxfixes3 libxrender1 libxkbcommon0 libsm6 libice6 \
      fonts-noto-core fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /worker
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
      "bpy @ https://download.blender.org/pypi/bpy/bpy-5.3.1-cp313-cp313-manylinux_2_28_x86_64.whl#sha256=840909a6f9295f38a9316372300cf2c98aa27831e1a75bf9e94d41c786c01177"
COPY render_scene.py scene_model.py text_shape.py frame_cache.py ./
RUN useradd --uid 10001 --no-create-home worker
USER worker
# (exec form: SIGTERM reaches the renderer itself)
ENTRYPOINT ["python", "/worker/render_scene.py"]
