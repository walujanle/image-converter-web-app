import { DEFAULT_SETTINGS } from "@core/constants";
import { createWasmConvertOptions, mapToWasmFormat } from "@workers/wasmOptions";
import { describe, expect, it } from "vitest";

describe("mapToWasmFormat", () => {
  it("maps web app formats to the WASM package enum names", () => {
    expect(mapToWasmFormat("jpeg")).toBe("Jpeg");
    expect(mapToWasmFormat("png")).toBe("Png");
    expect(mapToWasmFormat("webp")).toBe("WebP");
    expect(mapToWasmFormat("avif")).toBe("Avif");
  });
});

describe("createWasmConvertOptions", () => {
  it("passes crop values as 0..100 percentages matching the Rust engine", () => {
    const options = createWasmConvertOptions({
      ...DEFAULT_SETTINGS,
      cropEnabled: true,
      crop: { top: 10, right: 20, bottom: 30, left: 40 },
    });

    expect(options.crop).toBe(true);
    expect(options.cropTop).toBe(10);
    expect(options.cropRight).toBe(20);
    expect(options.cropBottom).toBe(30);
    expect(options.cropLeft).toBe(40);
  });

  it("does not crop when crop values exist but the crop toggle is off", () => {
    const options = createWasmConvertOptions({
      ...DEFAULT_SETTINGS,
      cropEnabled: false,
      crop: { top: 10, right: 20, bottom: 30, left: 40 },
    });

    expect(options.crop).toBe(false);
    expect(options.cropTop).toBeUndefined();
    expect(options.cropRight).toBeUndefined();
    expect(options.cropBottom).toBeUndefined();
    expect(options.cropLeft).toBeUndefined();
  });

  it("only enables lossless for WebP to match the Windows app behavior", () => {
    expect(
      createWasmConvertOptions({
        ...DEFAULT_SETTINGS,
        format: "webp",
        compressionMode: "lossless",
      }).lossless,
    ).toBe(true);

    expect(
      createWasmConvertOptions({
        ...DEFAULT_SETTINGS,
        format: "avif",
        compressionMode: "lossless",
      }).lossless,
    ).toBe(false);
  });
});
