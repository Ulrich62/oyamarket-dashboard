/**
 * Normalizes a Benin phone number to the national 10-digit format (01XXXXXXXX).
 * Accepts: 8 digits (legacy, "01" is prepended), 10 digits starting with 01,
 * or the same prefixed with the country code 229 / +229 / 00229, with any separators.
 * Returns null when the number is not a valid Benin mobile number.
 */
export function normalizeBeninPhone(input: string): string | null {
  let digits = (input || "").replace(/\D/g, "");

  if (digits.startsWith("00229")) digits = digits.slice(5);
  else if (digits.startsWith("229") && digits.length > 10) digits = digits.slice(3);

  if (digits.length === 8) digits = `01${digits}`;

  return /^01\d{8}$/.test(digits) ? digits : null;
}
