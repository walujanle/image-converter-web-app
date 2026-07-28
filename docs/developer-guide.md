# Developer And AI Continuation Guide

## Purpose

This guide is for developers and AI assistants continuing Image Converter Web App. It explains what to read first, how the codebase is organized, how to add changes safely, and which project-specific constraints must not be violated.

## Quick Context

- **Project**: Image Converter Web App.
- **Version**: `1.1.2 - Stable Version`.
- **Type**: Browser-native image conversion app.
- **Runtime**: React + TypeScript + Vite + Web Workers + `@walujanle/image-converter-wasm` 1.1.0.
- **Toolchain**: Node 24 LTS, TypeScript 6. TypeScript 7 is deliberately not used yet; the 7.x line is still settling and 6.x is the current stable target for this repo.
- **State**: Zustand.
- **Validation**: Bun scripts, TypeScript strict mode, Biome, Vitest.
- **Production cache**: generated service worker from `vite.config.ts`, registered by `src/data/appCache.ts`.
- **License**: AGPL-3.0-only, matching the WASM engine package used at runtime.

## WASM Package Dependency

The image conversion engine is the npm package `@walujanle/image-converter-wasm`. The web app consumes that published package as its image-processing boundary.

Treat the package as the image-processing boundary. This web app maps UI settings into the package API, sends work through the Web Worker, and receives output bytes plus dimensions. Decode, crop, resize, encode, metadata handling, metadata verification where supported, and output dimension parsing belong to the package.

When conversion behavior changes, update the package contract first, then update this web app's worker mapping, UI contract, tests, and docs.

Do not downgrade this repository to a permissive license while `@walujanle/image-converter-wasm` remains part of the browser-delivered runtime.

## Start Here

Read in this order:

1. `README.md` in the root directory.
2. `docs/architecture.md`.
3. This guide.
4. The files directly related to your change.
5. Existing tests for the touched layer.

Do not start by changing code before understanding the relevant data flow and invariants.

## Important Commands

Use Bun first.

```bash
bun run lint
bun run typecheck
bun run test
bun run test:coverage
bun run audit
bun run build
```

## Current Validation Baseline

Last verified on **2026-07-28** with Node 24.14.0, Bun 1.3.14, TypeScript 6.0.3, and
`@walujanle/image-converter-wasm` 1.1.0:

- `bun run lint`: passed, on Biome's `recommended` preset.
- `bun run typecheck`: passed.
- `bun run test`: passed with **21 test files and 301 tests**.
- `bun run test:coverage`: passed — **42.94% statements, 40.93% branches, measured across all of `src/`**.
- `bun run audit`: no vulnerabilities found.
- `bun run build`: passed.

Two of these numbers moved for reasons worth knowing before you compare them to an older
copy of this file:

- **Lint** previously ran with `"preset": "none"` and six rules enabled, so a passing
  `bun run lint` meant very little. On the recommended preset it surfaced 33 real
  diagnostics, all now fixed or suppressed with a written reason.
- **Coverage** previously read 96.57% because it measured only `core/`, `domain/`,
  `utils/`, and `data/`. It now measures all of `src/`. Nothing was untested that used to
  be tested; the denominator grew from 672 statements to 1,658 on the same tree, and
  reads 1,573 now that the dead modules are gone.

This baseline is not a guarantee after future dependency or source changes. Re-run the relevant commands after changes.

## Code Map

### Core

`src/core/`

- `types.ts`: shared contracts for settings, batch items, source files, artifacts, worker messages, presets, output formats, and resize aspect-ratio lock.
- `constants.ts`: supported formats, MIME maps, size limits, memory limits, storage keys, defaults, magic-byte constants, and preset import limits.
- `errors.ts`: typed errors and error-to-message conversion.

### Domain

`src/domain/`

- `validation.ts`: file validation, settings validation, crop validation, memory-budget check, preset parsing, MIME/signature compatibility.
- `formats.ts`: output format capability helpers.
- `naming.ts`: filename sanitization, find/replace, prefixing, extension switching, collision handling, and optional auto suffix.

`crop.ts` was removed in 1.1.1. Crop moved into the WASM engine and the module had no
production call sites left — only tests, which were inflating the coverage figure.

Domain code should stay pure. Do not add browser I/O, React, Zustand, or worker code here.

### Data

`src/data/`

- `workerClient.ts`: wrapper around a single conversion worker, including conversion, warmup, cancellation, response validation, timeout handling, and worker restart.
- `workerPool.ts`: worker lifecycle, queueing, warmup, cancellation, recycling, and termination.
- `appCache.ts`: production service worker registration and development cleanup for stale app caches.
- `memoryEstimate.ts`: peak-memory estimate used before worker conversion. Renamed from `streamingConverter.ts` in 1.1.1 when the disabled `shouldUseStreaming()` flag was removed; the name no longer described the contents.
- `zip.ts`: lazy-loaded JSZip adapter.
- `storage.ts`: localStorage adapter.
- `presets.ts`: preset import/export/persistence with JSON type and size checks.
- `download.ts`: Blob download adapter with object URL cleanup.

Data code bridges domain rules and browser APIs. Keep API surfaces small and tested.

### Presentation

`src/presentation/`

- `pages/HomePage.tsx`: main layout, mode switching, modal orchestration, and engine install toast placement.
- `store/converterStore.ts`: Zustand state with independent simple/advanced settings and queues, plus the three queue state-machine predicates (`isStartable`, `isCancellable`, `isResettable`). All settings mutations funnel through one internal `commitSettings()` so normalize/validate/persist cannot be partially applied.
- `hooks/useConverter.ts`: batch conversion orchestration and `warmupEngine()`.
- `hooks/useEngineInstall.ts`: background converter-worker warmup, app-cache registration status, toast state, and timeout handling.
- `hooks/useImageDrop.ts`: file selection validation and queue insertion.
- `hooks/useBatchDownload.ts`: artifact and ZIP downloads, with optional `dataset_log.txt`.
- `hooks/usePresets.ts`: preset CRUD and import/export.
- `hooks/useTheme.ts`: theme preference and system resolution.
- `components/`: UI features.
- `components/ui/`: reusable primitives.

Presentation must preserve accessibility semantics and mode-safe state updates.

### Workers

`src/workers/`

- `converter.worker.ts`: handles `warmup` and `convert` worker messages, initializes the WASM package, maps conversion options, reports progress, and returns output Blob data.
- `wasmOptions.ts`: maps `ConverterSettings` into the `@walujanle/image-converter-wasm` public options shape.

Worker code is high risk. Add focused tests for protocol, warmup, option mapping, cancellation, and error behavior.

### Build

`src/build/`

- `csp.ts`: renders the production Content-Security-Policy and the `_headers` file emitted into `dist/`. Imported by `vite.config.ts`, never by the app, so it must stay free of project aliases and browser APIs. It parses `CSP_SCRIPT_ORIGINS`, which is untrusted build input, and is tested directly in `src/__tests__/build/csp.test.ts`.

### Utils

`src/utils/`

Shared utilities: byte formatting, IDs, image dimension decoding, logger, and concurrency queue.

`debounce.ts` and `idle.ts` were removed in 1.1.1 — neither had a production call site.

Utilities should remain generic and avoid project-layer dependencies unless the utility is intentionally package-bound, such as `imageDimensions.ts`.

## Internal API Notes

### Conversion Hook

`useConverter()` returns:

```typescript
{
  runBatch: () => Promise<void>;
  cancelBatch: () => void;
  warmupEngine: () => Promise<void>;
  artifacts: ConvertedArtifact[];
  doneItems: BatchItem[];
}
```

Critical invariants:

- Snapshot current mode items and settings at batch start.
- Settings are mode-specific.
- Guard async updates by run token and active IDs.
- Use memory estimation before worker conversion.
- Cancellation must stop queued tasks and prevent stale updates.
- Warmup must not block real conversion indefinitely; timeouts and worker restart paths must remain intact.

### Worker Pool

`WorkerPool.convert()` accepts bytes, MIME, settings, original name, optional abort signal, and progress callback.

`WorkerPool.warmup()` initializes one worker and returns a warmup result. If warmup fails or times out at the worker-client layer, the worker is restarted and conversion can still initialize on demand.

Critical invariants:

- Queued task abort must reject and be removed from the queue.
- Active cancellation must not leak stale worker results.
- Pool termination must clean queued tasks and workers.
- Warmup must not leave workers permanently busy.

### File Validation

`validateImageFile(file)` combines size, declared MIME, binary signature, and compatibility checks. Do not relax this to extension-only checks.

### Metadata

Metadata preservation is opt-in through `settings.keepMetadata`.

Do not add metadata behavior without considering:

- GPS/privacy leakage.
- Format-specific binary layout.
- Metadata integrity warnings.
- Binary fixture tests in the WASM package.

### Production Cache

The service worker is generated at build time by `vite.config.ts`. It precaches hashed build assets and deletes older app caches when the generated cache name changes. Keep cache changes tied to tests/build verification because stale WASM assets can break runtime behavior.

`vite.config.ts` also maps the WASM package's browser-unreachable Node fallback imports to small browser shims under `src/shims/`. Keep those aliases unless the package exposes a browser-only export that makes them unnecessary.

## Feature Workflow

Before implementing:

1. Identify the layer that owns the change.
2. Read existing tests for that layer.
3. Check source contracts in `src/core/types.ts` and `src/core/constants.ts`.
4. Check whether the feature affects security, privacy, memory, accessibility, cache behavior, worker lifecycle, or cancellation.
5. Decide where tests must be added.

During implementation:

1. Keep code readable without comments unless comments are explicitly needed.
2. Avoid duplicate logic; extract reusable domain or UI functions only when there is real reuse.
3. Preserve strict typing.
4. Keep imports at the top of files.
5. Keep UI accessible: labels, focus states, keyboard behavior, ARIA states where needed.

After implementation:

1. Run `bun run lint`.
2. Run `bun run typecheck`.
3. Run focused tests or `bun run test` depending on scope.
4. Run `bun run audit` if dependencies changed or a security-sensitive change was made.
5. Run `bun run build` for worker/cache/build changes.
6. Update docs if behavior, architecture, limits, commands, or dependencies changed.

## Common Changes

### Add An Output Format

Touch points usually include:

- `@walujanle/image-converter-wasm` package support and public API.
- `src/core/types.ts`.
- `src/core/constants.ts`.
- `src/domain/formats.ts`.
- `src/workers/wasmOptions.ts`.
- `src/workers/converter.worker.ts`.
- UI select options in `ControlsPanel.tsx`, `SimpleMode.tsx`, and `SettingsModal.tsx` if needed.
- Worker/domain tests.
- `README.md` and `docs/architecture.md`.

Risks:

- MIME mismatch.
- Encoder lazy-loading failure.
- Metadata behavior assumptions.
- Accessibility label drift.

### Add A Setting

Touch points usually include:

- `ConverterSettings` in `src/core/types.ts`.
- `DEFAULT_SETTINGS` in `src/core/constants.ts`.
- `validateSettings()` and preset parsing in `src/domain/validation.ts`.
- `converterStore.ts` persistence path.
- Relevant UI controls.
- Preset and validation tests.

Risks:

- Breaking old presets.
- Invalid persisted values.
- Stale closure behavior in conversion batches.

### Change File Validation

Touch points usually include:

- `src/domain/validation.ts`.
- `src/core/constants.ts` if signatures or MIME lists change.
- `src/__tests__/domain/validation.test.ts`.

Risks:

- Allowing spoofed content.
- Rejecting valid HEIC/AVIF variants by brand too narrowly.
- Trusting declared MIME too much.

### Change Cancellation Or Worker Lifecycle

Touch points usually include:

- `src/presentation/hooks/useConverter.ts`.
- `src/data/workerPool.ts`.
- `src/data/workerClient.ts`.
- `src/workers/converter.worker.ts`.
- worker client/pool tests.

Risks:

- Stale worker results updating UI.
- Queue tasks starting after abort.
- Worker leaks.
- Promise never settling.
- Warmup locking a worker permanently.

### Change Cache Or Headers

Touch points usually include:

- `vite.config.ts`.
- `src/data/appCache.ts`.
- `src/build/csp.ts`, which renders both the CSP and the generated `_headers`.
- `docs/architecture.md`.

Risks:

- Serving stale WASM.
- Breaking COOP/COEP.
- Installing service workers during development.

### Change Metadata Behavior

Touch points usually include:

- `@walujanle/image-converter-wasm` metadata behavior and public API.
- `src/workers/wasmOptions.ts`.
- `src/workers/converter.worker.ts`.
- web worker integration tests around the WASM package boundary.

Risks:

- Corrupting binary output.
- Incorrect container box, segment length, or metadata integrity handling in the WASM package.
- Preserving private metadata unexpectedly.
- Overclaiming format support in docs.

## Testing Strategy

Use focused tests first, then broader validation.

Important test areas:

- `src/__tests__/domain/validation.test.ts`: file security and settings validation.
- `src/__tests__/data/workerPool.test.ts`: queueing, recycling, warmup, cancellation.
- `src/__tests__/data/workerClient.test.ts`: worker message handling, warmup, timeout, cancellation.
- `src/__tests__/data/memoryEstimate.test.ts`: peak-memory estimate and per-format multipliers.
- `src/__tests__/presentation/converterStore.test.ts`: the queue state machine, including the disjointness the cancel and reset paths depend on.
- `src/__tests__/presentation/useConverter.test.ts`: the stale-write guard that keeps a resolved conversion from writing into a run that already ended.
- `src/__tests__/workers/wasmOptions.test.ts`: WASM option mapping.
- WASM package tests for binary conversion and metadata behavior.

When changing binary logic, add tests in the WASM package before broad refactors, then add web-side integration tests for the public package contract.

## Documentation Rules

- Root `README.md` stays concise and user-facing.
- Detailed documentation belongs in `docs/`.
- Avoid duplicate generated summaries.
- Update `docs/architecture.md` for data flow, layer, security, worker, cache, state, and high-risk changes.
- Update this guide for continuation context, workflow, or recurring pitfalls.
- Update root `CHANGELOG.md` for release-facing stable changes.
- Do not claim exact build size unless a fresh build was explicitly run and the number is recorded.
- Do not claim legal compliance or accessibility certification from source code alone.

## AI Assistant Rules For This Project

- Use Bun commands where available.
- Do not access sensitive `.env` files; use `.env.example` or non-sensitive env references only.
- Do not add code comments unless they clarify non-obvious behavior.
- Prefer implementation over suggestion when the user asks for fixes.
- Start with codebase exploration when the affected area is unclear.
- Validate after meaningful code changes.
- Do not hide or manipulate build/test errors; fix root causes.
- Preserve clean architecture, privacy, cache correctness, and accessibility requirements.

## Known Limits

- Large files may be rejected by memory estimation.
- Separate chunked streaming conversion is disabled.
- AVIF output has limited metadata preservation compared with JPEG, PNG, and WebP.
- HEIC/HEIF is input-only; HEIC output encoding is intentionally unavailable in the current Rust/WASM engine.
- GIF and BMP input are not part of the current Rust/WASM image engine contract.
- Resize controls are available in advanced mode only with optional aspect ratio lock derived from queued images. Maximum resize input is 7680 px.
- Simple and advanced modes have independent settings and queues.
- Numbering is available only when dataset log generation is enabled and applies to the generated dataset log file content, not to individual downloaded filenames.
- Dataset log generation forces non-individual downloads through ZIP packaging when enabled, including single-image batch downloads, so `dataset_log.txt` can be included.
- Full WCAG conformance requires manual and automated accessibility testing beyond unit tests.
- Compliance programs require operational controls outside this source repository.
