import { expect, test } from '@framework';
import { ShoppingFlow } from '../../flows/shopping.flow';

const SEARCH = '**/rest/products/search?q=*';

test.describe('Search products when the search service misbehaves (#115)', () => {
  test(
    'recovers after the search service fails once',
    {
      tag: [
        '@regression',
        '@domain:shopping',
        '@req:SHOP-1',
        '@technique:error-guessing',
        '@risk:search-results',
      ],
    },
    async ({ openPage, network }) => {
      // The real search service, with its first answer replaced by an outage.
      await network.faults.error(SEARCH, { status: 503, times: 1 });
      const shop = await ShoppingFlow.open(openPage);
      await shop.searchFor('apple');
      await expect(shop.product('Apple Juice (1000ml)')).toBeHidden();
      // Graceful: the shop stays usable and the next search works without a reload.
      await shop.searchFor('apple');
      await expect(shop.product('Apple Juice (1000ml)')).toBeVisible();
    },
  );

  test(
    'still shows results when the search service is slow',
    {
      tag: [
        '@regression',
        '@domain:shopping',
        '@req:SHOP-1',
        '@technique:error-guessing',
        '@risk:search-results',
      ],
    },
    async ({ openPage, network }) => {
      await network.faults.slow(SEARCH, 2_000);
      const shop = await ShoppingFlow.open(openPage);
      await shop.searchFor('apple');
      await expect(shop.product('Apple Juice (1000ml)')).toBeVisible();
    },
  );
});
