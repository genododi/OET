import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

type Sound = { u: string; a?: string };
type PackedTest = { sound?: Sound[]; parts: { sound?: Sound[] }[] };

// The dev server does not hold the built game, so these checks build it and serve it at its live address.
const built = path.resolve('tmp/hospital-shift');
test.describe.configure({ mode: 'serial' });
test.beforeAll(() => { execFileSync('node', ['scripts/build-game.mjs', built], { stdio: 'ignore' }); });
test.beforeEach(async ({ page }) => {
  await page.route(/fonts\.(?:googleapis|gstatic)\.com/, route => route.abort());
  await page.route(/\/OET\/game\//, route => route.fulfill({ path: path.join(built, new URL(route.request().url()).pathname.replace('/OET/game/', '')) }));
});

test('the study desk opens the game, and the game leads back', async ({ page }) => {
  await page.goto('');
  await page.getByRole('link', { name: 'Play Hospital Shift' }).click();
  await expect(page).toHaveURL(/\/OET\/game\/index\.html$/);
  await expect(page.locator('h1')).toBeVisible();
  await page.getByRole('link', { name: 'OET Study', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Play Hospital Shift' })).toBeVisible();
});

test('a full Listening paper is marked and its answers are kept', async ({ page }) => {
  await page.goto('game/index.html#test-benchmark-listening-1');
  await expect(page.locator('audio')).toHaveAttribute('src', /^https:\/\/github\.com\/genododi\/OET\/releases\//);
  await page.getByRole('button', { name: 'Part B' }).click();
  await page.locator('.tq').first().getByRole('radio').first().check();
  await page.reload();
  await expect(page.locator('.tq').first().getByRole('radio').first()).toBeChecked();
  await page.getByRole('button', { name: 'Finish this part' }).click();
  await page.getByRole('button', { name: 'Finish this part' }).click();
  await expect(page.locator('#marked')).toContainText('of 6 right');
  expect(await page.evaluate(() => Object.keys(localStorage).some(key => key === 'oet-hospital-shift:test-benchmark-listening-1'))).toBe(true);
});

test('typed answers accept the printed alternatives', async ({ page }) => {
  await page.goto('game/index.html#test-official-listening-1');
  await page.getByLabel('Answer 2', { exact: true }).fill('His right leg');
  await page.getByLabel('Answer 3', { exact: true }).fill('mild');
  await page.getByRole('button', { name: 'Finish this part' }).click();
  await page.getByRole('button', { name: 'Finish this part' }).click();
  await expect(page.locator('#marked')).toContainText('1 of 24 right');
  await page.locator('.tq').nth(2).getByRole('button', { name: 'Count it as right' }).click();
  await expect(page.locator('#marked')).toContainText('2 of 24 right');
});

test('every collection is listed', async ({ page }) => {
  await page.goto('game/index.html#tests');
  for (const set of ['official', 'benchmark', 'jahshan', 'cards', 'more', 'files']) {
    await page.getByLabel('Collection').selectOption(set);
    await expect(page.locator('#testlist li').first()).toBeVisible();
  }
});

test('a writing paper with no model letter can be written and checked', async ({ page }) => {
  await page.goto('game/index.html#tests-writing');
  await page.getByLabel('Collection').selectOption('more');
  await page.getByLabel('Search').fill('Helen Wu');
  await page.locator('#testlist a').first().click();
  await expect(page.locator('.notes .printed')).toContainText('DOCTORS');
  await page.getByLabel('Your letter').fill(`Dear Dr Wu,\n\nI am writing to refer this patient. ${'The patient needs your review soon. '.repeat(20)}\n\nYours sincerely,\nDoctor`);
  await page.getByRole('button', { name: 'Check my letter' }).click();
  await expect(page.locator('#marks')).toContainText('This paper came without a model answer');
  await expect(page.locator('#marks')).toContainText('XP');
});

test('a patient-side card says so and the visit can be finished', async ({ page }) => {
  const list = JSON.parse(readFileSync(path.join(built, 'tests/index.json'), 'utf8')) as { id: string; set: string; side?: string; k: string; job?: string }[];
  const cards = list.filter(item => item.set === 'more' && item.k === 'card');
  await page.goto(`game/index.html#patient-${cards.find(item => item.side && item.job === 'Nursing')?.id}`);
  await expect(page.locator('.rolecard')).toContainText('You are the nurse');
  await page.getByRole('button', { name: 'Start talking' }).click();
  for (const line of ['Hello, my name is Sam. How are you feeling today?', 'I am sorry to hear that. What worries you most?', 'First, let me explain the plan.', 'Can you tell me the plan in your own words?']) {
    await page.getByLabel('What do you say?').fill(line);
    await page.getByRole('button', { name: 'Say it' }).click();
  }
  await expect(page.locator('.log')).not.toContainText('doctor');
  await page.getByRole('button', { name: /finish|end/i }).click();
  await expect(page.locator('#view')).toContainText('How the visit went');
});

test('the hand-checked papers are marked', async ({ page }) => {
  await page.goto('game/index.html#test-extra-part-c-1');
  await expect(page.locator('.passage')).toContainText('neurotechnology');
  await page.locator('.tq').first().getByRole('radio').nth(1).check();
  await page.getByRole('button', { name: 'Finish this part' }).click();
  await page.getByRole('button', { name: 'Finish this part' }).click();
  await expect(page.locator('#marked')).toContainText('of 6 right');
  await page.goto('game/index.html#test-extra-mini-listening');
  await expect(page.locator('audio')).toHaveAttribute('src', /\.mp3$/);
  await page.getByLabel('Answer 4', { exact: true }).fill('granddaughter');
  await page.getByRole('button', { name: 'Finish this part' }).click();
  await page.getByRole('button', { name: 'Finish this part' }).click();
  await expect(page.locator('#marked')).toContainText('1 of 12 right');
  await page.goto('game/index.html#test-extra-depression');
  await page.getByLabel('Answer 33', { exact: true }).fill('involvement');
  await page.getByRole('button', { name: 'Finish this part' }).click();
  await page.getByRole('button', { name: 'Finish this part' }).click();
  await expect(page.locator('#marked')).toContainText('no answer key came with this paper');
});

test('the artifact version plays every full recording from its own files', async ({ page }) => {
  // An artifact blocks media from any other address, so one outside link means a silent test.
  const app = path.resolve('tmp/hospital-shift-app');
  execFileSync('node', ['scripts/build-game.mjs', app, '--packs'], { stdio: 'ignore' });
  const sounds = readdirSync(path.join(app, 'tests')).filter(name => name.startsWith('pack-')).flatMap(name => Object.values<PackedTest>(JSON.parse(readFileSync(path.join(app, 'tests', name), 'utf8'))))
    .flatMap(item => [...(item.sound ?? []), ...item.parts.flatMap(part => part.sound ?? [])]);
  expect(sounds.length).toBeGreaterThan(250);
  expect(sounds.filter(sound => !/^[0-9a-f]{16}$/.test(sound.a ?? ''))).toEqual([]);
  // The recordings sit in the artifact's media store, listed in tests/sounds.json.
  const stored = Object.fromEntries(sounds.map(sound => [sound.a, `id-${sound.a}`]));
  await page.route('**/_blob/id-*', route => route.fulfill({ path: path.join(app, 'audio/lis-1.mp3') }));
  await page.route(/\/OET\/game\//, route => {
    const name = new URL(route.request().url()).pathname.replace('/OET/game/', '');
    if (name === 'tests/sounds.json') return route.fulfill({ json: stored });
    return route.fulfill({ path: path.join(app, name), headers: name === 'index.html' ? { 'content-type': 'text/html', 'content-security-policy': "media-src 'self' data: blob:" } : undefined });
  });
  await page.goto('game/index.html#test-benchmark-listening-1');
  await page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.play());
  await expect.poll(() => page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.currentTime)).toBeGreaterThan(0.3);
  await expect(page.locator('#nosound')).toBeHidden();
});
