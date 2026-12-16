# Don AI

A small chat that runs in the browser. Don drafts short text and answers simple questions with the open Qwen2.5 0.5B model. Enter arithmetic or one-variable linear equations such as `x = 34*8-7`, `2x+3=11`, or `(18 + 6) / 4` for a verified calculation without a model download.

## Run it

Use the [GitHub Pages site](https://unborne-fetus.github.io/Don-Ai/), or follow [the local preview instructions](HOSTING.md). The selected model starts downloading as soon as the page opens; math and common writing examples work while it downloads. Phones use SmolLM2 135M (about 182 MB) by default, and desktops use Qwen2.5 0.5B (about 512 MB). Don reuses verified model parts, including after an interrupted download, unless the browser clears or evicts site data. Wi-Fi is recommended on the first visit.

The model runs on the device. No API key or model server is used. Text-only chat survives reload in the same tab; attachment contents and attachment-related turns are not saved. New chat clears the transcript, not the cached model.

## Attachments

Attach up to three files, each strictly smaller than 20,000,000 bytes. Supports plain text, Markdown, CSV/TSV, JSON, common source files, text-layer PDF, DOCX body text, and screenshots (PNG/JPEG/WebP/BMP/GIF). Screenshot reading uses English OCR; it does not understand diagrams or photo content. For a scanned PDF, attach screenshots of the relevant pages. File byte size is distinct from model context; Don selects relevant excerpts from longer files and labels partial extracts. Files are not executed.

Run tests with `node --test test/*.test.mjs`.

## GitHub Pages

In Settings → Pages, select GitHub Actions. The workflow builds the static site and publishes it from main.
