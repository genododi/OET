import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

type File = { id: string; sha256: string; filename: string; format: string; bytes: number };
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const files: File[] = read('public/imported-resources/catalog.json').files;
const answers = read('public/material-practice/model-answers.json');
const card = (format: string) => files.find(file => file.format === format && file.bytes < 3_000_000
  && (answers.bySha[file.sha256] ?? []).some((id: string) => answers.answers[id].kind === 'letter'))!;

for (const format of ['pdf', 'jpg', 'jpeg', 'png', 'docx', 'pptx', 'html']) {
  test(`a ${format} writing card opens on Writing with its model letter`, async ({ page }) => {
    const file = card(format);
    await page.goto(`#materials/${file.id}`);
    await expect(page.getByRole('heading', { name: `1 · ${file.filename}` })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Practice skill', exact: true }).getByRole('button', { name: 'Writing', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Your letter')).toBeVisible();
    await page.getByRole('button', { name: 'Show the model letter ↓' }).click();
    await expect(page.locator('.material-model-letter').first()).toBeVisible();
  });
}

test('the Writing list shows every drafted letter that belongs to a file', async ({ page }) => {
  // Letters written for an in-app test only are shown in that test instead.
  const linked = new Set(Object.values<string[]>(answers.bySha).flat());
  const letters = Object.values<{ id: string; kind: string }>(answers.answers).filter(answer => answer.kind === 'letter' && linked.has(answer.id)).length;
  await page.goto('#materials/writing');
  await expect(page.getByText(`Writing cards with a model letter · ${letters}`)).toBeVisible();
});

test('a lost draft returns from the automatic safety copy', async ({ page }) => {
  const url = `#materials/${card('jpg').id}`;
  await page.goto(url);
  await page.getByLabel('Your letter').fill('Dear Dr Smith, keep this.');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.waitForTimeout(1000);
  // Clear the work without letting the page write a new copy of the emptied profile.
  await page.evaluate(() => { localStorage.clear(); Storage.prototype.setItem = () => {}; });
  await page.goto('about:blank');
  await page.goto(url);
  await expect(page.getByText(/entries were put back/)).toBeVisible();
  await expect(page.getByLabel('Your letter')).toHaveValue('Dear Dr Smith, keep this.');
});
