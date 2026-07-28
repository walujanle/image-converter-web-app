/**
 * `INVALID_CHARS` matches control characters on purpose: stripping them is what makes a
 * filename safe to hand to a download anchor, so the rule that warns about them is
 * disabled for this file.
 */
// biome-ignore-all lint/suspicious/noControlCharactersInRegex: filename sanitization
import { FORMAT_EXTENSION, MAX_FILENAME_LENGTH } from "@core/constants";
import type { ConverterSettings, OutputFormat } from "@core/types";

const INVALID_CHARS = /[\u0000-\u001f\u007f<>:"/\\|?*]+/g;

export function sanitizeFilename(input: string): string {
  const trimmed = input.trim();
  const withoutTraversal = trimmed.replace(/\.{2,}/g, ".");
  const noInvalid = withoutTraversal.replace(INVALID_CHARS, "_");
  const collapsed = noInvalid.replace(/\s+/g, " ").trim();
  const noLeadingDot = collapsed.replace(/^\.+/, "");
  return noLeadingDot.slice(0, MAX_FILENAME_LENGTH) || "file";
}

export function sanitizePrefix(input: string): string {
  if (!input) return "";
  return sanitizeFilename(input).replace(/[\s.]+$/, "");
}

export function splitBaseAndExt(name: string): {
  base: string;
  ext: string;
} {
  const cleaned = sanitizeFilename(name);
  const dot = cleaned.lastIndexOf(".");
  if (dot <= 0) {
    return { base: cleaned, ext: "" };
  }
  return { base: cleaned.slice(0, dot), ext: cleaned.slice(dot + 1) };
}

export function applyFindReplace(
  name: string,
  find: string,
  replace: string,
  caseSensitive: boolean,
): string {
  if (!find) return name;
  const safeReplace = sanitizeFilename(replace);
  if (caseSensitive) {
    return name.split(find).join(safeReplace);
  }
  const lowerName = name.toLowerCase();
  const lowerFind = find.toLowerCase();
  if (!lowerName.includes(lowerFind)) return name;
  let out = "";
  let idx = 0;
  while (idx < name.length) {
    if (lowerName.startsWith(lowerFind, idx)) {
      out += safeReplace;
      idx += lowerFind.length;
      continue;
    }
    out += name[idx];
    idx += 1;
  }
  return out;
}

function getSmartSuffix(
  width: number,
  height: number,
  quality: number,
  format: OutputFormat,
): string {
  const shortSide = Math.min(width, height);
  if (format === "png") {
    return `-${shortSide}p`;
  }
  return `-${shortSide}p-${Math.round(quality * 100)}q`;
}

export function buildOutputName(
  originalName: string,
  settings: ConverterSettings,
  format: OutputFormat,
  width?: number,
  height?: number,
): string {
  const { base } = splitBaseAndExt(originalName);
  const replaced = applyFindReplace(
    base,
    settings.findText,
    settings.replaceText,
    settings.findReplaceCaseSensitive,
  );
  const prefix = sanitizePrefix(settings.prefix);
  let combined = prefix ? `${prefix}${replaced}` : replaced;
  if (settings.autoSuffix && width && height && width > 0 && height > 0) {
    combined += getSmartSuffix(width, height, settings.quality, format);
  }
  const safeBase = sanitizeFilename(combined);
  const ext = FORMAT_EXTENSION[format];
  return `${safeBase}.${ext}`;
}

export function ensureUniqueName(desired: string, taken: Set<string>): string {
  if (!taken.has(desired)) {
    taken.add(desired);
    return desired;
  }
  const { base, ext } = splitBaseAndExt(desired);
  let counter = 1;
  while (counter < 10_000) {
    const candidate = ext
      ? `${base} (${counter}).${ext}`
      : `${base} (${counter})`;
    if (!taken.has(candidate)) {
      taken.add(candidate);
      return candidate;
    }
    counter += 1;
  }
  const fallback = `${base}-${crypto.randomUUID()}.${ext}`;
  taken.add(fallback);
  return fallback;
}
