import { SupplierUnavailableError } from './errors.js';

/**
 * Common adapter interface every supplier integration must implement.
 * Concrete providers (Digitec, Amazon, Brack, ...) extend this and only
 * need to implement the underlying data access - shared validation and
 * the "not implemented" guard live here.
 */
export class SupplierProvider {
  /** @param {string} key - stable identifier, e.g. "digitec" */
  constructor(key, { legalBasis } = {}) {
    if (new.target === SupplierProvider) {
      throw new TypeError('SupplierProvider is abstract and cannot be instantiated directly');
    }
    this.key = key;
    // Documents which lawful data source this integration relies on
    // (official API, affiliate feed, partner program, manual entry, ...).
    this.legalBasis = legalBasis ?? 'unspecified';
  }

  /** @returns {Promise<import('./types.js').SupplierProduct[]>} */
  async searchProducts(_query) {
    throw new SupplierUnavailableError(this.key, 'searchProducts not implemented');
  }

  /** @returns {Promise<import('./types.js').SupplierProduct>} */
  async getProduct(_productId) {
    throw new SupplierUnavailableError(this.key, 'getProduct not implemented');
  }

  /** @returns {Promise<import('./types.js').AvailabilityInfo>} */
  async getAvailability(_productId) {
    throw new SupplierUnavailableError(this.key, 'getAvailability not implemented');
  }

  /** @returns {Promise<{ price: number, currency: string }>} */
  async getPrice(_productId) {
    throw new SupplierUnavailableError(this.key, 'getPrice not implemented');
  }

  /** @returns {Promise<string>} */
  async getProductUrl(_productId) {
    throw new SupplierUnavailableError(this.key, 'getProductUrl not implemented');
  }

  /** @returns {Promise<import('./types.js').SupplierProduct[]>} */
  async getAlternatives(_product) {
    throw new SupplierUnavailableError(this.key, 'getAlternatives not implemented');
  }
}
