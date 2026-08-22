const PATTERN_RULES = [
  { reason: "All-same-digit number (obvious spoof)", regex: /^\+?(\d)\1{5,}$/, verdict: "known_scam" },
  { reason: "Sequential-digit number (auto-dialer)", regex: /^\+?(?:0?1234|1234567|9876543)/, verdict: "known_scam" },
  { reason: "Repeats a single digit 6+ times", regex: /(\d)\1{5,}/, verdict: "suspicious" },
  { reason: "Suspiciously short number (possible short-code spoof)", regex: /^\+?\d{3,6}$/, verdict: "suspicious" },
  { reason: "Known VoIP/robocall prefix", regex: /^\+?(?:1900|1976|1809|1876)/, verdict: "suspicious" },
  { reason: "Unrouted /  bogus prefix", regex: /^\+?(?:0000|0001|9999)/, verdict: "suspicious" },
];
function localLookup(n) {
  if (!n) return { verdict: "clean", reasons: [] };
  const num = n.replace(/[^\d+]/g, "");
  const reasons = [];
  let worst = "clean";
  for (const r of PATTERN_RULES) {
    if (r.regex.test(num)) {
      reasons.push(r.reason);
      if (r.verdict === "known_scam") worst = "known_scam";
      else if (r.verdict === "suspicious" && worst !== "known_scam") worst = "suspicious";
    }
  }
  return { verdict: worst, reasons };
}
const cases = [
  "+919000000000", "+11234567890", "+919876543210", "12345", "+18001234567",
  "+19005551234", "+18765550000", "+91 98 8000 0000", "+15551234567",
];
for (const c of cases) console.log(c, "→", JSON.stringify(localLookup(c)));
