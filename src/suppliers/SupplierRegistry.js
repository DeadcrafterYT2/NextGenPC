import { SupplierUnavailableError } from './errors.js';

/**
 * Tries each configured provider in order and returns the first successful
 * result. This is the "if Digitec has no reliable data, ask Brack, then
 * Amazon, ..." fallback chain. Order is configurable at runtime so admins
 * can re-prioritise suppliers without a deploy.
 */
export class SupplierRegistry {
  /** @param {import('./SupplierProvider.js').SupplierProvider[]} providers - in priority order */
  constructor(providers = []) {
    this.providers = providers;
  }

  setOrder(providers) {
    this.providers = providers;
  }

  getProvider(key) {
    return this.providers.find((p) => p.key === key) ?? null;
  }

  async _tryEach(methodName, args, { collectAcrossAll = false } = {}) {
    const errors = [];
    const results = [];
    for (const provider of this.providers) {
      try {
        const result = await provider[methodName](...args);
        if (result == null || (Array.isArray(result) && result.length === 0)) {
          errors.push({ supplier: provider.key, reason: 'empty result' });
          continue;
        }
        if (!collectAcrossAll) {
          return { result, supplier: provider.key, errors };
        }
        results.push({ supplier: provider.key, result });
      } catch (err) {
        if (err instanceof SupplierUnavailableError) {
          errors.push({ supplier: provider.key, reason: err.reason });
          continue;
        }
        throw err;
      }
    }
    if (collectAcrossAll) {
      return { results, errors };
    }
    throw new SupplierUnavailableError(
      'registry',
      `no configured supplier could answer (${errors.map((e) => `${e.supplier}: ${e.reason}`).join('; ') || 'no suppliers configured'})`,
    );
  }

  /** First provider with a matching product wins. */
  async searchProducts(query) {
    const { result } = await this._tryEach('searchProducts', [query]);
    return result;
  }

  async getProduct(productId) {
    const { result, supplier } = await this._tryEach('getProduct', [productId]);
    return { ...result, resolvedBy: supplier };
  }

  async getAvailability(productId) {
    const { result, supplier } = await this._tryEach('getAvailability', [productId]);
    return { ...result, resolvedBy: supplier };
  }

  async getPrice(productId) {
    const { result, supplier } = await this._tryEach('getPrice', [productId]);
    return { ...result, resolvedBy: supplier };
  }

  async getProductUrl(productId) {
    const { result, supplier } = await this._tryEach('getProductUrl', [productId]);
    return { url: result, resolvedBy: supplier };
  }

  /** Alternatives are pooled across every supplier that can answer, not just the first. */
  async getAlternatives(product) {
    const { results } = await this._tryEach('getAlternatives', [product], { collectAcrossAll: true });
    return results.flatMap((r) => r.result);
  }
}
