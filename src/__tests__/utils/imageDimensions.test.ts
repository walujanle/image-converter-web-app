import { getImageDimensions } from "@walujanle/image-converter-wasm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodeImageDimensions } from "@/utils/imageDimensions";

vi.mock("@walujanle/image-converter-wasm", () => ({
  getImageDimensions: vi.fn(),
}));

const getImageDimensionsMock = vi.mocked(getImageDimensions);

describe("decodeImageDimensions", () => {
  beforeEach(() => {
    getImageDimensionsMock.mockReset();
  });

  it("passes bytes and lowercase extension to the WASM package", async () => {
    getImageDimensionsMock.mockResolvedValue({ width: 640, height: 480 });
    const file = new File([new Uint8Array([1, 2, 3])], "Photo.JPG", {
      type: "image/jpeg",
    });

    await expect(decodeImageDimensions(file)).resolves.toEqual({
      width: 640,
      height: 480,
    });

    expect(getImageDimensionsMock).toHaveBeenCalledTimes(1);
    const [bytes, extension] = getImageDimensionsMock.mock.calls[0];
    expect(Array.from(bytes)).toEqual([1, 2, 3]);
    expect(extension).toBe("jpg");
  });

  it("uses an empty extension when the filename has no suffix", async () => {
    getImageDimensionsMock.mockResolvedValue({ width: 1, height: 1 });
    const file = new File([new Uint8Array([9])], "image", {
      type: "application/octet-stream",
    });

    await expect(decodeImageDimensions(file)).resolves.toEqual({
      width: 1,
      height: 1,
    });

    expect(getImageDimensionsMock.mock.calls[0][1]).toBe("");
  });

  it("returns null when package decoding fails", async () => {
    getImageDimensionsMock.mockRejectedValue(new Error("decode failed"));
    const file = new File([new Uint8Array([0])], "bad.avif", {
      type: "image/avif",
    });

    await expect(decodeImageDimensions(file)).resolves.toBeNull();
  });
});
