/// <reference lib="webworker" />

import { convertImageWithInfo, init } from "@walujanle/image-converter-wasm";
import { FORMAT_MIME } from "@/core/constants";
import type {
  WorkerConvertRequest,
  WorkerRequest,
  WorkerResponse,
  WorkerWarmupRequest,
} from "@/core/types";
import { createWasmConvertOptions } from "@/workers/wasmOptions";

declare const self: DedicatedWorkerGlobalScope;

let initPromise: Promise<void> | null = null;

async function getInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = init();
  }
  return initPromise;
}

async function handleWarmup(req: WorkerWarmupRequest): Promise<void> {
  const started = performance.now();
  await getInitialized();
  const response: WorkerResponse = {
    id: req.id,
    kind: "ready",
    durationMs: performance.now() - started,
  };
  self.postMessage(response);
}

function postProgress(id: string, progress: number): void {
  const message: WorkerResponse = { id, kind: "progress", progress };
  self.postMessage(message);
}

async function handleConvert(req: WorkerConvertRequest): Promise<void> {
  const started = performance.now();
  const { id, bytes, settings, originalName } = req;

  postProgress(id, 0.0);

  const ext = originalName.split(".").pop()?.toLowerCase() || "";

  postProgress(id, 0.05);

  await getInitialized();
  postProgress(id, 0.15);

  const inputBytes = new Uint8Array(bytes);
  const convertOptions = createWasmConvertOptions(settings);

  const result = await convertImageWithInfo(
    inputBytes,
    ext,
    convertOptions,
    (progress) => postProgress(id, progress),
  );
  const outputBytes = result.bytes;

  postProgress(id, 0.96);

  const outputBlob = new Blob([outputBytes as unknown as BlobPart], {
    type: FORMAT_MIME[settings.format],
  });

  const width = result.width || settings.resizeWidth || 0;
  const height = result.height || settings.resizeHeight || 0;

  postProgress(id, 1.0);

  const response: WorkerResponse = {
    id,
    kind: "done",
    blob: outputBlob,
    width,
    height,
    outputFormat: settings.format,
    durationMs: performance.now() - started,
  };
  self.postMessage(response);
}

self.addEventListener("message", (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  const task = req.kind === "warmup" ? handleWarmup(req) : handleConvert(req);
  task.catch((err: unknown) => {
    const message: WorkerResponse = {
      id: req.id,
      kind: "error",
      message: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(message);
  });
});
