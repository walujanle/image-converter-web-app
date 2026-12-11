import { useCallback, useEffect, useMemo, useRef } from "react";
import { MEMORY_LIMITS } from "@/core/constants";
import { ConversionError, toErrorMessage } from "@/core/errors";
import type {
  BatchItem,
  ConvertedArtifact,
  ConverterSettings,
} from "@/core/types";
import { estimateMemoryUsage } from "@/data/memoryEstimate";
import type { ConvertResult } from "@/data/workerClient";
import { WorkerPool } from "@/data/workerPool";
import { buildOutputName, ensureUniqueName } from "@/domain/naming";
import { assertPixelBudget } from "@/domain/validation";
import {
  isCancellable,
  isStartable,
  useConverterStore,
} from "@/presentation/store/converterStore";
import { toProgressPercent } from "@/utils/format";
import { logger } from "@/utils/logger";
import { ConcurrencyQueue } from "@/utils/queue";

export interface ActiveBatch {
  token: number;
  ids: Set<string>;
}

export function isActiveWrite(
  active: ActiveBatch | null,
  token: number,
  id: string,
): boolean {
  if (!active) return false;
  if (active.token !== token) return false;
  return active.ids.has(id);
}

export function useConverter(): {
  runBatch: () => Promise<void>;
  cancelBatch: () => void;
  warmupEngine: () => Promise<void>;
  artifacts: ConvertedArtifact[];
  doneItems: BatchItem[];
} {
  const poolRef = useRef<WorkerPool | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runTokenRef = useRef(0);
  const activeBatchRef = useRef<ActiveBatch | null>(null);

  useEffect(() => {
    const pool = new WorkerPool();
    poolRef.current = pool;
    return () => {
      activeBatchRef.current = null;
      abortRef.current?.abort();
      pool.terminate();
      poolRef.current = null;
      useConverterStore.getState().setRunning(false);
    };
  }, []);

  const mode = useConverterStore((s) => s.mode);
  const simpleItems = useConverterStore((s) => s.simpleItems);
  const advancedItems = useConverterStore((s) => s.advancedItems);
  const items = mode === "simple" ? simpleItems : advancedItems;
  const setRunning = useConverterStore((s) => s.setRunning);
  const updateItem = useConverterStore((s) => s.updateItem);

  const updateActiveItem = useCallback(
    (token: number, id: string, next: Partial<BatchItem>) => {
      if (!isActiveWrite(activeBatchRef.current, token, id)) return;
      updateItem(id, next);
    },
    [updateItem],
  );

  const createArtifact = useCallback(
    (
      item: BatchItem,
      result: ConvertResult,
      taken: Set<string>,
      snapshotSettings: ConverterSettings,
    ): ConvertedArtifact => {
      const desiredName = buildOutputName(
        item.source.name,
        snapshotSettings,
        result.outputFormat,
        result.width,
        result.height,
      );
      const uniqueName = ensureUniqueName(desiredName, taken);
      return {
        blob: result.blob,
        outputName: uniqueName,
        outputFormat: result.outputFormat,
        originalBytes: item.source.sizeBytes,
        outputBytes: result.blob.size,
        width: result.width,
        height: result.height,
        durationMs: result.durationMs,
      };
    },
    [],
  );

  const runBatch = useCallback(async () => {
    const pool = poolRef.current;
    if (!pool) return;
    const state = useConverterStore.getState();
    if (state.isRunning) return;
    const currentMode = state.mode;
    const currentItems =
      currentMode === "simple" ? state.simpleItems : state.advancedItems;
    const currentSettings =
      currentMode === "simple" ? state.simpleSettings : state.advancedSettings;
    const pending = currentItems.filter(isStartable);
    if (pending.length === 0) return;

    const controller = new AbortController();
    const token = runTokenRef.current + 1;
    runTokenRef.current = token;
    activeBatchRef.current = {
      token,
      ids: new Set(pending.map((item) => item.source.id)),
    };
    abortRef.current = controller;
    setRunning(true);
    const queue = new ConcurrencyQueue(
      currentSettings.concurrency,
      MEMORY_LIMITS.MAX_SAFE_ARRAY_BUFFER_SIZE,
    );
    const taken = new Set<string>(
      currentItems
        .filter((i) => i.artifact)
        .map((i) => i.artifact?.outputName ?? ""),
    );

    const runItem = (item: BatchItem) => {
      const inputPixels =
        (item.originalWidth ?? 4000) * (item.originalHeight ?? 3000);
      const resizePixels = currentSettings.resizeEnabled
        ? (currentSettings.resizeWidth || item.originalWidth || 4000) *
          (currentSettings.resizeHeight || item.originalHeight || 3000)
        : 0;
      return queue.enqueue({
        weight: Math.max(
          24 * 1024 * 1024,
          item.source.sizeBytes * 3 + Math.max(inputPixels, resizePixels) * 16,
        ),
        run: async () => {
          if (controller.signal.aborted) {
            updateActiveItem(token, item.source.id, { status: "cancelled" });
            return;
          }
          let reportedPercent = 0;
          updateActiveItem(token, item.source.id, {
            status: "processing",
            progress: 0,
          });
          try {
            if (item.originalWidth && item.originalHeight) {
              assertPixelBudget(item.originalWidth, item.originalHeight);
            }

            const memoryEstimate = await estimateMemoryUsage(item.source.file);
            if (memoryEstimate.recommendation === "reject") {
              logger.warn(
                "File rejected before conversion because estimated memory is unsafe",
                {
                  fileSize: item.source.sizeBytes,
                  estimatedBytes: memoryEstimate.estimatedBytes,
                },
              );
              throw new ConversionError(
                "File is too large for safe browser memory processing",
              );
            }

            if (controller.signal.aborted) {
              updateActiveItem(token, item.source.id, { status: "cancelled" });
              return;
            }

            const bytes = await item.source.file.arrayBuffer();
            const result = await pool.convert({
              bytes,
              mimeType: item.source.mimeType,
              settings: currentSettings,
              originalName: item.source.name,
              signal: controller.signal,
              onProgress: (progress) => {
                const percent = toProgressPercent(progress);
                if (percent === reportedPercent) return;
                reportedPercent = percent;
                updateActiveItem(token, item.source.id, {
                  progress,
                  status: "processing",
                });
              },
            });

            if (controller.signal.aborted) {
              updateActiveItem(token, item.source.id, { status: "cancelled" });
              return;
            }

            const artifact = createArtifact(
              item,
              result,
              taken,
              currentSettings,
            );
            updateActiveItem(token, item.source.id, {
              status: "done",
              progress: 1,
              artifact,
              error: undefined,
            });
          } catch (err) {
            updateActiveItem(token, item.source.id, {
              status: controller.signal.aborted ? "cancelled" : "failed",
              error: toErrorMessage(err),
            });
          }
        },
      });
    };

    for (
      let offset = 0;
      offset < pending.length && !controller.signal.aborted;
      offset += currentSettings.maxBatchSize
    ) {
      const batch = pending.slice(
        offset,
        offset + currentSettings.maxBatchSize,
      );
      await Promise.allSettled(batch.map(runItem));
    }

    if (activeBatchRef.current?.token === token) {
      setRunning(false);
      abortRef.current = null;
      activeBatchRef.current = null;
    }
  }, [createArtifact, setRunning, updateActiveItem]);

  const cancelBatch = useCallback(() => {
    const active = activeBatchRef.current;
    abortRef.current?.abort();
    if (!active) return;
    const state = useConverterStore.getState();
    const items =
      state.mode === "simple" ? state.simpleItems : state.advancedItems;
    for (const item of items) {
      if (!active.ids.has(item.source.id)) continue;
      if (!isCancellable(item)) continue;
      updateItem(item.source.id, { status: "cancelled" });
    }
  }, [updateItem]);

  const warmupEngine = useCallback(async () => {
    const state = useConverterStore.getState();
    const settings =
      state.mode === "simple" ? state.simpleSettings : state.advancedSettings;
    await poolRef.current?.warmup(settings.format);
  }, []);

  const doneItems = useMemo(
    () => items.filter((i) => i.status === "done" && i.artifact),
    [items],
  );
  const artifacts = useMemo(
    () =>
      doneItems
        .map((i) => i.artifact)
        .filter((a): a is ConvertedArtifact => Boolean(a)),
    [doneItems],
  );

  return { runBatch, cancelBatch, warmupEngine, artifacts, doneItems };
}
