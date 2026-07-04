import { ok, fail, pending } from '../types.js';
import { combine } from './_shared.js';

/** Cooler: CPU socket support, cooling capacity, height/radiator vs. case. */
export function checkCooler(candidate, build) {
  const results = [];

  if (!build.cpu) {
    results.push(pending(['CPU noch nicht gewählt - Sockel-/TDP-Check nicht möglich.']));
  } else if (!(candidate.specs.supportedSockets ?? []).includes(build.cpu.specs.socket)) {
    results.push(fail([`Kühler unterstützt Sockel ${build.cpu.specs.socket} nicht.`]));
  } else if (candidate.specs.tdpRatingWatts < build.cpu.specs.tdpWatts) {
    results.push(fail([`Kühlleistung (${candidate.specs.tdpRatingWatts}W) reicht für CPU-TDP von ${build.cpu.specs.tdpWatts}W nicht aus.`]));
  } else {
    results.push(ok());
  }

  if (!build.case) {
    results.push(pending(['Gehäuse noch nicht gewählt - Höhen-/Radiator-Check nicht möglich.']));
  } else if (candidate.specs.heightMm && candidate.specs.heightMm > build.case.specs.maxCoolerHeightMm) {
    results.push(fail([`Kühlerhöhe ${candidate.specs.heightMm}mm überschreitet Gehäuse-Limit von ${build.case.specs.maxCoolerHeightMm}mm.`]));
  } else if (candidate.specs.radiatorSizeMm && !(build.case.specs.radiatorSupport ?? []).includes(candidate.specs.radiatorSizeMm)) {
    results.push(fail([`Gehäuse unterstützt keinen ${candidate.specs.radiatorSizeMm}mm-Radiator für diesen Kühler.`]));
  } else {
    results.push(ok());
  }

  return combine(results);
}
