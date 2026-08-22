const BLEEP = "▇▇▇▇";
const BALANCED = [
  /\b(?:\d[ -]?){12,18}\d\b/g,
  /\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/gi,
  /\b[a-z0-9._-]{2,}@[a-z]{2,}\b/gi,
  /(?:\+?\d[\d\s\-().]{6,}\d)/g,
  /(?<![\w])\d{4,8}(?![\w])/g,
  /\bcvv[:\s]*\d{3,4}\b/gi,
];
const STRICT_EXTRA = [
  /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi,
  /(?:[$£€₹¥]|\b(?:usd|eur|inr|gbp|jpy|aud|cad)\b)\s*\d[\d,.]*/gi,
  /\b(?=[a-z0-9]*\d)[a-z0-9]{5,12}\b/gi,
  /(?<![\w])\d{3}(?![\w])/g,
];
function redact(t, mode) {
  if (!t || mode === "off") return t;
  let o = t;
  if (mode === "strict") for (const r of STRICT_EXTRA) o = o.replace(r, BLEEP);
  for (const r of BALANCED) o = o.replace(r, BLEEP);
  return o;
}

const cases = [
  "OTP 348219, do not share",
  "Send to arjun.k@gmail.com for $1,200 refund",
  "Reference REF7X92B expires soon",
  "Code 421 confirmed",
  "Just a friendly note about tomorrow",
];
console.log("--- OFF ---");
for (const t of cases) console.log(t, " → ", redact(t, "off"));
console.log("\n--- BALANCED ---");
for (const t of cases) console.log(t, " → ", redact(t, "balanced"));
console.log("\n--- STRICT ---");
for (const t of cases) console.log(t, " → ", redact(t, "strict"));
