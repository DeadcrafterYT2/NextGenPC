import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CompatibilityEngine } from '../src/compatibility/CompatibilityEngine.js';
import { CompatibilityStatus } from '../src/compatibility/types.js';

const engine = new CompatibilityEngine();

const am5Mainboard = {
  name: 'MSI B650',
  category: 'mainboard',
  purchasePrice: 200,
  specs: { socket: 'AM5', ramType: 'DDR5', formFactor: 'ATX', m2Slots: 2, pcieVersion: 4, maxRamCapacityGb: 128, maxRamSpeedMhz: 6000 },
};

const am5Cpu = {
  name: 'Ryzen 7 7800X3D',
  category: 'cpu',
  purchasePrice: 400,
  specs: { socket: 'AM5', tdpWatts: 120 },
};

const am4Cpu = {
  name: 'Ryzen 5 5600',
  category: 'cpu',
  purchasePrice: 150,
  specs: { socket: 'AM4', tdpWatts: 65 },
};

test('CPU without a mainboard selected is unknown_pending, not compatible/incompatible', () => {
  const result = engine.evaluateComponent('cpu', am5Cpu, {});
  assert.equal(result.status, CompatibilityStatus.UNKNOWN_PENDING);
});

test('CPU socket mismatch with mainboard is flagged incompatible', () => {
  const result = engine.evaluateComponent('cpu', am4Cpu, { mainboard: am5Mainboard });
  assert.equal(result.status, CompatibilityStatus.INCOMPATIBLE);
  assert.match(result.reasons.join(' '), /Sockel/);
});

test('CPU socket match with mainboard is compatible (other checks pending)', () => {
  const result = engine.evaluateComponent('cpu', am5Cpu, { mainboard: am5Mainboard });
  // cooler/gpu still missing -> overall pending, but no hard failure
  assert.equal(result.status, CompatibilityStatus.UNKNOWN_PENDING);
  assert.ok(!result.reasons.some((r) => r.includes('Sockel')));
});

test('RAM type mismatch (DDR4 on a DDR5 board) is incompatible', () => {
  const ddr4Ram = { name: 'Corsair 16GB DDR4', category: 'ram', purchasePrice: 60, specs: { type: 'DDR4', capacityGb: 16, speedMhz: 3200 } };
  const result = engine.evaluateComponent('ram', ddr4Ram, { mainboard: am5Mainboard });
  assert.equal(result.status, CompatibilityStatus.INCOMPATIBLE);
});

test('GPU too long for the case is incompatible', () => {
  const gpu = { name: 'RTX 4090', category: 'gpu', purchasePrice: 1800, specs: { lengthMm: 340, tdpWatts: 450, recommendedPsuWatts: 850, powerConnectors: ['12VHPWR'] } };
  const smallCase = { name: 'Mini ITX Case', category: 'case', purchasePrice: 90, specs: { formFactorSupport: ['MiniITX'], maxGpuLengthMm: 300, maxCoolerHeightMm: 150, radiatorSupport: [] } };
  const result = engine.evaluateComponent('gpu', gpu, { case: smallCase });
  assert.equal(result.status, CompatibilityStatus.INCOMPATIBLE);
  assert.match(result.reasons.join(' '), /Länge/);
});

test('PSU without enough wattage headroom triggers a warning, not a hard failure', () => {
  const psu = { name: 'Generic 400W', category: 'psu', purchasePrice: 70, specs: { wattage: 400, efficiencyRating: '80+ Bronze', connectors: ['12VHPWR'] } };
  const build = {
    cpu: am5Cpu,
    gpu: { name: 'RTX 4070', category: 'gpu', purchasePrice: 600, specs: { tdpWatts: 220, powerConnectors: ['12VHPWR'] } },
  };
  const result = engine.evaluateComponent('psu', psu, build);
  assert.equal(result.status, CompatibilityStatus.COMPATIBLE_WITH_WARNING);
});

test('evaluateBuild aggregates the worst status across all selected components', () => {
  const build = { mainboard: am5Mainboard, cpu: am4Cpu };
  const { overallStatus } = engine.evaluateBuild(build);
  assert.equal(overallStatus, CompatibilityStatus.INCOMPATIBLE);
});
