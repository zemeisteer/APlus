import "server-only";
import { redirect } from "next/navigation";
import { db } from "./db";
import { createSession } from "./auth";
import { deviceLabel } from "./device";
import { audit, homePath } from "./staff";
import type { Admin } from "@/generated/prisma/client";

/**
 * Opens a staff session once every check (password, and the code when 2FA is on) has passed.
 * A plain library function, not a server action: browsers can never call it directly.
 */
export async function finishStaffLogin(a: Admin, locale: string, via = "login"): Promise<never> {
  await db.admin.update({ where: { id: a.id }, data: { prevLoginAt: a.lastLoginAt, lastLoginAt: new Date() } });
  const where = await createSession("ADMIN", a.id);
  await audit(a, via, "", `${where.ip} · ${deviceLabel(where.userAgent)}`);
  redirect(`/${locale}/admin${a.mustChangePassword ? "/account" : homePath(a.role)}`);
}
