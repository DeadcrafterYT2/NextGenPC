/**
 * Internal availability status. Never expose this enum's raw values to
 * customers directly - always go through AvailabilityService's customer view.
 */
export const AvailabilityStatus = Object.freeze({
  IN_STOCK: 'in_stock',
  LOW_STOCK: 'low_stock',
  AVAILABLE_SOON: 'available_soon',
  BACKORDER: 'backorder',
  OUT_OF_STOCK: 'out_of_stock',
  UNKNOWN: 'unknown',
});

export const ALL_AVAILABILITY_STATUSES = Object.values(AvailabilityStatus);

/**
 * @typedef {Object} SupplierProduct
 * @property {string} productId - supplier-local product id
 * @property {string} supplier - supplier key, e.g. "digitec"
 * @property {string} name
 * @property {string} category - cpu | mainboard | gpu | ram | psu | case | cooler | ssd | ...
 * @property {Object} specs - component-specific technical attributes
 * @property {number} purchasePrice - internal purchase (buy-in) price in CHF
 * @property {string} currency
 * @property {string} url - direct merchant link (internal use only)
 */

/**
 * @typedef {Object} AvailabilityInfo
 * @property {string} status - one of AvailabilityStatus
 * @property {string|null} leadTimeText - e.g. "2-3 Werktage"
 * @property {number|null} leadTimeDays
 * @property {string} supplier
 */
