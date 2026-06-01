# Documentation

This directory is the documentation hub for Image Converter Web App.

## Documentation Map

- **`architecture.md`**: System architecture, data flow, security model, worker model, cache model, state boundaries, risks, and extension points.
- **`developer-guide.md`**: Code map, internal API notes, validation workflow, AI/developer continuation context, feature workflow, and critical project rules.

The root `README.md` is the public entry point for setup, features, commands, current limits, and links into this directory.

The root `CHANGELOG.md` records stable release notes.

## Project Status

- **Version**: `1.0.3 - Stable Version` from `PROJECT_VERSION`.
- **Package metadata**: `package.json` version is `1.0.3`.
- **License**: `AGPL-3.0-only`.
- **Runtime model**: Browser-native, local-first image conversion.
- **Validation baseline**: Last verified with `bun run lint`, `bun run typecheck`, `bun run test`, `bun run test:coverage`, `bun run audit`, and `bun run build` on 2026-06-01.
- **Test count**: 274 tests across 21 test files.
- **Dependency audit**: `bun run audit` found no vulnerabilities.

## Source Of Truth

- **Dependencies and scripts**: `package.json`.
- **Version label**: `PROJECT_VERSION`.
- **Runtime limits**: `src/core/constants.ts`.
- **Core contracts**: `src/core/types.ts`.
- **Validation rules**: `src/domain/validation.ts`.
- **Conversion orchestration**: `src/presentation/hooks/useConverter.ts`.
- **Worker execution**: `src/data/workerPool.ts`, `src/data/workerClient.ts`, and `src/workers/converter.worker.ts`.
- **Production asset cache**: generated from `vite.config.ts` and registered by `src/data/appCache.ts`.
- **WASM engine package**: `@walujanle/image-converter-wasm`.
- **License text**: root `LICENSE`.
- **Release notes**: root `CHANGELOG.md`.

## WASM Package Note

`@walujanle/image-converter-wasm` is an npm package dependency, not web-app source code. It owns image decoding, crop, resize, encoding, metadata handling, metadata verification where supported, and output dimension parsing. This web app owns UI, state, worker orchestration, downloads, presets, browser storage, service-worker generation, and cache registration.

The web app is licensed as `AGPL-3.0-only` to match the distributed WASM engine package. Do not change the web app back to a permissive license while this AGPL package remains part of the browser runtime.

## Documentation Policy

- Do not claim legal, security, compliance, or accessibility certification from source code alone.
- Do not claim exact production bundle size unless a fresh build was run and the number is recorded.
- Do not claim full WCAG conformance without manual assistive technology testing and automated accessibility checks.
- Keep test counts synchronized with the latest successful `bun run test` output.
- Keep streaming references precise: separate chunked streaming conversion is disabled; memory checks still run before worker conversion.
- Keep duplicate documentation out of the root directory. Add new detailed docs here and link from the root `README.md`.

## Additional Information

- This repository has no upload API, cookies, or first-party analytics code.
- Metadata preservation can retain sensitive camera/location/creator data when enabled.
- Stable source readiness does not replace release-specific browser testing, accessibility testing, and deployment-header verification.
