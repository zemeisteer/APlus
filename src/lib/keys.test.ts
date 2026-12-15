import { describe, expect, it } from "vitest";
import { cleanKey, isKeyName, maskKey, openKey, sealKey, KEY_NAMES } from "./keys";

describe("integration keys", () => {
  it("never exposes a secret in full", () => {
    expect(maskKey("ANTHROPIC_API_KEY", "sk-ant-api03-abcdefghijklmnop")).toBe("••••mnop");
    expect(maskKey("PAYME_KEY", "short")).toBe("••••");
    expect(maskKey("SMTP_HOST", "smtp.example.com")).toBe("smtp.example.com");
  });

  it("encrypts per key name, so a value cannot be moved to another key", () => {
    const box = sealKey("PAYME_KEY", "secret-value-1234");
    expect(box).not.toContain("secret-value");
    expect(openKey("PAYME_KEY", box)).toBe("secret-value-1234");
    expect(openKey("CLICK_SECRET_KEY", box)).toBeNull();
  });

  it("does not manage the app's own secrets", () => {
    expect(isKeyName("APP_SECRET")).toBe(false);
    expect(isKeyName("DATABASE_URL")).toBe(false);
    expect(KEY_NAMES).not.toContain("APP_SECRET");
  });

  it("rejects empty, multi-line and malformed values", () => {
    expect(cleanKey("ANTHROPIC_API_KEY", "   ")).toBeNull();
    expect(cleanKey("TELEGRAM_BOT_TOKEN", "abc\nINJECT=1")).toBeNull();
    expect(cleanKey("SMTP_PORT", "25; drop")).toBeNull();
    expect(cleanKey("SMTP_PORT", " 587 ")).toBe("587");
  });
});
