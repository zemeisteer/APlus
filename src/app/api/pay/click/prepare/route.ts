import { clickEnabled } from "@/lib/pay/config";
import { clickPrepare } from "@/lib/pay/click";

export async function POST(req: Request) {
  if (!clickEnabled()) return Response.json({ error: -8, error_note: "Click is not configured" }, { status: 404 });
  const form = await req.formData().catch(() => null);
  const p = Object.fromEntries([...(form?.entries() ?? [])].map(([k, v]) => [k, String(v)]));
  return Response.json(await clickPrepare(p));
}
