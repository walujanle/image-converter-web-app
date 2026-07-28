import { supportsLosslessMode, usesQuality } from "@domain/formats";
import { describe, expect, it } from "vitest";

describe("usesQuality", () => {
  it("returns true for jpeg", () => expect(usesQuality("jpeg")).toBe(true));
  it("returns true for webp", () => expect(usesQuality("webp")).toBe(true));
  it("returns true for avif", () => expect(usesQuality("avif")).toBe(true));
  it("returns false for png", () => expect(usesQuality("png")).toBe(false));
});

describe("supportsLosslessMode", () => {
  it("returns true for webp", () =>
    expect(supportsLosslessMode("webp")).toBe(true));
  it("returns false for avif because the Windows/WASM AVIF encoder is quality-based", () =>
    expect(supportsLosslessMode("avif")).toBe(false));
  it("returns false for jpeg", () =>
    expect(supportsLosslessMode("jpeg")).toBe(false));
  it("returns false for png because PNG is already lossless", () =>
    expect(supportsLosslessMode("png")).toBe(false));
});

