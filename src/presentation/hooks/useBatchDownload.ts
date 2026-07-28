import { useCallback, useState } from "react";
import type { BatchItem, ConverterSettings } from "@/core/types";
import { downloadBlob } from "@/data/download";
import { artifactsAsZipEntries, createZip, type ZipEntry } from "@/data/zip";

export function buildDatasetLog(
  items: BatchItem[],
  numberingEnabled: boolean,
): Blob {
  const lines: string[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item.artifact) continue;
    const line = numberingEnabled
      ? `${i + 1}. ${item.artifact.outputName}`
      : item.artifact.outputName;
    lines.push(line);
  }
  const text = `${lines.join("\n")}\n`;
  return new Blob([text], { type: "text/plain" });
}

export function shouldUseZipDownload(
  completedCount: number,
  settings: ConverterSettings,
): boolean {
  return completedCount > 1 || settings.generateLog;
}

export function createDownloadZipEntries(
  items: BatchItem[],
  settings: ConverterSettings,
): ZipEntry[] {
  const artifacts = items
    .map((item) => item.artifact)
    .filter((artifact): artifact is NonNullable<typeof artifact> =>
      Boolean(artifact),
    );
  if (artifacts.length === 0) return [];

  const entries: ZipEntry[] = artifactsAsZipEntries(artifacts);
  if (settings.generateLog) {
    const logBlob = buildDatasetLog(items, settings.numberingEnabled);
    entries.push({ name: "dataset_log.txt", blob: logBlob });
  }
  return entries;
}

export function useBatchDownload() {
  const [zipProgress, setZipProgress] = useState(0);
  const [isZipping, setIsZipping] = useState(false);

  const downloadAll = useCallback((items: BatchItem[]) => {
    for (const item of items) {
      if (item.artifact) {
        downloadBlob(item.artifact.blob, item.artifact.outputName);
      }
    }
  }, []);

  const downloadZip = useCallback(
    async (items: BatchItem[], settings: ConverterSettings) => {
      const entries = createDownloadZipEntries(items, settings);
      if (entries.length === 0) return;

      setIsZipping(true);
      setZipProgress(0);
      try {
        const blob = await createZip(entries, setZipProgress);
        downloadBlob(blob, `converted-${Date.now()}.zip`);
      } finally {
        setIsZipping(false);
        setZipProgress(0);
      }
    },
    [],
  );

  const downloadBatch = useCallback(
    async (items: BatchItem[], settings: ConverterSettings) => {
      const done = items.filter((i) => i.status === "done" && i.artifact);
      if (done.length === 0) return;
      if (!shouldUseZipDownload(done.length, settings)) {
        const artifact = done[0].artifact;
        if (artifact) downloadBlob(artifact.blob, artifact.outputName);
        return;
      }
      await downloadZip(done, settings);
    },
    [downloadZip],
  );

  return { downloadAll, downloadZip, downloadBatch, isZipping, zipProgress };
}
