import { createHmac } from "node:crypto";

/**
 * APP_SECRET signs and protects everything the server must not let anyone forge: email-code hashes,
 * 2FA secrets (encrypted with a key derived from it) and "remember this device" cookies.
 * There is no default in code: a missing, short or placeholder secret stops the server (except under Vitest).
 */
const TEMPLATE = /^(change[-_ ]?me|generate|replace[-_ ]?with|your[-_ ]|example|secret$|password$)/i;

export function secretProblem(v: string | undefined): string | null {
  const s = (v ?? "").trim();
  if (!s) return "is not set";
  if (s.length < 32) return "is shorter than 32 characters";
  if (TEMPLATE.test(s) || /change[-_ ]?me/i.test(s)) return "is still a template value";
  return null;
}

let checked: string | null = null;

export function appSecret(): string {
  if (checked) return checked;
  const v = process.env.APP_SECRET;
  const p = secretProblem(v);
  if (p) {
    if (process.env.VITEST) return "vitest-only-secret-0123456789abcdef0123456789";
    throw new Error(`APP_SECRET ${p}. Generate one with: openssl rand -hex 32`);
  }
  checked = v!.trim();
  return checked;
}

/** HMAC-SHA256 keyed with APP_SECRET and a purpose label, hex. */
export const hmac = (purpose: string, data: string) => createHmac("sha256", `${purpose}:${appSecret()}`).update(data).digest("hex");
