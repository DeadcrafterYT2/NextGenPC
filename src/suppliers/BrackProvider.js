import { SupplierProvider } from './SupplierProvider.js';
import { SupplierUnavailableError } from './errors.js';
import { AvailabilityStatus } from './types.js';

/**
 * Brack.ch adapter. Brack operates an official partner/reseller API for
 * registered business partners - configure BRACK_API_BASE_URL and
 * BRACK_API_KEY once a partner contract is in place.
 */
export class BrackProvider extends SupplierProvider {
  constructor({ baseUrl = process.env.BRACK_API_BASE_URL, apiKey = process.env.BRACK_API_KEY, fetchImpl = fetch } = {}) {
    super('brack', { legalBasis: 'official-partner-api' });
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
    this.fetchImpl = fetchImpl;
  }

  _assertConfigured() {
    if (!this.baseUrl || !this.apiKey) {
      throw new SupplierUnavailableError(this.key, 'no API credentials configured');
    }
  }

  async _request(path) {
    this._assertConfigured();
    let response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        headers: { 'X-Api-Key': this.apiKey },
      });
    } catch (err) {
      throw new SupplierUnavailableError(this.key, `request failed: ${err.message}`);
    }
    if (!response.ok) {
      throw new SupplierUnavailableError(this.key, `upstream returned ${response.status}`);
    }
    return response.json();
  }

  async searchProducts(query) {
    const data = await this._request(`/articles?search=${encodeURIComponent(query)}`);
    return (data.articles ?? []).map((item) => this._toProduct(item));
  }

  async getProduct(productId) {
    const item = await this._request(`/articles/${encodeURIComponent(productId)}`);
    return this._toProduct(item);
  }

  async getAvailability(productId) {
    const item = await this._request(`/articles/${encodeURIComponent(productId)}/stock`);
    return {
      status: this._mapStatus(item.availability),
      leadTimeText: item.deliveryTimeText ?? null,
      leadTimeDays: item.deliveryTimeDays ?? null,
      supplier: this.key,
    };
  }

  async getPrice(productId) {
    const item = await this._request(`/articles/${encodeURIComponent(productId)}`);
    return { price: item.price, currency: item.currency ?? 'CHF' };
  }

  async getProductUrl(productId) {
    const item = await this._request(`/articles/${encodeURIComponent(productId)}`);
    return item.url;
  }

  async getAlternatives(product) {
    const data = await this._request(`/articles/${encodeURIComponent(product.productId)}/similar`);
    return (data.articles ?? []).map((item) => this._toProduct(item));
  }

  _mapStatus(raw) {
    const map = {
      available: AvailabilityStatus.IN_STOCK,
      few_left: AvailabilityStatus.LOW_STOCK,
      preorder: AvailabilityStatus.AVAILABLE_SOON,
      backorder: AvailabilityStatus.BACKORDER,
      sold_out: AvailabilityStatus.OUT_OF_STOCK,
    };
    return map[raw] ?? AvailabilityStatus.UNKNOWN;
  }

  _toProduct(item) {
    return {
      productId: String(item.id),
      supplier: this.key,
      name: item.name,
      category: item.category,
      specs: item.specs ?? {},
      purchasePrice: item.price,
      currency: item.currency ?? 'CHF',
      url: item.url,
    };
  }
}
