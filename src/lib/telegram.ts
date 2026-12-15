import "server-only";
import { key, loadKeys } from "@/lib/keys";

/**
 * Sends a message to the staff Telegram chat(s). Set on the server:
 *   TELEGRAM_BOT_TOKEN  from @BotFather
 *   TELEGRAM_CHAT_ID    one or more chat ids, comma-separated (a group id starts with -100)
 * Never throws and never blocks longer than 5 seconds: a slow Telegram must not break the website.
 */
export const telegramConfigured = () => !!(key("TELEGRAM_BOT_TOKEN") && key("TELEGRAM_CHAT_ID"));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function notifyStaff(lines: (string | [string, string])[]): Promise<void> {
  await loadKeys();
  if (!telegramConfigured()) return;
  const text = lines.map((l) => (Array.isArray(l) ? `<b>${esc(l[0])}:</b> ${esc(l[1])}` : `<b>${esc(l)}</b>`)).join("\n");
  const ids = key("TELEGRAM_CHAT_ID").split(",").map((x) => x.trim()).filter(Boolean);
  await Promise.all(
    ids.map(async (chat_id) => {
      try {
        const r = await fetch(`https://api.telegram.org/bot${key("TELEGRAM_BOT_TOKEN")}/sendMessage`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id, text, parse_mode: "HTML", disable_web_page_preview: true }),
          signal: AbortSignal.timeout(5000),
        });
        if (!r.ok) console.error("telegram", r.status, (await r.text()).slice(0, 200));
      } catch (e) {
        console.error("telegram failed", (e as Error).message);
      }
    }),
  );
}

export const siteUrl = () => (process.env.SITE_URL || "").replace(/\/$/, "");
