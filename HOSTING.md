# Don’s same-site model hosting

GitHub Pages builds this project with .github/workflows/don-pages.yml. The build downloads two Apache-2.0 model profiles and the pinned Transformers.js package, verifies the model weights and package digests, and stages them in a static site. Models are divided into 16 MiB parts instead of being committed as large Git files.

In the deployed chat, the inference runtime, model configuration, tokenizer and weights are fetched from this site. Inference, chats and file processing run in the browser. File readers may still download separate PDF, Word and OCR library assets when used.

The phone profile keeps its existing compact weights if already saved. On a fresh load, verified parts are saved separately so an interrupted download can resume. Desktop uses the hosted Qwen profile, or reuses its compatible previous desktop weights if available. No API key or model server is required at runtime.

To build and preview locally:
    python3 scripts/build-pages.py --output _site --cache .pages-cache
    python3 -m http.server --directory _site 8765

GitHub Pages limits still apply. The first download is about 182 MB on the compact profile and about 512 MB on the new desktop profile, before small runtime and tokenizer files. The build fails if the static site would exceed 950 MB.
