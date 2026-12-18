import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import bcrypt from "bcryptjs";

/**
 * Password hashes. scrypt runs on Node's worker threads, so many sign-ins at once no longer queue behind each
 * other on the one JavaScript thread (bcryptjs did). Stored as "scrypt$N$r$p$salt$hash" (base64url).
 * Old bcrypt hashes ("$2…") still verify and are replaced with scrypt at the next successful sign-in.
 */
const N = 16384, R = 8, P = 1, KEYLEN = 32;
const PREFIX = `scrypt$${N}$${R}$${P}$`;

function derive(pw: string, salt: Buffer, keylen: number, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((ok, fail) => scrypt(pw.normalize("NFKC"), salt, keylen, opts, (e, k) => (e ? fail(e) : ok(k))));
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(pw, salt, KEYLEN, { N, r: R, p: P });
  return PREFIX + salt.toString("base64url") + "$" + key.toString("base64url");
}

export async function verifyPassword(pw: string, hash: string): Promise<boolean> {
  if (hash.startsWith("scrypt$")) {
    const [, n, r, p, salt, key] = hash.split("$");
    const want = Buffer.from(key ?? "", "base64url");
    const [nn, rr, pp] = [Number(n), Number(r), Number(p)];
    // Refuse odd parameters rather than let a bad row make the server do huge work.
    if (want.length < 16 || !(nn >= 1024 && nn <= 1 << 17) || !(rr >= 1 && rr <= 16) || !(pp >= 1 && pp <= 4)) return false;
    const got = await derive(pw, Buffer.from(salt ?? "", "base64url"), want.length, { N: nn, r: rr, p: pp, maxmem: 256 * nn * rr });
    return timingSafeEqual(got, want);
  }
  if (hash.startsWith("$2")) return bcrypt.compare(pw, hash);
  return false;
}

/** True when the hash is not in the current format and should be replaced after a successful sign-in. */
export const needsRehash = (hash: string) => !hash.startsWith(PREFIX);

/** Hash of a random password: checked when an account does not exist, so the reply takes as long as for one that does. */
let dummy: Promise<string> | null = null;
export const dummyHash = () => (dummy ??= hashPassword(randomBytes(12).toString("hex")));
