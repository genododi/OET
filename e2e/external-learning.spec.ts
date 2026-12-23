import { expect, test } from '@playwright/test';

test('a live virtual patient answers a typed role-play turn', async ({ page }) => {
  await page.goto('./#patient/speak-2');
  await expect(page.getByRole('heading', { name: 'Gout dietary advice' })).toBeVisible();
  await page.getByRole('button', { name: 'Start the role-play now' }).click();
  await page.getByLabel('Your words to the patient').fill('Hello, I’m Dr Ahmed. What brings you in today?');
  await page.getByRole('button', { name: 'Speak to patient' }).click();
  await expect(page.locator('.vp-patient')).toContainText(/gout/i);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/virtual-patient.png`, fullPage: true });
});

test('listening and the source library link ESL Lab and engVid lessons', async ({ page }) => {
  await page.goto('./#listening');
  await expect(page.getByRole('link', { name: 'Medical Advice ↗' })).toHaveAttribute('href', 'https://www.esl-lab.com/intermediate/medical-advice/');
  if (process.env.SHOTS) await page.locator('.external-lessons').first().screenshot({ path: `${process.env.SHOTS}/esl-lab.png` });
  await page.goto('./#resources');
  await expect(page.getByRole('link', { name: 'How to Give Bad News: 6 Easy English Expressions ↗' })).toBeVisible();
});
