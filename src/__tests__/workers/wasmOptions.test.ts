import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/core/constants";
import {
  createWasmConvertOptions,
  mapToWasmFormat,
} from "@/workers/wasmOptions";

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

  it("avoids Archive's near-lossless preprocessing for explicit WebP lossless", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      format: "webp",
      intent: "Archive",
      quality: 0.95,
    } as const;

    expect(
      createWasmConvertOptions({ ...settings, compressionMode: "lossless" }),
    ).toMatchObject({ lossless: true, quality: 100 });
    expect(
      createWasmConvertOptions({ ...settings, compressionMode: "lossy" }),
    ).toMatchObject({ lossless: false, quality: 95 });
  });

  it("forwards the encode intent to the engine", () => {
    expect(createWasmConvertOptions(DEFAULT_SETTINGS).intent).toBe("Balanced");

    for (const intent of ["Balanced", "Archive", "Social"] as const) {
      expect(
        createWasmConvertOptions({ ...DEFAULT_SETTINGS, intent }).intent,
      ).toBe(intent);
    }
  });

  it("sends the raw quality and lets the engine apply the Social cap", () => {
    const options = createWasmConvertOptions({
      ...DEFAULT_SETTINGS,
      quality: 1,
      intent: "Social",
    });

    expect(options.quality).toBe(100);
    expect(options.intent).toBe("Social");
  });
});
