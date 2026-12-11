import "server-only";

/**
 * Payment providers switch on when their keys are set in the server environment. Nothing here ever reaches the browser.
 *   Click: CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY
 *   Payme: PAYME_MERCHANT_ID, PAYME_KEY (PAYME_TEST=true uses the test checkout and test key)
 */
export const clickEnabled = () => !!(process.env.CLICK_SERVICE_ID && process.env.CLICK_MERCHANT_ID && process.env.CLICK_SECRET_KEY);
export const paymeEnabled = () => !!(process.env.PAYME_MERCHANT_ID && process.env.PAYME_KEY);
export const PAYME_ACCOUNT = process.env.PAYME_ACCOUNT_FIELD || "order_id";

export type Method = "CARD" | "CLICK" | "PAYME";

export function enabledMethods(s: { payCard: string }): Method[] {
  const m: Method[] = [];
  if (clickEnabled()) m.push("CLICK");
  if (paymeEnabled()) m.push("PAYME");
  if (s.payCard.replace(/\D/g, "").length >= 16) m.push("CARD");
  return m;
}

export function clickUrl(p: { number: number; amount: number }, returnUrl: string) {
  const q = new URLSearchParams({
    service_id: process.env.CLICK_SERVICE_ID!,
    merchant_id: process.env.CLICK_MERCHANT_ID!,
    amount: p.amount.toFixed(2),
    transaction_param: String(p.number),
    return_url: returnUrl,
  });
  return `https://my.click.uz/services/pay?${q}`;
}

export function paymeUrl(p: { number: number; amount: number }, returnUrl: string, lang: string) {
  const params = [`m=${process.env.PAYME_MERCHANT_ID}`, `ac.${PAYME_ACCOUNT}=${p.number}`, `a=${p.amount * 100}`, `c=${returnUrl}`, `l=${lang === "en" ? "en" : lang === "ru" ? "ru" : "uz"}`].join(";");
  const host = process.env.PAYME_TEST === "true" ? "https://checkout.test.paycom.uz" : "https://checkout.paycom.uz";
  return `${host}/${Buffer.from(params).toString("base64")}`;
}

/** Card number shown in groups of four. */
export const formatCard = (s: string) => s.replace(/\D/g, "").replace(/(\d{4})(?=\d)/g, "$1 ");
