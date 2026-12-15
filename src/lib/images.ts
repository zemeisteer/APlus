import sharp from "sharp";

/** Checks a file's first bytes, so a renamed file cannot pass as an image. */
export function sniffImage(b: Uint8Array): "image/png" | "image/jpeg" | "image/gif" | "image/webp" | null {
  const eq = (sig: number[], off = 0) => sig.every((x, i) => b[off + i] === x);
  if (eq([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (eq([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (eq([0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (eq([0x52, 0x49, 0x46, 0x46]) && eq([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

const MAX_SIDE = 2400;
const MAX_PIXELS = 40_000_000; // refuses "decompression bombs": small files that expand to huge pictures

/**
 * Decodes and re-encodes an image as WebP. Whatever else the upload carried (hidden data after the picture,
 * EXIF with GPS location, polyglot tricks) does not survive: only the decoded pixels are written back.
 */
export async function reencodeImage(data: Uint8Array, animated = false): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const out = await sharp(data, { animated, limitInputPixels: MAX_PIXELS, failOn: "error" })
      .rotate() // apply the EXIF orientation before the metadata is dropped
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    const copy = new Uint8Array(new ArrayBuffer(out.length));
    copy.set(out);
    return copy;
  } catch {
    return null;
  }
}

/** Reads an uploaded image; null when it is missing, too big or not a real image. Always stored as WebP. */
export async function readImage(file: FormDataEntryValue | null, maxBytes: number, allowGif = true) {
  if (!(file instanceof File) || file.size === 0 || file.size > maxBytes) return null;
  const raw = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImage(raw);
  if (!mime || (!allowGif && mime === "image/gif")) return null;
  const data = await reencodeImage(raw, mime === "image/gif");
  if (!data) return null;
  return { data, mime: "image/webp" as const, size: data.length };
}
