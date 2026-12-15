import { describe, expect, it } from "vitest";
import { checkStamp, formStamp, hasLink } from "./form-guard";

describe("form stamp", () => {
  const t0 = 1_800_000_000_000;
  it("accepts a stamp a few seconds old", () => expect(checkStamp(formStamp(t0), t0 + 5_000)).toBe("ok"));
  it("flags an instant post", () => expect(checkStamp(formStamp(t0), t0 + 500)).toBe("fast"));
  it("rejects missing, forged and stale stamps", () => {
    expect(checkStamp(null, t0)).toBe("bad");
    expect(checkStamp(`${t0}.deadbeef`, t0 + 5_000)).toBe("bad");
    const s = formStamp(t0);
    expect(checkStamp(s.replace(String(t0), String(t0 - 10_000)), t0 + 5_000)).toBe("bad");
    expect(checkStamp(s, t0 + 2 * 24 * 3600_000)).toBe("bad");
  });
});

describe("hasLink", () => {
  it("spots links", () => {
    for (const s of ["see https://x.y", "www.spam.biz", "buy at cheap-pills.com now"]) expect(hasLink(s)).toBe(true);
  });
  it("lets normal text through", () => {
    for (const s of ["Aziz Karimov", "Evening group please, SAT in March", "O‘g‘lim 11-sinfda"]) expect(hasLink(s)).toBe(false);
  });
});
