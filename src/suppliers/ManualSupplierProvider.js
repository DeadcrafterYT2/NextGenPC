import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { SupplierProvider } from './SupplierProvider.js';
import { SupplierUnavailableError } from './errors.js';
import { AvailabilityStatus } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CATALOG_PATH = path.join(__dirname, 'data', 'manualCatalog.json');

/**
 * Last-resort supplier: a manually curated purchasing source maintained by
 * staff (phone/email quotes from distributors, one-off deals, etc). Always
 * the final link in the fallback chain, so it is intentionally forgiving -
 * only throws when the productId is truly unknown to it.
 */
export class ManualSupplierProvider extends SupplierProvider {
  constructor({ catalogPath = DEFAULT_CATALOG_PATH, entries } = {}) {
    super('manual', { legalBasis: 'manually-maintained-purchasing-data' });
    this.catalogPath = catalogPath;
    this._entries = entries ?? null;
  }

  async _load() {
    if (this._entries) return this._entries;
    try {
      const raw = await readFile(this.catalogPath, 'utf-8');
      this._entries = JSON.parse(raw);
    } catch {
      this._entries = [];
    }
    return this._entries;
  }

  /** Lets staff/admin add or update a manually sourced entry at runtime. */
  upsertEntry(entry) {
    if (!this._entries) this._entries = [];
    const idx = this._entries.findIndex((e) => e.id === entry.id);
    if (idx >= 0) this._entries[idx] = entry;
    else this._entries.push(entry);
  }

  async searchProducts(query) {
    const entries = await this._load();
    const needle = query.toLowerCase();
    return entries.filter((e) => e.name.toLowerCase().includes(needle)).map((e) => this._toProduct(e));
  }

  async getProduct(productId) {
    const entries = await this._load();
    const entry = entries.find((e) => e.id === productId);
    if (!entry) throw new SupplierUnavailableError(this.key, 'no manually maintained entry for this product');
    return this._toProduct(entry);
  }

  async getAvailability(productId) {
    const entries = await this._load();
    const entry = entries.find((e) => e.id === productId);
    if (!entry) {
      return { status: AvailabilityStatus.UNKNOWN, leadTimeText: null, leadTimeDays: null, supplier: this.key };
    }
    return {
      status: Object.values(AvailabilityStatus).includes(entry.availability)
        ? entry.availability
        : AvailabilityStatus.UNKNOWN,
      leadTimeText: entry.leadTimeText ?? null,
      leadTimeDays: entry.leadTimeDays ?? null,
      supplier: this.key,
    };
  }

  async getPrice(productId) {
    const product = await this.getProduct(productId);
    return { price: product.purchasePrice, currency: product.currency };
  }

  async getProductUrl(_productId) {
    // Manual sources have no merchant link by definition.
    return null;
  }

  async getAlternatives(product) {
    const entries = await this._load();
    return entries
      .filter((e) => e.category === product.category && e.id !== product.productId)
      .map((e) => this._toProduct(e));
  }

  _toProduct(entry) {
    return {
      productId: entry.id,
      supplier: this.key,
      name: entry.name,
      category: entry.category,
      specs: entry.specs ?? {},
      purchasePrice: entry.price,
      currency: entry.currency ?? 'CHF',
      url: null,
      internalNote: entry.note ?? null,
    };
  }
}
