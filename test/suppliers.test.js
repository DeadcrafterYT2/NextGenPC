import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SupplierProvider } from '../src/suppliers/SupplierProvider.js';
import { SupplierUnavailableError } from '../src/suppliers/errors.js';
import { SupplierRegistry } from '../src/suppliers/SupplierRegistry.js';
import { AvailabilityStatus } from '../src/suppliers/types.js';

class FakeProvider extends SupplierProvider {
  constructor(key, { product = null, availability = null } = {}) {
    super(key);
    this._product = product;
    this._availability = availability;
  }

  async getProduct(productId) {
    if (!this._product) throw new SupplierUnavailableError(this.key, 'no data');
    return this._product;
  }

  async getAvailability(productId) {
    if (!this._availability) throw new SupplierUnavailableError(this.key, 'no data');
    return this._availability;
  }

  async searchProducts(query) {
    return this._product && this._product.name.includes(query) ? [this._product] : [];
  }

  async getAlternatives(product) {
    return this._product ? [this._product] : [];
  }
}

test('SupplierProvider cannot be instantiated directly', () => {
  assert.throws(() => new SupplierProvider('x'), TypeError);
});

test('SupplierRegistry falls through to the next provider when the first is unavailable', async () => {
  const digitec = new FakeProvider('digitec'); // no data configured -> always throws
  const brack = new FakeProvider('brack', {
    product: { productId: '1', supplier: 'brack', name: 'RTX 4070', category: 'gpu', specs: {}, purchasePrice: 600, currency: 'CHF', url: 'https://brack.ch/1' },
  });
  const registry = new SupplierRegistry([digitec, brack]);

  const product = await registry.getProduct('1');
  assert.equal(product.resolvedBy, 'brack');
  assert.equal(product.name, 'RTX 4070');
});

test('SupplierRegistry throws SupplierUnavailableError when every provider fails', async () => {
  const registry = new SupplierRegistry([new FakeProvider('digitec'), new FakeProvider('brack')]);
  await assert.rejects(() => registry.getProduct('missing'), SupplierUnavailableError);
});

test('SupplierRegistry.getAvailability picks the first provider with data', async () => {
  const digitec = new FakeProvider('digitec');
  const amazon = new FakeProvider('amazon', {
    availability: { status: AvailabilityStatus.IN_STOCK, leadTimeText: null, leadTimeDays: 1, supplier: 'amazon' },
  });
  const registry = new SupplierRegistry([digitec, amazon]);

  const availability = await registry.getAvailability('1');
  assert.equal(availability.resolvedBy, 'amazon');
  assert.equal(availability.status, AvailabilityStatus.IN_STOCK);
});
