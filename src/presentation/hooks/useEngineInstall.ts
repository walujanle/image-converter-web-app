import { installAppCache } from "@data/appCache";
import { useEffect, useState } from "react";

export type EngineInstallPhase = "warming" | "ready" | "cached" | "failed";

export interface EngineInstallState {
  phase: EngineInstallPhase;
  title: string;
  message: string;
  visible: boolean;
}

const READY_HIDE_DELAY_MS = 5_000;
const FAILED_HIDE_DELAY_MS = 8_000;

/**
 * Deliberately longer than `WORKER_WARMUP_TIMEOUT_MS` in `workerClient`, so the worker
 * gets to time out and restart on its own terms before the UI gives up on it. If these
 * ever cross, the toast reports failure while a healthy restart is still in progress.
 */
const WARMUP_TIMEOUT_MS = 15_000;
const CACHE_TIMEOUT_MS = 15_000;

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (error) => {
        clearTimeout(timeout);
        reject(error);
      },
    );
  });
}

export function useEngineInstall(
  warmupEngine: () => Promise<void>,
): EngineInstallState {
  const [state, setState] = useState<EngineInstallState>({
    phase: "warming",
    title: "Preparing converter engine",
    message: "Loading the WASM engine in the background.",
    visible: true,
  });

  useEffect(() => {
    let cancelled = false;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;

    const clearHideTimer = () => {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = undefined;
      }
    };

    const hideAfter = (delayMs: number) => {
      clearHideTimer();
      hideTimer = setTimeout(() => {
        if (!cancelled) {
          setState((current) => ({ ...current, visible: false }));
        }
      }, delayMs);
    };

    const run = async () => {
      const cachePromise = withTimeout(
        installAppCache(),
        CACHE_TIMEOUT_MS,
        "App cache installation timed out",
      ).catch(() => null);

      try {
        await withTimeout(
          warmupEngine(),
          WARMUP_TIMEOUT_MS,
          "Converter engine warmup timed out",
        );
        if (cancelled) return;

        setState({
          phase: "ready",
          title: "Converter engine ready",
          message: "WASM is loaded and the first conversion can start faster.",
          visible: true,
        });
        hideAfter(READY_HIDE_DELAY_MS);

        cachePromise
          .then((cache) => {
            if (cancelled || !cache?.registered) return;

            setState({
              phase: "cached",
              title: "Converter engine installed",
              message: "Engine assets are cached for faster repeat visits.",
              visible: true,
            });
            hideAfter(READY_HIDE_DELAY_MS);
          })
          .catch(() => undefined);
      } catch {
        if (cancelled) return;
        setState({
          phase: "failed",
          title: "Converter engine will load on demand",
          message:
            "Background installation failed, but conversion can still initialize when used.",
          visible: true,
        });
        hideAfter(FAILED_HIDE_DELAY_MS);
      }
    };

    run();

    return () => {
      cancelled = true;
      clearHideTimer();
    };
  }, [warmupEngine]);

  return state;
}
