import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { reencodeImage, sniffImage } from "./images";

describe("reencodeImage", () => {
  it("turns a JPEG with EXIF and trailing data into a clean WebP", async () => {
    const jpg = await sharp({ create: { width: 40, height: 20, channels: 3, background: "#123456" } })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Copyright: "secret-gps-here" } } })
      .toBuffer();
    const evil = Buffer.concat([jpg, Buffer.from("<script>alert(1)</script>")]);
    const out = await reencodeImage(evil);
    expect(out).not.toBeNull();
    expect(sniffImage(out!)).toBe("image/webp");
    const text = Buffer.from(out!).toString("latin1");
    expect(text).not.toContain("<script>");
    expect(text).not.toContain("secret-gps-here");
    const meta = await sharp(out!).metadata();
    expect([meta.width, meta.height]).toEqual([40, 20]);
  });
  it("shrinks very large pictures and rejects broken ones", async () => {
    const big = await sharp({ create: { width: 5000, height: 1000, channels: 3, background: "#fff" } }).png().toBuffer();
    expect((await sharp((await reencodeImage(big))!).metadata()).width).toBe(2400);
    expect(await reencodeImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]))).toBeNull();
  });
});
