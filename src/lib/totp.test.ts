import { describe, expect, it } from "vitest";
import { base32, fromBase32, matchTotp, totpCode } from "./totp";
import { decrypt, encrypt } from "./crypto";

// RFC 6238 test secret "12345678901234567890" (SHA-1), last 6 digits of the published 8-digit values.
const RFC = base32(Buffer.from("12345678901234567890"));

describe("totp", () => {
  it("matches the RFC 6238 test vectors", () => {
    expect(totpCode(RFC, Math.floor(59 / 30))).toBe("287082");
    expect(totpCode(RFC, Math.floor(1111111109 / 30))).toBe("081804");
    expect(totpCode(RFC, Math.floor(2000000000 / 30))).toBe("279037");
  });
  it("round-trips base32", () => expect(fromBase32(RFC).toString()).toBe("12345678901234567890"));
  it("accepts one step of clock drift, not two", () => {
    const t = 1_800_000_000_000;
    const step = Math.floor(t / 30_000);
    expect(matchTotp(RFC, totpCode(RFC, step - 1), t)).toBe(step - 1);
    expect(matchTotp(RFC, totpCode(RFC, step - 2), t)).toBeNull();
    expect(matchTotp(RFC, "12345", t)).toBeNull();
  });
});

describe("encrypt", () => {
  it("round-trips and detects tampering", () => {
    const box = encrypt("totp", "SECRET");
    expect(box).not.toContain("SECRET");
    expect(decrypt("totp", box)).toBe("SECRET");
    expect(decrypt("other", box)).toBeNull();
    expect(decrypt("totp", box.slice(0, -2) + "AA")).toBeNull();
  });
});
