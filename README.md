# Don AI

A small chat that runs in the browser. Don drafts short text and answers simple questions with the open Qwen2.5 0.5B model. Enter arithmetic or one-variable linear equations such as `x = 34*8-7`, `2x+3=11`, or `(18 + 6) / 4` for a verified calculation without a model download.

## Run it

Use the [GitHub Pages site](https://unborne-fetus.github.io/Don-Ai/), or follow [the local preview instructions](HOSTING.md). The selected model starts downloading as soon as the page opens; math and common writing examples work while it downloads. Phones use SmolLM2 135M (about 182 MB) by default, and desktops use Qwen2.5 0.5B (about 512 MB). Don reuses verified model parts, including after an interrupted download, unless the browser clears or evicts site data. Wi-Fi is recommended on the first visit.

The model runs on the device. No API key or model server is used. Text-only chat survives reload in the same tab; attachment contents and attachment-related turns are not saved. New chat clears the transcript, not the cached model.

## Optional laptop models

Open the assistant’s name and select **Use 1.5B** for Don or **Use Coder 1.5B** for Mike. The next request requiring generation downloads [Qwen2.5 Instruct](https://huggingface.co/onnx-community/Qwen2.5-1.5B-Instruct) (1.58 GB) or [Qwen2.5 Coder Instruct](https://huggingface.co/onnx-community/Qwen2.5-Coder-1.5B-Instruct) (1.80 GB) from Hugging Face. Both use Apache 2.0 licensed weights. The browser sends model file requests only. Inference runs locally on the CPU. Cache reuse depends on browser storage and policy.

Keep 0.5B on 4 GB laptops. Try 1.5B on 8 GB or more with other tabs closed. Switching profiles releases the previous worker. A reported 1.5B failure retries once with the same-site 0.5B model. If the tab crashes, reopen it and select 0.5B if necessary. A separate tab can consume additional memory.

## Attachments

Attach up to three files, each strictly smaller than 20,000,000 bytes. Supports plain text, Markdown, CSV/TSV, JSON, common source files, text-layer PDF, DOCX body text, and screenshots (PNG/JPEG/WebP/BMP/GIF). Screenshot reading uses English OCR; it does not understand diagrams or photo content. For a scanned PDF, attach screenshots of the relevant pages. File byte size is distinct from model context; Don selects relevant excerpts from longer files and labels partial extracts. Files are not executed.

Run tests with `node --test test/*.test.mjs`.

## GitHub Pages

In Settings → Pages, select GitHub Actions. The workflow builds the static site and publishes it from main.

## Graphing and sprites

Open **Math** to plot up to six functions, inspect a function at an x-value, and evaluate square roots, powers, logarithms, or trigonometric functions. Angles default to radians; switch to degrees in the calculator. The chat and calculator handle common count, grouping, and distance word problems. This is not a general symbolic algebra engine.

Ask for a small sprite, for example “Draw a sprite of a red mushroom.” Don runs the MIT-licensed [mini-pixel-art](https://github.com/AnticPan/mini-pixel-art) model on your device and offers a 16×16 PNG. It downloads the sprite model (about 17.6 MB) only when needed. This feature is for pixel sprites, not photorealistic images, animations, or editing uploads. The staged sprite assets include the upstream license and notice.

Common text edits such as proofreading simple typos, word counts, and bullet conversion work without inference. Short prompts use a smaller generation budget; writing on unfamiliar topics can still be uneven.

## Mike mode

Select **Mike** in the header for a separate coding conversation and a formal tone. Mike checks pasted JavaScript syntax locally without running it, validates and formats JSON, and displays fenced code with a copy button. Coding explanations and drafts use the same on-device text model selected for the conversation; this mode does not install a separate coding model or access a repository.
