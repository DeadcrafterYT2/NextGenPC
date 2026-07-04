import { ok, warn, fail, pending } from '../types.js';
import { combine } from './_shared.js';

/** SSD: interface vs. free mainboard slots, sensible capacity for the intended use case. */
export function checkSsd(candidate, build) {
  const results = [];

  if (!build.mainboard) {
    results.push(pending(['Mainboard noch nicht gewählt - Slot-Kompatibilität kann nicht geprüft werden.']));
  } else if (candidate.specs.interface === 'M.2' || candidate.specs.interface === 'PCIe') {
    const existingM2Count = (build.ssd ?? []).filter((s) => s.specs.interface === 'M.2' || s.specs.interface === 'PCIe').length;
    if (existingM2Count + 1 > (build.mainboard.specs.m2Slots ?? 0)) {
      results.push(fail([`Keine freien M.2-Slots mehr auf dem Mainboard (${build.mainboard.specs.m2Slots ?? 0} vorhanden).`]));
    } else {
      results.push(ok());
    }
  } else if (candidate.specs.interface === 'SATA') {
    results.push(ok());
  } else {
    results.push(warn(['Unbekannte SSD-Schnittstelle - bitte manuell prüfen.']));
  }

  if (build.intendedUseCase === 'workstation' && candidate.specs.capacityGb < 1000) {
    results.push(warn(['Kapazität könnte für den Workstation-Einsatzzweck knapp sein.']));
  } else {
    results.push(ok());
  }

  return combine(results);
}
