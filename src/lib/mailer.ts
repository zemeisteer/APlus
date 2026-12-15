import "server-only";
import nodemailer from "nodemailer";
import { key, loadKeys } from "@/lib/keys";

/**
 * Email goes out through any SMTP service (Gmail, Yandex, Mail.ru, SendGrid, Brevo…), set in the server's environment:
 * SMTP_HOST, SMTP_PORT (465 = SSL, 587 = STARTTLS), SMTP_USER, SMTP_PASS, SMTP_FROM.
 * Without SMTP_HOST, development prints messages to the server console; production refuses to pretend.
 */
export const mailConfigured = () => !!key("SMTP_HOST");

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
let transportFor = "";
function getTransport() {
  const sig = [key("SMTP_HOST"), key("SMTP_PORT"), key("SMTP_USER"), key("SMTP_PASS")].join("\u0000");
  if (!transport || transportFor !== sig) {
    transportFor = sig;
    const port = Number(key("SMTP_PORT") || 587);
    transport = nodemailer.createTransport({
      host: key("SMTP_HOST"),
      port,
      secure: port === 465,
      auth: key("SMTP_USER") ? { user: key("SMTP_USER"), pass: key("SMTP_PASS") } : undefined,
    });
  }
  return transport;
}

export async function sendMail(m: { to: string; subject: string; text: string; html?: string }): Promise<boolean> {
  await loadKeys();
  if (!mailConfigured()) {
    // For automated tests only: pretend to send and log no message body.
    if (process.env.MAIL_LOG_ONLY === "true") {
      console.log(`[mail:log-only] to=${m.to} subject=${m.subject}`);
      return true;
    }
    if (process.env.NODE_ENV !== "production") {
      console.log(`[mail:dev] to=${m.to} subject=${m.subject}\n${m.text}`);
      return true;
    }
    console.error("Email is not configured (SMTP_HOST missing)");
    return false;
  }
  try {
    await getTransport().sendMail({ from: key("SMTP_FROM") || key("SMTP_USER"), ...m });
    return true;
  } catch (e) {
    console.error("sendMail failed", e);
    return false;
  }
}
