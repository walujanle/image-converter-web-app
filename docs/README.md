# Documentation

This directory is the documentation hub for Image Converter Web App.

## Documentation Map

- **`architecture.md`**: System architecture, data flow, security model, worker model, cache model, state boundaries, risks, and extension points.
- **`developer-guide.md`**: Code map, import-alias and comment conventions, module notes, internal API notes, validation workflow, AI/developer continuation context, feature workflow, and critical project rules.
- **`deployment.md`**: Required response headers, the CSP and why it needs `wasm-unsafe-eval`, per-host configuration, and how to rebuild from the archive.

The root `README.md` is the public entry point for setup, features, commands, current limits, and links into this directory.

The root `CHANGELOG.md` records stable release notes.

## Project Status

- **Version**: `1.1.5` in `PROJECT_VERSION` and `package.json`.
- **License**: `AGPL-3.0-only`.
- **Runtime model**: Browser-native, local-first image conversion.
- **Maintenance posture**: feature-complete and archived. The feature set meets its intended use; changes should be limited to security fixes and dependency safety. See "Archival Notes" below.

## Validation Baseline

Verified on **2026-12-12** with `@walujanle/image-converter-wasm` 1.1.2, TypeScript 7.1.1-rc, Node 26.12.1, and Bun 1.4.5.

| Command | Result |
|---|---|
| `bun run lint` | passed (Biome `recommended` preset) |
| `bun run check` | passed (lint, formatting, and import order) |
| `bun run typecheck` | passed |
| `bun run test` | 322 tests pass across 21 files |
| `bun run test:coverage` | 46.02% statements, 42.51% branches |
| `bun run audit` | No known vulnerabilities reported across 166 packages |
| `bun run production` | Frozen install and production build pass |

The coverage report includes the store, hooks, components, and workers. Most component behavior is outside the automated unit suite. A smoke test in Edge against the production preview verifies 16-bit PNG output, Archive's PNG compression setting, a two-file WebP Lossless ZIP, JPEG resizing, and AVIF cropping.

## Source Of Truth

- **Dependencies and scripts**: `package.json` (versions are pinned exactly; `bun.lock` is committed).
- **Version label**: `PROJECT_VERSION`.
- **Runtime limits**: `src/core/constants.ts`.
- **Core contracts**: `src/core/types.ts`.
- **Validation rules**: `src/domain/validation.ts`.
- **Queue state machine**: the `isStartable` / `isCancellable` / `isResettable` predicates in `src/presentation/store/converterStore.ts`.
- **Conversion orchestration**: `src/presentation/hooks/useConverter.ts`.
- **Worker execution**: `src/data/workerPool.ts`, `src/data/workerClient.ts`, and `src/workers/converter.worker.ts`.
- **Production asset cache**: generated from `vite.config.ts` and registered by `src/data/appCache.ts`.
- **Response headers and CSP**: `src/build/csp.ts`, generated into `dist/_headers` at build time; see `docs/deployment.md`.
- **WASM engine package**: `@walujanle/image-converter-wasm`.
- **License text**: root `LICENSE`.
- **Release notes**: root `CHANGELOG.md`.

## WASM Package Note

`@walujanle/image-converter-wasm` is an npm package dependency, not web-app source code. It owns image decoding, crop, resize, encoding, metadata handling, metadata verification where supported, and output dimension parsing. This web app owns UI, state, worker orchestration, downloads, presets, browser storage, service-worker generation, and cache registration.

The web app is licensed as `AGPL-3.0-only` to match the distributed WASM engine package. Do not change the web app back to a permissive license while this AGPL package remains part of the browser runtime.

## Archival Notes

This project is maintained as an archive. Things a future reader should know before touching it:

- **Dependencies are pinned exactly.** `bun update` on an archived checkout invalidates the validation baseline above. If you must update, re-run every command in the table and record new numbers.
- **Response headers are the fragile part.** The app itself is a static bundle that will keep working; the security posture depends entirely on the host serving the generated `_headers` or an equivalent, and some platforms override individual headers with their own settings. Treat the live response as the source of truth and re-verify after any host migration — see `docs/deployment.md`.
- **The file-size limit is derived, not chosen.** `MAX_FILE_SIZE_BYTES` is computed from the peak-memory model in `src/core/constants.ts`. Changing the model changes the limit; do not hardcode a new number over it.
- **The queue state machine is the load-bearing invariant.** Three predicates in the store define which control may act on which status. They are tested for disjointness and coverage; a new status must be added to all three deliberately.
- **The source carries no explanatory comments, by decision rather than by neglect.** The reasoning lives in `docs/architecture.md` and in the "Module Notes" section of `docs/developer-guide.md`. If you change behaviour those documents describe, change them in the same commit; if you find something in the source that needs explaining, put the explanation there rather than in a comment.
- **Every import inside `src/` uses the `@/` alias**, declared in `tsconfig.app.json`, `vite.config.ts`, and `vitest.config.ts`. Those three must agree. Two documented exceptions cannot use it: `vite.config.ts`'s own import of `src/build/csp.ts`, and the `new URL(...)` worker constructor in `src/data/workerClient.ts`.

## Documentation Policy

- Do not claim legal, security, compliance, or accessibility certification from source code alone.
- Do not claim exact production bundle size unless a fresh build was run and the number is recorded.
- Do not claim full WCAG conformance without manual assistive technology testing and automated accessibility checks.
- Keep test counts and coverage synchronized with the latest successful run, and state what coverage includes.
- Keep streaming references precise: separate chunked streaming conversion was removed in 1.1.1; `src/data/memoryEstimate.ts` retains only the memory estimate that runs before worker conversion.
- Keep duplicate documentation out of the root directory. Add new detailed docs here and link from the root `README.md`.

## Additional Information

- This repository has no upload API, cookies, or first-party analytics code.
- Metadata preservation can retain sensitive camera/location/creator data when enabled.
- Stable source readiness does not replace release-specific browser testing, accessibility testing, and deployment-header verification.
