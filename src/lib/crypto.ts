import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { appSecret } from "./secrets";

/** AES-256-GCM with a key derived from APP_SECRET. Output: base64url "iv.tag.ciphertext". */
const key = (purpose: string) => Buffer.from(hkdfSync("sha256", appSecret(), "aplus", `aes:${purpose}`, 32));

export function encrypt(purpose: string, plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(purpose), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(purpose: string, box: string): string | null {
  try {
    const [iv, tag, ct] = box.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", key(purpose), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(ct), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
