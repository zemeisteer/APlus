import { after } from "next/server";
import { paymeEnabled } from "@/lib/pay/config";
import { handlePayme } from "@/lib/pay/payme";
import { announcePayment, emailPaymentResult } from "@/lib/pay/paid";
import { loadKeys } from "@/lib/keys";

// Payme expects HTTP 200 with a JSON-RPC body, errors included.
export async function POST(req: Request) {
  await loadKeys();
  if (!paymeEnabled()) return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32504, message: "Payme is not configured" } });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: { uz: "JSON xato", ru: "Ошибка разбора JSON", en: "Parse error" } } });
  }
  const { response, paid } = await handlePayme(body, req.headers.get("authorization"));
  for (const id of paid) after(async () => { await announcePayment(id, "✅ Payme to‘lovi"); await emailPaymentResult(id); });
  return Response.json(response);
}
