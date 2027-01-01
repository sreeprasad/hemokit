# hemokit

A local-first collection of 133 file, media, data, and developer utilities written in [Blood](https://github.com/anomalyco/blood).

Every tool engine lives in [`core/`](core) with `caps: []` (no network, filesystem, env, or process access). The same core compiles to four targets:

- **Web / PWA** (`web/`): compiled to `wasm32-unknown-unknown` with zero WASM host imports (`WebAssembly.Module.imports(mod).length === 0`), cached offline via a service worker.
- **CLI** (`cli/`): single native binary reading from files, `--text`, or stdin.
- **Desktop** (`desktop/`): native window built with Blood's `pkg/ui`.

## Layout

```text
core/       caps: [] tool implementations and unit tests
wasm/       wasm32-unknown-unknown cdylib wrapper (0 imports)
cli/        native command-line interface
desktop/    native GUI using pkg/ui and pkg/ui/app
web/        static frontend, service worker, and Cloudflare Pages _headers
```

## Tools (133 across 13 categories)

| Category | Tools |
|---|---|
| **PDF** (4) | `pdf-merge`, `pdf-inspect`, `pdf-extract-text`, `pdf-split` |
| **Images** (16) | `img-inspect`, `img-resize`, `img-crop`, `img-to-png`, `img-to-jpeg`, `img-to-bmp`, `img-to-gif`, `img-grayscale`, `img-invert`, `img-flip-h`, `img-flip-v`, `img-rotate-90`, `img-rotate-180`, `img-palette`, `svg-to-png`, `png-scrub` |
| **Audio** (8) | `audio-tone-wav`, `audio-sfx-wav`, `wav-inspect`, `wav-normalize`, `wav-reverse`, `wav-to-flac`, `flac-inspect`, `flac-to-wav` |
| **Privacy** (11) | `batch-scrub-zip`, `png-inspect`, `jpeg-scrub`, `jpeg-inspect`, `svg-sanitize`, `pii-redact`, `password-strength`, `sri-hash`, `csp-builder`, `pem-inspect`, `caesar-rot13` |
| **Files** (12) | `zip-create`, `zip-inspect`, `zip-extract`, `tar-inspect`, `gzip-compress`, `gzip-decompress`, `zstd-compress`, `zstd-decompress`, `file-magic`, `bin-inspect`, `bin-strings`, `gguf-inspect` |
| **Data** (19) | `json-format`, `json-minify`, `json-keys`, `json-escape`, `json-unescape`, `yaml-format`, `toml-format`, `toml-to-json`, `xml-format`, `xml-minify`, `csv-to-json`, `json-to-csv`, `cbor-decode`, `msgpack-decode`, `env-to-json`, `query-to-json`, `url-parse`, `html-escape`, `html-unescape` |
| **Crypto** (13) | `batch-hash`, `hash-digest`, `hmac-sha256`, `jwt-decode`, `base64-encode`, `base64-decode`, `base32-encode`, `base32-decode`, `hex-encode`, `hex-decode`, `hexdump`, `url-encode`, `url-decode` |
| **Developer** (16) | `regex-test`, `regex-extract`, `regex-replace`, `mermaid-to-svg`, `mermaid-to-text`, `semver-check`, `semver-sort`, `ansi-strip`, `sql-format`, `curl-to-fetch`, `http-status`, `mime-lookup`, `unicode-inspect`, `chmod-calc`, `cidr-calc`, `cron-explain` |
| **Text** (8) | `text-stats`, `case-convert`, `lines-clean`, `text-diff`, `md-to-html`, `text-wrap`, `line-prefix-suffix`, `extract-entities` |
| **Design** (6) | `color-convert`, `color-palette`, `css-gradient`, `css-shadow`, `type-scale`, `aspect-ratio` |
| **Utilities** (10) | `base-convert`, `unit-convert`, `timestamp-convert`, `duration-calc`, `math-stats`, `roman-convert`, `morse-encode`, `morse-decode`, `nato-phonetic`, `lorem-gen` |
| **Business** (5) | `margin-calc`, `loan-calc`, `discount-calc`, `compound-interest`, `invoice-html` |
| **Social** (5) | `qr-svg`, `utm-builder`, `og-tags`, `svg-badge`, `ascii-table` |

## Building from source

Requires Blood `0.0.30` and `wasm-ld` (`brew install lld` on macOS).

```sh
make test     # run Blood unit tests
make build    # builds bin/hemokit, web/hemokit.wasm, bin/hemokit-desktop
make serve    # serves web/ at http://localhost:8088
```

## CLI usage

```sh
./bin/hemokit list
echo '{"a":1}' | ./bin/hemokit json-format
./bin/hemokit pdf-merge a.pdf b.pdf -o merged.pdf
./bin/hemokit png-scrub photo.png -o clean.png
./bin/hemokit zip-create file1.txt file2.png -o archive.zip
./bin/hemokit bin-inspect ./bin/hemokit
```

## Verifying the WASM build

```sh
node -e '
const fs = require("fs");
const mod = new WebAssembly.Module(fs.readFileSync("web/hemokit.wasm"));
console.log(WebAssembly.Module.imports(mod));
'
# []
```

## Deploying

`web/` is self-contained static output. On Cloudflare Pages, leave the build command empty and set the output directory to `web`. `web/_headers` configures `application/wasm`, cache headers, and `connect-src 'self'`.

## License

MIT — see [LICENSE](LICENSE).
