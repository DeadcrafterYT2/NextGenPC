import { checkCpu } from './rules/cpu.js';
import { checkMainboard } from './rules/mainboard.js';
import { checkGpu } from './rules/gpu.js';
import { checkRam } from './rules/ram.js';
import { checkPsu } from './rules/psu.js';
import { checkCase } from './rules/case.js';
import { checkCooler } from './rules/cooler.js';
import { checkSsd } from './rules/ssd.js';
import { CompatibilityStatus } from './types.js';

const RULES_BY_CATEGORY = Object.freeze({
  cpu: checkCpu,
  mainboard: checkMainboard,
  gpu: checkGpu,
  ram: checkRam,
  psu: checkPsu,
  case: checkCase,
  cooler: checkCooler,
  ssd: checkSsd,
});

/**
 * Evaluates individual product cards against the rest of the current build
 * (used while a customer is still selecting parts), and evaluates a full
 * build for the final configurator check.
 */
export class CompatibilityEngine {
  /**
   * @param {string} category - one of RULES_BY_CATEGORY's keys
   * @param {Object} candidate - product being considered for that slot
   * @param {Object} build - currently selected components, keyed by category
   *   (ssd is an array; everything else is a single product or null)
   * @returns {import('./types.js').CompatibilityResult}
   */
  evaluateComponent(category, candidate, build) {
    const rule = RULES_BY_CATEGORY[category];
    if (!rule) {
      throw new Error(`No compatibility rule registered for category "${category}"`);
    }
    return rule(candidate, build);
  }

  /**
   * Runs every selected component back through its rule (now that the full
   * build is known) to produce the overall "does this build work" summary.
   */
  evaluateBuild(build) {
    const perComponent = {};
    for (const [category, rule] of Object.entries(RULES_BY_CATEGORY)) {
      const selected = build[category];
      if (!selected) continue;
      if (Array.isArray(selected)) {
        perComponent[category] = selected.map((item) => rule(item, build));
      } else {
        perComponent[category] = rule(selected, build);
      }
    }

    const flatResults = Object.values(perComponent).flatMap((r) => (Array.isArray(r) ? r : [r]));
    const overallStatus = flatResults.some((r) => r.status === CompatibilityStatus.INCOMPATIBLE)
      ? CompatibilityStatus.INCOMPATIBLE
      : flatResults.some((r) => r.status === CompatibilityStatus.COMPATIBLE_WITH_WARNING)
        ? CompatibilityStatus.COMPATIBLE_WITH_WARNING
        : flatResults.some((r) => r.status === CompatibilityStatus.UNKNOWN_PENDING)
          ? CompatibilityStatus.UNKNOWN_PENDING
          : CompatibilityStatus.COMPATIBLE;

    return { overallStatus, perComponent };
  }
}
