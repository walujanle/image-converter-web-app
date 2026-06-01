import {
  ADVANCED_SETTINGS_STORAGE_KEY,
  DEFAULT_SETTINGS,
  SIMPLE_SETTINGS_STORAGE_KEY,
} from "@core/constants";
import type {
  BatchItem,
  ConverterSettings,
  CropPercent,
  SourceFile,
} from "@core/types";
import { createJsonStorage } from "@data/storage";
import { validateSettings } from "@domain/validation";
import { decodeImageDimensions } from "@utils/imageDimensions";
import { create } from "zustand";

interface ConverterState {
  simpleSettings: ConverterSettings;
  advancedSettings: ConverterSettings;
  simpleItems: BatchItem[];
  advancedItems: BatchItem[];
  simpleReferenceAspectRatio: number | undefined;
  advancedReferenceAspectRatio: number | undefined;
  isRunning: boolean;
  mode: "simple" | "advanced";
  setMode: (mode: "simple" | "advanced") => void;
  setSettings: (next: Partial<ConverterSettings>) => void;
  setCrop: (next: Partial<CropPercent>) => void;
  resetSettings: () => void;
  addItems: (sources: SourceFile[]) => void;
  updateItem: (id: string, next: Partial<BatchItem>) => void;
  removeItem: (id: string) => void;
  clearItems: () => void;
  setRunning: (value: boolean) => void;
  replaceSettings: (next: ConverterSettings) => void;
  selectedAdvancedItemId: string | null;
  selectAdvancedItem: (id: string | null) => void;
  refreshReferenceAspectRatio: () => Promise<void>;
  refreshOriginalDimensions: () => Promise<void>;
}

function hasCropValues(crop: CropPercent): boolean {
  return crop.top > 0 || crop.right > 0 || crop.bottom > 0 || crop.left > 0;
}

function normalizeSettings(settings: ConverterSettings): ConverterSettings {
  if (settings.generateLog || !settings.numberingEnabled) return settings;
  return { ...settings, numberingEnabled: false };
}

function makeSettingsStorage(key: string) {
  return createJsonStorage<ConverterSettings>(key, (raw) => {
    if (typeof raw !== "object" || raw === null) throw new Error("invalid");
    const stored = raw as Partial<ConverterSettings> & {
      crop?: Partial<CropPercent>;
    };
    const crop: CropPercent = {
      ...DEFAULT_SETTINGS.crop,
      ...(stored.crop ?? {}),
    };
    const merged: ConverterSettings = {
      ...DEFAULT_SETTINGS,
      ...stored,
      crop,
      cropEnabled:
        typeof stored.cropEnabled === "boolean"
          ? stored.cropEnabled
          : hasCropValues(crop),
      resizeWidth:
        stored.resizeWidth ?? DEFAULT_SETTINGS.resizeWidth,
      resizeHeight:
        stored.resizeHeight ?? DEFAULT_SETTINGS.resizeHeight,
      resizeEnabled:
        stored.resizeEnabled ?? DEFAULT_SETTINGS.resizeEnabled,
      resizeLockAspectRatio:
        stored.resizeLockAspectRatio ?? DEFAULT_SETTINGS.resizeLockAspectRatio,
      pngCompressed:
        stored.pngCompressed ?? DEFAULT_SETTINGS.pngCompressed,
      autoSuffix: stored.autoSuffix ?? DEFAULT_SETTINGS.autoSuffix,
      generateLog: stored.generateLog ?? DEFAULT_SETTINGS.generateLog,
      numberingEnabled:
        stored.numberingEnabled ?? DEFAULT_SETTINGS.numberingEnabled,
      maxBatchSize: stored.maxBatchSize ?? DEFAULT_SETTINGS.maxBatchSize,
    };
    const normalized = normalizeSettings(merged);
    validateSettings(normalized);
    return normalized;
  });
}

const simpleSettingsStorage = makeSettingsStorage(SIMPLE_SETTINGS_STORAGE_KEY);
const advancedSettingsStorage = makeSettingsStorage(
  ADVANCED_SETTINGS_STORAGE_KEY,
);

const initialSimpleSettings = simpleSettingsStorage.read() ?? DEFAULT_SETTINGS;
const initialAdvancedSettings =
  advancedSettingsStorage.read() ?? DEFAULT_SETTINGS;

export const useConverterStore = create<ConverterState>((set, get) => ({
  simpleSettings: initialSimpleSettings,
  advancedSettings: initialAdvancedSettings,
  simpleItems: [],
  advancedItems: [],
  simpleReferenceAspectRatio: undefined,
  advancedReferenceAspectRatio: undefined,
  selectedAdvancedItemId: null,
  isRunning: false,
  mode: "simple",
  setMode: (mode) => {
    if (get().mode === mode) return;
    set({
      mode,
      selectedAdvancedItemId:
        mode === "advanced" ? get().selectedAdvancedItemId : null,
    });
  },
  setSettings: (next) => {
    const mode = get().mode;
    const current =
      mode === "simple" ? get().simpleSettings : get().advancedSettings;
    const merged = normalizeSettings({ ...current, ...next });
    try {
      validateSettings(merged);
      if (mode === "simple") {
        set({ simpleSettings: merged });
        simpleSettingsStorage.write(merged);
      } else {
        set({ advancedSettings: merged });
        advancedSettingsStorage.write(merged);
      }
    } catch {
      return;
    }
  },
  setCrop: (next) => {
    const mode = get().mode;
    const current =
      mode === "simple" ? get().simpleSettings : get().advancedSettings;
    const crop = { ...current.crop, ...next };
    const merged = normalizeSettings({ ...current, crop });
    try {
      validateSettings(merged);
      if (mode === "simple") {
        set({ simpleSettings: merged });
        simpleSettingsStorage.write(merged);
      } else {
        set({ advancedSettings: merged });
        advancedSettingsStorage.write(merged);
      }
    } catch {
      return;
    }
  },
  resetSettings: () => {
    const mode = get().mode;
    if (mode === "simple") {
      set({ simpleSettings: DEFAULT_SETTINGS });
      simpleSettingsStorage.write(DEFAULT_SETTINGS);
    } else {
      set({ advancedSettings: DEFAULT_SETTINGS });
      advancedSettingsStorage.write(DEFAULT_SETTINGS);
    }
  },
  replaceSettings: (next) => {
    const normalized = normalizeSettings(next);
    validateSettings(normalized);
    const mode = get().mode;
    if (mode === "simple") {
      set({ simpleSettings: normalized });
      simpleSettingsStorage.write(normalized);
    } else {
      set({ advancedSettings: normalized });
      advancedSettingsStorage.write(normalized);
    }
  },
  addItems: (sources) => {
    const mode = get().mode;
    const currentItems =
      mode === "simple" ? get().simpleItems : get().advancedItems;
    const existingIds = new Set(currentItems.map((i) => i.source.id));
    const incoming: BatchItem[] = sources
      .filter((s) => !existingIds.has(s.id))
      .map((s) => ({ source: s, status: "pending", progress: 0 }));
    if (incoming.length === 0) return;

    if (mode === "simple") {
      set({ simpleItems: [...currentItems, ...incoming] });
      return;
    }
    const newItems = [...currentItems, ...incoming];
    const selectedId = get().selectedAdvancedItemId;
    if (!selectedId && newItems.length > 0) {
      set({
        advancedItems: newItems,
        selectedAdvancedItemId: newItems[0].source.id,
      });
      return;
    }
    set({ advancedItems: newItems });
  },
  updateItem: (id, next) => {
    const mode = get().mode;
    if (mode === "simple") {
      set({
        simpleItems: get().simpleItems.map((item) =>
          item.source.id === id ? { ...item, ...next } : item,
        ),
      });
    } else {
      set({
        advancedItems: get().advancedItems.map((item) =>
          item.source.id === id ? { ...item, ...next } : item,
        ),
      });
    }
  },
  removeItem: (id) => {
    const mode = get().mode;
    const wasSelected = get().selectedAdvancedItemId === id;
    if (mode === "simple") {
      set({
        simpleItems: get().simpleItems.filter((item) => item.source.id !== id),
      });
      return;
    }
    const filtered = get().advancedItems.filter(
      (item) => item.source.id !== id,
    );
    if (wasSelected) {
      const firstPending = filtered.find((i) => i.status === "pending");
      set({
        advancedItems: filtered,
        selectedAdvancedItemId: firstPending ? firstPending.source.id : null,
      });
    } else {
      set({ advancedItems: filtered });
    }
  },
  clearItems: () => {
    set({
      simpleItems: [],
      advancedItems: [],
      simpleReferenceAspectRatio: undefined,
      advancedReferenceAspectRatio: undefined,
      selectedAdvancedItemId: null,
    });
  },
  selectAdvancedItem: (id) => {
    set({ selectedAdvancedItemId: id });
  },
  setRunning: (value) => {
    set({ isRunning: value });
  },
  refreshReferenceAspectRatio: async () => {
    const state = get();
    const mode = state.mode;
    const items =
      mode === "simple" ? state.simpleItems : state.advancedItems;
    const target =
      mode === "advanced" && state.selectedAdvancedItemId
        ? items.find((i) => i.source.id === state.selectedAdvancedItemId)
        : items.find((i) => i.status === "pending");
    if (!target) return;
    const dim = await decodeImageDimensions(target.source.file);
    if (!dim) return;
    const ratio = dim.width / dim.height;
    if (mode === "simple") {
      set({ simpleReferenceAspectRatio: ratio });
    } else {
      set({ advancedReferenceAspectRatio: ratio });
    }
  },
  refreshOriginalDimensions: async () => {
    const state = get();
    const mode = state.mode;
    const items =
      mode === "simple" ? state.simpleItems : state.advancedItems;
    const needsDecode = items.filter(
      (i) => i.status === "pending" && (!i.originalWidth || !i.originalHeight),
    );
    if (needsDecode.length === 0) return;
    const updates = new Map<string, { w: number; h: number }>();
    for (const item of needsDecode) {
      const dim = await decodeImageDimensions(item.source.file);
      if (dim) {
        updates.set(item.source.id, { w: dim.width, h: dim.height });
      }
    }
    if (updates.size === 0) return;
    const latest = get();
    if (mode === "simple") {
      set({
        simpleItems: latest.simpleItems.map((item) => {
          const dim = updates.get(item.source.id);
          if (!dim) return item;
          return { ...item, originalWidth: dim.w, originalHeight: dim.h };
        }),
      });
    } else {
      set({
        advancedItems: latest.advancedItems.map((item) => {
          const dim = updates.get(item.source.id);
          if (!dim) return item;
          return { ...item, originalWidth: dim.w, originalHeight: dim.h };
        }),
      });
    }
  },
}));
