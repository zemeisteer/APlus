import { refreshAdminSession } from "@/lib/auth";

/** Heartbeat from an open admin panel: keeps the staff session alive for another 12 hours. */
export async function POST() {
  return new Response(null, { status: (await refreshAdminSession()) ? 204 : 401, headers: { "Cache-Control": "no-store" } });
}
