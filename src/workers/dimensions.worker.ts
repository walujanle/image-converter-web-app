/// <reference lib="webworker" />

import { getImageDimensions } from "@walujanle/image-converter-wasm";
import type {
  DimensionRequest,
  DimensionResponse,
} from "@/utils/imageDimensions";

declare const self: DedicatedWorkerGlobalScope;

let queue = Promise.resolve();

async function probe({ id, file }: DimensionRequest): Promise<void> {
  const dot = file.name.lastIndexOf(".");
  const extension = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : "";
  let dimensions: DimensionResponse["dimensions"] = null;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    dimensions = await getImageDimensions(bytes, extension);
  } catch {
    // A failed probe leaves dimensions unknown. The converter reports decode errors.
  }
  self.postMessage({ id, dimensions } satisfies DimensionResponse);
}

self.addEventListener("message", (event: MessageEvent<DimensionRequest>) => {
  queue = queue.then(() => probe(event.data));
});
