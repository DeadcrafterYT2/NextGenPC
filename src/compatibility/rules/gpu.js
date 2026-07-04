import { ok, warn, fail, pending } from '../types.js';
import { combine, estimatePerformanceTier } from './_shared.js';

/** GPU: case length, PSU wattage/connectors, CPU bottleneck hint, intended use case. */
export function checkGpu(candidate, build) {
  const results = [];

  if (!build.case) {
    results.push(pending(['Gehäuse noch nicht gewählt - Längen-Check nicht möglich.']));
  } else if (candidate.specs.lengthMm > build.case.specs.maxGpuLengthMm) {
    results.push(
      fail([`GPU-Länge ${candidate.specs.lengthMm}mm überschreitet maximale Gehäuse-Länge von ${build.case.specs.maxGpuLengthMm}mm.`]),
    );
  } else {
    results.push(ok());
  }

  if (!build.psu) {
    results.push(pending(['Netzteil noch nicht gewählt - Leistungsbedarf kann nicht geprüft werden.']));
  } else if (build.psu.specs.wattage < candidate.specs.recommendedPsuWatts) {
    results.push(
      fail([`Netzteil (${build.psu.specs.wattage}W) liegt unter empfohlener Leistung von ${candidate.specs.recommendedPsuWatts}W für diese GPU.`]),
    );
  } else {
    const missingConnectors = (candidate.specs.powerConnectors ?? []).filter(
      (c) => !(build.psu.specs.connectors ?? []).includes(c),
    );
    if (missingConnectors.length) {
      results.push(fail([`Netzteil bietet nicht die benötigten Stromanschlüsse: ${missingConnectors.join(', ')}.`]));
    } else {
      results.push(ok());
    }
  }

  if (!build.cpu) {
    results.push(pending(['CPU noch nicht gewählt - Bottleneck-Einschätzung nicht möglich.']));
  } else {
    const cpuTier = estimatePerformanceTier(build.cpu.specs, build.cpu.purchasePrice);
    const gpuTier = estimatePerformanceTier(candidate.specs, candidate.purchasePrice);
    if (gpuTier - cpuTier >= 2) {
      results.push(warn([`Gewählte CPU könnte diese GPU ausbremsen (CPU-Tier ${cpuTier} vs. GPU-Tier ${gpuTier}).`]));
    } else {
      results.push(ok());
    }
  }

  if (build.intendedUseCase && candidate.specs.useCase && !candidate.specs.useCase.includes(build.intendedUseCase)) {
    results.push(
      warn([`GPU ist primär für ${candidate.specs.useCase.join('/')} ausgelegt, gewünschter Einsatzzweck ist ${build.intendedUseCase}.`]),
    );
  } else {
    results.push(ok());
  }

  return combine(results);
}
