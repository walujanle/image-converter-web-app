import type { OutputFormat } from "@/core/types";

export function usesQuality(format: OutputFormat): boolean {
  return format === "jpeg" || format === "webp" || format === "avif";
}

export function supportsLosslessMode(format: OutputFormat): boolean {
  return format === "webp";
}
