import {
  FORMAT_LABEL,
  MAX_BATCH_SIZE,
  MIN_BATCH_SIZE,
  SUPPORTED_OUTPUT_FORMATS,
} from "@core/constants";
import type { BatchItem, ConverterSettings, OutputFormat } from "@core/types";
import { supportsLosslessMode, usesQuality } from "@domain/formats";
import { clamp } from "@domain/validation";
import { type ChangeEvent, useCallback, useEffect } from "react";
import { Input } from "./ui/Input";
import { Select } from "./ui/Select";
import { Slider } from "./ui/Slider";
import { Toggle } from "./ui/Toggle";

export interface ControlsPanelProps {
  settings: ConverterSettings;
  onChange: (next: Partial<ConverterSettings>) => void;
  onChangeCrop: (next: Partial<ConverterSettings["crop"]>) => void;
  onReset: () => void;
  isEmbedded?: boolean;
  referenceAspectRatio?: number;
  selectedItem?: BatchItem | null;
}

function clampResolution(value: number): number {
  return Math.min(Math.max(Math.round(value), 0), 7680);
}

function clampBatchSize(value: number): number {
  return Math.min(Math.max(Math.round(value), MIN_BATCH_SIZE), MAX_BATCH_SIZE);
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

  const handleCrop = useCallback(
    (key: keyof ConverterSettings["crop"]) =>
      (event: ChangeEvent<HTMLInputElement>) => {
        const raw = Number(event.target.value);
        if (!Number.isFinite(raw)) return;
        onChangeCrop({ [key]: clamp(raw, 0, 99) });
      },
    [onChangeCrop],
  );

  return (
    <div
      className={
        isEmbedded
          ? "flex flex-col gap-6"
          : "flex flex-col gap-6 rounded-3xl border border-white/80 bg-white/90 p-5 shadow-sm shadow-neutral-900/5 backdrop-blur-xl transition-all dark:border-white/10 dark:bg-neutral-950 sm:p-6"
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

        {settings.format === "avif" && settings.keepMetadata && (
          <p className="rounded-2xl bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
            AVIF metadata support is limited to supported container fields.
            JPG and PNG keep the broadest metadata coverage.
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
                max={7680}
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
                max={7680}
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
            <Input
              label="Top %"
              type="number"
              min={0}
              max={99}
              step={0.1}
              value={settings.crop.top}
              onChange={handleCrop("top")}
            />
            <Input
              label="Right %"
              type="number"
              min={0}
              max={99}
              step={0.1}
              value={settings.crop.right}
              onChange={handleCrop("right")}
            />
            <Input
              label="Bottom %"
              type="number"
              min={0}
              max={99}
              step={0.1}
              value={settings.crop.bottom}
              onChange={handleCrop("bottom")}
            />
            <Input
              label="Left %"
              type="number"
              min={0}
              max={99}
              step={0.1}
              value={settings.crop.left}
              onChange={handleCrop("left")}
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
              label="PNG compression"
              checked={settings.pngCompressed}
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
            onChange={(next) => onChange({ generateLog: next })}
          />
          <Toggle
            label="# Numbering"
            checked={settings.numberingEnabled}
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
