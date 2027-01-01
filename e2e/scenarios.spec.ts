import { expect, test } from '@playwright/test';
import { advanceDays, openFresh, openView, startGame } from './support';

test('govern Singapore, fund a clinic and check the next month in national currency', async ({ page }) => {
  await openFresh(page);
  await startGame(page, 'Ari', 'Normal', { country: 'SGP', regions: false });
  await openView(page, 'Economy');
  await expect(page.getByTestId('tile-population')).toHaveText('6,036,860');
  await expect(page.getByTestId('tile-gdp')).toContainText('SGD');
  await openView(page, 'Construction');
  const row = page.getByTestId('area-clinics').getByTestId('facility-clinic');
  const count = Number(((await row.getByTestId('count-clinic').textContent()) ?? '').replace(/,/g, ''));
  await row.getByRole('spinbutton').fill('1');
  await row.getByRole('button', { name: /^Build 1 × Health clinic in Singapore/ }).click();
  await expect(page.getByTestId('build-order')).toContainText('Singapore');
  await advanceDays(page, 31);
  await expect(row.getByTestId('count-clinic')).toHaveText((count + 1).toLocaleString('en-IN'));
  await openView(page, 'Economy');
  await expect(page.getByTestId('tile-perCapita')).toContainText('SGD');
  await expect(page.getByTestId('tile-population')).not.toHaveText('6,036,860');
});
