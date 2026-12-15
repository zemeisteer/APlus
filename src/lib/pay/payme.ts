import "server-only";
import { timingSafeEqual } from "node:crypto";
import { db } from "../db";
import { markPaid } from "./paid";
import { PAYME_ACCOUNT } from "./config";
import { key } from "@/lib/keys";

/** Payme Merchant API (JSON-RPC 2.0). Amounts are in tiyin, times in ms. */
export const TIMEOUT_MS = 12 * 3600_000;

export const PE = {
  AUTH: -32504, PARSE: -32700, RPC: -32600, METHOD: -32601,
  AMOUNT: -31001, TX_NOT_FOUND: -31003, CANT_CANCEL: -31007, CANT_PERFORM: -31008, ORDER: -31050, ORDER_BUSY: -31051,
} as const;

const MSG: Record<number, { uz: string; ru: string; en: string }> = {
  [PE.AUTH]: { uz: "Ruxsat yo‘q", ru: "Недостаточно привилегий", en: "Insufficient privileges" },
  [PE.PARSE]: { uz: "JSON xato", ru: "Ошибка разбора JSON", en: "Parse error" },
  [PE.RPC]: { uz: "So‘rov xato", ru: "Неверный запрос", en: "Invalid request" },
  [PE.METHOD]: { uz: "Metod topilmadi", ru: "Метод не найден", en: "Method not found" },
  [PE.AMOUNT]: { uz: "Summa noto‘g‘ri", ru: "Неверная сумма", en: "Incorrect amount" },
  [PE.TX_NOT_FOUND]: { uz: "Tranzaksiya topilmadi", ru: "Транзакция не найдена", en: "Transaction not found" },
  [PE.CANT_CANCEL]: { uz: "Bekor qilib bo‘lmaydi", ru: "Невозможно отменить транзакцию", en: "Unable to cancel" },
  [PE.CANT_PERFORM]: { uz: "Bajarib bo‘lmaydi", ru: "Невозможно выполнить операцию", en: "Unable to perform" },
  [PE.ORDER]: { uz: "Buyurtma topilmadi", ru: "Заказ не найден", en: "Order not found" },
  [PE.ORDER_BUSY]: { uz: "Buyurtma boshqa to‘lovda", ru: "Заказ ожидает другую оплату", en: "Order is awaiting another payment" },
};

class RpcError extends Error {
  constructor(public code: number, public data?: string) { super(String(code)); }
}

export function paymeAuthOk(header: string | null) {
  if (!header?.startsWith("Basic ")) return false;
  const want = Buffer.from(`Paycom:${key("PAYME_KEY") || ""}`);
  const got = Buffer.from(Buffer.from(header.slice(6), "base64").toString());
  return want.length === got.length && timingSafeEqual(want, got) && !!key("PAYME_KEY");
}

type Params = { id?: string; time?: number; amount?: number; account?: Record<string, unknown>; reason?: number; from?: number; to?: number };

async function order(account: Params["account"], amount: number | undefined) {
  const n = Number(account?.[PAYME_ACCOUNT]);
  const p = Number.isInteger(n) && n > 0 ? await db.payment.findUnique({ where: { number: n } }) : null;
  if (!p || p.method !== "PAYME" || p.status !== "PENDING") throw new RpcError(PE.ORDER, PAYME_ACCOUNT);
  if (typeof amount !== "number" || amount !== p.amount * 100) throw new RpcError(PE.AMOUNT);
  return p;
}

const N = (b: bigint) => Number(b);
const txView = (t: { id: string; createTime: bigint; performTime: bigint; cancelTime: bigint; state: number; reason: number | null }) => ({
  create_time: N(t.createTime), perform_time: N(t.performTime), cancel_time: N(t.cancelTime), transaction: t.id, state: t.state, reason: t.reason,
});

async function cancelTx(id: string, state: number, reason: number) {
  const now = BigInt(Date.now());
  return db.paymeTx.update({ where: { id }, data: { state, reason, cancelTime: now } });
}

type Ctx = { paid: string[] };

const methods: Record<string, (p: Params, ctx: Ctx) => Promise<unknown>> = {
  async CheckPerformTransaction(p) {
    const o = await order(p.account, p.amount);
    if (await db.paymeTx.findFirst({ where: { paymentId: o.id, state: 1 } })) throw new RpcError(PE.ORDER_BUSY);
    return { allow: true };
  },

  async CreateTransaction(p) {
    if (!p.id || typeof p.time !== "number") throw new RpcError(PE.RPC);
    const existing = await db.paymeTx.findUnique({ where: { id: p.id } });
    if (existing) {
      if (existing.state !== 1) throw new RpcError(PE.CANT_PERFORM);
      if (Date.now() - N(existing.createTime) > TIMEOUT_MS) {
        await cancelTx(existing.id, -1, 4);
        throw new RpcError(PE.CANT_PERFORM);
      }
      return { create_time: N(existing.createTime), transaction: existing.id, state: 1 };
    }
    const o = await order(p.account, p.amount);
    if (await db.paymeTx.findFirst({ where: { paymentId: o.id, state: 1 } })) throw new RpcError(PE.ORDER_BUSY);
    const t = await db.paymeTx.create({
      data: { id: p.id, paymentId: o.id, state: 1, amount: BigInt(p.amount!), time: BigInt(p.time), createTime: BigInt(Date.now()) },
    });
    return { create_time: N(t.createTime), transaction: t.id, state: 1 };
  },

  async PerformTransaction(p, ctx) {
    const t = p.id ? await db.paymeTx.findUnique({ where: { id: p.id } }) : null;
    if (!t) throw new RpcError(PE.TX_NOT_FOUND);
    if (t.state === 2) return { transaction: t.id, perform_time: N(t.performTime), state: 2 };
    if (t.state !== 1) throw new RpcError(PE.CANT_PERFORM);
    if (Date.now() - N(t.createTime) > TIMEOUT_MS) {
      await cancelTx(t.id, -1, 4);
      throw new RpcError(PE.CANT_PERFORM);
    }
    const now = BigInt(Date.now());
    const done = await db.$transaction(async (tx) => {
      const ok = await markPaid(tx, t.paymentId);
      if (!ok) return null;
      return tx.paymeTx.update({ where: { id: t.id }, data: { state: 2, performTime: now } });
    });
    if (!done) throw new RpcError(PE.CANT_PERFORM);
    ctx.paid.push(t.paymentId);
    return { transaction: done.id, perform_time: N(done.performTime), state: 2 };
  },

  async CancelTransaction(p) {
    const t = p.id ? await db.paymeTx.findUnique({ where: { id: p.id } }) : null;
    if (!t) throw new RpcError(PE.TX_NOT_FOUND);
    if (t.state < 0) return { transaction: t.id, cancel_time: N(t.cancelTime), state: t.state };
    const reason = typeof p.reason === "number" ? p.reason : 0;
    if (t.state === 1) {
      const c = await cancelTx(t.id, -1, reason);
      return { transaction: c.id, cancel_time: N(c.cancelTime), state: -1 };
    }
    // Performed: a refund. The payment is marked refunded so staff can see it.
    const c = await db.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: t.paymentId }, data: { status: "REFUNDED" } });
      return tx.paymeTx.update({ where: { id: t.id }, data: { state: -2, reason, cancelTime: BigInt(Date.now()) } });
    });
    return { transaction: c.id, cancel_time: N(c.cancelTime), state: -2 };
  },

  async CheckTransaction(p) {
    const t = p.id ? await db.paymeTx.findUnique({ where: { id: p.id } }) : null;
    if (!t) throw new RpcError(PE.TX_NOT_FOUND);
    return txView(t);
  },

  async GetStatement(p) {
    if (typeof p.from !== "number" || typeof p.to !== "number") throw new RpcError(PE.RPC);
    const txs = await db.paymeTx.findMany({
      where: { time: { gte: BigInt(p.from), lte: BigInt(p.to) } },
      orderBy: { time: "asc" },
      include: { payment: { select: { number: true } } },
    });
    return {
      transactions: txs.map((t) => ({
        id: t.id, time: N(t.time), amount: N(t.amount), account: { [PAYME_ACCOUNT]: String(t.payment.number) },
        ...txView(t), receivers: null,
      })),
    };
  },
};

export async function handlePayme(body: unknown, auth: string | null): Promise<{ response: object; paid: string[] }> {
  const ctx: Ctx = { paid: [] };
  const req = (body ?? {}) as { id?: unknown; method?: string; params?: Params };
  const id = req.id ?? null;
  const err = (code: number, data?: string) => ({ response: { jsonrpc: "2.0", id, error: { code, message: MSG[code] ?? MSG[PE.RPC], ...(data ? { data } : {}) } }, paid: [] });
  if (!paymeAuthOk(auth)) return err(PE.AUTH);
  if (!req.method || typeof req.params !== "object" || req.params === null) return err(PE.RPC);
  const fn = methods[req.method];
  if (!fn) return err(PE.METHOD);
  try {
    const result = await fn(req.params, ctx);
    return { response: { jsonrpc: "2.0", id, result }, paid: ctx.paid };
  } catch (e) {
    if (e instanceof RpcError) return err(e.code, e.data);
    console.error("payme", e);
    return err(PE.CANT_PERFORM);
  }
}
