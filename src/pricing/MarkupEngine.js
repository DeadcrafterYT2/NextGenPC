import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { isAdmin } from '../roles.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_RULES_PATH = path.join(__dirname, 'markupRules.default.json');

const COMPLEXITY_LABELS_DE = Object.freeze({
  simple: 'Einfacher Build',
  standard: 'Standard-Build',
  gaming: 'Gaming-Build',
  creator: 'Creator-Build',
  workstation: 'Workstation-Build',
  high_end: 'High-End-Build',
  special_order: 'Spezialauftrag',
});

/**
 * Computes the procurement/work surcharge (10-40%) for a build, always
 * clamped to that range, and produces a human-readable justification for
 * internal users. Rule weights are data (see markupRules.default.json), so
 * admins can retune them without touching code.
 *
 * @typedef {Object} MarkupContext
 * @property {number} componentCount
 * @property {number} distinctSupplierCount
 * @property {string[]} availabilityStatuses - AvailabilityStatus values present in the build
 * @property {string} complexityTier - simple|standard|gaming|creator|workstation|high_end|special_order
 * @property {string} [assemblyEffort] - standard|custom|watercooling
 * @property {string} [urgency] - normal|express
 * @property {string} [priceVolatilityRisk] - low|medium|high
 * @property {string} [supportWarrantyEffort] - standard|extended
 */
export class MarkupEngine {
  constructor(rules) {
    this.rules = rules ?? null;
  }

  static async loadDefault() {
    const raw = await readFile(DEFAULT_RULES_PATH, 'utf-8');
    return new MarkupEngine(JSON.parse(raw));
  }

  /** Only admins may retune surcharge weights. */
  updateRules(newRules, role) {
    if (!isAdmin(role)) {
      throw new Error('Only admins may update markup rules');
    }
    this.rules = newRules;
  }

  getRules() {
    return this.rules;
  }

  /** @param {MarkupContext} context @returns {{ percent: number, breakdown: Object[], justification: string }} */
  calculate(context) {
    if (!this.rules) throw new Error('MarkupEngine has no rules loaded');
    const w = this.rules.weights;
    const breakdown = [];

    let points = 0;

    const extraComponents = Math.max(0, context.componentCount - w.componentCount.threshold);
    const componentSteps = Math.floor(extraComponents / w.componentCount.stepSize);
    const componentPoints = componentSteps * w.componentCount.pointsPerStep;
    points += componentPoints;
    breakdown.push({ factor: 'componentCount', value: context.componentCount, points: componentPoints });

    const extraSuppliers = Math.max(0, (context.distinctSupplierCount ?? 1) - 1);
    const supplierPoints = extraSuppliers * w.supplierDiversity.pointsPerExtraSupplier;
    points += supplierPoints;
    breakdown.push({ factor: 'supplierDiversity', value: context.distinctSupplierCount, points: supplierPoints });

    const worstAvailabilityPoints = Math.max(
      0,
      ...(context.availabilityStatuses ?? []).map((s) => w.availabilityRisk[s] ?? 0),
    );
    points += worstAvailabilityPoints;
    breakdown.push({ factor: 'availabilityRisk', value: context.availabilityStatuses, points: worstAvailabilityPoints });

    const complexityPoints = w.complexityTier[context.complexityTier] ?? 0;
    points += complexityPoints;
    breakdown.push({ factor: 'complexityTier', value: context.complexityTier, points: complexityPoints });

    const assemblyPoints = w.assemblyEffort[context.assemblyEffort ?? 'standard'] ?? 0;
    points += assemblyPoints;
    breakdown.push({ factor: 'assemblyEffort', value: context.assemblyEffort ?? 'standard', points: assemblyPoints });

    const urgencyPoints = w.urgency[context.urgency ?? 'normal'] ?? 0;
    points += urgencyPoints;
    breakdown.push({ factor: 'urgency', value: context.urgency ?? 'normal', points: urgencyPoints });

    const volatilityPoints = w.priceVolatilityRisk[context.priceVolatilityRisk ?? 'low'] ?? 0;
    points += volatilityPoints;
    breakdown.push({ factor: 'priceVolatilityRisk', value: context.priceVolatilityRisk ?? 'low', points: volatilityPoints });

    const warrantyPoints = w.supportWarrantyEffort[context.supportWarrantyEffort ?? 'standard'] ?? 0;
    points += warrantyPoints;
    breakdown.push({ factor: 'supportWarrantyEffort', value: context.supportWarrantyEffort ?? 'standard', points: warrantyPoints });

    const rawPercent = this.rules.basePercent + points;
    const percent = Math.min(this.rules.maxPercent, Math.max(this.rules.minPercent, rawPercent));

    return { percent, breakdown, justification: this._buildJustification(context, percent) };
  }

  _buildJustification(context, percent) {
    const buildLabel = COMPLEXITY_LABELS_DE[context.complexityTier] ?? 'Individueller Build';
    const riskLabel = this._riskLabel(context);
    return (
      `Aufschlag ${percent}%, da ${buildLabel} mit ${context.componentCount} Komponenten, ` +
      `${context.distinctSupplierCount} Lieferant(en) und ${riskLabel}.`
    );
  }

  _riskLabel(context) {
    const statuses = context.availabilityStatuses ?? [];
    const hasHardRisk = statuses.some((s) => s === 'out_of_stock' || s === 'backorder');
    const hasSoftRisk = statuses.some((s) => s === 'unknown' || s === 'available_soon' || s === 'low_stock');
    const urgent = context.urgency === 'express';

    let label;
    if (hasHardRisk) label = 'hohem Beschaffungsrisiko';
    else if (hasSoftRisk) label = 'mittlerem Beschaffungsrisiko';
    else label = 'geringem Beschaffungsrisiko';

    return urgent ? `${label} und Express-Beschaffung` : label;
  }
}
