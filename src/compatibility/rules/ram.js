import { ok, warn, fail, pending } from '../types.js';
import { combine } from './_shared.js';

/** RAM: DDR generation, capacity and speed vs. mainboard limits. */
export function checkRam(candidate, build) {
  const results = [];

  if (!build.mainboard) {
    results.push(pending(['Mainboard noch nicht gewählt - RAM-Kompatibilität kann nicht geprüft werden.']));
    return combine(results);
  }

  if (candidate.specs.type !== build.mainboard.specs.ramType) {
    results.push(fail([`RAM-Typ ${candidate.specs.type} wird vom Mainboard (${build.mainboard.specs.ramType}) nicht unterstützt.`]));
    return combine(results);
  }
  results.push(ok());

  if (build.mainboard.specs.maxRamCapacityGb && candidate.specs.capacityGb > build.mainboard.specs.maxRamCapacityGb) {
    results.push(
      fail([`RAM-Kapazität ${candidate.specs.capacityGb}GB überschreitet Mainboard-Limit von ${build.mainboard.specs.maxRamCapacityGb}GB.`]),
    );
  } else {
    results.push(ok());
  }

  if (build.mainboard.specs.maxRamSpeedMhz && candidate.specs.speedMhz > build.mainboard.specs.maxRamSpeedMhz) {
    results.push(
      warn([`RAM-Geschwindigkeit ${candidate.specs.speedMhz}MHz liegt über dem Mainboard-Limit von ${build.mainboard.specs.maxRamSpeedMhz}MHz.`]),
    );
  } else {
    results.push(ok());
  }

  return combine(results);
}
