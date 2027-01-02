import { test, expect } from '@playwright/test';
import { openFresh, startGame, openView, advanceDays } from './support';

test('train an officer and review a monthly assignment', async ({ page }) => {
  test.setTimeout(60000);
  await openFresh(page);
  await startGame(page, 'Ari', 'Easy', { calmMonths: true });
  await openView(page, 'Military');
  await page.getByRole('tab', { name: 'Agency', exact: true }).click();
  const panel = page.getByTestId('agency');
  const officer = page.getByTestId('officer-0');
  await panel.getByRole('button', { name: /Recruit officer/ }).click();
  await officer.getByRole('button', { name: /Train 30 days/ }).click();
  await expect(officer).toContainText('Training');
  await advanceDays(page, 30);
  await expect(officer).toContainText('Grade 2');
  await panel.getByRole('button', { name: 'Counterintelligence', exact: true }).click();
  await panel.getByLabel('Country of interest').selectOption('CHN');
  await panel.getByRole('combobox', { name: 'Assignment', exact: true }).selectOption('watch');
  await officer.getByRole('button', { name: /Assign to China/ }).click();
  await expect(officer).toContainText('Domestic watch');
  await advanceDays(page, 1);
  await officer.getByRole('button', { name: 'View reports' }).click();
  await expect(page.getByTestId('agency-reports')).toContainText('China');
  await officer.getByRole('button', { name: /Recall/ }).click();
  await expect(panel).toContainText('1 available');
});
