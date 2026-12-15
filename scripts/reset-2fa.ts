/**
 * Lost phone: turn off two-step sign-in for one staff account and sign it out everywhere.
 * Runs on the server (it needs DATABASE_URL), so only someone with server access can use it.
 *   npm run admin:reset-2fa -- --email you@example.com
 * The person then signs in with the password alone and can turn 2FA on again with the new phone.
 */
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

async function main() {
  const i = process.argv.indexOf("--email");
  const email = (i >= 0 ? process.argv[i + 1] : "")?.trim().toLowerCase();
  if (!email) throw new Error("Pass --email you@example.com");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  const a = await db.admin.findUnique({ where: { email } });
  if (!a) throw new Error(`No staff account ${email}`);
  await db.admin.update({ where: { id: a.id }, data: { totpSecret: null, totpPending: null, totpEnabledAt: null } });
  await db.session.deleteMany({ where: { kind: "ADMIN", userId: a.id } });
  await db.auditLog.create({ data: { adminId: a.id, action: "staff.2fa_reset", target: email, detail: "server script" } });
  console.log(`2FA turned off for ${email}; all sessions ended.`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
