import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const keys = (file: string) => [...readFileSync(`src/lib/i18n/${file}`, "utf8").matchAll(/^\s*(\w+): \[/gm)].map((m) => m[1]);

it("no text key is defined twice: an admin text would replace a public one", () => {
  const all = [...keys("dict.ts"), ...keys("dict-admin.ts")];
  expect(all.length).toBeGreaterThan(300);
  expect(all.filter((k, i) => all.indexOf(k) !== i)).toEqual([]);
});
