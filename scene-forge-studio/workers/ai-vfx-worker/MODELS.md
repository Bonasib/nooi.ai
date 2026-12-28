# Model weights

Code **and** weights must allow free commercial use. `python download_models.py` fetches them from these addresses (each pinned to a commit or
a release) and refuses any file whose sha256 differs. Licences read at their source on 2026-12-28. Nothing here is legal advice.

| id | Model, version | Licence of the weights | Where the licence is stated | Used for |
|---|---|---|---|---|
| `birefnet` | BiRefNet_lite, 1024², ONNX fp32 | MIT | [ZhengPeng7/BiRefNet](https://github.com/ZhengPeng7/BiRefNet) `LICENSE` and its README, “Commercial Use of the Released Weights”: allowed under MIT (the author's own view; some training sets are research-only) | matting, any subject — a GPU, or about 9 GB of free memory |
| `u2net` | U²-Net, 320², ONNX fp32 | Apache-2.0 | [xuebinqin/U-2-Net](https://github.com/xuebinqin/U-2-Net) `LICENSE` (one licence for the repository that publishes the weights; it says nothing separate about them) | matting, any subject — processor |
| `modnet` | MODNet photographic portrait, ONNX fp32 | Apache-2.0 | [ZHKKKe/MODNet](https://github.com/ZHKKKe/MODNet) README: “The code, models, and demos … are released under the Apache License 2.0” | matting, people only — fast |
| `efficientsam` | EfficientSAM-Ti, ONNX fp32 | Apache-2.0 | [yformer/EfficientSAM](https://github.com/yformer/EfficientSAM) `LICENSE` (the weights are in the repository) | segment, track |
| `depth` | Depth Anything V2 **Small**, ONNX fp32 | Apache-2.0 | [DepthAnything/Depth-Anything-V2](https://github.com/DepthAnything/Depth-Anything-V2) README: the V2-Small model is under the Apache-2.0 license | depth |
| `sam2` (optional) | SAM 2.1 Hiera Tiny, PyTorch | Apache-2.0 | [facebookresearch/sam2](https://github.com/facebookresearch/sam2) README: checkpoints under Apache 2.0 | track, with a real memory |

| File | Bytes | sha256 | Address |
|---|---|---|---|
| `birefnet_lite.onnx` | 224,005,088 | `5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333` | <https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/resolve/de15b22ba131738a16dff04aab8bdf8dc32e3ac1/onnx/model.onnx> |
| `u2net.onnx` | 175,997,641 | `8d10d2f3bb75ae3b6d527c77944fc5e7dcd94b29809d47a739a7a728a912b491` | <https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net.onnx> |
| `modnet.onnx` | 25,888,640 | `07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9` | <https://huggingface.co/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model.onnx> |
| `efficient_sam_vitt_encoder.onnx` | 24,799,761 | `84ed466ffcc5c1f8d08409bc34a23bb364ab2c15e402cb12d4335a42be0e0951` | <https://raw.githubusercontent.com/yformer/EfficientSAM/d525f622e6f640acf5a0fc37c7ca1f243da5bde0/weights/efficient_sam_vitt_encoder.onnx> |
| `efficient_sam_vitt_decoder.onnx` | 16,565,728 | `a62f8fa5ea080447c0689418d69e58f1e83e0b7adf9c142e2bd9bcc8045c0b11` | <https://raw.githubusercontent.com/yformer/EfficientSAM/d525f622e6f640acf5a0fc37c7ca1f243da5bde0/weights/efficient_sam_vitt_decoder.onnx> |
| `depth_anything_v2_small.onnx` | 99,060,839 | `afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c` | <https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model.onnx> |
| `sam2.1_hiera_tiny.pt` | 156,008,466 | `7402e0d864fa82708a20fbd15bc84245c2f26dff0eb43a4b5b93452deb34be69` | <https://huggingface.co/facebook/sam2.1-hiera-tiny/resolve/de431c4043854a71d8101e17995dfe596bf101a5/sam2.1_hiera_tiny.pt> |

The ONNX files of BiRefNet_lite, MODNet and Depth Anything are other people's conversions of the authors' weights (onnx-community and Xenova on
Hugging Face); U²-Net's is the one of [rembg](https://github.com/danielgatis/rembg) (MIT). Each is published under the authors' licence.

## Looked at and not used

| Model | Why |
|---|---|
| BRIA RMBG 1.4 / 2.0 | weights for non-commercial use only |
| Depth Anything V2 Base / Large / Giant | CC-BY-NC-4.0 |
| Robust Video Matting | GPL-3.0 |
| ISNet (DIS) | Apache-2.0 is stated for the code and metrics, not for the weights; the ready ONNX file is marked AGPL-3.0 |

## Programs and libraries

onnxruntime (MIT), FastAPI (MIT), uvicorn (BSD-3), pydantic (MIT), numpy (BSD-3), OpenCV (Apache-2.0; its wheel carries FFmpeg libraries under
LGPL-2.1, linked dynamically). ffmpeg / ffprobe run as separate programs (Debian's build is GPL). For `sam2`: PyTorch (BSD-style), sam2 (Apache-2.0).
