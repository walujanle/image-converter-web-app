import { PackageIcon } from "@/presentation/components/ui/Icon";
import type { EngineInstallState } from "@/presentation/hooks/useEngineInstall";

export interface EngineInstallToastProps {
  state: EngineInstallState;
}

export function EngineInstallToast({ state }: EngineInstallToastProps) {
  if (!state.visible) return null;

  const isWarming = state.phase === "warming";
  const isFailed = state.phase === "failed";

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 right-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] items-start gap-3 rounded-2xl border border-white/80 bg-white/95 p-4 shadow-xl shadow-neutral-900/10 backdrop-blur-xl dark:border-white/10 dark:bg-neutral-950/95 dark:shadow-black/40"
    >
      <span
        className={[
          "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
          isFailed
            ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
            : "bg-blue-50 text-accent dark:bg-blue-950/40 dark:text-blue-300",
          isWarming ? "animate-pulse" : "",
        ].join(" ")}
      >
        <PackageIcon />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-neutral-950 dark:text-neutral-50">
          {state.title}
        </p>
        <p className="mt-1 text-xs leading-5 text-neutral-500 dark:text-neutral-400">
          {state.message}
        </p>
      </div>
    </div>
  );
}
