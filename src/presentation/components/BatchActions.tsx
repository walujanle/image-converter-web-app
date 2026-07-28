import type { BatchItem, ConverterSettings } from "@/core/types";
import { Button } from "@/presentation/components/ui/Button";
import {
  DownloadIcon,
  PackageIcon,
  PlayIcon,
  RefreshIcon,
  StopIcon,
} from "@/presentation/components/ui/Icon";
import { CARD_SURFACE } from "@/presentation/components/ui/surface";
import { useBatchDownload } from "@/presentation/hooks/useBatchDownload";
import { isResettable, isStartable } from "@/presentation/store/converterStore";

export interface BatchActionsProps {
  items: BatchItem[];
  settings: ConverterSettings;
  isRunning: boolean;
  onStart: () => void;
  onCancel: () => void;
  onResetFinished: () => void;
}

export function BatchActions({
  items,
  settings,
  isRunning,
  onStart,
  onCancel,
  onResetFinished,
}: BatchActionsProps) {
  const { downloadBatch, isZipping, zipProgress } = useBatchDownload();

  const done = items.filter((i) => i.status === "done" && i.artifact);
  const hasPending = items.some(isStartable);
  const resettableCount = items.filter(isResettable).length;
  const downloadUsesZip = settings.generateLog || done.length > 1;

  const handleDownloadAll = async () => {
    await downloadBatch(items, settings);
  };

  return (
    <div
      className={`${CARD_SURFACE} flex flex-col gap-3 p-3 sm:flex-row sm:items-center`}
    >
      {isRunning ? (
        <Button
          variant="danger"
          onClick={onCancel}
          leading={<StopIcon />}
          className="w-full sm:w-auto"
        >
          Cancel batch
        </Button>
      ) : (
        <Button
          onClick={onStart}
          disabled={!hasPending}
          leading={<PlayIcon />}
          className="w-full sm:w-auto"
        >
          Start conversion
        </Button>
      )}
      {!isRunning && resettableCount > 0 && (
        <Button
          variant="secondary"
          onClick={onResetFinished}
          leading={<RefreshIcon />}
          className="w-full sm:w-auto"
        >
          {resettableCount > 1
            ? `Convert again (${resettableCount})`
            : "Convert again"}
        </Button>
      )}
      <Button
        variant="secondary"
        onClick={handleDownloadAll}
        disabled={done.length === 0 || isZipping}
        leading={downloadUsesZip ? <PackageIcon /> : <DownloadIcon />}
        className="w-full sm:w-auto"
      >
        {downloadUsesZip
          ? isZipping
            ? `Zipping... ${Math.round(zipProgress * 100)}%`
            : done.length > 1
              ? `Download ZIP (${done.length})`
              : "Download ZIP"
          : "Download"}
      </Button>
      <div className="text-center text-xs font-medium text-neutral-500 dark:text-neutral-400 sm:ml-auto sm:text-right">
        {items.length === 0
          ? "Idle"
          : `${done.length}/${items.length} complete`}
      </div>
    </div>
  );
}
