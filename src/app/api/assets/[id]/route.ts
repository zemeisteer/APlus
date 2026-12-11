import { db } from "@/lib/db";
import { getAdmin, getStudent } from "@/lib/auth";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await db.asset.findUnique({ where: { id }, select: { mime: true, size: true, private: true, ownerId: true } });
  if (!a) return new Response("Not found", { status: 404 });
  if (a.private) {
    // Payment screenshots: administrators and the student who uploaded it only.
    const admin = await getAdmin();
    const allowed = admin?.role === "ADMIN" || (a.ownerId && (await getStudent())?.id === a.ownerId);
    if (!allowed) return new Response("Not found", { status: 404 });
  }
  const full = await db.asset.findUnique({ where: { id }, select: { data: true } });
  return new Response(new Uint8Array(full!.data), {
    headers: {
      "Content-Type": a.mime,
      "Content-Length": String(a.size),
      "Cache-Control": a.private ? "private, no-store" : "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
