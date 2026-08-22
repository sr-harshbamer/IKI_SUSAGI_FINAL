/**
 * Redact sensitive content from a live transcript so screenshots and
 * screen-shares stay safe.
 *
 * Three modes:
 *   • off      — return input unchanged.
 *   • balanced — the default. Bleep the things a scammer actually asks for:
 *                cards, IBANs, UPI VPAs, phone numbers, OTPs, CVVs.
 *   • strict   — balanced + emails, currency-with-digits, short alphanumeric
 *                codes (e.g. "REF7X92B"), and any standalone 3-digit run.
 *                Choose this if you plan to share screenshots publicly.
 *
 * Order matters — longer / greedier patterns run first so a card scan isn't
 * chopped up by the phone-number one.
 */
export type RedactionMode = "off" | "balanced" | "strict";

const BLEEP = "▇▇▇▇";

type Pattern = { name: string; regex: RegExp };

const BALANCED_PATTERNS: Pattern[] = [
  // 13–19-digit card numbers, tolerating grouping.
  { name: "card", regex: /\b(?:\d[ -]?){12,18}\d\b/g },
  // IBAN-ish blocks.
  { name: "iban", regex: /\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/gi },
  // UPI VPA — anything@bank.
  { name: "upi", regex: /\b[a-z0-9._-]{2,}@[a-z]{2,}\b/gi },
  // International + national phone numbers.
  { name: "phone", regex: /(?:\+?\d[\d\s\-().]{6,}\d)/g },
  // OTPs / verification codes (4–8 digits, standalone).
  { name: "otp", regex: /(?<![\w])\d{4,8}(?![\w])/g },
  // CVV mentioned inline.
  { name: "cvv", regex: /\bcvv[:\s]*\d{3,4}\b/gi },
];

const STRICT_EXTRA_PATTERNS: Pattern[] = [
  // Plain emails — balanced covers UPI-shape addresses only.
  { name: "email", regex: /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi },
  // Currency-with-digits: $1,200 / £30 / ₹4500 / EUR 999.
  { name: "money", regex: /(?:[$£€₹¥]|\b(?:usd|eur|inr|gbp|jpy|aud|cad)\b)\s*\d[\d,.]*/gi },
  // Alphanumeric reference codes (5–12 chars, contains at least one digit).
  { name: "ref", regex: /\b(?=[a-z0-9]*\d)[a-z0-9]{5,12}\b/gi },
  // Any standalone 3-digit run (balanced starts at 4). Catches "code 421".
  { name: "short-digit", regex: /(?<![\w])\d{3}(?![\w])/g },
];

export function redactTranscript(text: string, mode: RedactionMode = "balanced"): string {
  if (!text || mode === "off") return text;
  let out = text;
  // In strict mode we bleep full emails / money / refs BEFORE balanced runs,
  // so balanced's greedier UPI/phone patterns can't leave a bare `.com` or
  // currency suffix behind after they gobble the middle of a match.
  if (mode === "strict") {
    for (const p of STRICT_EXTRA_PATTERNS) out = out.replace(p.regex, BLEEP);
  }
  for (const p of BALANCED_PATTERNS) out = out.replace(p.regex, BLEEP);
  return out;
}
