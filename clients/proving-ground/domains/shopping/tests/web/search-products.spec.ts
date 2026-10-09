import { expect, test } from '@framework';
import { ShoppingFlow } from '../../flows/shopping.flow';

test.describe('Search products', () => {
  test('finds products matching the term', { tag: ['@smoke', '@domain:shopping'] }, async ({ openPage }) => {
    const shop = await ShoppingFlow.open(openPage);
    await shop.searchFor('apple');
    await expect(shop.product('Apple Juice (1000ml)')).toBeVisible();
  });

  test(
    'excludes products that do not match',
    { tag: ['@regression', '@domain:shopping'] },
    async ({ openPage }) => {
      const shop = await ShoppingFlow.open(openPage);
      await shop.searchFor('apple');
      await expect(shop.product('Apple Juice (1000ml)')).toBeVisible();
      await expect(shop.product('Banana Juice (1000ml)')).toHaveCount(0);
    },
  );
});
