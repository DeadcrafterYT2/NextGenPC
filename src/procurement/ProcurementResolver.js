/**
 * Implements the 4-step fallback procurement logic for parts that are not
 * available from their originally selected supplier:
 *   1. same article at a different supplier
 *   2. an equivalent alternative (comparable specs/price)
 *   3. a better alternative, flagged with a price warning
 *   4. a cheaper alternative, flagged with a performance note
 */
export class ProcurementResolver {
  /** @param {import('../suppliers/SupplierRegistry.js').SupplierRegistry} registry */
  constructor(registry) {
    this.registry = registry;
  }

  async resolve(product) {
    const steps = [];

    try {
      const sameArticle = await this._findSameArticleElsewhere(product);
      if (sameArticle) return this._result('same_article_other_supplier', sameArticle, steps);
      steps.push({ step: 'same_article_other_supplier', outcome: 'not found' });
    } catch (err) {
      steps.push({ step: 'same_article_other_supplier', error: err.message });
    }

    let alternatives = [];
    try {
      alternatives = (await this.registry.getAlternatives(product)).filter(
        (a) => a.productId !== product.productId,
      );
    } catch (err) {
      steps.push({ step: 'gather_alternatives', error: err.message });
    }

    if (alternatives.length === 0) {
      return { resolution: 'no_alternative_found', replacement: null, steps };
    }

    const equivalent = alternatives.find((a) => this._isEquivalent(product, a));
    if (equivalent) return this._result('equivalent_alternative', equivalent, steps);
    steps.push({ step: 'equivalent_alternative', outcome: 'not found' });

    const better = alternatives
      .filter((a) => this._performanceScore(a) > this._performanceScore(product))
      .sort((a, b) => this._performanceScore(b) - this._performanceScore(a))[0];
    if (better) {
      return this._result('better_alternative_with_price_warning', better, steps, {
        priceWarning: `${better.purchasePrice} ${better.currency} statt ${product.purchasePrice} ${product.currency} (+${this._pctDiff(product.purchasePrice, better.purchasePrice)}%)`,
      });
    }
    steps.push({ step: 'better_alternative', outcome: 'not found' });

    const cheaper = alternatives
      .filter((a) => a.purchasePrice < product.purchasePrice)
      .sort((a, b) => a.purchasePrice - b.purchasePrice)[0];
    if (cheaper) {
      return this._result('cheaper_alternative_with_performance_note', cheaper, steps, {
        performanceNote: `Günstigere Alternative zu ${product.name} - möglicherweise geringere Leistung, bitte Einsatzzweck prüfen.`,
      });
    }
    steps.push({ step: 'cheaper_alternative', outcome: 'not found' });

    return { resolution: 'no_suitable_alternative', replacement: null, steps };
  }

  async _findSameArticleElsewhere(product) {
    const candidates = await this.registry.searchProducts(product.name);
    return (
      candidates.find(
        (c) => c.supplier !== product.supplier && c.name.trim().toLowerCase() === product.name.trim().toLowerCase(),
      ) ?? null
    );
  }

  _isEquivalent(product, candidate) {
    if (candidate.category !== product.category) return false;
    return this._pctDiff(product.purchasePrice, candidate.purchasePrice) <= 15;
  }

  /** Falls back to purchase price as a rough performance proxy when no explicit score is modeled. */
  _performanceScore(product) {
    return product.specs?.performanceScore ?? product.purchasePrice;
  }

  _pctDiff(base, other) {
    if (!base) return 0;
    return Math.round((Math.abs(other - base) / base) * 100);
  }

  _result(resolution, replacement, steps, extra = {}) {
    return { resolution, replacement, steps, ...extra };
  }
}
