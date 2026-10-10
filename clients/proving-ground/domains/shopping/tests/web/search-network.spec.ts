import { expect, test } from '@framework';
import { ShoppingFlow } from '../../flows/shopping.flow';

const SEARCH = '**/rest/products/search?q=*';

test.describe('Search products with controlled network (#112)', () => {
  test(
    'shows what the search service returns',
    {
      tag: ['@regression', '@domain:shopping', '@req:SHOP-2', '@technique:contract', '@risk:search-results'],
    },
    async ({ openPage, network }) => {
      await network.mock(SEARCH, {
        json: {
          status: 'success',
          data: [
            {
              id: 9001,
              name: 'Keystone Test Tea',
              description: 'Synthetic product',
              price: 1.5,
              image: 'apple_juice.jpg',
            },
          ],
        },
      });
      const shop = await ShoppingFlow.open(openPage);
      await shop.searchFor('tea');
      await expect(shop.product('Keystone Test Tea')).toBeVisible();
    },
  );

  test(
    'replays recorded search traffic',
    {
      tag: [
        '@regression',
        '@domain:shopping',
        '@req:SHOP-1',
        '@technique:equivalence-partitioning',
        '@risk:search-results',
      ],
    },
    async ({ openPage, network }) => {
      // Recorded from the proving ground with KEYSTONE_HAR_UPDATE=1; replays without the search service.
      await network.har('search-apple', { url: SEARCH });
      const shop = await ShoppingFlow.open(openPage);
      await shop.searchFor('apple');
      await expect(shop.product('Apple Juice (1000ml)')).toBeVisible();
    },
  );
});
