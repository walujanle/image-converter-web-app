import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "happy-dom",
    include: ["src/__tests__/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      /**
       * All source, not just the pure layers. Restricting this to core/domain/utils/data
       * produced a headline number that described the safest third of the app while the
       * store, the hooks, and the worker bridge went unmeasured — which is exactly where
       * the defects were found. A lower honest number is worth more than a high one that
       * excludes the risky code.
       */
      include: ["src/**"],
      exclude: [
        "src/**/*.d.ts",
        "src/main.tsx",
        "src/App.tsx",
        "src/shims/**",
        "src/__tests__/**",
      ],
    },
  },
  resolve: {
    alias: {
      "@core": fileURLToPath(new URL("./src/core", import.meta.url)),
      "@domain": fileURLToPath(new URL("./src/domain", import.meta.url)),
      "@data": fileURLToPath(new URL("./src/data", import.meta.url)),
      "@presentation": fileURLToPath(
        new URL("./src/presentation", import.meta.url),
      ),
      "@utils": fileURLToPath(new URL("./src/utils", import.meta.url)),
      "@workers": fileURLToPath(new URL("./src/workers", import.meta.url)),
    },
  },
});
