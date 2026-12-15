import { db } from "./db";
import { decrypt, encrypt } from "./crypto";

/**
 * Integration keys that may be set from the admin panel (Settings → Integrations → Keys).
 * Stored AES-256-GCM encrypted (key from APP_SECRET), never sent back to a browser: the panel shows only
 * the last 4 characters. A value saved in the panel wins over the server environment variable of the same
 * name; clearing it falls back to the environment. APP_SECRET and DATABASE_URL are never stored here.
 */
export const KEY_GROUPS = {
  ai: ["ANTHROPIC_API_KEY", "AI_MODEL"],
  click: ["CLICK_SERVICE_ID", "CLICK_MERCHANT_ID", "CLICK_SECRET_KEY"],
  payme: ["PAYME_MERCHANT_ID", "PAYME_KEY"],
  telegram: ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"],
  smtp: ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"],
  desmos: ["DESMOS_API_KEY"],
} as const;
export type KeyName = (typeof KEY_GROUPS)[keyof typeof KEY_GROUPS][number];
export const KEY_NAMES = Object.values(KEY_GROUPS).flat() as KeyName[];
/** Not secret: shown in full in the panel. */
export const PLAIN_KEYS: readonly KeyName[] = ["AI_MODEL", "SMTP_HOST", "SMTP_PORT", "SMTP_FROM", "CLICK_SERVICE_ID", "CLICK_MERCHANT_ID", "PAYME_MERCHANT_ID", "TELEGRAM_CHAT_ID"];

export const isKeyName = (v: unknown): v is KeyName => typeof v === "string" && (KEY_NAMES as string[]).includes(v);

/** What the panel may show about a value: plain settings in full, secrets as "••••abcd". */
export function maskKey(name: KeyName, value: string): string {
  if (PLAIN_KEYS.includes(name)) return value;
  return value.length <= 8 ? "••••" : `••••${value.slice(-4)}`;
}

/** Trims and checks a value typed into the panel. Returns null when it is not acceptable. */
export function cleanKey(name: KeyName, raw: string): string | null {
  const v = raw.trim();
  if (!v || v.length > 2000 || /[\r\n\0]/.test(v)) return null;
  if (name === "SMTP_PORT" && !/^\d{2,5}$/.test(v)) return null;
  return v;
}

const PURPOSE = "integration-key";
export const sealKey = (name: KeyName, value: string) => encrypt(`${PURPOSE}:${name}`, value);
export const openKey = (name: KeyName, box: string) => decrypt(`${PURPOSE}:${name}`, box);

/* In-memory copy of the decrypted panel values, shared by every bundle of this server process. */
type Cache = { at: number; values: Map<string, string>; loading: Promise<void> | null };
const g = globalThis as unknown as { __aplusKeys?: Cache };
const cache = (): Cache => (g.__aplusKeys ??= { at: 0, values: new Map(), loading: null });
const TTL = 30_000;

/** Reloads panel values from the database (at most every 30 s unless forced). */
export async function loadKeys(force = false): Promise<void> {
  const c = cache();
  if (!force && Date.now() - c.at < TTL) return;
  if (c.loading && !force) return c.loading;
  c.loading = (async () => {
    try {
      const rows = await db.integrationKey.findMany();
      const m = new Map<string, string>();
      for (const r of rows) {
        if (!isKeyName(r.name)) continue;
        const v = openKey(r.name, r.value);
        if (v !== null) m.set(r.name, v);
      }
      c.values = m;
      c.at = Date.now();
    } catch {
      // Database not reachable: keep the last known values and the environment.
    } finally {
      c.loading = null;
    }
  })();
  return c.loading;
}

/** Current value: the panel's if set, else the environment variable. Call `loadKeys()` first in async code. */
export function key(name: KeyName): string {
  const c = cache();
  if (Date.now() - c.at >= TTL && !c.loading) void loadKeys();
  return c.values.get(name) ?? process.env[name] ?? "";
}

/** Where the value currently comes from, for the panel. */
export function keySource(name: KeyName): "panel" | "env" | "none" {
  if (cache().values.has(name)) return "panel";
  return process.env[name] ? "env" : "none";
}
