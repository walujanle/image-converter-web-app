import { afterEach, describe, expect, it, vi } from "vitest";

const originalNavigator = Object.getOwnPropertyDescriptor(
  globalThis,
  "navigator",
);
const originalCaches = Object.getOwnPropertyDescriptor(globalThis, "caches");

async function loadAppCache(dev: boolean) {
  vi.resetModules();
  vi.stubEnv("DEV", dev);
  return await import("@data/appCache");
}

function restoreGlobals() {
  if (originalNavigator) {
    Object.defineProperty(globalThis, "navigator", originalNavigator);
  }

  if (originalCaches) {
    Object.defineProperty(globalThis, "caches", originalCaches);
  } else {
    Reflect.deleteProperty(globalThis, "caches");
  }
}

describe("installAppCache", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    restoreGlobals();
  });

  it("clears local service workers and app caches during development", async () => {
    const localUnregister = vi.fn().mockResolvedValue(true);
    const otherUnregister = vi.fn().mockResolvedValue(true);
    const cacheDelete = vi.fn().mockResolvedValue(true);
    const cacheKeys = vi.fn().mockResolvedValue([
      "image-converter-web-app-old",
      "unrelated-cache",
    ]);

    Object.defineProperty(globalThis, "navigator", {
      value: {
        serviceWorker: {
          getRegistrations: vi.fn().mockResolvedValue([
            { scope: `${location.origin}/`, unregister: localUnregister },
            { scope: "https://example.com/", unregister: otherUnregister },
          ]),
        },
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, "caches", {
      value: {
        keys: cacheKeys,
        delete: cacheDelete,
      },
      configurable: true,
    });

    const { installAppCache } = await loadAppCache(true);
    await expect(installAppCache()).resolves.toEqual({
      supported: false,
      registered: false,
      controlled: false,
    });

    expect(localUnregister).toHaveBeenCalledTimes(1);
    expect(otherUnregister).not.toHaveBeenCalled();
    expect(cacheKeys).toHaveBeenCalledTimes(1);
    expect(cacheDelete).toHaveBeenCalledWith("image-converter-web-app-old");
    expect(cacheDelete).not.toHaveBeenCalledWith("unrelated-cache");
  });

  it("reports unsupported in production when service workers are unavailable", async () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
    });

    const { installAppCache } = await loadAppCache(false);

    await expect(installAppCache()).resolves.toEqual({
      supported: false,
      registered: false,
      controlled: false,
    });
  });

  it("registers the generated production service worker without HTTP cache reuse", async () => {
    const registration = {
      update: vi.fn().mockResolvedValue(undefined),
    };
    const serviceWorker = {
      controller: {},
      ready: Promise.resolve(registration),
      register: vi.fn().mockResolvedValue(registration),
    };

    Object.defineProperty(globalThis, "navigator", {
      value: { serviceWorker },
      configurable: true,
    });

    const { installAppCache } = await loadAppCache(false);
    await expect(installAppCache()).resolves.toEqual({
      supported: true,
      registered: true,
      controlled: true,
    });

    expect(serviceWorker.register).toHaveBeenCalledWith("/service-worker.js", {
      scope: "/",
      updateViaCache: "none",
    });
    expect(registration.update).toHaveBeenCalledTimes(1);
  });
});
