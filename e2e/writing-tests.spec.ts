import { expect, test } from '@playwright/test';

for (const [route, patient] of [['benchmark/writing-1', 'Re: Mrs Julia Smith'], ['benchmark/writing-10', 'Re: Ms Beatrice Angel']] as const) {
  test(`${route} has a hidden model letter marked against the OET criteria`, async ({ page }) => {
    await page.goto(`./#${route}`);
    const letter = page.locator('details', { hasText: 'Show / hide model letter' });
    await expect(letter.getByText(patient)).toBeHidden();
    await letter.locator('summary').click();
    await expect(letter.getByText(patient)).toBeVisible();
    await expect(letter.locator('.letter-criteria dt')).toHaveCount(6);
    await expect(letter.getByText('Conciseness & Clarity')).toBeVisible();
    if (process.env.SHOTS) await letter.screenshot({ path: `${process.env.SHOTS}/${route.replace('/', '-')}.png` });
  });
}
test('a finished official writing test shows its model letter', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('oet-official-paper-writing-1-v1', JSON.stringify({ startedAt: Date.now() - 3600_000, submitted: true, answers: {}, letter: 'Dear Dr Roberts,', medium: 'screen' })));
  await page.goto('./#practice/writing');
  await page.getByRole('button', { name: 'Start writing sample 1' }).click();
  await expect(page.getByRole('heading', { name: 'Writing practice complete' })).toBeVisible();
  await page.getByText(/Show \/ hide model letter/).click();
  await expect(page.getByText('Re: Ms Anne Hall, DOB 19/09/1972')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/practice-writing.png`, fullPage: true });
});
test('letters to community and care teams have their own practice entries', async ({ page }) => {
  await page.goto('./#drills/writing');
  const card = page.locator('article.exam-card', { hasText: 'Discharge Letter: Pneumonia and COPD' });
  await card.getByRole('button', { name: 'Practise' }).click();
  await page.getByRole('button', { name: /start|begin|next|continue/i }).first().click();
  await expect(page.getByText(/community nurse/i).first()).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/care-team.png`, fullPage: true });
});
