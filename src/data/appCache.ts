export interface AppCacheInstallResult {
  supported: boolean;
  registered: boolean;
  controlled: boolean;
}

const APP_CACHE_PREFIX = "image-converter-web-app";

async function clearDevelopmentCache(): Promise<void> {
  if ("serviceWorker" in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations
        .filter((registration) => registration.scope === `${location.origin}/`)
        .map((registration) => registration.unregister()),
    );
  }

  if ("caches" in window) {
    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames
        .filter((name) => name.startsWith(APP_CACHE_PREFIX))
        .map((name) => caches.delete(name)),
    );
  }
}

export async function installAppCache(): Promise<AppCacheInstallResult> {
  if (import.meta.env.DEV) {
    await clearDevelopmentCache();
    return { supported: false, registered: false, controlled: false };
  }

  if (!("serviceWorker" in navigator)) {
    return { supported: false, registered: false, controlled: false };
  }

  const registration = await navigator.serviceWorker.register(
    "/service-worker.js",
    {
      scope: "/",
      updateViaCache: "none",
    },
  );
  await navigator.serviceWorker.ready;
  registration.update().catch(() => undefined);

  return {
    supported: true,
    registered: true,
    controlled: Boolean(navigator.serviceWorker.controller),
  };
}
