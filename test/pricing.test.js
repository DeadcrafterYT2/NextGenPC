import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MarkupEngine } from '../src/pricing/MarkupEngine.js';
import { PricingService } from '../src/pricing/PricingService.js';
import { Role } from '../src/roles.js';

test('markup is always clamped between 10% and 40%', async () => {
  const engine = await MarkupEngine.loadDefault();

  const simple = engine.calculate({
    componentCount: 3,
    distinctSupplierCount: 1,
    availabilityStatuses: ['in_stock'],
    complexityTier: 'simple',
  });
  assert.equal(simple.percent, 10);

  const extreme = engine.calculate({
    componentCount: 20,
    distinctSupplierCount: 6,
    availabilityStatuses: ['out_of_stock', 'backorder'],
    complexityTier: 'special_order',
    assemblyEffort: 'watercooling',
    urgency: 'express',
    priceVolatilityRisk: 'high',
    supportWarrantyEffort: 'extended',
  });
  assert.equal(extreme.percent, 40);
});

test('more complex builds produce a higher (or equal) markup than simple ones', async () => {
  const engine = await MarkupEngine.loadDefault();
  const simple = engine.calculate({ componentCount: 4, distinctSupplierCount: 1, availabilityStatuses: ['in_stock'], complexityTier: 'simple' });
  const workstation = engine.calculate({ componentCount: 9, distinctSupplierCount: 3, availabilityStatuses: ['unknown'], complexityTier: 'workstation' });
  assert.ok(workstation.percent > simple.percent);
  assert.match(workstation.justification, /Workstation-Build mit 9 Komponenten, 3 Lieferant/);
});

test('only admins may update markup rules', async () => {
  const engine = await MarkupEngine.loadDefault();
  assert.throws(() => engine.updateRules({ ...engine.getRules(), basePercent: 15 }, Role.EMPLOYEE));
  assert.doesNotThrow(() => engine.updateRules({ ...engine.getRules(), basePercent: 15 }, Role.ADMIN));
});

test('PricingService applies Einkaufspreis x (1 + Aufschlag%) + Montage + Service', async () => {
  const engine = await MarkupEngine.loadDefault();
  const pricing = new PricingService(engine);

  const result = pricing.calculate({
    purchasePrice: 1000,
    markupContext: { componentCount: 4, distinctSupplierCount: 1, availabilityStatuses: ['in_stock'], complexityTier: 'simple' },
    assemblyCost: 50,
    serviceCost: 20,
  });

  assert.equal(result.markupPercent, 10);
  assert.equal(result.markupAmount, 100);
  assert.equal(result.sellPrice, 1170); // 1000 + 100 + 50 + 20
});

test('customer pricing view never exposes purchase price or margin', async () => {
  const engine = await MarkupEngine.loadDefault();
  const pricing = new PricingService(engine);
  const result = pricing.calculate({
    purchasePrice: 1000,
    markupContext: { componentCount: 9, distinctSupplierCount: 3, availabilityStatuses: ['unknown'], complexityTier: 'workstation' },
  });

  const customerView = pricing.buildView(result, Role.CUSTOMER);
  assert.deepEqual(Object.keys(customerView).sort(), ['finalPrice', 'includedServices']);

  const internalView = pricing.buildView(result, Role.ADMIN);
  assert.ok('margin' in internalView);
  assert.ok('justification' in internalView);
});
