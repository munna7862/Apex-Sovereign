import { expect, test } from '@playwright/test';
import { openFresh, openView, startGame, advanceDays } from './support';

test('follow a foreign agreement from the world bulletin', async ({ page }) => {
  await openFresh(page);
  await startGame(page, 'Ari', 'Normal', { country: 'BRA', noWars: true });
  await advanceDays(page, 65);
  await openView(page, 'World');
  const bulletin = page.getByTestId('world-news');
  const first = bulletin.getByRole('listitem').first().getByRole('button').first();
  const name = await first.innerText();
  await first.click();
  await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible();
  await expect(page.getByTestId('foreign-profile')).toContainText('Priority');
  await bulletin.getByRole('button', { name: 'Active wars (0)' }).click();
  await expect(bulletin.getByRole('listitem')).toHaveCount(0);
});
