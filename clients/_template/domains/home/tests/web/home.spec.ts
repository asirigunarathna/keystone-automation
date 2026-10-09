import { expect, test } from '@framework';
import { HomeFlow } from '../../flows/home.flow';

test('home page renders', { tag: ['@smoke', '@domain:home'] }, async ({ openPage }) => {
  const home = await HomeFlow.open(openPage);
  await expect(home.page).toHaveTitle(/\S/);
});
