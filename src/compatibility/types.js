/** Result of checking one candidate product against the rest of the current build. */
export const CompatibilityStatus = Object.freeze({
  COMPATIBLE: 'compatible',
  INCOMPATIBLE: 'incompatible',
  COMPATIBLE_WITH_WARNING: 'compatible_with_warning',
  UNKNOWN_PENDING: 'unknown_pending',
});

/**
 * @typedef {Object} CompatibilityResult
 * @property {string} status - one of CompatibilityStatus
 * @property {string[]} reasons - human-readable explanations, always populated for
 *   non-COMPATIBLE statuses
 */
export function ok(reasons = []) {
  return { status: CompatibilityStatus.COMPATIBLE, reasons };
}

export function warn(reasons) {
  return { status: CompatibilityStatus.COMPATIBLE_WITH_WARNING, reasons };
}

export function fail(reasons) {
  return { status: CompatibilityStatus.INCOMPATIBLE, reasons };
}

export function pending(reasons) {
  return { status: CompatibilityStatus.UNKNOWN_PENDING, reasons };
}
