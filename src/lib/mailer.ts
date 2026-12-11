import "server-only";
import nodemailer from "nodemailer";

/**
 * Email goes out through any SMTP service (Gmail, Yandex, Mail.ru, SendGrid, Brevo…), set in the server's environment:
 * SMTP_HOST, SMTP_PORT (465 = SSL, 587 = STARTTLS), SMTP_USER, SMTP_PASS, SMTP_FROM.
 * Without SMTP_HOST, development prints messages to the server console; production refuses to pretend.
 */
export const mailConfigured = () => !!process.env.SMTP_HOST;

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 587);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transport;
}

export async function sendMail(m: { to: string; subject: string; text: string; html?: string }): Promise<boolean> {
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
    await getTransport().sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, ...m });
    return true;
  } catch (e) {
    console.error("sendMail failed", e);
    return false;
  }
}
