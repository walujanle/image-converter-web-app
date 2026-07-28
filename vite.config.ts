import { createHash } from "node:crypto";
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import topLevelAwait from "vite-plugin-top-level-await";
import wasm from "vite-plugin-wasm";
import {
  buildContentSecurityPolicy,
  buildHeadersFile,
  parseConnectOrigins,
  parseScriptOrigins,
} from "./src/build/csp";

function headersPlugin(csp: string): Plugin {
  return {
    name: "image-converter-headers",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: buildHeadersFile(csp),
      });
    },
  };
}

function serviceWorkerPlugin(): Plugin {
  return {
    name: "image-converter-service-worker",
    apply: "build",
    generateBundle(_, bundle) {
      const assetUrls = Object.keys(bundle)
        .filter((fileName) => fileName !== "service-worker.js")
        .filter((fileName) =>
          /\.(?:html|js|css|wasm|png|jpg|jpeg|webp|avif|ico|webmanifest)$/i.test(
            fileName,
          ),
        )
        .map((fileName) => `/${fileName}`)
        .sort();
      const precacheUrls = Array.from(
        new Set(["/", "/index.html", ...assetUrls]),
      );
      const versionHash = createHash("sha256")
        .update(precacheUrls.join("\n"))
        .digest("hex")
        .slice(0, 16);

      this.emitFile({
        type: "asset",
        fileName: "service-worker.js",
        source: `
const CACHE_PREFIX = "image-converter-web-app";
const CACHE_NAME = \`\${CACHE_PREFIX}-${versionHash}\`;
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};
const PRECACHE_SET = new Set(PRECACHE_URLS);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isCacheableStaticAsset(url) {
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/assets/") ||
      url.pathname.startsWith("/icon/") ||
      /\\.(?:wasm|js|css|png|jpg|jpeg|webp|avif|ico|webmanifest)$/i.test(
        url.pathname,
      ))
  );
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.status === 200 && response.type === "basic") {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/service-worker.js") return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/index.html")));
    return;
  }

  if (PRECACHE_SET.has(url.pathname) || isCacheableStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
});
`.trimStart(),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "CSP_");
  const productionCsp = buildContentSecurityPolicy({
    scriptOrigins: parseScriptOrigins(env.CSP_SCRIPT_ORIGINS),
    connectOrigins: parseConnectOrigins(env.CSP_CONNECT_ORIGINS),
  });

  return {
    server: {
      headers: {
        "Cross-Origin-Embedder-Policy": "require-corp",
        "Cross-Origin-Opener-Policy": "same-origin",
      },
    },
    preview: {
      headers: {
        "Content-Security-Policy": productionCsp,
        "Cross-Origin-Embedder-Policy": "require-corp",
        "Cross-Origin-Opener-Policy": "same-origin",
      },
    },
    optimizeDeps: {
      exclude: ["@walujanle/image-converter-wasm"],
    },
    plugins: [
      react(),
      tailwindcss(),
      wasm(),
      topLevelAwait(),
      serviceWorkerPlugin(),
      headersPlugin(productionCsp),
    ],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
        "node:fs/promises": fileURLToPath(
          new URL("./src/shims/nodeFsPromises.ts", import.meta.url),
        ),
        "node:url": fileURLToPath(
          new URL("./src/shims/nodeUrl.ts", import.meta.url),
        ),
      },
    },
    worker: {
      format: "es",
    },
    build: {
      target: "es2022",
      sourcemap: "hidden",
    },
  };
});
