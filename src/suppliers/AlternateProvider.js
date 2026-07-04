import { FeedSupplierProvider } from './FeedSupplierProvider.js';

/** Alternate.ch/de - product/affiliate feed based integration. */
export class AlternateProvider extends FeedSupplierProvider {
  constructor({ feedPath = process.env.ALTERNATE_FEED_PATH } = {}) {
    super('alternate', { feedPath });
  }
}
