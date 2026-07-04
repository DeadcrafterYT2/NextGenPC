import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AvailabilityService } from '../src/availability/AvailabilityService.js';
import { AvailabilityStatus } from '../src/suppliers/types.js';
import { Role } from '../src/roles.js';

const internal = {
  status: AvailabilityStatus.OUT_OF_STOCK,
  supplier: 'digitec',
  url: 'https://digitec.ch/secret-link',
  purchasePrice: 199.5,
  leadTimeText: '5-7 Werktage',
  alternativeSuppliers: ['brack'],
  internalNotes: 'Preis mit Grossist verhandelt',
};

test('customers never see supplier, link, price, lead time or notes', () => {
  const view = new AvailabilityService().buildView(internal, Role.CUSTOMER);
  assert.deepEqual(view, { status: 'Alternative empfohlen' });
});

test('employees and admins see the full procurement picture', () => {
  const view = new AvailabilityService().buildView(internal, Role.EMPLOYEE);
  assert.equal(view.supplier, 'digitec');
  assert.equal(view.merchantUrl, 'https://digitec.ch/secret-link');
  assert.equal(view.purchasePrice, 199.5);
  assert.equal(view.customerLabel, 'Alternative empfohlen');

  const adminView = new AvailabilityService().buildView(internal, Role.ADMIN);
  assert.equal(adminView.internalNotes, 'Preis mit Grossist verhandelt');
});

test('every availability status maps to a neutral customer label', () => {
  const service = new AvailabilityService();
  for (const status of Object.values(AvailabilityStatus)) {
    const view = service.buildView({ ...internal, status }, Role.CUSTOMER);
    assert.equal(typeof view.status, 'string');
    assert.ok(!view.status.toLowerCase().includes('digitec'));
  }
});
