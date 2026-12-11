import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

function mockWorker() {
  const listeners = new Map<string, (event?: unknown) => void>();
  const postMessage = vi.fn();
  const terminate = vi.fn();
  vi.stubGlobal(
    "Worker",
    class {
      postMessage = postMessage;
      terminate = terminate;
      addEventListener(kind: string, callback: (event?: unknown) => void) {
        listeners.set(kind, callback);
      }
    },
  );
  return { listeners, postMessage, terminate };
}

describe("decodeImageDimensions", () => {
  it("shares a worker probe for the same File and retires the idle worker", async () => {
    vi.useFakeTimers();
    const { listeners, postMessage, terminate } = mockWorker();
    const { decodeImageDimensions } = await import("@/utils/imageDimensions");
    const file = new File(["photo"], "Photo.JPG");
    const first = decodeImageDimensions(file);
    const second = decodeImageDimensions(file);
    expect(first).toBe(second);
    expect(postMessage).toHaveBeenCalledExactlyOnceWith({ file, id: 1 });
    listeners.get("message")?.({
      data: { id: 1, dimensions: { width: 640, height: 480 } },
    });
    await expect(first).resolves.toEqual({ width: 640, height: 480 });
    await vi.advanceTimersByTimeAsync(1500);
    expect(terminate).toHaveBeenCalledOnce();
  });

  it("resolves pending probes when the worker fails", async () => {
    const { listeners, terminate } = mockWorker();
    const { decodeImageDimensions } = await import("@/utils/imageDimensions");
    const result = decodeImageDimensions(new File(["bad"], "bad.avif"));
    listeners.get("error")?.();
    await expect(result).resolves.toBeNull();
    expect(terminate).toHaveBeenCalledOnce();
  });
});
