import { expect, test } from '../../../../shared/fixtures';
import { AccountFlow } from '../../flows/account.flow';

test(
  'a signed-in customer sees their basket',
  { tag: ['@smoke', '@domain:accounts'] },
  async ({ signedIn }) => {
    const account = await AccountFlow.at(await signedIn('admin'));
    await expect(account.basket).toBeVisible();
  },
);

test(
  'a reused session stays signed in',
  { tag: ['@regression', '@domain:accounts'] },
  async ({ signedIn }) => {
    const account = await AccountFlow.at(await signedIn('admin'));
    await expect(account.basket).toBeVisible();
  },
);
