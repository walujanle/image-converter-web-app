import type {
  ConvertOptions,
  OutputFormat as WasmOutputFormat,
} from "@walujanle/image-converter-wasm";
import type { ConverterSettings, OutputFormat } from "@/core/types";

export function mapToWasmFormat(format: OutputFormat): WasmOutputFormat {
  if (format === "jpeg") return "Jpeg";
  if (format === "png") return "Png";
  if (format === "webp") return "WebP";
  if (format === "avif") return "Avif";
  throw new Error(`Unsupported output format: ${format}`);
}

export function createWasmConvertOptions(
  settings: ConverterSettings,
): ConvertOptions {
  const hasCrop =
    settings.cropEnabled &&
    (settings.crop.top > 0 ||
      settings.crop.bottom > 0 ||
      settings.crop.left > 0 ||
      settings.crop.right > 0);

  return {
    format: mapToWasmFormat(settings.format),
    quality: Math.round(settings.quality * 100),
    pngCompressed: settings.pngCompressed,
    lossless:
      settings.format === "webp" && settings.compressionMode === "lossless",
    resize: settings.resizeEnabled,
    targetWidth: settings.resizeWidth > 0 ? settings.resizeWidth : undefined,
    targetHeight: settings.resizeHeight > 0 ? settings.resizeHeight : undefined,
    resizeLockAspectRatio: settings.resizeLockAspectRatio,
    crop: hasCrop,
    cropTop: hasCrop ? settings.crop.top : undefined,
    cropBottom: hasCrop ? settings.crop.bottom : undefined,
    cropLeft: hasCrop ? settings.crop.left : undefined,
    cropRight: hasCrop ? settings.crop.right : undefined,
    keepMetadata: settings.keepMetadata,
    intent: settings.intent,
  };
}
