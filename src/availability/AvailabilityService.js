import { AvailabilityStatus } from '../suppliers/types.js';
import { isInternalRole } from '../roles.js';

/** Neutral, supplier-agnostic labels shown to customers. */
const CUSTOMER_LABELS = Object.freeze({
  [AvailabilityStatus.IN_STOCK]: 'Verfügbar',
  [AvailabilityStatus.LOW_STOCK]: 'Begrenzt verfügbar',
  [AvailabilityStatus.AVAILABLE_SOON]: 'Auf Anfrage',
  [AvailabilityStatus.BACKORDER]: 'Auf Anfrage',
  [AvailabilityStatus.OUT_OF_STOCK]: 'Alternative empfohlen',
  [AvailabilityStatus.UNKNOWN]: 'Auf Anfrage',
});

/**
 * Turns raw, supplier-attributed availability data into role-appropriate
 * views. Internal staff get the full procurement picture; customers only
 * ever see a neutral status - never a supplier name, merchant link,
 * purchase price or internal note.
 */
export class AvailabilityService {
  /**
   * @param {Object} internal - raw resolved data
   * @param {string} internal.status - AvailabilityStatus
   * @param {string} internal.supplier
   * @param {string|null} internal.url
   * @param {number} internal.purchasePrice
   * @param {string|null} internal.leadTimeText
   * @param {Array} [internal.alternativeSuppliers]
   * @param {string|null} [internal.internalNotes]
   * @param {string} role
   */
  buildView(internal, role) {
    const customerLabel = CUSTOMER_LABELS[internal.status] ?? CUSTOMER_LABELS[AvailabilityStatus.UNKNOWN];

    if (!isInternalRole(role)) {
      return { status: customerLabel };
    }

    return {
      status: internal.status,
      customerLabel,
      supplier: internal.supplier,
      merchantUrl: internal.url ?? null,
      purchasePrice: internal.purchasePrice ?? null,
      leadTimeText: internal.leadTimeText ?? null,
      alternativeSuppliers: internal.alternativeSuppliers ?? [],
      internalNotes: internal.internalNotes ?? null,
    };
  }
}
