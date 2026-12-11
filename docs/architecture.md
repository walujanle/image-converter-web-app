# Architecture Guide

## Purpose

Image Converter Web App is a browser-native batch image converter. The system processes selected image files locally in the browser with React UI orchestration, Web Worker execution, a Rust/WASM image engine package, strict input validation, memory guards, production asset caching, and optional metadata preservation.

This document describes the project structure, data flow, ownership boundaries, and release-sensitive risks.

## Architectural Goals

- **Local-first processing**: files are processed in the browser; this repository does not implement an upload API.
- **Mode-safe UI state**: simple and advanced mode queues/settings are independent.
- **Memory safety**: reject unsafe work before worker conversion whenever possible.
- **Predictable conversion path**: separate chunked streaming conversion is disabled; conversion uses the worker pipeline after memory checks.
- **Defensive validation**: do not trust filename extensions or `File.type` alone.
- **Accessible UI behavior**: keyboard, screen reader, focus, and semantic states are part of component behavior.
- **Clean boundaries**: domain logic remains pure; browser APIs and heavy processing are isolated in data and worker layers.

## Layer Map

```text
src/
|-- core/          Shared contracts, constants, and typed errors
|-- domain/        Pure validation, naming, crop, and format rules
|-- data/          Browser I/O adapters for workers, storage, presets, ZIP, cache, and downloads
|-- presentation/  React components, hooks, state store, theme, and pages
|-- utils/         Shared utility functions
|-- workers/       Conversion worker bridge to @walujanle/image-converter-wasm
`-- __tests__/     Vitest tests and binary fixtures
```

Every import inside `src/` is written through the `@/` alias, which resolves to `src/`.
See "Import Aliases" in `docs/developer-guide.md` for the rule and its two exceptions.

## Dependency Rules

- `core/` has no app-layer dependencies.
- `domain/` depends only on `core/`.
- `data/` may depend on `core/`, `domain/`, and `utils/`.
- `presentation/` may depend on `core/`, `domain/`, `data/`, and `utils/`.
- `workers/` may depend on `core/`, `domain/`, worker-local constants, and worker-safe utilities.
- `utils/` should stay generic and avoid importing project layers.

## WASM Engine Boundary

The image processing engine is the npm package `@walujanle/image-converter-wasm`. This web app hosts the UI, browser worker orchestration, queueing, downloads, presets, storage, and production asset cache.

The web app repository is licensed as AGPL-3.0-only to align with that runtime dependency.

The boundary is intentionally narrow:

- `src/workers/converter.worker.ts` imports `convertImageWithInfo` and `init` from `@walujanle/image-converter-wasm`.
- `src/utils/imageDimensions.ts` imports `getImageDimensions` from `@walujanle/image-converter-wasm` for UI dimension discovery.
- UI settings are translated into the package public options shape in `src/workers/wasmOptions.ts`.
- Decode, crop, resize, encode, metadata extraction, metadata injection, metadata verification where supported, and output dimension parsing belong to the package.
- The web app must not reintroduce browser-side image processing libraries for those responsibilities.

## Runtime Flow

```text
Page load
  -> useConverter creates WorkerPool
  -> useEngineInstall sends WorkerPool.warmup()
  -> converter.worker initializes @walujanle/image-converter-wasm
  -> appCache registers the generated service worker in production
  -> EngineInstallToast reports ready/cached/fallback state

File selection
  -> useImageDrop validates accepted files
  -> converterStore stores SourceFile objects in the active mode queue
  -> useConverter snapshots active mode, settings, item IDs, and run token
  -> ConcurrencyQueue limits scheduling pressure
  -> WorkerPool assigns tasks to ConverterWorker instances
  -> converter.worker calls @walujanle/image-converter-wasm
  -> progress and completion messages update active batch items only
  -> useBatchDownload downloads one artifact directly or multiple artifacts as ZIP
```

## State Model

`src/presentation/store/converterStore.ts` owns app-level state:

- `simpleSettings`
- `advancedSettings`
- `simpleItems`
- `advancedItems`
- `simpleReferenceAspectRatio`
- `advancedReferenceAspectRatio`
- `isRunning`
- `mode`
- `selectedAdvancedItemId`

Important invariants:

- Simple and advanced settings are persisted under separate localStorage keys.
- Settings mutations operate only on the active mode.
- Simple and advanced queues are separate.
- `updateItem()` updates matching IDs in the active mode queue only. It returns without touching state when the id is not queued or when every field in the patch already holds that value, so a redundant write cannot allocate a new array or trigger a re-render. Immutable updates copy the whole array, and conversion progress arrives many times per image, so this guard is what keeps a large batch from re-rendering the queue on writes that change nothing.
- `refreshOriginalDimensions()` decodes through a `ConcurrencyQueue` bounded by `DIMENSION_DECODE_CONCURRENCY` (4). Decoding reads each file in full, so the bound is a memory ceiling as much as a scheduling one: unbounded parallelism would hold every queued file in memory at once, and the serial version it replaced made adding a folder of images wait for one read after another.
- `resetItem()` and `resetFinishedItems()` return items to `pending` so the same file can be converted again without being removed and re-added. `isResettable()` is the single predicate both use, and it covers exactly `done` and `cancelled` — the two states `runBatch` will not pick up on its own. `failed` is deliberately excluded because Start already retries it.
- A reset drops the item's artifact and error but keeps its source and decoded dimensions. Dropping the artifact is load-bearing, not cleanup: `useConverter` builds its output-name uniqueness set from items that still hold artifacts, so a retained artifact would push the re-conversion onto a suffixed filename instead of replacing the original.
- `resetItem()` refuses to touch an item in `processing`, so a reset cannot disturb an in-flight conversion.
- Three exported predicates define the queue state machine and are the single source of truth for which control may act on which status:
  - `isStartable()` — `pending` and `failed`. Start converts and retries.
  - `isCancellable()` — `pending` and `processing`. Cancel marks only work still outstanding.
  - `isResettable()` — `done` and `cancelled`. Convert again requeues terminal items.
  `pending` satisfies the first two by design: Start is read when no batch is running, Cancel only for ids inside the batch in flight. `isResettable` is disjoint from both, and that disjointness is tested. Before 1.1.1 the cancel path marked every id captured at batch start, so images that finished mid-batch were flipped to `cancelled` and their artifacts became unreachable.
- `referenceAspectRatio` is derived from queued images and used for resize calculations with aspect ratio lock enabled.
- Batch files are not persisted.
- Settings and presets use localStorage adapters that degrade safely when storage is unavailable. `StorageAdapter.write()` returns a boolean and never throws: quota exhaustion, private browsing, and enterprise storage policy all degrade the session to in-memory settings rather than taking down the render tree. Before 1.1.1 it threw, and three of five call sites did not catch it.

## Conversion Orchestration

`src/presentation/hooks/useConverter.ts` coordinates conversion.

Responsibilities:

- Snapshot current mode items and settings at batch start.
- Build unique output names using domain naming rules.
- Estimate memory before worker execution.
- Mark active items as processing, done, failed, or cancelled.
- Prevent stale state writes after mode switches or cancellation.
- Own batch cancellation through `AbortController`.
- Expose `warmupEngine()` for background WASM initialization.

`isActiveWrite()` is the stale-write guard every async conversion callback passes through
before it touches store state. A conversion can resolve long after the run it belongs to
ended — the user cancelled, switched modes, or started another batch — and writing then
would resurrect an item the user has already moved past. A write is allowed only when a
batch is active, the callback carries that batch's run token, and the item was part of
that batch. The token is what makes a second `runBatch()` safe: callbacks still in flight
from the previous run hold the old number and are dropped silently.

`cancelBatch()` reads `active.ids`, the set captured at batch start, which still contains
items that finished while the batch ran. Those are skipped through `isCancellable()`.
Every consumer of a conversion result gates on `done`, so flipping a finished item to
`cancelled` would strand its artifact where nothing can reach it, and a later
`resetItem()` would discard it outright.

High-risk rules:

- Async callbacks that update item state must respect active run identity.
- Artifact settings must come from the batch snapshot.
- New conversion paths must preserve cancellation and memory-guard behavior.

## Worker Pool And Cancellation

`src/data/workerPool.ts` manages pooled conversion work.

Key behavior:

- FIFO queue for pending tasks.
- Dynamic worker creation up to configured limits.
- Worker recycling after the configured task count.
- Abort handling for queued tasks before worker execution.
- Pool termination cleans queued tasks and worker instances.
- `warmup()` initializes one worker before the first conversion when possible.

`src/data/workerClient.ts` wraps a single Web Worker.

Key behavior:

- Promise-based conversion requests.
- Warmup requests with timeout and worker restart on timeout.
- Progress callback dispatch.
- Message validation by request ID and response shape.
- Worker restart on cancellation or failure where required.

Cancellation invariants:

- Cancelling a batch must prevent queued work from starting.
- Active worker work must not later update stale UI items.
- Worker restart is safer than trusting a long-running image operation to stop synchronously.

## Worker Execution Pipeline

`src/workers/converter.worker.ts` bridges browser work to the `@walujanle/image-converter-wasm` package:

```text
input bytes
  -> worker maps UI settings to WASM options
  -> @walujanle/image-converter-wasm validates, decodes, transforms, encodes, and handles metadata
  -> result bytes and dimensions are returned by convertImageWithInfo
  -> worker wraps output bytes in a Blob
  -> worker posts progress, done, or error responses
```

Important limits:

- `MAX_FILE_SIZE_BYTES`: derived, not declared. The peak-memory model gives ~10.7 MB
  for JPEG/WebP; `assertMemoryBudget()` applies the stricter per-format limit (~7.1 MB
  for PNG, AVIF, and HEIC) once the container is known from magic bytes. Before 1.1.1
  this constant read 256 MB while the estimator rejected anything over ~10 MB, so the
  queue accepted files it would later refuse.
- `MAX_PRESET_IMPORT_SIZE_BYTES`: 1 MB.
- `MEMORY_LIMITS.MAX_SAFE_ARRAY_BUFFER_SIZE`: 256 MB. This is the budget the two
  limits above are derived from, via `DECODE_MULTIPLIER_BY_MIME` and `PEAK_COPY_FACTOR`.
- `MEMORY_LIMITS.MAX_IMAGE_DIMENSION`: 16384 px per side, matching the engine's own cap.
- `MEMORY_LIMITS.MAX_IMAGE_PIXELS`: 8192 x 8192 pixels per decoded frame. This is the limit that actually binds, not the per-side cap, and it mirrors `MAX_IMAGE_PIXELS` in the engine. `assertPixelBudget()` applies it in `useConverter` whenever the item's dimensions are already known, so an oversized file fails with its own name attached rather than as a mid-batch engine error. The engine enforces the same limit regardless; the local check is an early exit, not the guarantee.
- `MEMORY_LIMITS.LARGE_FILE_WARNING_THRESHOLD`: 30 MB.
- Worker recycling threshold: 100 tasks.
- `DIMENSION_DECODE_CONCURRENCY`: 4 concurrent full-file dimension decodes when images are added.
- Warmup timeout: 12 seconds in `ConverterWorker`.
- UI install/warmup timeout: 15 seconds in `useEngineInstall`. This must stay longer than
  the worker's own 12 seconds, so the worker times out and restarts on its own terms
  before the UI gives up on it. If the two ever cross, the toast reports failure while a
  healthy restart is still in progress.
- Resize input max: 7680 px.
- HEIC/HEIF is input-only in the current Rust/WASM engine.
- Dataset log generation (`dataset_log.txt`) and numbering are available for non-individual downloads when enabled; those downloads are packaged as ZIP files so the log can be delivered with the images.

## Memory Model

`src/data/memoryEstimate.ts` (named `streamingConverter.ts` before 1.1.1, when it still
carried a disabled streaming flag) holds the peak-memory estimate.

Peak memory for one conversion is modelled as `fileSize x decodeMultiplier x PEAK_COPY_FACTOR`:
the encoded input, the decoded RGBA frame, and the output buffer are live at once, so the
factor is 3. The multiplier is 8 for JPEG and WebP, 12 for PNG, AVIF, and HEIC.

The model is applied twice, from one shared table in `src/core/constants.ts`:

- `assertMemoryBudget()` in `domain/validation.ts` runs at **add time**, using the MIME
  already detected from magic bytes, so an unconvertible file is refused with its real
  reason instead of sitting in the queue.
- `estimateMemoryUsage()` runs again in `useConverter` before the worker call. This
  remains the guarantee; the add-time check is an early exit.

Separate chunked streaming conversion does not exist. One consistent conversion path is
easier to validate, cancel, test, and reason about than two behaviorally different paths.

## File Validation Security

`src/domain/validation.ts` validates files before adding them to the queue.

Validation combines:

- File size checks.
- Accepted declared MIME type checks.
- Magic byte checks for JPEG, PNG, WebP, AVIF, and HEIC/HEIF.
- RIFF/WebP structure checks.
- ISO BMFF brand detection for AVIF and HEIC/HEIF.
- Declared MIME and detected content compatibility.

Critical rule: never trust extension or `File.type` as the only source of truth.

## Metadata Architecture

The Rust/WASM engine handles binary metadata extraction and injection.

Supported metadata concepts:

- EXIF
- XMP
- IPTC
- ICC

Supported output behavior is format-specific:

- **JPEG**: broad metadata preservation support.
- **WebP**: broad metadata preservation support.
- **PNG**: broad metadata preservation support.
- **AVIF**: limited metadata preservation compared with JPEG, PNG, and WebP.
- **HEIC/HEIF**: input decode is supported; output encoding is intentionally unavailable.

Metadata integrity verification is owned by the Rust/WASM engine. Do not assume all metadata can be preserved equally across formats.

Security and privacy risks:

- Metadata can contain GPS location, device identifiers, author fields, timestamps, and editing history.
- `keepMetadata` must remain opt-in.
- UI copy should explain the privacy tradeoff clearly.
- `settings.intent` of `Social` asks the engine to strip GPS coordinates and camera/lens serial numbers before encoding, so metadata can be kept without carrying location or device identity. The stripping itself belongs to the engine; the web app only forwards the intent.
- `EncodeIntent` in `src/core/types.ts` is aliased from the engine's own type rather than re-declared, so an intent added upstream cannot silently go missing here. `Balanced` uses quality exactly as set, `Archive` favours fidelity, `Social` favours upload size.
- `SOCIAL_QUALITY_CEILING` (90) mirrors the engine constant of the same name. The web app never applies it — the engine does — but the UI shows the cap so a `Social` conversion does not silently ignore a higher quality slider.

## Download And ZIP Model

`src/data/download.ts` triggers browser downloads using Blob URLs and temporary anchors.

`src/data/zip.ts` lazy-loads JSZip when ZIP output is requested:

- DEFLATE compression.
- Compression level 6.
- Progress callback support.
- `streamFiles: true` for JSZip memory behavior.

`src/presentation/hooks/useBatchDownload.ts` handles artifact downloads and ZIP creation:

- Single artifact: direct browser download unless `generateLog` is enabled.
- Multiple artifacts: ZIP bundle download.
- When `generateLog` is enabled, non-individual downloads use ZIP packaging and include `dataset_log.txt`, including single completed-image downloads from the batch controls.
- `numberingEnabled` is only valid when `generateLog` is enabled; when active, log entries are prefixed with `1.`, `2.`, etc.

## Production Cache Model

Production builds emit `service-worker.js` from `vite.config.ts`.

Behavior:

- Vite emits content-hashed assets for JS, CSS, worker chunks, and WASM files.
- The generated service worker precaches `/`, `/index.html`, hashed app assets, and worker chunks. It caches WASM assets as the browser requests them.
- The cache name includes a SHA-256 hash derived from the precache URL list.
- When a build changes emitted filenames, the cache name changes and old app caches are deleted on activation.
- `src/data/appCache.ts` registers the service worker only in production and clears same-origin app caches/service workers during development to avoid stale dev behavior.
- `vite.config.ts` aliases the WASM package's browser-unreachable Node fallback modules to tiny browser shims so the production web bundle does not externalize `node:fs/promises` or `node:url`.
- The generated `_headers` marks `/assets/*` and `/icon/*` as immutable and `service-worker.js` as no-store.

## Accessibility Architecture

Accessibility is implemented in component behavior, not only visual styles.

Current important behavior:

- `HomePage` has a skip-link target and live conversion status region.
- Mode buttons use `aria-pressed`.
- `Modal` has unique title IDs, focus handling, tab trapping, and Escape close behavior.
- `Toggle` uses native button behavior with `role="switch"` and `aria-checked`.
- Icon-only buttons have accessible names.
- Every icon in `components/ui/Icon.tsx` is decorative: the shared `baseProps` helper sets `aria-hidden` and `focusable={false}`, and the control around each icon carries the accessible name. `noSvgWithoutTitle` is disabled for that file because the rule cannot see attributes arriving through a spread; adding `<title>` elements would make screen readers announce the same control twice.
- The drop targets in `ImageQueue.tsx` are not controls. Drag events have no keyboard equivalent, so a role there would announce a widget that cannot be operated; the keyboard path is the "Add images" button and its labelled file picker. That is why `noStaticElementInteractions` is suppressed on those two elements.
- Form descriptions and errors are connected with `aria-describedby` where applicable.
- Focus states remain visible in light and dark themes.

Limit: full WCAG conformance still requires manual assistive technology testing and automated accessibility checks.

## Security And Deployment

Runtime security choices:

- No upload API in this repository.
- No cookies or first-party analytics code in this repository.
- Content validation before conversion.
- Filename sanitization before downloads.
- Worker isolation for CPU-heavy work.
- Production static headers are rendered by `src/build/csp.ts` and emitted to `dist/_headers` during the build, defining a Content-Security-Policy, HSTS, Referrer-Policy, Permissions-Policy, nosniff, frame denial, and immutable cache directives. Generating them is what keeps the deployed policy and the preview server's from drifting apart.
- The CSP keeps `script-src 'self'` and needs two relaxations: `'wasm-unsafe-eval'` to compile the engine and `'unsafe-inline'` in `style-src` for Tailwind's injected styles. `vite.config.ts` renders the preview server's headers from the same `buildContentSecurityPolicy()` call that produces `dist/_headers`, so `bun run preview` exercises the real policy. It was verified with an end-to-end conversion producing zero violation events.
- The CSP is strict by default and has two build-time extension points, both empty unless set: `CSP_SCRIPT_ORIGINS` widens `script-src`, `CSP_CONNECT_ORIGINS` widens `connect-src`. They exist for platforms that inject their own scripts; neither list can reach the other's directive, and an invalid value in either fails the build rather than emitting an unintended policy.
- `connect-src 'self'` is what makes "your files are never uploaded" enforceable by the browser rather than only true by inspection. The app itself never needs `CSP_CONNECT_ORIGINS` — it has no upload API and contacts no third party — so a deployment that sets it is knowingly trading part of that guarantee for a host feature. `docs/deployment.md` states the tradeoff and what to list.
- **The `_headers` format is host-specific and is ignored silently everywhere else.** On an unsupported host the app ships with no security headers. The published single-threaded engine runs without cross-origin isolation. Some platforms also override individual headers from their own settings, so the live response can differ from the generated file. `docs/deployment.md` carries nginx, Apache, and Caddy equivalents and a post-deploy verification command. Re-check after any host migration.

Compliance note:

Source code can support privacy and secure defaults, but cannot by itself certify GDPR, CCPA, HIPAA, SOC 2, or ISO 27001 compliance. Those require deployment, access-control, logging, retention, legal, operational, vendor, and incident-response controls.

## Extension Points

Good places to add features:

- **New validation rule**: `src/domain/validation.ts` plus domain tests.
- **New output format**: add support to `@walujanle/image-converter-wasm`, then update `src/core/constants.ts`, `src/domain/formats.ts`, worker mapping, tests, UI select options, and docs.
- **New preset setting**: `src/core/types.ts`, `DEFAULT_SETTINGS`, validation, storage parsing, UI controls, tests.
- **New download mode**: `src/data/download.ts` or `src/data/zip.ts`, then `useBatchDownload()`.
- **New UI control**: reusable primitive in `src/presentation/components/ui/` when broadly useful.
- **New metadata behavior**: implement it in `@walujanle/image-converter-wasm`, then add web worker and integration tests around the public package contract.

## High-Risk Changes

Treat these as high risk and add focused regression tests:

- Worker message protocol changes.
- Cancellation behavior.
- Batch mode state writes.
- File validation and MIME compatibility.
- Metadata assumptions.
- Filename sanitization.
- Storage schema changes.
- Header changes.
- Service worker/cache changes.
- Accessibility primitive changes.

## Validation Baseline

Latest verified commands from the stable-readiness audit:

```bash
bun run lint
bun run typecheck
bun run test
bun run test:coverage
bun run audit
bun run build
```

Latest verified on 2026-07-28: **21 test files, 321 tests passing**; coverage **44.92%
statements / 42.71% branches measured across all of `src/`**. Dependency audit found no
vulnerabilities.

The coverage figure replaced an earlier 96.57% that measured only the pure layers and
excluded the store, hooks, components, and worker bridge. See `docs/README.md` for why
the lower number is the more useful one.

Do not claim legal compliance, full accessibility certification, or final deployment security from repository checks alone.
