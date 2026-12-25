# Split into layers (v370)

- `enc.onnx`, `dec.onnx` — EfficientSAM-Ti (Apache-2.0, https://github.com/yformer/EfficientSAM, `weights/efficient_sam_vitt_*.onnx`),
  made smaller here: the encoder's weights are kept in 16 bits (cast back to 32 when it loads), the decoder's MatMul weights in 8 bits.
  sha256: enc `70127b25…f8eec2`, dec `e2d115b3…cb7402`. Licence: `LICENSE-EfficientSAM.txt`.
- `fill.js` — what was behind an object, filled by patch matching. Our own code, no model.
- `worker.js` — runs both off the page's main thread with ONNX Runtime Web (`/vendor/ort`): WebGPU when there is a real graphics
  chip, else WebAssembly. Nothing is uploaded.
