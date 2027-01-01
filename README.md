# hemokit

133 local file, media, data, and developer tools built with [Blood](https://github.com/anomalyco/blood).

All tool code is in [`core/`](core) with `caps: []`. It cannot use the network, read files on its own, or run system commands. The same code builds into three outputs:

- **Website and offline PWA** (`web/`): compiles to WebAssembly (`wasm32-unknown-unknown`) with 0 host imports. Works offline after the first load.
- **CLI** (`cli/`): a single binary that reads files, `--text`, or standard input.
- **Desktop app** (`desktop/`): a native window built with Blood's `pkg/ui`.

## Project structure

```text
core/       tool logic (caps: []) and tests
wasm/       WebAssembly export layer (0 imports)
cli/        command-line tool
desktop/    native desktop app
web/        static site, offline service worker, and _headers
```

## Tools (133 total)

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

## Build and run

Needs Blood `0.0.30` and `wasm-ld` (`brew install lld` on macOS).

```sh
make test     # run tests
make build    # build bin/hemokit, web/hemokit.wasm, and bin/hemokit-desktop
make serve    # start local web server at http://localhost:8088
```

## CLI examples

```sh
./bin/hemokit list
echo '{"a":1}' | ./bin/hemokit json-format
./bin/hemokit pdf-merge a.pdf b.pdf -o merged.pdf
./bin/hemokit png-scrub photo.png -o clean.png
./bin/hemokit zip-create file1.txt file2.png -o archive.zip
./bin/hemokit bin-inspect ./bin/hemokit
```

## Check WebAssembly imports

Run this command to confirm `web/hemokit.wasm` has 0 imports:

```sh
node -e '
const fs = require("fs");
const mod = new WebAssembly.Module(fs.readFileSync("web/hemokit.wasm"));
console.log(WebAssembly.Module.imports(mod));
'
```

Output: `[]`

## Deploy on Cloudflare Pages

The `web/` folder contains all static files needed for hosting.

- Build command: *(leave empty)*
- Build output directory: `web`

`web/_headers` sets the `application/wasm` MIME type, cache rules, and a `connect-src 'self'` Content Security Policy.

## License

MIT. See [LICENSE](LICENSE).
