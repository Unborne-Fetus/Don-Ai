# Don AI

A small chat that runs in the browser. Don drafts short text and answers simple questions with the open Qwen2.5 0.5B model. Enter expressions such as `(18 + 6) / 4` for a verified calculation without a model download.

## Run it

Serve this directory from any static HTTPS host, or run `python3 -m http.server 8765` and visit `http://localhost:8765`. Opening index.html directly is not supported. Use a current Chromium browser for the best chance of hardware acceleration; the CPU fallback may be slower or exceed a phone's memory budget. The first AI reply downloads approximately 0.5–0.8 GB of model data, depending on GPU support. Use Wi-Fi for the first load. No API key or backend is used. The site downloads browser libraries from jsDelivr and model weights from Hugging Face; messages and attachments are processed locally. Chat and attachments are cleared on page reload.

## Attachments

Attach up to three files, each strictly smaller than 20,000,000 bytes. Supports plain text, Markdown, CSV/TSV, JSON, common source files, text-layer PDF, DOCX body text, and screenshots (PNG/JPEG/WebP/BMP/GIF). Screenshot reading uses English OCR; it does not understand diagrams or photo content. For a scanned PDF, attach screenshots of the relevant pages. File byte size is distinct from model context; Don selects relevant excerpts from longer files and labels partial extracts. Files are not executed.

Run tests with `node --test test/core.test.mjs`.

## GitHub Pages

In Settings → Pages, select Deploy from a branch, then main and /(root). This project has no build step.
