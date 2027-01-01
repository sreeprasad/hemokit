# HemoKit

**133 offline-first tools across 13 categories — compiled from one zero-capability (`caps: []`) Blood 0.0.30 core into 4 targets:**

1. **Website (Zero-Import WebAssembly):** Static web app powered by `web/hemokit.wasm` (`wasm32-unknown-unknown`, **0 WASM host imports** verified live in the browser via `WebAssembly.Module.imports`).
2. **Offline-First PWA:** Installable via `manifest.json` + `sw.js` service worker — works with Wi-Fi turned off.
3. **Native CLI (`bin/hemokit`):** Single-binary CLI supporting single files, multi-file tools (`pdf-merge`, `zip-create`, `batch-scrub-zip`, `batch-hash`), `--text`, `--arg`, `-o`, and stdin/stdout pipes.
4. **Native Desktop App (`bin/hemokit-desktop`):** GPU-accelerated native desktop window built with Blood's official `pkg/ui` + `pkg/ui/app`.

## Why Blood?

- **Compiler-enforced `caps: []`:** Every single tool engine declares zero host capabilities — no network, no filesystem, no env vars, no shell.
- **0-Import WebAssembly:** `WebAssembly.Module.imports(mod)` is literally `[]` (verified live in the topbar audit badge) and paired with a strict `connect-src 'self'` CSP in `web/_headers`.
- **One codebase, 4 targets:** Share identical logic across Web, Offline PWA, Native CLI, and Native Desktop App.

## 13 Categories (133 `caps: []` Tools)

- **PDF (4):** `pdf-merge` (multi-file), `pdf-inspect`, `pdf-extract-text`, `pdf-split`
- **Images (16):** `img-inspect`, `img-resize` (slider/presets), `img-crop` (interactive drag-to-crop), `img-to-png/jpeg/bmp/gif`, `img-grayscale/invert/flip-h/flip-v/rotate-90/rotate-180`, `img-palette`, `svg-to-png` (CPU rasterizer), `png-scrub`
- **Audio & Media (8):** `audio-tone-wav`, `audio-sfx-wav` (with in-browser `<audio>` player), `wav-inspect`, `wav-normalize`, `wav-reverse`, `wav-to-flac`, `flac-inspect`, `flac-to-wav`
- **Privacy & Security (11):** `batch-scrub-zip` (multi-file EXIF/GPS scrub → ZIP), `png-inspect`, `jpeg-scrub`, `jpeg-inspect`, `svg-sanitize`, `pii-redact`, `password-strength`, `sri-hash`, `csp-builder`, `pem-inspect`, `caesar-rot13`
- **Files & Archives (12):** `zip-create` (multi-file), `zip-inspect` (ZIP-slip & zip-bomb scanner), `zip-extract`, `tar-inspect`, `gzip-compress/decompress`, `zstd-compress/decompress`, `file-magic`, `bin-inspect` (ELF64/Mach-O/PE), `bin-strings`, `gguf-inspect`
- **Data & Formats (19):** `json-format/minify/keys/escape/unescape`, `yaml-format`, `toml-format`, `toml-to-json`, `xml-format/minify`, `csv-to-json`, `json-to-csv`, `cbor-decode`, `msgpack-decode`, `env-to-json`, `query-to-json`, `url-parse`, `html-escape/unescape`
- **Crypto & Encoding (13):** `batch-hash` (multi-file SHA-256 manifest), `hash-digest` (SHA-256, SHA-512, FNV-1a, CRC-32), `hmac-sha256`, `jwt-decode`, `base64`, `base32`, `hex`, `hexdump`, `url-encode/decode`
- **Developer (16):** `regex-test/extract/replace`, `mermaid-to-svg`, `mermaid-to-text`, `semver-check/sort`, `ansi-strip`, `sql-format`, `curl-to-fetch`, `http-status`, `mime-lookup`, `unicode-inspect`, `chmod-calc`, `cidr-calc`, `cron-explain`
- **Text & Writing (8):** `text-stats`, `case-convert`, `lines-clean`, `text-diff`, `md-to-html` (full GFM), `text-wrap`, `line-prefix-suffix`, `extract-entities`
- **Design (6):** `color-convert` (+ WCAG AA/AAA), `color-palette` (50–950 scale), `css-gradient`, `css-shadow`, `type-scale`, `aspect-ratio`
- **Utilities (10):** `base-convert`, `unit-convert`, `timestamp-convert`, `duration-calc`, `math-stats`, `roman-convert`, `morse-encode/decode`, `nato-phonetic`, `lorem-gen`
- **Business (5):** `margin-calc`, `loan-calc`, `discount-calc`, `compound-interest`, `invoice-html`
- **Social & Generators (5):** `qr-svg` (Reed-Solomon ECC-L QR → SVG), `utm-builder`, `og-tags`, `svg-badge`, `ascii-table`

## Quick Start

Requires [Blood 0.0.30](https://github.com/anomalyco/blood) (and `lld` / `wasm-ld` for WebAssembly builds).

```bash
# Run Blood checks & tests
make check
make test

# Build CLI, zero-import WASM, and native Desktop App
make build

# Run the Website + Offline PWA locally
make serve
# Open http://localhost:8088

# Launch the Native Desktop App
./bin/hemokit-desktop

# CLI examples
./bin/hemokit list
echo '{"hello":"blood","caps":[]}' | ./bin/hemokit json-format
./bin/hemokit pdf-merge a.pdf b.pdf -o merged.pdf
./bin/hemokit zip-create file1.txt file2.png -o bundle.zip
./bin/hemokit png-scrub photo.png -o clean.png
```

## Deploy to Cloudflare Pages

Connect this repository to **Cloudflare Pages**:
- **Build command:** *(leave empty)*
- **Build output directory:** `web`

`web/_headers` automatically applies strict `connect-src 'self'` CSP, `application/wasm` MIME, and edge caching rules.

## License

[MIT](LICENSE)
