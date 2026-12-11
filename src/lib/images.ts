/** Checks a file's first bytes, so a renamed file cannot pass as an image. */
export function sniffImage(b: Uint8Array): "image/png" | "image/jpeg" | "image/gif" | "image/webp" | null {
  const eq = (sig: number[], off = 0) => sig.every((x, i) => b[off + i] === x);
  if (eq([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (eq([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (eq([0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (eq([0x52, 0x49, 0x46, 0x46]) && eq([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

/** Reads an uploaded image; null when it is missing, too big or not a real image. */
export async function readImage(file: FormDataEntryValue | null, maxBytes: number, allowGif = true) {
  if (!(file instanceof File) || file.size === 0 || file.size > maxBytes) return null;
  const data = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImage(data);
  if (!mime || (!allowGif && mime === "image/gif")) return null;
  return { data, mime, size: data.length };
}
