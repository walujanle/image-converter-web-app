import {
  MAX_PRESET_IMPORT_SIZE_BYTES,
  PRESET_SCHEMA_VERSION,
  PRESET_STORAGE_KEY,
} from "@/core/constants";
import { ValidationError } from "@/core/errors";
import type { Preset, PresetFile } from "@/core/types";
import { createJsonStorage } from "@/data/storage";
import { parsePresetFile } from "@/domain/validation";

const JSON_MIME_TYPES = new Set([
  "application/json",
  "application/x-json",
  "text/json",
]);

const storage = createJsonStorage<PresetFile>(PRESET_STORAGE_KEY, (raw) =>
  parsePresetFile(raw),
);

export function loadPresets(): Preset[] {
  const file = storage.read();
  return file ? file.presets : [];
}

export function savePresets(presets: Preset[]): void {
  const file: PresetFile = { schemaVersion: PRESET_SCHEMA_VERSION, presets };
  storage.write(file);
}

export function exportPresetsToBlob(presets: Preset[]): Blob {
  const file: PresetFile = { schemaVersion: PRESET_SCHEMA_VERSION, presets };
  return new Blob([JSON.stringify(file, null, 2)], {
    type: "application/json",
  });
}

export async function importPresetsFromFile(file: File): Promise<Preset[]> {
  const mimeType = file.type.toLowerCase();
  const hasJsonName = file.name.toLowerCase().endsWith(".json");
  if (file.size > MAX_PRESET_IMPORT_SIZE_BYTES) {
    throw new ValidationError("Preset file is too large");
  }
  if (mimeType && !JSON_MIME_TYPES.has(mimeType) && !hasJsonName) {
    throw new ValidationError("Preset import must be a JSON file");
  }
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ValidationError("Preset file contains invalid JSON");
  }
  return parsePresetFile(parsed).presets;
}
