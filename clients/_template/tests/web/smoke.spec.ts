import { expect, test } from '@framework';
import { HomePage } from '../../pages/home.page';

test('home page renders', { tag: ['@smoke', '@domain:home'] }, async ({ openPage }) => {
  const home = await openPage(HomePage);
  await expect(home.page).toHaveTitle(/\S/);
});
