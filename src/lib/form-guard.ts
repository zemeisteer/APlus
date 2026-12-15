import "server-only";
import { timingSafeEqual } from "node:crypto";
import { hmac } from "./secrets";

/** Public forms carry a signed "page opened at" time. Bots post instantly or replay forms without one. */
export const MIN_FILL_MS = 3_000;
const MAX_AGE_MS = 24 * 3600_000;

export function formStamp(now = Date.now()): string {
  return `${now}.${hmac("form-time", String(now))}`;
}

/** "ok", "fast" (posted sooner than a person could) or "bad" (missing, forged or older than a day). */
export function checkStamp(v: unknown, now = Date.now()): "ok" | "fast" | "bad" {
  const [ts, sig] = String(v ?? "").split(".");
  const at = Number(ts);
  if (!ts || !sig || !Number.isFinite(at)) return "bad";
  const want = Buffer.from(hmac("form-time", ts));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return "bad";
  if (now - at > MAX_AGE_MS || at > now + 60_000) return "bad";
  return now - at < MIN_FILL_MS ? "fast" : "ok";
}

/** Links are the payload of nearly all form spam; names and notes never need them. */
export const hasLink = (s: string) => /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|ru|io|xyz|top|info|uz)\b)/i.test(s);
