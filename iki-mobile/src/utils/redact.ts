/**
 * Redact sensitive numeric secrets from a live transcript so screenshots and
 * screen-shares stay safe.
 *
 * Order matters — longer/greedier patterns run first so a credit-card scan
 * isn't chopped up by the phone-number one.
 */
const BLEEP = "▇▇▇▇";

// Digit sequences that "look like" secrets, tolerating spaces, dashes, and
// UPI-style separators.
const PATTERNS: { name: string; regex: RegExp }[] = [
  // 13–19-digit card numbers (Visa/MC/Amex/Discover, with grouping).
  { name: "card", regex: /\b(?:\d[ -]?){12,18}\d\b/g },
  // 15+ digit IBAN-ish blocks.
  { name: "iban", regex: /\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/gi },
  // UPI VPA — anything@bank.
  { name: "upi", regex: /\b[a-z0-9._-]{2,}@[a-z]{2,}\b/gi },
  // International + national phone numbers (7–15 digits, optional +, spaces, dashes, dots, parens).
  { name: "phone", regex: /(?:\+?\d[\d\s\-().]{6,}\d)/g },
  // Bare OTPs / verification codes (4–8 digits, standalone).
  { name: "otp", regex: /(?<![\w])\d{4,8}(?![\w])/g },
  // CVV mentioned inline: "CVV 123".
  { name: "cvv", regex: /\bcvv[:\s]*\d{3,4}\b/gi },
];

export function redactTranscript(text: string): string {
  if (!text) return text;
  let out = text;
  for (const p of PATTERNS) {
    out = out.replace(p.regex, BLEEP);
  }
  return out;
}
