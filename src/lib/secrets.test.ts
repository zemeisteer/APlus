import { describe, expect, it } from "vitest";
import { secretProblem } from "./secrets";

describe("secretProblem", () => {
  it("rejects missing, short and template secrets", () => {
    expect(secretProblem(undefined)).toMatch(/not set/);
    expect(secretProblem("short")).toMatch(/32/);
    expect(secretProblem("CHANGE_ME_CHANGE_ME_CHANGE_ME_CHANGE_ME")).toMatch(/template/);
    expect(secretProblem("change-me-to-a-long-random-string-please")).toMatch(/template/);
    expect(secretProblem("your_secret_here_0123456789abcdef0123")).toMatch(/template/);
    expect(secretProblem("generate_with_openssl_rand_hex_32_please")).toMatch(/template/);
  });
  it("accepts a long random secret", () => {
    expect(secretProblem("9f2c4e1a7b3d8f6e0a5c2d9b4e7f1a3c8d6b0e2f")).toBeNull();
  });
});
