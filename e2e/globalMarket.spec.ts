import { expect, test } from '@playwright/test';
import { openFresh, startGame, openView, advanceDays } from './support';

test('extract oil, negotiate through a union and sanction a supplier', async ({ page }) => {
  await openFresh(page);
  await startGame(page, 'Ari', 'Easy', { calmMonths: true });
  await openView(page, 'Trade Market');
  const panel = page.getByTestId('global-market');
  await panel.getByRole('button', { name: /Crude oil/i }).click();
  await expect(panel).toContainText('Extraction crews return');
  await panel.getByRole('button', { name: 'Trade policy' }).click();
  await panel.getByLabel('Trading nation').selectOption('JPN');
  await panel.getByRole('button', { name: 'Invite to union' }).click();
  await expect(panel).toContainText('Economic union · Japan');
  await page.getByRole('combobox', { name: 'Partner', exact: true }).selectOption('JPN');
  await page.getByRole('combobox', { name: 'Deal', exact: true }).selectOption('buy');
  await page.getByLabel('Price concession').selectOption('2');
  await page.getByRole('button', { name: /^Sign at/ }).click();
  await expect(page.getByTestId('supply-contracts')).toContainText('Japan');
  await advanceDays(page, 31);
  await expect(page.getByTestId('supply-contracts')).not.toContainText('Not yet');
  await panel.getByRole('button', { name: 'Impose sanctions' }).click();
  await panel.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByTestId('supply-contracts')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Lift sanctions' }).click();
  await expect(panel.getByRole('button', { name: 'Impose sanctions' })).toBeVisible();
});

test('offers a supplier with enough capacity for the order', async ({ page }) => {
  await openFresh(page);
  await startGame(page, 'Ari', 'Easy', { country: 'DEU' });
  await openView(page, 'Trade Market');
  const card = page.getByTestId('good-textiles');
  await card.getByRole('spinbutton').first().fill('1');
  const buy = card.getByRole('button', { name: /^Buy 1 / });
  await expect(buy).toBeEnabled();
  await buy.click();
  await expect(card).toContainText('surplus 1');
});
