import { SupplierProvider } from './SupplierProvider.js';
import { SupplierUnavailableError } from './errors.js';
import { AvailabilityStatus } from './types.js';

/**
 * Amazon adapter, built against the official Product Advertising API (PA-API)
 * affiliate program. Requires an active Associates account - configure
 * AMAZON_ACCESS_KEY, AMAZON_SECRET_KEY and AMAZON_PARTNER_TAG.
 */
export class AmazonProvider extends SupplierProvider {
  constructor({
    accessKey = process.env.AMAZON_ACCESS_KEY,
    secretKey = process.env.AMAZON_SECRET_KEY,
    partnerTag = process.env.AMAZON_PARTNER_TAG,
    host = process.env.AMAZON_PA_API_HOST ?? 'webservices.amazon.de',
    fetchImpl = fetch,
  } = {}) {
    super('amazon', { legalBasis: 'official-affiliate-api-pa-api' });
    this.accessKey = accessKey;
    this.secretKey = secretKey;
    this.partnerTag = partnerTag;
    this.host = host;
    this.fetchImpl = fetchImpl;
  }

  _assertConfigured() {
    if (!this.accessKey || !this.secretKey || !this.partnerTag) {
      throw new SupplierUnavailableError(this.key, 'no PA-API credentials configured');
    }
  }

  async _call(operation, payload) {
    this._assertConfigured();
    let response;
    try {
      response = await this.fetchImpl(`https://${this.host}/paapi5/${operation.toLowerCase()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, PartnerTag: this.partnerTag }),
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
    const data = await this._call('SearchItems', { Keywords: query });
    return (data.ItemsResult?.Items ?? []).map((item) => this._toProduct(item));
  }

  async getProduct(productId) {
    const data = await this._call('GetItems', { ItemIds: [productId] });
    const item = data.ItemsResult?.Items?.[0];
    if (!item) throw new SupplierUnavailableError(this.key, 'product not found');
    return this._toProduct(item);
  }

  async getAvailability(productId) {
    const product = await this.getProduct(productId);
    return {
      status: product._availability ?? AvailabilityStatus.UNKNOWN,
      leadTimeText: null,
      leadTimeDays: null,
      supplier: this.key,
    };
  }

  async getPrice(productId) {
    const product = await this.getProduct(productId);
    return { price: product.purchasePrice, currency: product.currency };
  }

  async getProductUrl(productId) {
    const product = await this.getProduct(productId);
    return product.url;
  }

  async getAlternatives(product) {
    const data = await this._call('SearchItems', { Keywords: product.name });
    return (data.ItemsResult?.Items ?? [])
      .filter((item) => item.ASIN !== product.productId)
      .map((item) => this._toProduct(item));
  }

  _toProduct(item) {
    const availabilityText = item.Offers?.Listings?.[0]?.Availability?.Message ?? '';
    return {
      productId: item.ASIN,
      supplier: this.key,
      name: item.ItemInfo?.Title?.DisplayValue,
      category: item.ItemInfo?.Classifications?.ProductGroup?.DisplayValue ?? 'unknown',
      specs: {},
      purchasePrice: item.Offers?.Listings?.[0]?.Price?.Amount,
      currency: item.Offers?.Listings?.[0]?.Price?.Currency ?? 'CHF',
      url: item.DetailPageURL,
      _availability: this._mapAvailabilityText(availabilityText),
    };
  }

  _mapAvailabilityText(text) {
    const lower = text.toLowerCase();
    if (lower.includes('in stock')) return AvailabilityStatus.IN_STOCK;
    if (lower.includes('only') && lower.includes('left')) return AvailabilityStatus.LOW_STOCK;
    if (lower.includes('order soon') || lower.includes('pre-order')) return AvailabilityStatus.AVAILABLE_SOON;
    if (lower.includes('unavailable') || lower.includes('out of stock')) return AvailabilityStatus.OUT_OF_STOCK;
    if (!text) return AvailabilityStatus.UNKNOWN;
    return AvailabilityStatus.BACKORDER;
  }
}
