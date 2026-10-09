import { test, expect } from '@playwright/test';

test('test', async ({ page }) => {
  await page.goto('https://demo.playwright.dev/todomvc/#/');
  await page.getByPlaceholder('What needs to be done?').click();
  await page.getByPlaceholder('What needs to be done?').fill('Review the recording');
  await page.getByPlaceholder('What needs to be done?').press('Enter');
  await expect(page.getByTestId('todo-title')).toHaveText('Review the recording');
  await page.getByRole('checkbox', { name: 'Toggle Todo' }).check();
  await expect(page.getByRole('checkbox', { name: 'Toggle Todo' })).toBeChecked();
  await page.getByTestId('todo-item').locator('.destroy').click();
});
