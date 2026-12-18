import { describe, expect, it } from "vitest";
import bcrypt from "bcryptjs";
import { dummyHash, hashPassword, needsRehash, verifyPassword } from "./password";

describe("password hashes", () => {
  it("scrypt: right password passes, wrong fails, each hash has its own salt", async () => {
    const a = await hashPassword("correct horse 1");
    const b = await hashPassword("correct horse 1");
    expect(a).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(a).not.toBe(b);
    expect(a).not.toContain("correct");
    expect(await verifyPassword("correct horse 1", a)).toBe(true);
    expect(await verifyPassword("correct horse 2", a)).toBe(false);
    expect(needsRehash(a)).toBe(false);
  });

  it("old bcrypt hashes still verify and are marked for upgrade", async () => {
    const old = await bcrypt.hash("legacy-pass-1", 4);
    expect(await verifyPassword("legacy-pass-1", old)).toBe(true);
    expect(await verifyPassword("nope", old)).toBe(false);
    expect(needsRehash(old)).toBe(true);
  });

  it("refuses empty, unknown or tampered hashes (no huge work from a bad row)", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "plain-text")).toBe(false);
    const h = await hashPassword("x");
    expect(await verifyPassword("x", h.replace("$16384$", "$1073741824$"))).toBe(false);
    expect(await verifyPassword("x", h.replace(/\$[^$]+$/, "$"))).toBe(false);
  });

  it("the dummy hash matches no ordinary password", async () => {
    expect(await verifyPassword("", await dummyHash())).toBe(false);
    expect(await verifyPassword("password", await dummyHash())).toBe(false);
  });
});
