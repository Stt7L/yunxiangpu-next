# Bundled local OCR

On-demand, same-origin browser OCR. The image never leaves the browser. The app uses OEM 1 (LSTM), choosing SIMD or non-SIMD at runtime; both core JavaScript files contain their own WebAssembly. Large files are deliberately excluded from initial service-worker precaching and loaded only while using image recognition.

- `tesseract.js@6.0.1`: Apache-2.0, https://github.com/naptha/tesseract.js — browser API and worker, license and dependency notices included.
- `tesseract.js-core@6.0.0`: Apache-2.0, https://github.com/naptha/tesseract.js-core — original license included.
- `@tesseract.js-data/chi_sim@1.0.0`, `@tesseract.js-data/eng@1.0.0`: `4.0.0_best_int` traineddata; npm metadata MIT; upstream models Apache-2.0 (https://github.com/tesseract-ocr/tessdata_best). No image or OCR text is transmitted to a recognition API.
