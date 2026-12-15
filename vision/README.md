# 사진에서 인물만 오려 내는 도구 (기기 안에서만 실행)

| 파일 | 출처 | 라이선스 |
|---|---|---|
| `ort.wasm.min.mjs`, `ort-wasm-simd-threaded.*` | onnxruntime-web 1.31.1 (Microsoft) | MIT |
| `modnet.onnx` | MODNet (ZHKKKe), Hugging Face `Xenova/modnet` rev `fa2fa54` `onnx/model_fp16.onnx` | Apache-2.0 |
| `face.onnx` | Ultra-Light-Fast-Generic-Face-Detector RFB-320 (Linzaer) | MIT |

파일을 바꾸면 `sw.js`의 `VISION` 캐시 이름도 올려야 폰이 새 파일을 받는다.
