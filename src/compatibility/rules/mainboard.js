import { ok, warn, fail, pending } from '../types.js';
import { combine } from './_shared.js';

/** Mainboard: CPU socket, RAM type, form factor vs. case, M.2 slots, PCIe compatibility for GPU. */
export function checkMainboard(candidate, build) {
  const results = [];

  if (!build.cpu) {
    results.push(pending(['CPU noch nicht gewählt.']));
  } else if (candidate.specs.socket !== build.cpu.specs.socket) {
    results.push(fail([`Mainboard-Sockel ${candidate.specs.socket} passt nicht zur gewählten CPU (${build.cpu.specs.socket}).`]));
  } else {
    results.push(ok());
  }

  if (!build.ram) {
    results.push(pending(['RAM noch nicht gewählt.']));
  } else if (candidate.specs.ramType !== build.ram.specs.type) {
    results.push(fail([`Mainboard unterstützt ${candidate.specs.ramType}, gewählter RAM ist ${build.ram.specs.type}.`]));
  } else if (candidate.specs.maxRamSpeedMhz && build.ram.specs.speedMhz > candidate.specs.maxRamSpeedMhz) {
    results.push(
      warn([
        `RAM-Geschwindigkeit (${build.ram.specs.speedMhz}MHz) liegt über dem offiziell unterstützten Mainboard-Limit (${candidate.specs.maxRamSpeedMhz}MHz) - läuft ggf. nur per XMP/EXPO.`,
      ]),
    );
  } else {
    results.push(ok());
  }

  if (!build.case) {
    results.push(pending(['Gehäuse noch nicht gewählt.']));
  } else if (!candidate.specs.formFactor || !build.case.specs.formFactorSupport?.includes(candidate.specs.formFactor)) {
    results.push(fail([`Gehäuse unterstützt Formfaktor ${candidate.specs.formFactor} nicht.`]));
  } else {
    results.push(ok());
  }

  const existingSsds = build.ssd ?? [];
  const m2SsdCount = existingSsds.filter((s) => s.specs.interface === 'M.2' || s.specs.interface === 'PCIe').length;
  if (m2SsdCount > 0 && candidate.specs.m2Slots < m2SsdCount) {
    results.push(fail([`Nur ${candidate.specs.m2Slots} M.2-Slot(s) vorhanden, aber ${m2SsdCount} M.2/PCIe-SSD(s) gewählt.`]));
  } else {
    results.push(ok());
  }

  if (!build.gpu) {
    results.push(pending(['GPU noch nicht gewählt.']));
  } else if (candidate.specs.pcieVersion && build.gpu.specs.pcieVersion && candidate.specs.pcieVersion < build.gpu.specs.pcieVersion) {
    results.push(
      warn([
        `Mainboard bietet nur PCIe ${candidate.specs.pcieVersion}, GPU ist für PCIe ${build.gpu.specs.pcieVersion} ausgelegt - läuft, aber ohne volle Bandbreite.`,
      ]),
    );
  } else {
    results.push(ok());
  }

  return combine(results);
}
