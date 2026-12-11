import { after } from "next/server";
import { clickEnabled } from "@/lib/pay/config";
import { clickComplete } from "@/lib/pay/click";
import { announcePayment } from "@/lib/pay/paid";

export async function POST(req: Request) {
  if (!clickEnabled()) return Response.json({ error: -8, error_note: "Click is not configured" }, { status: 404 });
  const form = await req.formData().catch(() => null);
  const p = Object.fromEntries([...(form?.entries() ?? [])].map(([k, v]) => [k, String(v)]));
  const { _paid, ...res } = (await clickComplete(p)) as Record<string, unknown> & { _paid?: string | null };
  if (_paid) after(() => announcePayment(_paid, "✅ Click to‘lovi"));
  return Response.json(res);
}
