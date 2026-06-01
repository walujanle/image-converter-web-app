import { DEFAULT_SETTINGS } from "@core/constants";
import type { BatchItem, ConvertedArtifact } from "@core/types";
import { artifactsAsZipEntries, createZip, toZipEntries } from "@data/zip";
import {
  createDownloadZipEntries,
  shouldUseZipDownload,
} from "@presentation/hooks/useBatchDownload";
import { describe, expect, it, vi } from "vitest";

describe("createZip", () => {
  it("creates a zip file from entries and reports progress", async () => {
    const entries = [
      { name: "test1.txt", blob: new Blob(["hello"], { type: "text/plain" }) },
      { name: "test2.txt", blob: new Blob(["world"], { type: "text/plain" }) },
    ];

    const progressSpy = vi.fn();
    const result = await createZip(entries, progressSpy);

    expect(result).toBeInstanceOf(Blob);
    expect(result.type).toBe("application/zip");

    expect(progressSpy).toHaveBeenCalled();
  });

  it("works without a progress callback", async () => {
    const entries = [{ name: "test.txt", blob: new Blob(["hello"]) }];
    const result = await createZip(entries);
    expect(result).toBeInstanceOf(Blob);
  });
});

describe("toZipEntries", () => {
  it("maps simple objects to zip entries", () => {
    const data = [
      { outputName: "a.jpg", blob: new Blob(["a"]) },
      { outputName: "b.jpg", blob: new Blob(["b"]) },
    ];
    const result = toZipEntries(data);
    expect(result).toHaveLength(2);
    expect(result[0].name).toBe("a.jpg");
    expect(result[1].name).toBe("b.jpg");
  });
});

describe("artifactsAsZipEntries", () => {
  it("maps full artifact objects to zip entries", () => {
    const artifacts: ConvertedArtifact[] = [
      {
        originalBytes: 10,
        outputName: "out.jpg",
        blob: new Blob(["data"]),

        outputFormat: "jpeg",
        durationMs: 10,
        outputBytes: 4,
        width: 100,
        height: 100,
      },
    ];
    const result = artifactsAsZipEntries(artifacts);
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("out.jpg");
    expect(result[0].blob).toBeInstanceOf(Blob);
  });
});

describe("dataset log download entries", () => {
  const artifact: ConvertedArtifact = {
    originalBytes: 100,
    outputName: "photo.webp",
    blob: new Blob(["image"]),
    outputFormat: "webp",
    durationMs: 25,
    outputBytes: 5,
    width: 100,
    height: 80,
  };

  const item: BatchItem = {
    source: {
      id: "source-1",
      file: new File(["input"], "photo.jpg", { type: "image/jpeg" }),
      sizeBytes: 100,
      mimeType: "image/jpeg",
      name: "photo.jpg",
    },
    status: "done",
    progress: 1,
    artifact,
  };

  it("uses zip downloads for a single completed item when dataset log is enabled", () => {
    expect(
      shouldUseZipDownload(1, { ...DEFAULT_SETTINGS, generateLog: true }),
    ).toBe(true);
    expect(
      shouldUseZipDownload(1, { ...DEFAULT_SETTINGS, generateLog: false }),
    ).toBe(false);
  });

  it("adds dataset_log.txt to the zip entries when enabled", async () => {
    const entries = createDownloadZipEntries([item], {
      ...DEFAULT_SETTINGS,
      generateLog: true,
      numberingEnabled: true,
    });

    expect(entries.map((entry) => entry.name)).toEqual([
      "photo.webp",
      "dataset_log.txt",
    ]);
    await expect(entries[1].blob.text()).resolves.toBe("1. photo.webp\n");
  });
});
