import { ok, fail, pending } from '../types.js';
import { combine } from './_shared.js';

/** Case: mainboard form factor, GPU length, CPU cooler height, radiator support. */
export function checkCase(candidate, build) {
  const results = [];

  if (!build.mainboard) {
    results.push(pending(['Mainboard noch nicht gewählt - Formfaktor kann nicht geprüft werden.']));
  } else if (!candidate.specs.formFactorSupport?.includes(build.mainboard.specs.formFactor)) {
    results.push(fail([`Gehäuse unterstützt Mainboard-Formfaktor ${build.mainboard.specs.formFactor} nicht.`]));
  } else {
    results.push(ok());
  }

  if (!build.gpu) {
    results.push(pending(['GPU noch nicht gewählt - Längen-Check nicht möglich.']));
  } else if (build.gpu.specs.lengthMm > candidate.specs.maxGpuLengthMm) {
    results.push(fail([`GPU (${build.gpu.specs.lengthMm}mm) passt nicht in Gehäuse (max. ${candidate.specs.maxGpuLengthMm}mm).`]));
  } else {
    results.push(ok());
  }

  if (!build.cooler) {
    results.push(pending(['Kühler noch nicht gewählt - Höhen-/Radiator-Check nicht möglich.']));
  } else if (build.cooler.specs.heightMm && build.cooler.specs.heightMm > candidate.specs.maxCoolerHeightMm) {
    results.push(fail([`CPU-Kühler (${build.cooler.specs.heightMm}mm) ist höher als das Gehäuse zulässt (max. ${candidate.specs.maxCoolerHeightMm}mm).`]));
  } else if (build.cooler.specs.radiatorSizeMm && !(candidate.specs.radiatorSupport ?? []).includes(build.cooler.specs.radiatorSizeMm)) {
    results.push(fail([`Gehäuse unterstützt keinen ${build.cooler.specs.radiatorSizeMm}mm-Radiator.`]));
  } else {
    results.push(ok());
  }

  return combine(results);
}
