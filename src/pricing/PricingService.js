import { isInternalRole } from '../roles.js';

/**
 * Applies the pricing formula
 *   Endpreis = Einkaufspreis x (1 + Aufschlag%) + Montagekosten + Servicekosten + Zusatzleistungen
 * and produces role-appropriate views: internal staff see the full cost/
 * margin breakdown and the markup justification, customers only ever see
 * the final price and what's included.
 */
export class PricingService {
  /** @param {import('./MarkupEngine.js').MarkupEngine} markupEngine */
  constructor(markupEngine) {
    this.markupEngine = markupEngine;
  }

  /**
   * @param {Object} params
   * @param {number} params.purchasePrice - sum of all component purchase prices (Einkaufspreis)
   * @param {import('./MarkupEngine.js').MarkupContext} params.markupContext
   * @param {number} [params.assemblyCost] - Montagekosten
   * @param {number} [params.serviceCost] - Servicekosten
   * @param {Array<{ name: string, price: number }>} [params.optionalExtras] - optionale Zusatzleistungen
   */
  calculate({ purchasePrice, markupContext, assemblyCost = 0, serviceCost = 0, optionalExtras = [] }) {
    const markup = this.markupEngine.calculate(markupContext);
    const markupAmount = round2((purchasePrice * markup.percent) / 100);
    const extrasTotal = round2(optionalExtras.reduce((sum, e) => sum + e.price, 0));
    const sellPrice = round2(purchasePrice + markupAmount + assemblyCost + serviceCost + extrasTotal);
    const margin = round2(sellPrice - purchasePrice);

    return {
      purchasePrice,
      markupPercent: markup.percent,
      markupAmount,
      markupBreakdown: markup.breakdown,
      justification: markup.justification,
      assemblyCost,
      serviceCost,
      optionalExtras,
      extrasTotal,
      sellPrice,
      margin,
      marginPercent: sellPrice > 0 ? round2((margin / sellPrice) * 100) : 0,
    };
  }

  /** Role-scoped view: internal staff get the full breakdown, customers only the bottom line. */
  buildView(pricing, role) {
    if (!isInternalRole(role)) {
      return {
        finalPrice: pricing.sellPrice,
        includedServices: [
          'Beratung',
          'Beschaffung',
          'Montage',
          'Qualitätskontrolle',
          ...pricing.optionalExtras.map((e) => e.name),
        ],
      };
    }

    return {
      purchasePrice: pricing.purchasePrice,
      markupPercent: pricing.markupPercent,
      markupAmount: pricing.markupAmount,
      markupBreakdown: pricing.markupBreakdown,
      justification: pricing.justification,
      assemblyCost: pricing.assemblyCost,
      serviceCost: pricing.serviceCost,
      optionalExtras: pricing.optionalExtras,
      sellPrice: pricing.sellPrice,
      margin: pricing.margin,
      marginPercent: pricing.marginPercent,
    };
  }
}

function round2(value) {
  return Math.round(value * 100) / 100;
}
