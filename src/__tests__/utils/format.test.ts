import { formatBytes } from "@utils/format";
import { describe, expect, it } from "vitest";

describe("formatBytes", () => {
  it("formats bytes as B for small values", () =>
    expect(formatBytes(512)).toBe("512 B"));
  it("formats bytes as KB at 1024", () =>
    expect(formatBytes(1024)).toBe("1.0 KB"));
  it("formats 1.5 KB correctly", () =>
    expect(formatBytes(1536)).toBe("1.5 KB"));
  it("formats 10KB+ without decimal", () =>
    expect(formatBytes(10 * 1024)).toBe("10 KB"));
  it("formats MB correctly", () =>
    expect(formatBytes(1024 * 1024)).toBe("1.0 MB"));
  it("formats GB correctly", () =>
    expect(formatBytes(1024 * 1024 * 1024)).toBe("1.0 GB"));
  it("returns — for NaN", () => expect(formatBytes(NaN)).toBe("—"));
  it("returns — for negative value", () => expect(formatBytes(-1)).toBe("—"));
  it("returns — for Infinity", () => expect(formatBytes(Infinity)).toBe("—"));
});

