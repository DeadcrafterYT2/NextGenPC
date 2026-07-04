import { ok, warn, fail, pending } from '../types.js';
import { combine, estimatePerformanceTier } from './_shared.js';

/** CPU: socket vs. mainboard, TDP vs. cooling, and a GPU pairing bottleneck hint. */
export function checkCpu(candidate, build) {
  const results = [];

  if (!build.mainboard) {
    results.push(pending(['Mainboard noch nicht gewählt - Sockel-Kompatibilität kann nicht geprüft werden.']));
  } else if (build.mainboard.specs.socket !== candidate.specs.socket) {
    results.push(
      fail([`CPU-Sockel ${candidate.specs.socket} passt nicht zu Mainboard-Sockel ${build.mainboard.specs.socket}.`]),
    );
  } else {
    results.push(ok());
  }

  if (!build.cooler) {
    results.push(pending(['Kühler noch nicht gewählt - TDP-Verhältnis kann nicht geprüft werden.']));
  } else if (build.cooler.specs.tdpRatingWatts < candidate.specs.tdpWatts) {
    results.push(
      fail([
        `Kühler ist mit ${build.cooler.specs.tdpRatingWatts}W für die CPU-TDP von ${candidate.specs.tdpWatts}W nicht ausreichend dimensioniert.`,
      ]),
    );
  } else if (build.cooler.specs.tdpRatingWatts < candidate.specs.tdpWatts * 1.15) {
    results.push(
      warn([
        `Kühler bietet nur geringen Puffer über der CPU-TDP (${build.cooler.specs.tdpRatingWatts}W vs. ${candidate.specs.tdpWatts}W).`,
      ]),
    );
  } else {
    results.push(ok());
  }

  if (!build.gpu) {
    results.push(pending(['GPU noch nicht gewählt - Bottleneck-Einschätzung nicht möglich.']));
  } else {
    const cpuTier = estimatePerformanceTier(candidate.specs, candidate.purchasePrice);
    const gpuTier = estimatePerformanceTier(build.gpu.specs, build.gpu.purchasePrice);
    if (gpuTier - cpuTier >= 2) {
      results.push(warn([`CPU könnte die gewählte GPU ausbremsen (CPU-Tier ${cpuTier} vs. GPU-Tier ${gpuTier}).`]));
    } else {
      results.push(ok());
    }
  }

  return combine(results);
}
