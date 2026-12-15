import { after } from "next/server";
import { clickEnabled } from "@/lib/pay/config";
import { clickComplete } from "@/lib/pay/click";
import { announcePayment, emailPaymentResult } from "@/lib/pay/paid";
import { loadKeys } from "@/lib/keys";

export async function POST(req: Request) {
  await loadKeys();
  if (!clickEnabled()) return Response.json({ error: -8, error_note: "Click is not configured" }, { status: 404 });
  const form = await req.formData().catch(() => null);
  const p = Object.fromEntries([...(form?.entries() ?? [])].map(([k, v]) => [k, String(v)]));
  const { _paid, ...res } = (await clickComplete(p)) as Record<string, unknown> & { _paid?: string | null };
  if (_paid) after(async () => { await announcePayment(_paid, "✅ Click to‘lovi"); await emailPaymentResult(_paid); });
  return Response.json(res);
}
