/** Normalize a phone number to digits with country code. Uzbek local numbers (9 digits) get 998. */
export function normalizePhone(input: string): string | null {
  let d = String(input || "").replace(/\D/g, "");
  if (d.length === 9) d = "998" + d;
  if (d.length < 11 || d.length > 15) return null;
  return d;
}

/** +998 90 123 45 67 */
export function formatPhone(digits: string): string {
  if (!/^\d+$/.test(digits)) return "—"; // e.g. a deleted account
  if (/^998\d{9}$/.test(digits)) {
    return `+998 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10)}`;
  }
  return "+" + digits;
}
