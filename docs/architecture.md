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
- `updateItem()` updates matching IDs in the active mode queue only.
- `referenceAspectRatio` is derived from queued images and used for resize calculations with aspect ratio lock enabled.
- Batch files are not persisted.
- Settings and presets use localStorage adapters and must degrade safely when storage is unavailable.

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

- `MAX_FILE_SIZE_BYTES`: 256 MB.
- `MAX_PRESET_IMPORT_SIZE_BYTES`: 1 MB.
- `MEMORY_LIMITS.MAX_SAFE_ARRAY_BUFFER_SIZE`: 256 MB.
- `MEMORY_LIMITS.MAX_IMAGE_DIMENSION`: 16384 px.
- `MEMORY_LIMITS.LARGE_FILE_WARNING_THRESHOLD`: 30 MB.
- Worker recycling threshold: 100 tasks.
- Warmup timeout: 12 seconds in `ConverterWorker`.
- UI install/warmup timeout: 15 seconds in `useEngineInstall`.
- Resize input max: 7680 px.
- HEIC/HEIF is input-only in the current Rust/WASM engine.
- Dataset log generation (`dataset_log.txt`) and numbering are available for non-individual downloads when enabled; those downloads are packaged as ZIP files so the log can be delivered with the images.

## Streaming Decision

`src/data/streamingConverter.ts` remains as a memory-estimation facade.

- `shouldUseStreaming()` intentionally returns `false`.
- `estimateMemoryUsage()` estimates peak memory and returns `normal`, `caution`, or `reject`.
- Large files are not routed into a separate chunked conversion path.

One consistent conversion path is easier to validate, cancel, test, and reason about than two behaviorally different paths.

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
- The generated service worker precaches `/`, `/index.html`, hashed app assets, worker chunks, and WASM assets.
- The cache name includes a SHA-256 hash derived from the precache URL list.
- When a build changes emitted filenames, the cache name changes and old app caches are deleted on activation.
- `src/data/appCache.ts` registers the service worker only in production and clears same-origin app caches/service workers during development to avoid stale dev behavior.
- `vite.config.ts` aliases the WASM package's browser-unreachable Node fallback modules to tiny browser shims so the production web bundle does not externalize `node:fs/promises` or `node:url`.
- `public/_headers` marks `/assets/*` and `/icon/*` as immutable and `service-worker.js` as no-store.

## Accessibility Architecture

Accessibility is implemented in component behavior, not only visual styles.

Current important behavior:

- `HomePage` has a skip-link target and live conversion status region.
- Mode buttons use `aria-pressed`.
- `Modal` has unique title IDs, focus handling, tab trapping, and Escape close behavior.
- `Toggle` uses native button behavior with `role="switch"` and `aria-checked`.
- Icon-only buttons have accessible names.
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
- Production static headers in `public/_headers` define HSTS, Referrer-Policy, Permissions-Policy, nosniff, frame denial, COOP/COEP, CORP, and immutable cache directives for hosts that support static header files.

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

Latest known test result: 21 test files and 276 tests passing.
Dependency audit found no vulnerabilities.

Do not claim legal compliance, full accessibility certification, or final deployment security from repository checks alone.
