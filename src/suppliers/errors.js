/**
 * Thrown by a provider when it cannot deliver a reliable answer (no API
 * credentials configured, upstream error, no feed match, etc). The
 * SupplierRegistry treats this as "try the next provider" rather than a
 * hard failure.
 */
export class SupplierUnavailableError extends Error {
  constructor(supplier, reason) {
    super(`Supplier "${supplier}" unavailable: ${reason}`);
    this.name = 'SupplierUnavailableError';
    this.supplier = supplier;
    this.reason = reason;
  }
}
