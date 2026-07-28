import type { ConverterSettings, OutputFormat } from "./types";

export const PRESET_SCHEMA_VERSION = 1;
export const PRESET_STORAGE_KEY = "image-converter::presets::v1";
export const SIMPLE_SETTINGS_STORAGE_KEY =
  "image-converter::simple-settings::v1";
export const ADVANCED_SETTINGS_STORAGE_KEY =
  "image-converter::advanced-settings::v1";
export const THEME_STORAGE_KEY = "image-converter::theme::v1";

/**
 * Peak browser memory for one conversion is modelled as
 * `fileSize x decode multiplier x PEAK_COPY_FACTOR`. The factor is 3 because the
 * encoded input, the decoded RGBA frame, and the output buffer are all live at once.
 */
export const PEAK_COPY_FACTOR = 3;

/**
 * Working memory a decoded frame costs per byte of input. PNG, AVIF, and HEIC store
 * more pixels per byte than JPEG or WebP, so they decode into proportionally larger
 * frames and get the higher multiplier.
 */
export const DEFAULT_DECODE_MULTIPLIER = 8;
export const DECODE_MULTIPLIER_BY_MIME: Readonly<Record<string, number>> = {
  "image/jpeg": 8,
  "image/webp": 8,
  "image/png": 12,
  "image/avif": 12,
  "image/heic": 12,
  "image/heif": 12,
};

const MAX_SAFE_ARRAY_BUFFER_SIZE = 256 * 1024 * 1024;

/**
 * The largest input that can clear the peak-memory model in the most favourable
 * format. Derived rather than declared: a file above this cannot convert in any
 * format, so accepting it into the queue would only defer a certain failure. Formats
 * on the higher multiplier bind sooner still — `assertMemoryBudget()` applies the
 * per-format limit once the real container is known.
 */
export const MAX_FILE_SIZE_BYTES = Math.floor(
  MAX_SAFE_ARRAY_BUFFER_SIZE / (DEFAULT_DECODE_MULTIPLIER * PEAK_COPY_FACTOR),
);
export const MAX_PRESET_IMPORT_SIZE_BYTES = 1024 * 1024;
export const MAX_FILENAME_LENGTH = 200;

/** Largest resize target the UI offers, and the ceiling `validateSettings()` enforces. */
export const MAX_RESIZE_DIMENSION = 7680;

export const MIN_BATCH_SIZE = 1;
export const MAX_BATCH_SIZE = 500;
export const DEFAULT_BATCH_SIZE = 50;

export const MIN_CONCURRENCY = 1;
export const HARDWARE_CONCURRENCY =
  typeof navigator !== "undefined" &&
  Number.isInteger(navigator.hardwareConcurrency) &&
  navigator.hardwareConcurrency > 0
    ? navigator.hardwareConcurrency
    : 4;
export const MAX_CONCURRENCY = Math.max(
  MIN_CONCURRENCY,
  Math.min(HARDWARE_CONCURRENCY, 32),
);
export const DEFAULT_CONCURRENCY = MAX_CONCURRENCY;

export const SUPPORTED_OUTPUT_FORMATS: readonly OutputFormat[] = [
  "jpeg",
  "webp",
  "avif",
  "png",
];

export const FORMAT_LABEL: Record<OutputFormat, string> = {
  jpeg: "JPG",
  webp: "WEBP",
  avif: "AVIF",
  png: "PNG",
};

export const FORMAT_MIME: Record<OutputFormat, string> = {
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  png: "image/png",
};

export const FORMAT_EXTENSION: Record<OutputFormat, string> = {
  jpeg: "jpg",
  webp: "webp",
  avif: "avif",
  png: "png",
};

export const ACCEPTED_INPUT_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/heic",
  "image/heif",
];

/**
 * Quality ceiling applied by the `Social` intent, mirroring `SOCIAL_QUALITY_CEILING`
 * in the WASM engine. Kept here so the UI can show the cap instead of silently
 * applying it.
 */
export const SOCIAL_QUALITY_CEILING = 90;

export const DEFAULT_SETTINGS: ConverterSettings = {
  format: "webp",
  quality: 0.82,
  cropEnabled: false,
  crop: { top: 0, right: 0, bottom: 0, left: 0 },
  resizeWidth: 0,
  resizeHeight: 0,
  resizeEnabled: false,
  resizeLockAspectRatio: true,
  prefix: "",
  findText: "",
  replaceText: "",
  findReplaceCaseSensitive: false,
  concurrency: DEFAULT_CONCURRENCY,
  keepMetadata: false,
  compressionMode: "lossy",
  intent: "Balanced",
  pngCompressed: false,
  autoSuffix: false,
  generateLog: false,
  numberingEnabled: false,
  maxBatchSize: DEFAULT_BATCH_SIZE,
};

export const MAGIC_BYTES: Record<string, number[][]> = {
  "image/jpeg": [[0xff, 0xd8, 0xff]],
  "image/png": [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
};

export const MEMORY_LIMITS = {
  MAX_SAFE_ARRAY_BUFFER_SIZE,
  /** The engine's per-side cap. `MAX_IMAGE_PIXELS` binds first, so this rarely decides. */
  MAX_IMAGE_DIMENSION: 16384,
  /**
   * `MAX_IMAGE_PIXELS` in the WASM engine, added in 1.1.0. wasm32 holds more than one
   * RGBA frame at a time, so a 16384 x 16384 input that clears the per-side cap still
   * needs 1 GiB per copy. The engine returns `PixelBudgetExceeded` above this instead
   * of aborting the module; checking it here turns that into a message naming the file.
   */
  MAX_IMAGE_PIXELS: 8192 * 8192,
  LARGE_FILE_WARNING_THRESHOLD: 30 * 1024 * 1024,
} as const;
