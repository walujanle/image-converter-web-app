import type { BatchItem, ConverterSettings, OutputFormat } from "@core/types";
import { useBatchDownload } from "@presentation/hooks/useBatchDownload";
import {
  isResettable,
  isStartable,
} from "@presentation/store/converterStore";
import { useCallback, useEffect, useMemo } from "react";
import { ImageQueue } from "./ImageQueue";
import { Button } from "./ui/Button";
import { CARD_SURFACE } from "./ui/surface";
import {
  DownloadIcon,
  PackageIcon,
  PlayIcon,
  RefreshIcon,
  StopIcon,
} from "./ui/Icon";
import { Select } from "./ui/Select";
import { Toggle } from "./ui/Toggle";

interface SimpleModeProps {
  settings: ConverterSettings;
  items: BatchItem[];
  isRunning: boolean;
  onSettingsChange: (next: Partial<ConverterSettings>) => void;
  onConvert: () => void;
  onCancel: () => void;
  onRemoveItem: (id: string) => void;
  onResetItem: (id: string) => void;
  onResetFinished: () => void;
  onAddItems: (sources: import("@core/types").SourceFile[]) => void;
}

type QualityLevel = "low" | "medium" | "high" | "ultra";

const QUALITY_STEPS: Record<QualityLevel, number> = {
  low: 0.25,
  medium: 0.5,
  high: 0.75,
  ultra: 1.0,
};

/**
 * PNG encodes losslessly, so the Quality panel is not rendered for it and its quality is
 * pinned to the top of the scale rather than left wherever the previous format put it.
 * Every lossy format shares one scale — they were spelled out as separate identical
 * tables before, which read like a per-format decision that was never actually made.
 */
function qualityFor(format: OutputFormat, level: QualityLevel): number {
  return format === "png" ? QUALITY_STEPS.ultra : QUALITY_STEPS[level];
}

const QUALITY_OPTIONS: Array<{
  level: QualityLevel;
  label: string;
  description: string;
}> = [
  { level: "low", label: "Low", description: "Smaller file" },
  { level: "medium", label: "Medium", description: "Balanced" },
  { level: "high", label: "High", description: "Good quality" },
  { level: "ultra", label: "Ultra", description: "Best quality" },
];

export function SimpleMode({
  settings,
  items,
  isRunning,
  onSettingsChange,
  onConvert,
  onCancel,
  onRemoveItem,
  onResetItem,
  onResetFinished,
  onAddItems,
}: SimpleModeProps) {
  const { downloadAll, downloadBatch, isZipping, zipProgress } =
    useBatchDownload();

  useEffect(() => {
    if (settings.format !== "png" && settings.compressionMode !== "lossy") {
      onSettingsChange({ compressionMode: "lossy" });
      return;
    }
    if (settings.format === "png" && settings.compressionMode !== "lossless") {
      onSettingsChange({ compressionMode: "lossless" });
    }
  }, [settings.format, settings.compressionMode, onSettingsChange]);

  const currentQualityLevel = useMemo((): QualityLevel => {
    const quality = settings.quality;
    if (quality <= QUALITY_STEPS.low) return "low";
    if (quality <= QUALITY_STEPS.medium) return "medium";
    if (quality <= QUALITY_STEPS.high) return "high";
    return "ultra";
  }, [settings.quality]);

  const handleFormatChange = (format: OutputFormat) => {
    onSettingsChange({
      format,
      quality: qualityFor(format, "medium"),
      compressionMode: format === "png" ? "lossless" : "lossy",
    });
  };

  const handleQualityChange = (level: QualityLevel) => {
    onSettingsChange({
      quality: qualityFor(settings.format, level),
      compressionMode: settings.format === "png" ? "lossless" : "lossy",
    });
  };

  const hasItems = items.length > 0;
  const hasPending = items.some(isStartable);
  const canConvert = hasPending && !isRunning;
  const allDone = hasItems && items.every((item) => item.status === "done");

  const doneItems = useMemo(
    () => items.filter((item) => item.status === "done" && item.artifact),
    [items],
  );
  const hasDownloadableItems = doneItems.length > 0;
  const resettableCount = useMemo(
    () => items.filter(isResettable).length,
    [items],
  );

  const handleClearAll = useCallback(() => {
    for (const item of items) {
      onRemoveItem(item.source.id);
    }
  }, [items, onRemoveItem]);

  const handleDownloadCompleted = useCallback(async () => {
    await downloadBatch(doneItems, settings);
  }, [doneItems, settings, downloadBatch]);

  const handleDownloadFiles = useCallback(() => {
    downloadAll(doneItems);
  }, [doneItems, downloadAll]);

  const renderDownloadControls = (
    variant: "primary" | "secondary",
    directDownloadLabel: string,
  ) => {
    const zipLabel = isZipping
      ? `Zipping... ${Math.round(zipProgress * 100)}%`
      : "Download ZIP";

    if (doneItems.length > 1) {
      if (settings.generateLog) {
        return (
          <Button
            onClick={handleDownloadCompleted}
            variant={variant}
            className="w-full"
            disabled={isZipping}
            leading={<PackageIcon />}
          >
            {zipLabel}
          </Button>
        );
      }

      return (
        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            onClick={handleDownloadFiles}
            variant="secondary"
            className="w-full"
            leading={<DownloadIcon />}
          >
            Download Files
          </Button>
          <Button
            onClick={handleDownloadCompleted}
            variant={variant}
            className="w-full"
            disabled={isZipping}
            leading={<PackageIcon />}
          >
            {zipLabel}
          </Button>
        </div>
      );
    }

    return (
      <Button
        onClick={handleDownloadCompleted}
        variant={variant}
        className="w-full"
        disabled={settings.generateLog && isZipping}
        leading={settings.generateLog ? <PackageIcon /> : <DownloadIcon />}
      >
        {settings.generateLog ? zipLabel : directDownloadLabel}
      </Button>
    );
  };

  /**
   * Returns finished images to the queue so the same files can be converted again at a
   * different format or quality, instead of being removed and dropped back in.
   */
  const convertAgainButton =
    resettableCount > 0 ? (
      <Button
        onClick={onResetFinished}
        variant="secondary"
        className="w-full"
        leading={<RefreshIcon />}
      >
        {resettableCount > 1
          ? `Convert Again (${resettableCount})`
          : "Convert Again"}
      </Button>
    ) : null;

  return (
    <div className="grid gap-5 lg:grid-cols-2 lg:gap-6 xl:gap-8">
      <div className="order-2 flex flex-col gap-5 lg:order-1">
        <div className="lg:hidden">
          <ImageQueue
            items={items}
            compact={true}
            onRemoveItem={onRemoveItem}
            onResetItem={onResetItem}
            onAddItems={onAddItems}
            onClear={handleClearAll}
          />
        </div>

        <div className={`${CARD_SURFACE} p-5 sm:p-6`}>
          <Select
            label="Convert to"
            value={settings.format}
            onChange={handleFormatChange}
            options={[
              { value: "jpeg", label: "JPG" },
              { value: "webp", label: "WebP" },
              { value: "avif", label: "AVIF" },
              { value: "png", label: "PNG" },
            ]}
          />
          <div className="mt-4 flex flex-col gap-3">
            {settings.format === "png" && (
              <Toggle
                label="Optimize PNG"
                checked={settings.pngCompressed}
                onChange={(next) => onSettingsChange({ pngCompressed: next })}
              />
            )}
          </div>
          {settings.format === "avif" && settings.keepMetadata && (
            <p className="mt-3 rounded-2xl bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
              AVIF metadata support is limited to supported container fields.
              JPG and PNG keep the broadest metadata coverage.
            </p>
          )}
        </div>

        {settings.format !== "png" && (
          <div className={`${CARD_SURFACE} p-5 sm:p-6`}>
            <h3 className="mb-3 block text-sm font-semibold text-neutral-800 dark:text-neutral-200">
              Quality
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
              {QUALITY_OPTIONS.map((option) => (
                <button
                  key={option.level}
                  type="button"
                  onClick={() => handleQualityChange(option.level)}
                  className={`min-h-20 rounded-2xl px-4 py-3 text-left text-sm font-semibold transition-colors ${
                    currentQualityLevel === option.level
                      ? "bg-accent text-white shadow-sm shadow-blue-600/25"
                      : "border border-border bg-white text-neutral-700 hover:border-accent/40 hover:bg-blue-50 dark:border-border-dark dark:bg-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-900"
                  }`}
                >
                  {option.label}
                  <div className="mt-1 text-xs font-medium opacity-70">
                    {option.description}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={`${CARD_SURFACE} p-5 sm:p-6`}>
          <div className="flex flex-col gap-3">
            {isRunning ? (
              <>
                <Button
                  onClick={onCancel}
                  variant="danger"
                  className="w-full"
                  leading={<StopIcon />}
                >
                  Cancel
                </Button>
                {hasDownloadableItems &&
                  renderDownloadControls("secondary", "Download Completed")}
              </>
            ) : allDone ? (
              <>
                {renderDownloadControls("primary", "Download")}
                {convertAgainButton}
                <Button
                  onClick={handleClearAll}
                  variant="ghost"
                  className="w-full"
                >
                  Clear All
                </Button>
              </>
            ) : (
              <>
                <Button
                  onClick={onConvert}
                  variant="primary"
                  className="w-full"
                  disabled={!canConvert}
                  leading={<PlayIcon />}
                >
                  Convert{" "}
                  {hasItems
                    ? `${items.length} ${items.length === 1 ? "Image" : "Images"}`
                    : "Images"}
                </Button>
                {convertAgainButton}
                {hasDownloadableItems &&
                  renderDownloadControls("secondary", "Download Completed")}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="hidden lg:order-2 lg:block">
        <ImageQueue
          items={items}
          compact={true}
          onRemoveItem={onRemoveItem}
          onResetItem={onResetItem}
          onAddItems={onAddItems}
          onClear={handleClearAll}
        />
      </div>
    </div>
  );
}
