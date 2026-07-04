/**
 * End-to-end walkthrough of the multi-supplier / availability / compatibility
 * / pricing architecture. Run with: npm run demo
 *
 * No real API keys are configured here on purpose, so Digitec/Brack/Amazon
 * all fail fast and the chain falls through to the manually maintained
 * catalog - exactly the fallback path the business asked for.
 */
import {
  Role,
  DigitecProvider,
  BrackProvider,
  AmazonProvider,
  AlternateProvider,
  ManualSupplierProvider,
  SupplierRegistry,
  AvailabilityService,
  ProcurementResolver,
  CompatibilityEngine,
  MarkupEngine,
  PricingService,
} from '../src/index.js';

const registry = new SupplierRegistry([
  new DigitecProvider(),
  new BrackProvider(),
  new AmazonProvider(),
  new AlternateProvider(),
  new ManualSupplierProvider(),
]);

console.log('--- 1. Multi-supplier lookup with automatic fallback ---');
const cpuProduct = await registry.getProduct('manual-cpu-7800x3d');
console.log(`Resolved "${cpuProduct.name}" via supplier: ${cpuProduct.resolvedBy}`);

console.log('\n--- 2. Availability: role-based visibility ---');
const availabilityService = new AvailabilityService();
const rawAvailability = await registry.getAvailability('manual-cpu-7800x3d');
console.log('Customer sees:', availabilityService.buildView(rawAvailability, Role.CUSTOMER));
console.log('Employee sees:', availabilityService.buildView(rawAvailability, Role.EMPLOYEE));

console.log('\n--- 3. Procurement fallback for an unavailable part ---');
const resolver = new ProcurementResolver(registry);
const gpuProduct = await registry.getProduct('manual-gpu-4070super');
const resolution = await resolver.resolve(gpuProduct);
console.log('Resolution strategy used:', resolution.resolution);

console.log('\n--- 4. Per-component compatibility while configuring a build ---');
const engine = new CompatibilityEngine();
const build = {
  mainboard: { name: 'MSI B650', category: 'mainboard', purchasePrice: 200, specs: { socket: 'AM5', ramType: 'DDR5', formFactor: 'ATX', m2Slots: 2, pcieVersion: 4, maxRamCapacityGb: 128, maxRamSpeedMhz: 6000 } },
};
const cpuCheck = engine.evaluateComponent(
  'cpu',
  { name: cpuProduct.name, category: 'cpu', purchasePrice: cpuProduct.purchasePrice, specs: cpuProduct.specs },
  build,
);
console.log(`CPU card status: ${cpuCheck.status}`, cpuCheck.reasons);

console.log('\n--- 5. Markup + final pricing ---');
const markupEngine = await MarkupEngine.loadDefault();
const pricingService = new PricingService(markupEngine);

const pricing = pricingService.calculate({
  purchasePrice: 2400,
  markupContext: {
    componentCount: 9,
    distinctSupplierCount: 3,
    availabilityStatuses: ['unknown', 'low_stock'],
    complexityTier: 'workstation',
    assemblyEffort: 'custom',
  },
  assemblyCost: 80,
  serviceCost: 40,
});

console.log('Internal view:', pricingService.buildView(pricing, Role.ADMIN));
console.log('Customer view:', pricingService.buildView(pricing, Role.CUSTOMER));
