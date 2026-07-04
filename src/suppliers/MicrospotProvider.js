import { FeedSupplierProvider } from './FeedSupplierProvider.js';

/** Microspot.ch - product/affiliate feed based integration. */
export class MicrospotProvider extends FeedSupplierProvider {
  constructor({ feedPath = process.env.MICROSPOT_FEED_PATH } = {}) {
    super('microspot', { feedPath });
  }
}
