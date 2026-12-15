import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "../db";
import { markPaid } from "./paid";
import { key } from "@/lib/keys";

/**
 * Click SHOP API (Prepare / Complete). Click POSTs form fields; we answer JSON.
 * sign_string = md5(click_trans_id + service_id + SECRET_KEY + merchant_trans_id + [merchant_prepare_id] + amount + action + sign_time)
 */
export const CLICK = {
  OK: 0, SIGN: -1, AMOUNT: -2, ACTION: -3, ALREADY_PAID: -4, NOT_FOUND: -5, TX_NOT_FOUND: -6, UPDATE_FAILED: -7, BAD_REQUEST: -8, CANCELLED: -9,
} as const;

const NOTES: Record<number, string> = {
  0: "Success", [-1]: "SIGN CHECK FAILED", [-2]: "Incorrect parameter amount", [-3]: "Action not found", [-4]: "Already paid",
  [-5]: "Order not found", [-6]: "Transaction does not exist", [-7]: "Failed to update", [-8]: "Error in request from click", [-9]: "Transaction cancelled",
};

export type ClickParams = Record<string, string>;

export function clickSign(p: ClickParams, secret: string, withPrepare: boolean) {
  const raw = p.click_trans_id + p.service_id + secret + p.merchant_trans_id + (withPrepare ? p.merchant_prepare_id ?? "" : "") + p.amount + p.action + p.sign_time;
  return createHash("md5").update(raw).digest("hex");
}

function signOk(p: ClickParams, withPrepare: boolean) {
  const want = Buffer.from(clickSign(p, key("CLICK_SECRET_KEY") || "", withPrepare));
  const got = Buffer.from(String(p.sign_string || "").toLowerCase());
  return want.length === got.length && timingSafeEqual(want, got);
}

const reply = (p: ClickParams, error: number, extra: Record<string, unknown> = {}) => ({
  click_trans_id: Number(p.click_trans_id) || p.click_trans_id,
  merchant_trans_id: p.merchant_trans_id,
  ...extra,
  error,
  error_note: NOTES[error] ?? "Error",
});

async function findPayment(p: ClickParams) {
  const n = Number(p.merchant_trans_id);
  return Number.isInteger(n) && n > 0 ? db.payment.findUnique({ where: { number: n } }) : null;
}

const amountOk = (p: ClickParams, amount: number) => Math.abs(Number(p.amount) - amount) < 0.01;

export async function clickPrepare(p: ClickParams) {
  const required = ["click_trans_id", "service_id", "merchant_trans_id", "amount", "action", "sign_time", "sign_string"];
  if (required.some((k) => !p[k])) return reply(p, CLICK.BAD_REQUEST);
  if (!signOk(p, false)) return reply(p, CLICK.SIGN);
  if (p.action !== "0") return reply(p, CLICK.ACTION);
  if (p.service_id !== key("CLICK_SERVICE_ID")) return reply(p, CLICK.BAD_REQUEST);
  const pay = await findPayment(p);
  if (!pay || pay.method !== "CLICK") return reply(p, CLICK.NOT_FOUND);
  if (pay.status === "PAID") return reply(p, CLICK.ALREADY_PAID);
  if (pay.status !== "PENDING") return reply(p, CLICK.CANCELLED);
  if (!amountOk(p, pay.amount)) return reply(p, CLICK.AMOUNT);
  await db.payment.update({ where: { id: pay.id }, data: { clickTransId: p.click_trans_id, clickPaydocId: p.click_paydoc_id || null } });
  return reply(p, CLICK.OK, { merchant_prepare_id: pay.number });
}

export async function clickComplete(p: ClickParams) {
  const required = ["click_trans_id", "service_id", "merchant_trans_id", "merchant_prepare_id", "amount", "action", "sign_time", "sign_string"];
  if (required.some((k) => !p[k])) return reply(p, CLICK.BAD_REQUEST);
  if (!signOk(p, true)) return reply(p, CLICK.SIGN);
  if (p.action !== "1") return reply(p, CLICK.ACTION);
  const pay = await findPayment(p);
  if (!pay || pay.method !== "CLICK") return reply(p, CLICK.NOT_FOUND);
  if (String(pay.number) !== String(p.merchant_prepare_id) || pay.clickTransId !== p.click_trans_id) return reply(p, CLICK.TX_NOT_FOUND);
  if (pay.status === "PAID") return reply(p, CLICK.ALREADY_PAID, { merchant_confirm_id: pay.number });
  if (pay.status !== "PENDING") return reply(p, CLICK.CANCELLED);
  if (!amountOk(p, pay.amount)) return reply(p, CLICK.AMOUNT);
  // Click reports a failed payment with a negative "error": the order stays open for another try.
  if (Number(p.error) < 0) {
    await db.payment.update({ where: { id: pay.id }, data: { clickTransId: null } });
    return reply(p, CLICK.CANCELLED);
  }
  const changed = await markPaid(db, pay.id);
  if (!changed) {
    const now = await db.payment.findUnique({ where: { id: pay.id } });
    if (now?.status !== "PAID") return reply(p, CLICK.UPDATE_FAILED);
  }
  return { ...reply(p, CLICK.OK, { merchant_confirm_id: pay.number }), _paid: changed ? pay.id : null };
}
