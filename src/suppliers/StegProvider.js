import { FeedSupplierProvider } from './FeedSupplierProvider.js';

/** Steg Electronics - product/affiliate feed based integration. */
export class StegProvider extends FeedSupplierProvider {
  constructor({ feedPath = process.env.STEG_FEED_PATH } = {}) {
    super('steg', { feedPath });
  }
}
