import { expect, test } from '@playwright/test';
import { openFresh, startGame, openView, advanceDays } from './support';

test('puppet control and world history replay', async ({ page }) => {
  await openFresh(page);
  await startGame(page, 'Ari', 'Easy', { country: 'USA', calmMonths: true });
  await openView(page, 'Military');
  await page.getByRole('tab', { name: /^War/ }).click();
  await page.getByLabel('Choose a country').selectOption('ISL');
  await page.getByRole('button', { name: 'Declare war on Iceland' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Declare war' }).click();
  const front = page.getByRole('article', { name: 'War with Iceland' });
  await expect(front).toContainText('Naval campaign');
  await expect(front).toContainText('Air campaign');
  await advanceDays(page, 35);
  await front.getByRole('button', { name: 'Install puppet government' }).click();
  await openView(page, 'World');
  await page.getByRole('button', { name: 'Control', exact: true }).click();
  const territory = page.locator('path[data-id="ISL"]');
  const home = await page.locator('path[data-id="USA"]').getAttribute('style');
  await expect(territory).toHaveAttribute('style', home!);
  const timeline = page.getByTestId('timeline');
  await expect(timeline).toContainText('installed a puppet government in Iceland');
  await timeline.getByRole('button', { name: 'Play history' }).click();
  await expect(territory).not.toHaveAttribute('style', home!);
  await timeline.getByRole('button', { name: 'Live map' }).click();
  await expect(territory).toHaveAttribute('style', home!);
  const order = page.getByTestId('world-order');
  for (const name of ['Defence blocs', 'Peace conference', 'Superpowers']) {
    await order.getByRole('button', { name }).click();
  }
  await expect(order.getByRole('table')).toBeVisible();
  await timeline.getByRole('button', { name: 'Play history' }).click();
  await page.getByRole('button', { name: 'Speed 4×' }).click();
  await expect(timeline.getByRole('button', { name: 'Live map' })).toBeDisabled();
  await expect(order).toBeVisible();
});
