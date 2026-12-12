# Changelog

All notable changes to this project will be documented in this file.

## 1.1.5 - 2026-12-12

- Use the published `@walujanle/image-converter-wasm@1.1.2`. PNG output preserves 16-bit samples when the decoded image has them, and concurrent requests in a worker share in-progress codec initialization.
- Preserve explicit WebP Lossless with the Archive intent. Show when Archive sets PNG compression so the control reflects what the engine applies.

## 1.1.4 - 2026-12-12

- Use one image queue across screen sizes. Keep conversion settings and presets beside the queue on larger screens and in dialogs on phones.
- Probe image dimensions in a short-lived worker. Schedule conversion by estimated memory as well as concurrency, and retire idle workers.
- Warm the selected codec. Cache WASM assets on demand and serve the single-threaded build without cross-origin isolation headers.
- Pin the published TypeScript 7.1 release candidate, `7.1.1-rc`. The web app continues to install the published `@walujanle/image-converter-wasm@1.1.0` from npm.

# v1.1.3 - 11 December 2026

- Upgrade the web toolchain and runtime dependencies and refresh the frozen Bun lockfile.
- Add `bun run production` to install frozen dependencies and build with an existing Node.js and Bun setup. Use Vite's native handling of the WASM asset URLs and ES modules.

# v1.1.2 - 28 July 2026

The 1.1.1 Content-Security-Policy was strict enough to block scripts that a hosting
platform injects into the page on its own. The app itself was unaffected — it loads no
third-party scripts, and conversions kept working — but the browser console filled with
violation reports and whatever platform feature those scripts powered did not run.

## Added

- **`CSP_SCRIPT_ORIGINS`**, a build-time environment variable that appends sources to the
  policy's `script-src`. Unset, the policy stays exactly as strict as it was, so a plain
  `bun run build` still produces the locked-down version and no existing deployment
  changes behaviour. Set, its sources reach both the emitted headers and the preview
  server. Comma or whitespace separated; accepts origins, bare schemes, and CSP keywords.
  Documented in `.env.example` and `docs/deployment.md`.
- **`CSP_CONNECT_ORIGINS`**, the same mechanism for `connect-src`, for host-injected
  scripts that send beacons to their own domain. It shares the script variable's validator
  and defaults to empty, so `connect-src` stays `'self'` unless a deployment sets it. The
  two lists cannot reach each other's directive, and an invalid value in either fails the
  build naming the variable that carried it.
- A section in `docs/deployment.md` on platforms that override headers set by a static
  header file. Setting a header there does not guarantee it is the one served: some
  platforms apply their own from a dashboard and take precedence, and some attach a
  report-only policy of their own whose console violations are logged rather than
  enforced. The live response is the source of truth, and there is now a `curl` recipe
  for checking it.

## Changed

- **The `_headers` file is generated at build time instead of being committed.** It is
  emitted to `dist/_headers` from `src/build/csp.ts`, which also renders the policy the
  preview server applies. Previously the two were maintained as separate copies that had
  to be kept identical by hand; now they cannot drift, and the build-time configuration
  above reaches both. There is no longer a `public/_headers` to edit.
- **Every import inside `src/` now goes through the `@/` alias**, which resolves to
  `src/`. The six per-layer aliases (`@core`, `@data`, `@domain`, `@presentation`,
  `@utils`, `@workers`) and the remaining relative imports are gone, so a path reads the
  same from any file. Two places keep a relative path because they cannot use the alias:
  `vite.config.ts`, which is loaded before its own `resolve.alias` exists, and the
  `new URL(...)` worker constructor in `src/data/workerClient.ts`, which Vite resolves
  statically. Both are documented in `docs/developer-guide.md`.
- **Explanatory comments were removed from the source and the reasoning moved into the
  docs.** `docs/architecture.md` gained the cross-cutting invariants — the stale-write
  guard, the cancel path's treatment of finished items, the warmup timeout ordering, the
  decorative-icon and drop-target accessibility decisions — and `docs/developer-guide.md`
  gained a "Module Notes" section for per-file decisions. What stays in the source is only
  what the tooling reads: `biome-ignore` suppressions, `v8 ignore` directives, triple-slash
  references, and one comment naming the forms the CSP source regex accepts. No behaviour
  changed.
- `.env.example` was cut to the facts about `CSP_SCRIPT_ORIGINS` — default, when to set
  it, format, one example — with the background left in `docs/deployment.md`.
- Formatting and import order are now consistent repo-wide under `biome check`, which
  covers the formatter and import sorting that `bun run lint` alone does not.

## Performance

Both items below were identified during the 1.1.1 audit and deferred. They are fixed here
because the project is being archived, and an archive should not carry known avoidable
work. Neither changes what the UI displays.

- **Conversion progress no longer writes state on every engine callback.** The engine
  reports progress at its own rate; the queue renders whole percents. Each item now skips
  any callback that rounds to the percent it last reported, so writes are bounded by 100
  per image rather than by the callback rate. The rounding helper is shared with the
  component that renders it, so a skipped write cannot hide a visible change.
- **`updateItem()` no longer copies the queue for a write that changes nothing.** It
  returns early when the id is not queued, or when every field in the patch already holds
  that value. Previously an unknown id still allocated a new array and re-rendered the
  queue.
- **Dimension decoding when images are added is bounded-parallel instead of serial.**
  `refreshOriginalDimensions()` ran one full-file read after another, so adding a folder of
  images waited through every file in turn. It now runs through the existing
  `ConcurrencyQueue` at `DIMENSION_DECODE_CONCURRENCY` (4) — parallel enough to matter,
  bounded so that decoding cannot hold every queued file in memory at once.

## Security

- `CSP_SCRIPT_ORIGINS` widens `script-src` only, so allowing a platform's script is never
  by itself permission to send a user's images anywhere.
- `connect-src` can now be widened, but only by `CSP_CONNECT_ORIGINS` and only when a
  deployment sets it deliberately. That directive is what makes "your files are never
  uploaded" enforceable by the browser rather than only true by inspection, and this app
  never needs it: there is no upload API and no third-party endpoint. Setting it to a
  wildcard or a bare scheme gives up the guarantee for every visitor. `docs/deployment.md`
  states the tradeoff and recommends listing the injected script's own origin and nothing
  else.
- An invalid value fails the build with the offending token named. The variable is
  interpolated into a response header, so a token containing `;` could otherwise append
  directives of its own; validation is what stops a misconfigured environment from
  quietly shipping a weaker policy than intended.

# v1.1.1 - 28 July 2026

An audit release ahead of archiving the project. No new features. Two defects that
destroyed user work, a set of quality gates that now mean something, and documentation corrected against the source.

## Fixed

- **Cancelling a batch no longer discards conversions that already finished.** Cancel marked every image captured when the batch started, including ones that had completed in the meantime. Because every download path checks for the `done` status, those finished images became unreachable — and `Convert again` then dropped their output for good. Cancelling a 50-image batch at image 48 lost all 47 finished results. Cancel now marks only images with work still outstanding.
- **Storage failures no longer take down the app.** Saving settings or presets threw when localStorage was full, disabled by policy, or unavailable in private browsing, and three of the five places that saved did not catch it — the result was a blank page with a reload button. Persistence now fails quietly and the session continues with in-memory settings, which is what the architecture guide already claimed happened.
- **Oversized files are rejected when you add them, not after you press convert.** The app advertised a 256 MB limit while the memory check refused anything over roughly 10 MB, so an ordinary 12 MB camera photo was accepted into the queue and then failed. The limit is now derived from the memory model, applied at add time, and reported per format: about 10.7 MB for JPEG and WebP, about 7.1 MB for PNG, AVIF, and HEIC.

## Added

- A **Content-Security-Policy** in `public/_headers`, verified by running a real conversion against `bun run preview` with the policy applied and confirming zero violation reports. It is mirrored in `vite.config.ts` so a policy that would break production breaks locally first.
- **[`docs/deployment.md`](./docs/deployment.md)**, covering the two headers the app cannot run correctly without, nginx/Apache/Caddy equivalents, and a warning that `public/_headers` is Netlify and Cloudflare Pages syntax that every other host ignores silently. GitHub Pages cannot serve these headers at all.
- The queue state machine is now three named, tested predicates in the store rather than status comparisons scattered across the batch runner and the UI. Their overlaps are part of the contract and are asserted directly; the cancel defect above was these three disagreeing.

## Changed

- **Lint actually checks the code now.** Biome ran with `"preset": "none"` and six rules enabled, so a passing `bun run lint` said almost nothing — and unused exports were never reported, which is how the dead code below accumulated. On the recommended preset it reported 35 diagnostics — 25 of them errors, which fail the command. All are fixed, or suppressed with a written reason where the pattern is deliberate (decorative icons, the filename control-character strip, the reduced-motion reset).
- **Coverage is measured honestly and the number went down.** It covered only `core/`, `domain/`, `utils/`, and `data/` — 672 statements, out of the 1,658 the app had at the time — and reported 96.57% while the store, every hook, every component, and the worker bridge went unmeasured. Both defects above lived in that gap. Coverage now includes all of `src/` and reads 42.14% over 1,573 statements. Nothing stopped being tested.
- Test config now matches `.tsx` files. It matched only `.test.ts`, so component tests could not run even if written.
- Dependencies are pinned to exact versions, with `bun.lock` committed, so an archived checkout rebuilds the tree this release was verified against.
- `streamingConverter.ts` is now `memoryEstimate.ts`. The streaming flag it was named for had been hardcoded to `false` and never called.
- Settings mutations funnel through one internal path in the store instead of four copies of normalize/validate/persist. Two of those copies ran the write outside any guard, which is why a storage failure was fatal in exactly those two.

## Removed

Dead code, all confirmed to have no production call site. Their tests went with them, which is part of why the coverage denominator moved:

- `src/domain/crop.ts` — crop moved into the WASM engine; the module was left behind.
- `src/utils/debounce.ts` and `src/utils/idle.ts` — never imported.
- `shouldUseStreaming()`, `toZipEntries()` (a duplicate of `artifactsAsZipEntries`), `getMimeForFormat()`, `formatPercent()`, `formatDuration()`, `UnsupportedFormatError`, `StorageError`, `METADATA_SUPPORTED_FORMATS`, `MAX_PREFIX_LENGTH`, and four unused icons.
- The `7680` resize limit was written out as a bare number in nine places across two layers; it is now `MAX_RESIZE_DIMENSION` in `src/core/constants.ts`. The four identical quality tables in Simple mode are one table. The panel styling was copy-pasted across eight elements; the seven identical ones now share one constant, and the page header keeps its deliberately darker treatment.

# v1.1.0 - 28 July 2026

## Added

- Added an **Encode intent** control to Format & Quality, matching the Windows app. `Balanced` uses quality exactly as set, `Archive` favours fidelity, and `Social` favours upload size.
- `Social` intent removes GPS coordinates, camera and lens serial numbers, the camera owner's name, the image unique ID, and IPTC location datasets across EXIF, XMP, and IPTC before encoding.
- The `Social` quality cap of 90% is shown in the control description rather than being applied silently.
- Images above 8192 x 8192 pixels are now rejected with a message naming the file and its real size. The engine cannot hold a larger decoded frame on a 32-bit WebAssembly heap; before 1.1.0 such an image aborted the WASM module instead of failing cleanly.
- **Convert again.** A converted image can be sent back to the queue and converted a second time at a different format or quality, without being removed and dropped in again. There is a per-image button in the queue and a batch button in both modes; the batch button reports how many images it will reset.
- Cancelled images now carry a `Cancelled` badge in the queue and can be recovered with the same control. Previously a cancelled batch left every image in a state `Start conversion` would not pick up, so the only way forward was to remove and re-add the files.

## Fixed

- **AVIF input now works.** It was listed as a supported input all along, but the 1.0.0 engine could not decode it — every AVIF file failed. Engine 1.1.0 decodes AVIF through a pure Rust path.
- HEIC and HEIF input no longer rotates twice when the filename extension carries a dot or stray whitespace.
- Crop percentages that are negative, `NaN`, infinite, or out of range are rejected by the engine instead of being silently coerced to zero. The web app already validated the same range, so this only affects presets edited by hand.

## Changed

- **Behaviour change:** AVIF now encodes at the quality value you set. Previously the engine remapped `1..100` through `20 + q * 0.70`, so the slider could never reach the format ceiling and 100% actually encoded at 90. Existing presets keep their quality number but now produce larger, higher-quality AVIF files. Lower the quality value to restore previous output sizes.
- JPEG quality now reaches 100. It was previously clamped to 95 while the UI advertised 100.
- PNG output now participates in encode intent: `Archive` forces maximum compression.
- `EncodeIntent` in `src/core/types.ts` is aliased from the engine's exported type rather than re-declared, so an intent added upstream cannot go missing here.
- `MEMORY_LIMITS.MAX_IMAGE_DIMENSION` is no longer the operative limit. The new `MEMORY_LIMITS.MAX_IMAGE_PIXELS` mirrors the engine's pixel budget and binds first.
- Simple mode's `Convert` button is disabled when no image is actually waiting. It was previously enabled whenever the queue was non-empty, so pressing it after a cancelled batch did nothing at all.

## Dependencies

- `@walujanle/image-converter-wasm` upgraded from 1.0.0 to **1.1.0**, now published on npm. The intent control, the privacy stripping, the AVIF input fix, and the pixel budget all take effect with this upgrade.
- Upgraded the remaining dependencies to their latest stable releases: Vite 8.0 to 8.1, Tailwind 4.2 to 4.3, Biome 2.4 to 2.5, Vitest 4.1.5 to 4.1.10, React 19.2.5 to 19.2.8, and the `uuid` override 11 to 14.
- TypeScript pinned to **6.0.3**, the current 6.x stable, rather than the 7.x line. `@types/node` pinned to the **24.x** line to match the Node 24 LTS development runtime, and `engines.node` now records `>=24`.
- Migrated `biome.json` for Biome 2.5: the deprecated `rules.recommended: false` is now `rules.preset: "none"`, which is the same behaviour.

# v1.0.3 - 1 June 2026

## Fixed

- Changed non-individual download behavior so enabling dataset list generation packages downloads as ZIP files, including single completed-image downloads from batch controls.
- Kept per-image queue downloads as direct file downloads so individual image saves do not create dataset ZIP archives.
- Updated Simple Mode and Advanced Mode download labels to show ZIP behavior when dataset list generation is active.
- Disabled dataset numbering unless dataset list generation is enabled.

# v1.0.2 - 1 June 2026

## Fixed

- Made completed images downloadable directly from the queue as soon as each conversion finishes, improving mobile workflows where the main download action can be below the queue.
- Kept completed-image download actions available while a batch is still running, so users do not need to wait for the entire batch before saving finished outputs.
- Improved crop percentage inputs so default `0` values can be replaced directly on mobile and desktop while still applying crop bounds when the field is committed.

# v1.0.1 - 1 June 2026

## Fixed

- Simplified production static headers to avoid repository-specific script allowlists that can conflict with deployment-provided scripts.
- Updated release metadata and documentation to `1.0.1`.
- Clarified privacy documentation around first-party analytics code.

# v1.0.0 - 1 June 2026

## What's Changed

Initial stable release.
