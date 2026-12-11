export interface ImageDimensions {
  width: number;
  height: number;
}

export interface DimensionRequest {
  id: number;
  file: File;
}

export interface DimensionResponse {
  id: number;
  dimensions: ImageDimensions | null;
}

type DimensionResult = ImageDimensions | null;

const dimensionsByFile = new WeakMap<File, Promise<DimensionResult>>();
const pending = new Map<number, (dimensions: DimensionResult) => void>();
let worker: Worker | undefined;
let timer: ReturnType<typeof setTimeout>;
let nextId = 0;

function closeWorker(): void {
  clearTimeout(timer);
  worker?.terminate();
  worker = undefined;
  for (const resolve of pending.values()) resolve(null);
  pending.clear();
}

function setWorkerTimeout(delay: number): void {
  clearTimeout(timer);
  timer = setTimeout(closeWorker, delay);
}

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(
      new URL("../workers/dimensions.worker.ts", import.meta.url),
      { type: "module", name: "image-dimensions" },
    );
    worker.addEventListener("error", closeWorker);
    worker.addEventListener("messageerror", closeWorker);
    worker.addEventListener(
      "message",
      (event: MessageEvent<DimensionResponse>) => {
        const { id, dimensions } = event.data;
        const resolve = pending.get(id);
        if (!resolve) return;
        pending.delete(id);
        resolve(dimensions);
        setWorkerTimeout(pending.size === 0 ? 1500 : 15000);
      },
    );
  }
  return worker;
}

export function decodeImageDimensions(file: File): Promise<DimensionResult> {
  const existing = dimensionsByFile.get(file);
  if (existing) return existing;

  const result = new Promise<DimensionResult>((resolve) => {
    const request: DimensionRequest = { file, id: ++nextId };
    try {
      getWorker().postMessage(request);
      pending.set(request.id, resolve);
      setWorkerTimeout(15000);
    } catch {
      resolve(null);
    }
  });
  dimensionsByFile.set(file, result);
  return result;
}
