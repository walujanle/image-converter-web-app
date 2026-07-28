import type { BatchItem, SourceFile } from "@core/types";
import { downloadBlob } from "@data/download";
import { useImageDrop } from "@presentation/hooks/useImageDrop";
import { isResettable } from "@presentation/store/converterStore";
import { formatBytes } from "@utils/format";
import { memo, useCallback, useState } from "react";
import { CARD_SURFACE } from "./ui/surface";
import { DownloadIcon, RefreshIcon, TrashIcon, UploadIcon } from "./ui/Icon";

interface QueueItemProps {
  item: BatchItem;
  isSelected: boolean;
  showSelect: boolean;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onReset: (id: string) => void;
}

const QueueItem = memo(function QueueItem({
  item,
  isSelected,
  showSelect,
  onSelect,
  onRemove,
  onReset,
}: QueueItemProps) {
  const progressPercent = Math.round(item.progress * 100);
  const canDownload = item.status === "done" && Boolean(item.artifact);
  const canReset = isResettable(item);

  const handleDownload = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!item.artifact) return;
    downloadBlob(item.artifact.blob, item.artifact.outputName);
  };

  return (
    <div
      {...(showSelect
        ? {
            role: "button" as const,
            tabIndex: 0,
            onClick: () => onSelect(item.source.id),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(item.source.id);
              }
            },
          }
        : {})}
      className={`flex flex-col gap-3 rounded-2xl border p-3 text-left transition-colors sm:flex-row sm:items-center sm:justify-between ${
        isSelected
          ? "border-accent bg-accent/10 ring-1 ring-accent dark:bg-accent/15"
          : "border-border/70 bg-white hover:border-accent/30 hover:bg-blue-50/60 dark:border-border-dark dark:bg-neutral-950 dark:hover:border-accent/30 dark:hover:bg-neutral-900"
      } ${showSelect ? "cursor-pointer" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-semibold text-neutral-800 dark:text-neutral-200">
            {item.source.name}
          </span>
          {isSelected && showSelect && (
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-accent dark:text-blue-400">
              Selected
            </span>
          )}
          {item.status === "done" && (
            <span
              aria-hidden="true"
              className="shrink-0 rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-green-700 dark:bg-green-950/40 dark:text-green-300"
            >
              Done
            </span>
          )}
          {item.status === "failed" && (
            <span
              aria-hidden="true"
              className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              Failed
            </span>
          )}
          {item.status === "cancelled" && (
            <span
              aria-hidden="true"
              className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400"
            >
              Cancelled
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            {formatBytes(item.source.sizeBytes)}
          </span>
          {item.originalWidth && item.originalHeight && (
            <span className="text-xs text-neutral-400 dark:text-neutral-500">
              {item.originalWidth}x{item.originalHeight}
            </span>
          )}
          {item.status === "processing" && (
            <span className="text-xs font-medium text-accent">
              Converting... {progressPercent}%
            </span>
          )}
          {item.status === "done" && item.artifact && (
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              - {formatBytes(item.artifact.outputBytes)}
            </span>
          )}
          {item.status === "failed" && item.error && (
            <span className="text-xs text-red-600 dark:text-red-400">
              {item.error}
            </span>
          )}
        </div>
        {item.status === "processing" && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
            <div
              className="h-full rounded-full bg-accent transition-[width]"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}
      </div>
      <div className="flex w-full items-center justify-end gap-2 sm:w-auto sm:shrink-0">
        {canDownload && (
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-green-200 bg-green-50 px-3 text-xs font-semibold text-green-700 transition-colors hover:bg-green-100 focus-visible:ring-2 focus-visible:ring-green-500 sm:flex-none dark:border-green-900/60 dark:bg-green-950/40 dark:text-green-300 dark:hover:bg-green-950/70"
            aria-label={`Download ${item.artifact?.outputName ?? item.source.name}`}
            title="Download"
          >
            <DownloadIcon width={15} height={15} />
            Download
          </button>
        )}
        {canReset && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReset(item.source.id);
            }}
            className="min-h-9 shrink-0 rounded-xl p-2 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-accent dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-blue-400"
            aria-label={`Convert ${item.source.name} again`}
            title="Convert again"
          >
            <RefreshIcon width={16} height={16} />
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(item.source.id);
          }}
          className="min-h-9 shrink-0 rounded-xl p-2 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-red-600 dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-red-400"
          aria-label={`Remove ${item.source.name}`}
        >
          <TrashIcon width={16} height={16} />
        </button>
      </div>
    </div>
  );
});

interface ImageQueueProps {
  items: BatchItem[];
  selectedId?: string | null;
  showSelect?: boolean;
  compact?: boolean;
  onSelect?: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onResetItem: (id: string) => void;
  onAddItems: (sources: SourceFile[]) => void;
  onClear?: () => void;
}

export function ImageQueue({
  items,
  selectedId,
  showSelect = false,
  compact = false,
  onSelect,
  onRemoveItem,
  onResetItem,
  onAddItems,
  onClear,
}: ImageQueueProps) {
  const [isDragging, setIsDragging] = useState(false);
  const { onFilesSelected } = useImageDrop(onAddItems);

  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX;
    const y = event.clientY;
    if (
      x <= rect.left ||
      x >= rect.right ||
      y <= rect.top ||
      y >= rect.bottom
    ) {
      setIsDragging(false);
    }
  }, []);

  const handleDrop = useCallback(
    async (event: React.DragEvent) => {
      event.preventDefault();
      setIsDragging(false);
      if (event.dataTransfer?.files) {
        await onFilesSelected(event.dataTransfer.files);
      }
    },
    [onFilesSelected],
  );

  const handleClick = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = true;
    input.setAttribute("aria-label", "Select images to convert");
    input.onchange = async (e) => {
      const files = (e.target as HTMLInputElement).files;
      if (files) await onFilesSelected(files);
    };
    input.click();
  }, [onFilesSelected]);

  const hasItems = items.length > 0;
  const panelMinHeightClass = compact ? "min-h-[18rem]" : "min-h-[22rem]";
  const emptyDropZoneClass = compact ? "min-h-48 py-8" : "min-h-64 py-10";
  const panelClass = `${CARD_SURFACE} flex ${panelMinHeightClass} flex-col p-4 sm:p-5`;

  if (!hasItems) {
    return (
      /* A drop target is not a control: drag events have no keyboard equivalent, and a
         role here would announce a widget that cannot be operated. The keyboard path is
         the "Add images" button, which opens the labelled file picker. */
      // biome-ignore lint/a11y/noStaticElementInteractions: drop target, keyboard path is the file picker button
      <div
        className={panelClass}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className="flex flex-1 items-center justify-center">
          <button
            type="button"
            onClick={handleClick}
            className={`flex ${emptyDropZoneClass} w-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed px-4 text-center transition-colors ${
              isDragging
                ? "border-accent bg-accent/10"
                : "border-neutral-300 bg-neutral-50/70 hover:border-accent/70 hover:bg-blue-50 dark:border-neutral-800 dark:bg-black dark:hover:bg-neutral-950"
            }`}
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-accent shadow-sm dark:bg-neutral-950">
              <UploadIcon width={32} height={32} />
            </span>
            <span className="text-base font-semibold text-neutral-800 dark:text-neutral-200">
              Drop images here or click to browse
            </span>
            <span className="text-sm text-neutral-500 dark:text-neutral-400">
              JPG, PNG, WebP, AVIF, HEIC
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: drop target, see the empty-state panel above
    <div
      className={panelClass}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
          Images ({items.length})
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              className="min-h-9 rounded-xl border border-border bg-white px-3 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 dark:border-border-dark dark:bg-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-900"
            >
              Clear All
            </button>
          )}
          <button
            type="button"
            onClick={handleClick}
            className="flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-border bg-white px-3 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 dark:border-border-dark dark:bg-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-900"
          >
            <UploadIcon width={14} height={14} />
            Add Image
          </button>
        </div>
      </div>
      <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto pr-1">
        {items.map((item) => (
          <QueueItem
            key={item.source.id}
            item={item}
            isSelected={item.source.id === selectedId}
            showSelect={showSelect}
            onSelect={onSelect ?? (() => {})}
            onRemove={onRemoveItem}
            onReset={onResetItem}
          />
        ))}
      </div>
    </div>
  );
}
