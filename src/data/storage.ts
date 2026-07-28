import { logger } from "@/utils/logger";

export interface StorageAdapter<T> {
  read(): T | null;
  write(value: T): boolean;
  clear(): void;
}

export function createJsonStorage<T>(
  key: string,
  validate: (value: unknown) => T,
): StorageAdapter<T> {
  return {
    read(): T | null {
      try {
        const raw = localStorage.getItem(key);
        if (raw === null) return null;
        return validate(JSON.parse(raw));
      } catch (err) {
        logger.warn("Stored JSON could not be read", {
          storageKey: key,
          errorName: err instanceof Error ? err.name : "UnknownError",
        });
        return null;
      }
    },
    write(value: T): boolean {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (err) {
        logger.warn("Value could not be persisted", {
          storageKey: key,
          errorName: err instanceof Error ? err.name : "UnknownError",
        });
        return false;
      }
    },
    clear(): void {
      try {
        localStorage.removeItem(key);
      } catch {
        return;
      }
    },
  };
}
