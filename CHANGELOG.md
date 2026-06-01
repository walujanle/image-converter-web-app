# Changelog

All notable changes to this project will be documented in this file.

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
