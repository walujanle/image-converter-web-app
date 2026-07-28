export async function decodeImageDimensions(
  file: File,
): Promise<{ width: number; height: number } | null> {
  try {
    const { getImageDimensions } = await import(
      "@walujanle/image-converter-wasm"
    );
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const dotIndex = file.name.lastIndexOf(".");
    const ext = dotIndex > 0 ? file.name.slice(dotIndex + 1).toLowerCase() : "";
    return await getImageDimensions(bytes, ext);
  } catch {
    return null;
  }
}
