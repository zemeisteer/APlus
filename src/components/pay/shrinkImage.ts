/**
 * Phone photos of receipts are often 5–10 MB. Large images are redrawn in the browser at most 1800 px
 * on the long side as JPEG, which keeps every detail of a receipt readable and uploads quickly on mobile data.
 * Small files and anything the browser cannot decode are sent unchanged.
 */
export async function shrinkImage(file: File, maxSide = 1800, overBytes = 900_000): Promise<File> {
  if (file.size <= overBytes || !/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff"; // transparent PNG screenshots get a white background, not black
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}
