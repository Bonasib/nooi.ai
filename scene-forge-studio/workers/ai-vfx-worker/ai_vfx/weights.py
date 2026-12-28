"""The model files this worker may use: where from, exactly which bytes, under which licence. Details: MODELS.md."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

HF = "https://huggingface.co"
ESAM = "https://raw.githubusercontent.com/yformer/EfficientSAM/d525f622e6f640acf5a0fc37c7ca1f243da5bde0/weights"


@dataclass(frozen=True)
class File:
    name: str
    url: str
    sha256: str
    size: int


@dataclass(frozen=True)
class Weights:
    id: str
    label: str
    licence: str
    files: tuple[File, ...]
    default: bool = True      # downloaded when nothing is named

    def paths(self, folder: Path) -> list[Path]:
        return [folder / f.name for f in self.files]

    def present(self, folder: Path) -> bool:
        return all(p.is_file() and p.stat().st_size == f.size for p, f in zip(self.paths(folder), self.files))


WEIGHTS = {w.id: w for w in (
    Weights("birefnet", "BiRefNet_lite (1024, fp32)", "MIT", (File("birefnet_lite.onnx", f"{HF}/onnx-community/BiRefNet_lite-ONNX/resolve/de15b22ba131738a16dff04aab8bdf8dc32e3ac1/onnx/model.onnx", "5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333", 224005088),)),
    Weights("u2net", "U²-Net (320, fp32)", "Apache-2.0", (File("u2net.onnx", "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net.onnx", "8d10d2f3bb75ae3b6d527c77944fc5e7dcd94b29809d47a739a7a728a912b491", 175997641),)),
    Weights("modnet", "MODNet (portraits, fp32)", "Apache-2.0", (File("modnet.onnx", f"{HF}/Xenova/modnet/resolve/fa2fa546052fba4c08921230a26cc69a333fca12/onnx/model.onnx", "07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9", 25888640),)),
    Weights("efficientsam", "EfficientSAM-Ti (fp32)", "Apache-2.0", (File("efficient_sam_vitt_encoder.onnx", f"{ESAM}/efficient_sam_vitt_encoder.onnx", "84ed466ffcc5c1f8d08409bc34a23bb364ab2c15e402cb12d4335a42be0e0951", 24799761), File("efficient_sam_vitt_decoder.onnx", f"{ESAM}/efficient_sam_vitt_decoder.onnx", "a62f8fa5ea080447c0689418d69e58f1e83e0b7adf9c142e2bd9bcc8045c0b11", 16565728))),
    Weights("depth", "Depth Anything V2 Small (fp32)", "Apache-2.0", (File("depth_anything_v2_small.onnx", f"{HF}/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model.onnx", "afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c", 99060839),)),
    Weights("sam2", "SAM 2.1 Hiera Tiny (PyTorch)", "Apache-2.0", (File("sam2.1_hiera_tiny.pt", f"{HF}/facebook/sam2.1-hiera-tiny/resolve/de431c4043854a71d8101e17995dfe596bf101a5/sam2.1_hiera_tiny.pt", "7402e0d864fa82708a20fbd15bc84245c2f26dff0eb43a4b5b93452deb34be69", 156008466),), default=False),
)}
