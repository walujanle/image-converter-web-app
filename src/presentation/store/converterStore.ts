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
  resetItem: (id: string) => void;
  resetFinishedItems: () => void;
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

/*
 * The queue state machine, as three predicates over `ConversionStatus`:
 *
 *   pending    -> startable, cancellable   (Start converts it; Cancel drops it if queued)
 *   processing -> cancellable              (Cancel stops it mid-flight)
 *   failed     -> startable                (Start retries it)
 *   done       -> resettable               (Convert again requeues it)
 *   cancelled  -> resettable               (Convert again requeues it)
 *
 * `pending` is deliberately both: the two are read in different contexts — Start runs
 * when no batch is active, Cancel runs only against the ids captured by the batch in
 * flight — so a queued item is legitimately startable then and cancellable now.
 *
 * What must never overlap is recovery with progress. `isResettable` is disjoint from
 * both others: it exists to rescue the terminal states, and a status that could be
 * rescued and advanced at once would let two controls fight over the same item.
 *
 * They live here rather than inline at each call site because the UI, the batch runner,
 * and the cancel path all have to agree on them; when they disagreed, conversions were
 * lost.
 */

/**
 * True for the states `runBatch` picks up. `failed` is included: Start is also the
 * retry, which is why `isResettable` deliberately leaves failures alone.
 */
export function isStartable(item: BatchItem): boolean {
  return item.status === "pending" || item.status === "failed";
}

/**
 * True for the two states `runBatch` will never pick up on its own: a finished
 * conversion and a cancelled one. `failed` is absent on purpose — Start already retries
 * those, so offering a reset there would be a second button for the same outcome.
 */
export function isResettable(item: BatchItem): boolean {
  return item.status === "done" || item.status === "cancelled";
}

/**
 * True while an item still has work outstanding, which is exactly the set a cancel
 * should mark. The three terminal states are left alone on purpose: overwriting `done`
 * strands a finished artifact where no consumer can reach it, and overwriting `failed`
 * discards the error explaining why while also hiding the item from Start's retry.
 */
export function isCancellable(item: BatchItem): boolean {
  return item.status === "pending" || item.status === "processing";
}

/**
 * Returns an item to the state it had when it was added, so the same file can be
 * converted again under different settings instead of being removed and re-added.
 *
 * The decoded dimensions are kept because the source bytes did not change. The artifact
 * and the error are dropped because both describe a run that is being discarded —
 * keeping the artifact would also keep its output name reserved in the uniqueness set,
 * so the re-conversion would be renamed rather than replacing it.
 */
function toPendingItem(item: BatchItem): BatchItem {
  return {
    source: item.source,
    status: "pending",
    progress: 0,
    originalWidth: item.originalWidth,
    originalHeight: item.originalHeight,
  };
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
      resizeWidth: stored.resizeWidth ?? DEFAULT_SETTINGS.resizeWidth,
      resizeHeight: stored.resizeHeight ?? DEFAULT_SETTINGS.resizeHeight,
      resizeEnabled: stored.resizeEnabled ?? DEFAULT_SETTINGS.resizeEnabled,
      resizeLockAspectRatio:
        stored.resizeLockAspectRatio ?? DEFAULT_SETTINGS.resizeLockAspectRatio,
      intent: stored.intent ?? DEFAULT_SETTINGS.intent,
      pngCompressed: stored.pngCompressed ?? DEFAULT_SETTINGS.pngCompressed,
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

type Mode = "simple" | "advanced";

function activeSettings(state: {
  mode: Mode;
  simpleSettings: ConverterSettings;
  advancedSettings: ConverterSettings;
}): ConverterSettings {
  return state.mode === "simple"
    ? state.simpleSettings
    : state.advancedSettings;
}

/**
 * The single path by which settings reach state and storage.
 *
 * Every settings mutator routes through here because the sequence has four steps that
 * must not be reordered or skipped — normalize, validate, write to the active mode's
 * slot, persist under that mode's key — and when this was spelled out at each call site
 * two of the four copies omitted the validation guard.
 *
 * Invalid settings are dropped rather than thrown: these arrive from UI controls and
 * restored presets, where the right response to a bad value is to keep the last good
 * one, not to take down the render tree. Persistence failure is likewise non-fatal —
 * see the `write` contract in `createJsonStorage`.
 */
function commitSettings(
  mode: Mode,
  next: ConverterSettings,
  set: (partial: Partial<ConverterState>) => void,
): void {
  const normalized = normalizeSettings(next);
  try {
    validateSettings(normalized);
  } catch {
    return;
  }
  if (mode === "simple") {
    set({ simpleSettings: normalized });
    simpleSettingsStorage.write(normalized);
  } else {
    set({ advancedSettings: normalized });
    advancedSettingsStorage.write(normalized);
  }
}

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
    const current = activeSettings(get());
    commitSettings(get().mode, { ...current, ...next }, set);
  },
  setCrop: (next) => {
    const current = activeSettings(get());
    const crop = { ...current.crop, ...next };
    commitSettings(get().mode, { ...current, crop }, set);
  },
  resetSettings: () => {
    commitSettings(get().mode, DEFAULT_SETTINGS, set);
  },
  replaceSettings: (next) => {
    commitSettings(get().mode, next, set);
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
  resetItem: (id) => {
    const mode = get().mode;
    const items = mode === "simple" ? get().simpleItems : get().advancedItems;
    const target = items.find((item) => item.source.id === id);
    if (!target || !isResettable(target)) return;
    const next = items.map((item) =>
      item.source.id === id ? toPendingItem(item) : item,
    );
    set(mode === "simple" ? { simpleItems: next } : { advancedItems: next });
  },
  resetFinishedItems: () => {
    const mode = get().mode;
    const items = mode === "simple" ? get().simpleItems : get().advancedItems;
    if (!items.some(isResettable)) return;
    const next = items.map((item) =>
      isResettable(item) ? toPendingItem(item) : item,
    );
    set(mode === "simple" ? { simpleItems: next } : { advancedItems: next });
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
    const items = mode === "simple" ? state.simpleItems : state.advancedItems;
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
    const items = mode === "simple" ? state.simpleItems : state.advancedItems;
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
