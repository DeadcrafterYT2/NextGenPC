import { CompatibilityStatus } from '../types.js';

const STATUS_PRECEDENCE = [
  CompatibilityStatus.INCOMPATIBLE,
  CompatibilityStatus.COMPATIBLE_WITH_WARNING,
  CompatibilityStatus.UNKNOWN_PENDING,
  CompatibilityStatus.COMPATIBLE,
];

/** Merges several sub-checks into one card-level result; the most severe status wins. */
export function combine(results) {
  for (const status of STATUS_PRECEDENCE) {
    const matches = results.filter((r) => r.status === status);
    if (matches.length) {
      return { status, reasons: matches.flatMap((m) => m.reasons) };
    }
  }
  return { status: CompatibilityStatus.COMPATIBLE, reasons: [] };
}

/**
 * Coarse 1-5 performance tier used only for bottleneck hints when no explicit
 * `performanceTier` spec is modeled on the product. This is a heuristic
 * stand-in for real benchmark data and intentionally conservative.
 */
export function estimatePerformanceTier(specs, purchasePrice) {
  if (typeof specs?.performanceTier === 'number') return specs.performanceTier;
  if (purchasePrice >= 900) return 5;
  if (purchasePrice >= 600) return 4;
  if (purchasePrice >= 350) return 3;
  if (purchasePrice >= 150) return 2;
  return 1;
}
