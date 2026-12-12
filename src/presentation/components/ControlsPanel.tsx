import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  FORMAT_LABEL,
  MAX_BATCH_SIZE,
  MAX_RESIZE_DIMENSION,
  MIN_BATCH_SIZE,
  SOCIAL_QUALITY_CEILING,
  SUPPORTED_OUTPUT_FORMATS,
} from "@/core/constants";
import type {
  BatchItem,
  ConverterSettings,
  EncodeIntent,
  OutputFormat,
} from "@/core/types";
import { supportsLosslessMode, usesQuality } from "@/domain/formats";
import { clamp } from "@/domain/validation";
import { Input } from "@/presentation/components/ui/Input";
import { Select } from "@/presentation/components/ui/Select";
import { Slider } from "@/presentation/components/ui/Slider";
import { CARD_SURFACE } from "@/presentation/components/ui/surface";
import { Toggle } from "@/presentation/components/ui/Toggle";

export interface ControlsPanelProps {
  settings: ConverterSettings;
  onChange: (next: Partial<ConverterSettings>) => void;
  onChangeCrop: (next: Partial<ConverterSettings["crop"]>) => void;
  onReset: () => void;
  isEmbedded?: boolean;
  referenceAspectRatio?: number;
  selectedItem?: BatchItem | null;
}

const INTENT_OPTIONS: { value: EncodeIntent; label: string }[] = [
  { value: "Balanced", label: "Balanced (Quality as set)" },
  { value: "Archive", label: "Archive (Best fidelity)" },
  { value: "Social", label: "Social (Smaller uploads)" },
];

function describeIntent(settings: ConverterSettings): string {
  const quality = Math.round(settings.quality * 100);
  if (settings.intent === "Archive") {
    switch (settings.format) {
      case "jpeg":
        return "Uses full chroma to preserve color detail.";
      case "png":
        return "Uses the strongest lossless PNG compression.";
      case "webp":
        return settings.compressionMode === "lossless" || quality === 100
          ? "Uses lossless WebP compression."
          : "Uses near-lossless WebP at quality 95% to 99%.";
      case "avif":
        return "Spends more time encoding AVIF for better compression.";
    }
  }
  if (settings.intent === "Social") {
    return quality > SOCIAL_QUALITY_CEILING
      ? `Quality is capped at ${SOCIAL_QUALITY_CEILING}%. GPS and device serial numbers are removed.`
      : "Chroma is subsampled and AVIF encodes faster. GPS and device serial numbers are removed.";
  }
  return "Quality is used exactly as set.";
}

function clampResolution(value: number): number {
  return Math.min(Math.max(Math.round(value), 0), MAX_RESIZE_DIMENSION);
}

function clampBatchSize(value: number): number {
  return Math.min(Math.max(Math.round(value), MIN_BATCH_SIZE), MAX_BATCH_SIZE);
}

function roundCropValue(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatCropValue(value: number): string {
  return String(roundCropValue(value));
}

function parseCropDraft(value: string, max: number): number {
  const normalized = value.trim().replace(",", ".");
  if (normalized === "") return 0;
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) return 0;
  return roundCropValue(clamp(numeric, 0, max));
}

const MAX_CROP_PAIR_PERCENT = 99.9;
const MAX_CROP_EDGE_PERCENT = 99;

function cropLimit(
  crop: ConverterSettings["crop"],
  key: keyof ConverterSettings["crop"],
): number {
  const opposite =
    key === "top"
      ? crop.bottom
      : key === "bottom"
        ? crop.top
        : key === "left"
          ? crop.right
          : crop.left;
  return roundCropValue(
    Math.max(
      0,
      Math.min(MAX_CROP_EDGE_PERCENT, MAX_CROP_PAIR_PERCENT - opposite),
    ),
  );
}

interface CropPercentInputProps {
  label: string;
  value: number;
  max: number;
  onCommit: (value: number) => void;
}

function CropPercentInput({
  label,
  value,
  max,
  onCommit,
}: CropPercentInputProps) {
  const [draft, setDraft] = useState(formatCropValue(value));
  const [isEditing, setIsEditing] = useState(false);
  const skipNextCommitRef = useRef(false);

  useEffect(() => {
    if (!isEditing) {
      setDraft(formatCropValue(value));
    }
  }, [isEditing, value]);

  const commitDraft = useCallback(() => {
    if (skipNextCommitRef.current) {
      skipNextCommitRef.current = false;
      setDraft(formatCropValue(value));
      setIsEditing(false);
      return;
    }
    const next = parseCropDraft(draft, max);
    setDraft(formatCropValue(next));
    setIsEditing(false);
    onCommit(next);
  }, [draft, max, onCommit, value]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") {
        event.currentTarget.blur();
        return;
      }
      if (event.key === "Escape") {
        skipNextCommitRef.current = true;
        setDraft(formatCropValue(value));
        setIsEditing(false);
        event.currentTarget.blur();
      }
    },
    [value],
  );

  return (
    <Input
      label={label}
      type="text"
      inputMode="decimal"
      placeholder="0"
      title={`Allowed range: 0-${formatCropValue(max)}%`}
      value={draft}
      onFocus={(event) => {
        setIsEditing(true);
        event.currentTarget.select();
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commitDraft}
      onKeyDown={handleKeyDown}
    />
  );
}

export function ControlsPanel({
  settings,
  onChange,
  onChangeCrop,
  onReset,
  isEmbedded = false,
  referenceAspectRatio,
  selectedItem,
}: ControlsPanelProps) {
  const archiveCompression = settings.intent === "Archive";
  const formatOptions = SUPPORTED_OUTPUT_FORMATS.map((f) => ({
    value: f,
    label: FORMAT_LABEL[f],
  }));

  useEffect(() => {
    if (
      !supportsLosslessMode(settings.format) &&
      settings.compressionMode === "lossless"
    ) {
      onChange({ compressionMode: "lossy" });
    }
  }, [settings.format, settings.compressionMode, onChange]);

  const handleGenerateLogChange = useCallback(
    (next: boolean) => {
      onChange(
        next
          ? { generateLog: true }
          : { generateLog: false, numberingEnabled: false },
      );
    },
    [onChange],
  );

  return (
    <div
      className={
        isEmbedded
          ? "flex flex-col gap-6"
          : `${CARD_SURFACE} flex flex-col gap-6 p-5 transition-all sm:p-6`
      }
    >
      {!isEmbedded && (
        <header className="flex items-center justify-between border-b border-border/70 pb-3 dark:border-border-dark">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-50 tracking-tight">
            Conversion Settings
          </h2>
          <button
            type="button"
            onClick={onReset}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-blue-50 hover:text-accent-hover dark:text-accent dark:hover:bg-blue-950/20 dark:hover:text-blue-300"
          >
            Reset to default
          </button>
        </header>
      )}

      {isEmbedded && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onReset}
            className="rounded-lg px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-blue-50 hover:text-accent-hover dark:text-accent dark:hover:bg-blue-950/20 dark:hover:text-blue-300"
          >
            Reset to default
          </button>
        </div>
      )}

      <section className="flex flex-col gap-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Format & Quality
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select<OutputFormat>
            label="Output format"
            value={settings.format}
            onChange={(next) =>
              onChange({
                format: next,
                ...(!supportsLosslessMode(next) &&
                settings.compressionMode === "lossless"
                  ? { compressionMode: "lossy" as const }
                  : {}),
              })
            }
            options={formatOptions}
          />
          {supportsLosslessMode(settings.format) && (
            <Select<"lossy" | "lossless">
              label="Compression mode"
              value={settings.compressionMode}
              onChange={(next) => onChange({ compressionMode: next })}
              options={[
                { value: "lossy", label: "Lossy (Smaller file size)" },
                { value: "lossless", label: "Lossless (Perfect quality)" },
              ]}
            />
          )}
        </div>

        {usesQuality(settings.format) &&
          settings.compressionMode !== "lossless" && (
            <div className="pt-2">
              <Slider
                label="Quality"
                value={Math.round(settings.quality * 100)}
                min={1}
                max={100}
                step={1}
                onChange={(next) => onChange({ quality: next / 100 })}
                valueLabel={`${Math.round(settings.quality * 100)}%`}
              />
            </div>
          )}

        <Select<EncodeIntent>
          label="Encode intent"
          value={settings.intent}
          onChange={(next) => onChange({ intent: next })}
          options={INTENT_OPTIONS}
          description={describeIntent(settings)}
        />

        {settings.format === "avif" && settings.keepMetadata && (
          <p className="rounded-2xl bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
            AVIF metadata support is limited to supported container fields. JPG
            and PNG keep the broadest metadata coverage.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Resize Dimensions
            </h3>
            {selectedItem?.originalWidth && selectedItem?.originalHeight && (
              <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                Ref: {selectedItem.originalWidth}x{selectedItem.originalHeight}
              </span>
            )}
          </div>
          <Toggle
            label="Enable resize"
            checked={settings.resizeEnabled}
            onChange={(next) => onChange({ resizeEnabled: next })}
          />
        </div>
        {settings.resizeEnabled && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                Preserve Aspect Ratio
              </span>
              <Toggle
                label="Preserve Aspect Ratio"
                checked={settings.resizeLockAspectRatio}
                onChange={(next) => {
                  if (next && referenceAspectRatio) {
                    const w = settings.resizeWidth;
                    const h = settings.resizeHeight;
                    if (w > 0) {
                      const newH = clampResolution(w / referenceAspectRatio);
                      onChange({
                        resizeLockAspectRatio: true,
                        resizeHeight: newH,
                      });
                    } else if (h > 0) {
                      const newW = clampResolution(h * referenceAspectRatio);
                      onChange({
                        resizeLockAspectRatio: true,
                        resizeWidth: newW,
                      });
                    } else {
                      onChange({ resizeLockAspectRatio: true });
                    }
                  } else {
                    onChange({ resizeLockAspectRatio: false });
                  }
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Width (px)"
                type="number"
                min={0}
                max={MAX_RESIZE_DIMENSION}
                step={1}
                value={settings.resizeWidth}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  if (!Number.isFinite(raw) || raw < 0) return;
                  const width = clampResolution(raw);
                  if (
                    settings.resizeLockAspectRatio &&
                    referenceAspectRatio &&
                    width > 0
                  ) {
                    const height = clampResolution(
                      width / referenceAspectRatio,
                    );
                    onChange({ resizeWidth: width, resizeHeight: height });
                  } else {
                    onChange({ resizeWidth: width });
                  }
                }}
              />
              <Input
                label="Height (px)"
                type="number"
                min={0}
                max={MAX_RESIZE_DIMENSION}
                step={1}
                value={settings.resizeHeight}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  if (!Number.isFinite(raw) || raw < 0) return;
                  const height = clampResolution(raw);
                  if (
                    settings.resizeLockAspectRatio &&
                    referenceAspectRatio &&
                    height > 0
                  ) {
                    const width = clampResolution(
                      height * referenceAspectRatio,
                    );
                    onChange({ resizeHeight: height, resizeWidth: width });
                  } else {
                    onChange({ resizeHeight: height });
                  }
                }}
              />
            </div>
          </div>
        )}
        <p className="text-xs text-neutral-400 dark:text-neutral-500">
          When preserve aspect ratio is on, only one dimension is needed. The
          other is calculated automatically.
        </p>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Crop Dimensions
          </h3>
          <Toggle
            label="Enable crop"
            checked={settings.cropEnabled}
            onChange={(next) => onChange({ cropEnabled: next })}
          />
        </div>
        {settings.cropEnabled ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <CropPercentInput
              label="Top %"
              value={settings.crop.top}
              max={cropLimit(settings.crop, "top")}
              onCommit={(value) => onChangeCrop({ top: value })}
            />
            <CropPercentInput
              label="Right %"
              value={settings.crop.right}
              max={cropLimit(settings.crop, "right")}
              onCommit={(value) => onChangeCrop({ right: value })}
            />
            <CropPercentInput
              label="Bottom %"
              value={settings.crop.bottom}
              max={cropLimit(settings.crop, "bottom")}
              onCommit={(value) => onChangeCrop({ bottom: value })}
            />
            <CropPercentInput
              label="Left %"
              value={settings.crop.left}
              max={cropLimit(settings.crop, "left")}
              onCommit={(value) => onChangeCrop({ left: value })}
            />
          </div>
        ) : (
          <p className="text-xs text-neutral-400 dark:text-neutral-500">
            Disabled
          </p>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Output Options
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {settings.format === "png" && (
            <Toggle
              label={
                archiveCompression
                  ? "PNG compression (set by Archive)"
                  : "PNG compression"
              }
              checked={archiveCompression || settings.pngCompressed}
              disabled={archiveCompression}
              onChange={(next) => onChange({ pngCompressed: next })}
            />
          )}
          <Toggle
            label="Auto suffix"
            checked={settings.autoSuffix}
            onChange={(next) => onChange({ autoSuffix: next })}
          />
          <Toggle
            label="Generate list file"
            checked={settings.generateLog}
            onChange={handleGenerateLogChange}
          />
          <Toggle
            label="# Numbering"
            checked={settings.generateLog && settings.numberingEnabled}
            disabled={!settings.generateLog}
            onChange={(next) => onChange({ numberingEnabled: next })}
          />
        </div>
        <p className="text-xs text-neutral-400 dark:text-neutral-500">
          Numbering applies to the generated list file.
        </p>
        <Input
          label={`Batch Size (${MIN_BATCH_SIZE}-${MAX_BATCH_SIZE})`}
          type="number"
          min={MIN_BATCH_SIZE}
          max={MAX_BATCH_SIZE}
          step={1}
          value={settings.maxBatchSize}
          onChange={(e) => {
            const raw = Number(e.target.value);
            if (!Number.isFinite(raw)) return;
            onChange({ maxBatchSize: clampBatchSize(raw) });
          }}
        />
      </section>

      <section className="flex flex-col gap-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          File Naming
        </h3>
        <Input
          label="Prefix"
          placeholder="e.g. web-"
          value={settings.prefix}
          onChange={(e) => onChange({ prefix: e.target.value })}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Find Text"
            placeholder="Text to find"
            value={settings.findText}
            onChange={(e) => onChange({ findText: e.target.value })}
          />
          <Input
            label="Replace With"
            placeholder="Replacement"
            value={settings.replaceText}
            onChange={(e) => onChange({ replaceText: e.target.value })}
          />
        </div>
        <div className="pt-1">
          <Toggle
            label="Case-sensitive find & replace"
            checked={settings.findReplaceCaseSensitive}
            onChange={(next) => onChange({ findReplaceCaseSensitive: next })}
          />
        </div>
      </section>
    </div>
  );
}
