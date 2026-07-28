import { describe, expect, it } from "vitest";
import { formatBytes, toProgressPercent } from "@/utils/format";

describe("toProgressPercent", () => {
  it("rounds a fraction to a whole percent", () => {
    expect(toProgressPercent(0)).toBe(0);
    expect(toProgressPercent(0.155)).toBe(16);
    expect(toProgressPercent(1)).toBe(100);
  });

  it("maps values inside the same percent to one number", () => {
    expect(toProgressPercent(0.4201)).toBe(toProgressPercent(0.4249));
  });

  it("clamps out-of-range values", () => {
    expect(toProgressPercent(-0.5)).toBe(0);
    expect(toProgressPercent(2)).toBe(100);
  });

  it("returns 0 for values that are not finite", () => {
    expect(toProgressPercent(NaN)).toBe(0);
    expect(toProgressPercent(Infinity)).toBe(0);
  });
});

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
