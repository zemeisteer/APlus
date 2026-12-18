/**
 * Create or update a staff account (administrator by default).
 *   npm run admin:create -- --email you@example.com --name "Your Name" [--role teacher]
 * The password is read from ADMIN_PASSWORD, or prompted for (hidden) when not set.
 */
import "dotenv/config";
import { createInterface } from "node:readline";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "../src/lib/password";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function askHidden(q: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    out._writeToOutput = (s: string) => { if (s.includes(q)) out.output.write(s); };
    rl.question(q, (a) => { rl.close(); process.stdout.write("\n"); resolve(a); });
  });
}

async function main() {
  const email = (arg("email") || "").trim().toLowerCase();
  const name = arg("name") || "Admin";
  const roleArg = (arg("role") || "admin").toLowerCase();
  if (roleArg !== "admin" && roleArg !== "teacher") throw new Error("--role must be admin or teacher");
  const role = roleArg === "teacher" ? "TEACHER" : "ADMIN";
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error("Pass --email you@example.com");
  const password = process.env.ADMIN_PASSWORD || (await askHidden("Password (min 10 characters): "));
  if (password.length < 10) throw new Error("Password must be at least 10 characters");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  const passwordHash = await hashPassword(password);
  await db.admin.upsert({ where: { email }, create: { email, name, passwordHash, role }, update: { name, passwordHash, role, active: true, mustChangePassword: false } });
  await db.session.deleteMany({ where: { kind: "ADMIN", userId: (await db.admin.findUnique({ where: { email } }))!.id } });
  console.log(`${role === "ADMIN" ? "Administrator" : "Teacher"} ready: ${email}`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
