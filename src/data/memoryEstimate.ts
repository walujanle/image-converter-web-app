import {
  DECODE_MULTIPLIER_BY_MIME,
  DEFAULT_DECODE_MULTIPLIER,
  MEMORY_LIMITS,
  PEAK_COPY_FACTOR,
} from "@core/constants";

/**
 * Sniffs the container to pick a decode multiplier. Deliberately reads the same table
 * as `assertMemoryBudget()`, which sees the already-detected MIME instead: two code
 * paths applying the same budget must not be able to disagree about the numbers.
 */
async function detectFormatMultiplier(file: File): Promise<number> {
  const head = await file.slice(0, 12).arrayBuffer();
  const bytes = new Uint8Array(head);

  const multiplierFor = (mime: string): number =>
    DECODE_MULTIPLIER_BY_MIME[mime] ?? DEFAULT_DECODE_MULTIPLIER;

  if (bytes.length < 2) return DEFAULT_DECODE_MULTIPLIER;

  if (
    bytes.length >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return multiplierFor("image/png");
  }

  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return multiplierFor("image/jpeg");
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return multiplierFor("image/webp");
  }

  if (
    bytes.length >= 8 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    return multiplierFor("image/avif");
  }

  return DEFAULT_DECODE_MULTIPLIER;
}

export async function estimateMemoryUsage(file: File): Promise<{
  estimatedBytes: number;
  isSafe: boolean;
  recommendation: "normal" | "caution" | "reject";
}> {
  const fileSize = file.size;
  const multiplier = await detectFormatMultiplier(file);
  const estimatedDecodedSize = fileSize * multiplier;
  const estimatedPeakMemory = estimatedDecodedSize * PEAK_COPY_FACTOR;

  const isSafe = estimatedPeakMemory < MEMORY_LIMITS.MAX_SAFE_ARRAY_BUFFER_SIZE;
  const shouldWarn = fileSize > MEMORY_LIMITS.LARGE_FILE_WARNING_THRESHOLD;

  let recommendation: "normal" | "caution" | "reject";
  if (!isSafe) {
    recommendation = "reject";
  } else if (shouldWarn) {
    recommendation = "caution";
  } else {
    recommendation = "normal";
  }

  return {
    estimatedBytes: estimatedPeakMemory,
    isSafe,
    recommendation,
  };
}
