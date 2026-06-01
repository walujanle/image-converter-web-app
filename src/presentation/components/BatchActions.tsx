import type { BatchItem, ConverterSettings } from "@core/types";
import { useBatchDownload } from "@presentation/hooks/useBatchDownload";
import { Button } from "./ui/Button";
import { DownloadIcon, PackageIcon, PlayIcon, StopIcon } from "./ui/Icon";

export interface BatchActionsProps {
  items: BatchItem[];
  settings: ConverterSettings;
  isRunning: boolean;
  onStart: () => void;
  onCancel: () => void;
}

export function BatchActions({
  items,
  settings,
  isRunning,
  onStart,
  onCancel,
}: BatchActionsProps) {
  const { downloadBatch, isZipping, zipProgress } = useBatchDownload();

  const done = items.filter((i) => i.status === "done" && i.artifact);
  const hasPending = items.some(
    (i) => i.status === "pending" || i.status === "failed",
  );
  const downloadUsesZip = settings.generateLog || done.length > 1;

  const handleDownloadAll = async () => {
    await downloadBatch(items, settings);
  };

  return (
    <div className="flex flex-col gap-3 rounded-3xl border border-white/80 bg-white/90 p-3 shadow-sm shadow-neutral-900/5 backdrop-blur-xl dark:border-white/10 dark:bg-neutral-950 sm:flex-row sm:items-center">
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
