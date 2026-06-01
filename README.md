# Image Converter Web App

A browser-native image converter for batch image processing. Files are processed locally in the browser with Web Workers and the `@walujanle/image-converter-wasm` Rust/WebAssembly package. This repository does not include an upload API.

**Current project version**: `1.0.3 - Stable Version`

## What It Does

- Converts images in batches.
- Supports JPEG, PNG, WebP, AVIF, and HEIC/HEIF as inputs.
- Outputs JPEG, PNG, WebP, and AVIF.
- Uses a worker pool for conversion work.
- Warms the converter worker after page load so the WASM engine is ready before the first conversion.
- Production builds generate a service worker that precaches hashed JS, CSS, worker, and WASM assets for faster repeat visits.
- Applies memory checks before unsafe conversions.
- Supports crop, resize, quality controls, WebP lossless mode, PNG optimization toggle, filename transforms, auto suffix, dataset logs, presets, and ZIP download with lazy-loaded ZIP packaging.
- Keeps simple and advanced modes independent with separate queues, settings, and persisted settings.
- Can preserve supported metadata when enabled; coverage depends on the selected output format.

## Tech Stack

- React 19
- TypeScript 5.8
- Vite 8
- Bun
- Zustand
- Tailwind CSS 4
- Web Workers
- `@walujanle/image-converter-wasm` Rust/WASM image engine package
- JSZip
- Biome
- Vitest

## WASM Engine Package

Image processing is not implemented directly in this web app. The conversion engine is provided by the npm package `@walujanle/image-converter-wasm`.

The web app uses that package from its Web Worker boundary for image decoding, crop, resize, encoding, metadata handling, and output dimension parsing. UI, queueing, presets, storage, downloads, ZIP packaging, cache registration, and service-worker generation stay in this repository.

## Quick Start

```bash
bun install
bun run dev
```

The Vite dev server usually runs at `http://localhost:5173`. The local port can change if another server is already using it.

## Commands

```bash
bun run lint
bun run typecheck
bun run test
bun run test:coverage
bun run audit
```

Build and preview:

```bash
bun run build
bun run preview
```

## Documentation

Detailed documentation lives in `docs/`.

- **[Documentation Index](./docs/README.md)**: documentation map, status, source-of-truth files, and documentation policy.
- **[Architecture Guide](./docs/architecture.md)**: layers, data flow, worker model, cache model, validation, metadata, accessibility, and risks.
- **[Developer and AI Continuation Guide](./docs/developer-guide.md)**: code map, internal API notes, workflows, testing strategy, extension points, and continuation context.
- **[Changelog](./CHANGELOG.md)**: stable release notes.

## Architecture Summary

```text
src/
|-- core/          Shared contracts, constants, and errors
|-- domain/        Pure validation, crop, format, and naming rules
|-- data/          Browser adapters for workers, storage, presets, ZIP, cache, and downloads
|-- presentation/  React UI, hooks, Zustand store, pages, and theme
|-- utils/         Shared utilities
|-- workers/       Conversion worker bridge to @walujanle/image-converter-wasm
`-- __tests__/     Vitest tests and binary fixtures
```

Core flow:

```text
page load
  -> converter worker warmup
  -> production cache registration when available

file selection
  -> validation
  -> mode-specific queue state
  -> conversion orchestration
  -> worker pool
  -> worker bridge
  -> @walujanle/image-converter-wasm decode/crop/resize/encode/metadata
  -> artifact download or ZIP
```

## Security and Privacy Notes

- Image conversion is local-first in the browser.
- The repository has no upload API, cookies, or first-party analytics code.
- Production static headers in `public/_headers` include HSTS, Referrer-Policy, Permissions-Policy, nosniff, frame denial, COOP/COEP, and CORP directives for hosts that support that file.
- File validation checks declared MIME, binary signatures, and ISO BMFF brands where supported.
- Large or unsafe images may be rejected before conversion.
- Metadata preservation is opt-in because metadata can include private information such as location, camera, author, or editing history.

## Accessibility Notes

The UI includes keyboard and screen-reader-oriented behavior, including focus states, skip-link support, modal semantics, switch semantics, mode button states, icon button labels, and live conversion status messaging.

Full WCAG conformance still requires manual assistive technology testing and automated accessibility checks outside the unit test suite.

## Current Limits

- Separate chunked streaming conversion is disabled; conversions use the worker pipeline after memory checks.
- Large files can be rejected when estimated browser memory usage is unsafe.
- AVIF output has limited metadata preservation compared with JPEG, PNG, and WebP.
- GIF and BMP input are not part of the current Rust/WASM image engine contract.
- Resize controls are available in advanced mode only with optional aspect ratio lock. Maximum resize input is 7680 px.
- HEIC/HEIF is input-only; HEIC output encoding is intentionally unavailable in the current Rust/WASM engine.
- PNG compression optimization is optional.
- Auto suffix appends resolution and quality info to output filenames when enabled.
- Numbering is available only when dataset log generation is enabled and applies to the generated dataset log file, not to individual filenames.
- Dataset log generation forces non-individual downloads through ZIP packaging when enabled, including single-image batch downloads, so `dataset_log.txt` is delivered with the images.
- Production bundle size is not stated here; run a fresh build when release measurement is required.

## Validation Baseline

Last verified on 2026-06-01:

- `bun run lint`: passed.
- `bun run typecheck`: passed.
- `bun run test`: 276 tests passed across 21 test files.
- `bun run test:coverage`: passed.
- `bun run audit`: no vulnerabilities found.
- `bun run build`: passed.

## Stable Status

The source project is ready for `1.0.3` stable from a functional web-app standpoint. Legal compliance certification, full WCAG certification, and production header verification still depend on the final deployment environment and operational controls.

## License

AGPL-3.0-only. See [LICENSE](./LICENSE).

This web app distributes and runs the `@walujanle/image-converter-wasm` package in the browser. That package is also licensed as AGPL-3.0-only, so the web app repository is licensed the same way for release consistency.
