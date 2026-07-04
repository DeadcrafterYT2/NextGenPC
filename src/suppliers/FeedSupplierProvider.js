import { readFile } from 'node:fs/promises';
import { SupplierProvider } from './SupplierProvider.js';
import { SupplierUnavailableError } from './errors.js';
import { AvailabilityStatus } from './types.js';

/**
 * Generic adapter for suppliers that publish a machine-readable product
 * feed (affiliate feed, CSV export, partner data dump) instead of a live
 * API - e.g. Alternate, Microspot, Steg Electronics. Reads a local JSON
 * feed file refreshed by whatever ingestion job pulls the official feed;
 * never touches the storefront directly, so there is no scraping risk.
 *
 * Feed format: [{ id, name, category, specs, price, currency, url,
 *   availability, leadTimeText, leadTimeDays }, ...]
 */
export class FeedSupplierProvider extends SupplierProvider {
  constructor(key, { feedPath, cacheTtlMs = 5 * 60 * 1000 } = {}) {
    super(key, { legalBasis: 'product-feed-or-affiliate-feed' });
    this.feedPath = feedPath;
    this.cacheTtlMs = cacheTtlMs;
    this._cache = null;
    this._cacheLoadedAt = 0;
  }

  async _loadFeed() {
    if (!this.feedPath) {
      throw new SupplierUnavailableError(this.key, 'no feed configured');
    }
    const isFresh = this._cache && Date.now() - this._cacheLoadedAt < this.cacheTtlMs;
    if (isFresh) return this._cache;

    let raw;
    try {
      raw = await readFile(this.feedPath, 'utf-8');
    } catch (err) {
      throw new SupplierUnavailableError(this.key, `feed unreadable: ${err.message}`);
    }
    try {
      this._cache = JSON.parse(raw);
      this._cacheLoadedAt = Date.now();
      return this._cache;
    } catch (err) {
      throw new SupplierUnavailableError(this.key, `feed malformed: ${err.message}`);
    }
  }

  async searchProducts(query) {
    const feed = await this._loadFeed();
    const needle = query.toLowerCase();
    return feed
      .filter((item) => item.name.toLowerCase().includes(needle))
      .map((item) => this._toProduct(item));
  }

  async getProduct(productId) {
    const feed = await this._loadFeed();
    const item = feed.find((entry) => String(entry.id) === String(productId));
    if (!item) throw new SupplierUnavailableError(this.key, 'product not in feed');
    return this._toProduct(item);
  }

  async getAvailability(productId) {
    const feed = await this._loadFeed();
    const item = feed.find((entry) => String(entry.id) === String(productId));
    if (!item) throw new SupplierUnavailableError(this.key, 'product not in feed');
    return {
      status: this._mapStatus(item.availability),
      leadTimeText: item.leadTimeText ?? null,
      leadTimeDays: item.leadTimeDays ?? null,
      supplier: this.key,
    };
  }

  async getPrice(productId) {
    const item = await this.getProduct(productId);
    return { price: item.purchasePrice, currency: item.currency };
  }

  async getProductUrl(productId) {
    const item = await this.getProduct(productId);
    return item.url;
  }

  async getAlternatives(product) {
    const feed = await this._loadFeed();
    return feed
      .filter((item) => item.category === product.category && String(item.id) !== String(product.productId))
      .map((item) => this._toProduct(item));
  }

  _mapStatus(raw) {
    if (Object.values(AvailabilityStatus).includes(raw)) return raw;
    return AvailabilityStatus.UNKNOWN;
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
