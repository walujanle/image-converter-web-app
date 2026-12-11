import type { EncodeIntent as WasmEncodeIntent } from "@walujanle/image-converter-wasm";

export type OutputFormat = "jpeg" | "webp" | "avif" | "png";

export type EncodeIntent = WasmEncodeIntent;

export type ConversionStatus =
  | "pending"
  | "processing"
  | "done"
  | "failed"
  | "cancelled";

export interface CropPercent {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ConverterSettings {
  format: OutputFormat;
  quality: number;
  cropEnabled: boolean;
  crop: CropPercent;
  resizeWidth: number;
  resizeHeight: number;
  resizeEnabled: boolean;
  resizeLockAspectRatio: boolean;
  prefix: string;
  findText: string;
  replaceText: string;
  findReplaceCaseSensitive: boolean;
  concurrency: number;
  keepMetadata: boolean;
  compressionMode: "lossy" | "lossless";
  intent: EncodeIntent;
  pngCompressed: boolean;
  autoSuffix: boolean;
  generateLog: boolean;
  numberingEnabled: boolean;
  maxBatchSize: number;
}

export interface Preset {
  id: string;
  name: string;
  createdAt: number;
  settings: ConverterSettings;
}

export interface PresetFile {
  schemaVersion: number;
  presets: Preset[];
}

export interface SourceFile {
  id: string;
  file: File;
  sizeBytes: number;
  mimeType: string;
  name: string;
}

export interface ConvertedArtifact {
  blob: Blob;
  outputName: string;
  outputFormat: OutputFormat;
  originalBytes: number;
  outputBytes: number;
  width: number;
  height: number;
  durationMs: number;
}

export interface BatchItem {
  source: SourceFile;
  status: ConversionStatus;
  progress: number;
  originalWidth?: number;
  originalHeight?: number;
  artifact?: ConvertedArtifact;
  error?: string;
}

export type WorkerRequest = WorkerWarmupRequest | WorkerConvertRequest;

export interface WorkerWarmupRequest {
  id: string;
  kind: "warmup";
  format: OutputFormat;
}

export interface WorkerConvertRequest {
  id: string;
  kind: "convert";
  bytes: ArrayBuffer;
  mimeType: string;
  settings: ConverterSettings;
  originalName: string;
}

export type WorkerResponse =
  | {
      id: string;
      kind: "ready";
      durationMs: number;
    }
  | {
      id: string;
      kind: "progress";
      progress: number;
    }
  | {
      id: string;
      kind: "done";
      blob: Blob;
      width: number;
      height: number;
      durationMs: number;
      outputFormat: OutputFormat;
      metadataWarnings?: string[];
    }
  | {
      id: string;
      kind: "error";
      message: string;
    };
