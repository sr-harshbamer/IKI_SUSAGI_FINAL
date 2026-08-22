/**
 * Reverse phone-number scam checks.
 *
 * Two layers, checked in order:
 *   1. Local heuristics — pattern matches against known scam shapes so
 *      the check works fully offline (repeat digits, common spoof prefixes,
 *      obviously-generated sequential numbers, short-code lengths that
 *      shouldn't route to a real subscriber, etc.).
 *   2. Backend `sender-lookup` — an optional call to Iki's own
 *      `/api/sender-lookup` endpoint which already aggregates per-sender
 *      reputation from prior analyses. If it errors or times out we fall
 *      back to whatever the local layer surfaced.
 *
 * All checks are best-effort — we surface reasons so the UI can explain
 * why a caller was flagged, and we never block the user from proceeding.
 */
import { api } from "./api";

export type LookupVerdict = "clean" | "suspicious" | "known_scam";

export type LookupResult = {
  verdict: LookupVerdict;
  reasons: string[];
  source: "local" | "backend" | "hybrid";
};

// Seed list of number patterns that community reports commonly associate
// with scams. Order matters — first match wins for a specific reason,
// then we still accumulate more.
type PatternRule = { reason: string; regex: RegExp; verdict: LookupVerdict };
const PATTERN_RULES: PatternRule[] = [
  { reason: "All-same-digit number (obvious spoof)", regex: /^\+?(\d)\1{5,}$/, verdict: "known_scam" },
  { reason: "Sequential-digit number (auto-dialer)", regex: /^\+?(?:0?1234|1234567|9876543)/, verdict: "known_scam" },
  { reason: "Repeats a single digit 6+ times", regex: /(\d)\1{5,}/, verdict: "suspicious" },
  // Short codes: real phone numbers are usually 7+ digits after the
  // country code. Anything shorter routed via SMS/robocall is a common
  // spoof surface for scam texts and calls.
  { reason: "Suspiciously short number (possible short-code spoof)", regex: /^\+?\d{3,6}$/, verdict: "suspicious" },
  // Known-abused premium / VoIP prefixes.
  { reason: "Known VoIP/robocall prefix", regex: /^\+?(?:1900|1976|1809|1876)/, verdict: "suspicious" },
  { reason: "Unrouted /  bogus prefix", regex: /^\+?(?:0000|0001|9999)/, verdict: "suspicious" },
];

function normalise(number: string): string {
  return number.replace(/[^\d+]/g, "");
}

export function localLookup(number: string | null | undefined): LookupResult {
  const reasons: string[] = [];
  const clean: LookupResult = { verdict: "clean", reasons, source: "local" };
  if (!number || !number.trim()) return clean;
  const n = normalise(number);
  if (!n) return clean;

  let worst: LookupVerdict = "clean";
  for (const rule of PATTERN_RULES) {
    if (rule.regex.test(n)) {
      reasons.push(rule.reason);
      // Escalate verdict: known_scam > suspicious > clean.
      if (rule.verdict === "known_scam") worst = "known_scam";
      else if (rule.verdict === "suspicious" && worst !== "known_scam") worst = "suspicious";
    }
  }
  return { verdict: worst, reasons, source: "local" };
}

/**
 * Best-effort backend lookup. Returns null if the endpoint isn't reachable
 * or the response shape doesn't parse cleanly. Never throws.
 */
export async function backendLookup(number: string): Promise<LookupResult | null> {
  try {
    const { data } = await api.get(`/api/sender-lookup`, { params: { sender_id: number }, timeout: 5000 });
    if (!data || typeof data !== "object") return null;
    // The Iki backend returns a sender profile with:
    //   { total_analyses, high_risk_hits, average_score, ... }
    const highRisk = typeof data.high_risk_hits === "number" ? data.high_risk_hits : 0;
    const avg = typeof data.average_score === "number" ? data.average_score : 0;
    const total = typeof data.total_analyses === "number" ? data.total_analyses : 0;
    const reasons: string[] = [];
    let verdict: LookupVerdict = "clean";
    if (highRisk >= 3) {
      verdict = "known_scam";
      reasons.push(`Reported ${highRisk} times to Iki as high-risk`);
    } else if (highRisk >= 1 || avg >= 50) {
      verdict = "suspicious";
      if (highRisk >= 1) reasons.push(`Reported ${highRisk} time${highRisk === 1 ? "" : "s"} as high-risk`);
      if (avg >= 50) reasons.push(`Average risk score ${Math.round(avg)}/100 over ${total} checks`);
    }
    return { verdict, reasons, source: "backend" };
  } catch {
    return null;
  }
}

/**
 * Combine local heuristics with an optional backend call. If the network
 * lookup succeeds and disagrees, take the stricter verdict and merge
 * reasons so the UI can explain both angles.
 */
export async function reverseLookup(number: string): Promise<LookupResult> {
  const local = localLookup(number);
  const remote = await backendLookup(number);
  if (!remote) return local;
  const verdict: LookupVerdict =
    local.verdict === "known_scam" || remote.verdict === "known_scam"
      ? "known_scam"
      : local.verdict === "suspicious" || remote.verdict === "suspicious"
      ? "suspicious"
      : "clean";
  return {
    verdict,
    reasons: [...local.reasons, ...remote.reasons],
    source: local.verdict === "clean" && remote.verdict === "clean" ? "hybrid" : "hybrid",
  };
}
