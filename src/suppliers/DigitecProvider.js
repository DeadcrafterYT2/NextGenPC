import { SupplierProvider } from './SupplierProvider.js';
import { SupplierUnavailableError } from './errors.js';
import { AvailabilityStatus } from './types.js';

/**
 * Digitec.ch adapter.
 *
 * Digitec has no public self-service product API today, so this adapter
 * is written against a configurable REST endpoint (official API / partner
 * feed once available) rather than scraping the storefront. Until such an
 * integration is contracted and DIGITEC_API_BASE_URL / DIGITEC_API_KEY are
 * configured, every call fails fast with SupplierUnavailableError so the
 * SupplierRegistry falls through to the next configured supplier - this is
 * the "Digitec technically not integrable" fallback path the business
 * requested.
 */
export class DigitecProvider extends SupplierProvider {
  constructor({ baseUrl = process.env.DIGITEC_API_BASE_URL, apiKey = process.env.DIGITEC_API_KEY, fetchImpl = fetch } = {}) {
    super('digitec', { legalBasis: 'official-api-or-partner-feed' });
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
        headers: { Authorization: `Bearer ${this.apiKey}` },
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
    const data = await this._request(`/search?q=${encodeURIComponent(query)}`);
    return (data.items ?? []).map((item) => this._toProduct(item));
  }

  async getProduct(productId) {
    const item = await this._request(`/products/${encodeURIComponent(productId)}`);
    return this._toProduct(item);
  }

  async getAvailability(productId) {
    const item = await this._request(`/products/${encodeURIComponent(productId)}/availability`);
    return {
      status: this._mapStatus(item.stockStatus),
      leadTimeText: item.leadTimeText ?? null,
      leadTimeDays: item.leadTimeDays ?? null,
      supplier: this.key,
    };
  }

  async getPrice(productId) {
    const item = await this._request(`/products/${encodeURIComponent(productId)}`);
    return { price: item.price, currency: item.currency ?? 'CHF' };
  }

  async getProductUrl(productId) {
    const item = await this._request(`/products/${encodeURIComponent(productId)}`);
    return item.url;
  }

  async getAlternatives(product) {
    const data = await this._request(`/products/${encodeURIComponent(product.productId)}/alternatives`);
    return (data.items ?? []).map((item) => this._toProduct(item));
  }

  _mapStatus(rawStatus) {
    const map = {
      IN_STOCK: AvailabilityStatus.IN_STOCK,
      LOW_STOCK: AvailabilityStatus.LOW_STOCK,
      PREORDER: AvailabilityStatus.AVAILABLE_SOON,
      BACKORDER: AvailabilityStatus.BACKORDER,
      OUT_OF_STOCK: AvailabilityStatus.OUT_OF_STOCK,
    };
    return map[rawStatus] ?? AvailabilityStatus.UNKNOWN;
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
