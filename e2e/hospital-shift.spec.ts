import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

type Sound = { u: string; a?: string };
type TimedTest = { id: string; sound?: { t?: number }[]; said?: { s: unknown[] }[]; parts: { name: string; at?: (number | null)[]; sound?: { t?: number }[] }[] };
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
  await page.getByRole('button', { name: 'Part B', exact: true }).click();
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

test('the recording jumps to the chosen part and its transcript scrolls along', async ({ page }) => {
  // Ten minutes and more of silence, sent whole: a server that cannot start in the middle must not break the jump.
  const sound = Buffer.alloc(44 + 8000 * 1300, 128); sound.write('RIFF', 0); sound.writeUInt32LE(sound.length - 8, 4); sound.write('WAVEfmt ', 8); sound.writeUInt32LE(16, 16); sound.writeUInt16LE(1, 20); sound.writeUInt16LE(1, 22); sound.writeUInt32LE(8000, 24); sound.writeUInt32LE(8000, 28); sound.writeUInt16LE(1, 32); sound.writeUInt16LE(8, 34); sound.write('data', 36); sound.writeUInt32LE(sound.length - 44, 40);
  await page.route(/releases\/.*\.mp3$/, route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'audio/wav' }, body: sound }));
  await page.goto('game/index.html#test-benchmark-listening-1');
  const player = page.locator('#full'), now = () => player.evaluate((audio: HTMLAudioElement) => audio.currentTime), line = page.locator('#lines [aria-current]');
  await page.getByRole('button', { name: 'Part C', exact: true }).click();
  await expect.poll(now).toBeCloseTo(1160.5, 0);
  await expect(line).toContainText('19:20'); await expect(line).toBeInViewport();
  // One player: it keeps playing while the questions change, in both directions.
  await player.evaluate((audio: HTMLAudioElement) => { audio.muted = true; return audio.play(); });
  await page.getByRole('button', { name: 'Part B', exact: true }).click();
  await expect.poll(now).toBeGreaterThan(612.4); expect(await now()).toBeLessThan(640);
  await expect.poll(() => player.evaluate((audio: HTMLAudioElement) => audio.paused)).toBe(false);
  await player.evaluate((audio: HTMLAudioElement) => { audio.currentTime = 1170; });
  await expect(page.locator('#part-h')).toHaveText('Part C');
  await page.getByLabel('Questions follow the recording').uncheck();
  await page.locator('#ln-3').click();
  await expect.poll(now).toBeLessThan(60);
  await expect(page.locator('#part-h')).toHaveText('Part C');
});

test('every test with a recording has its transcript and part starts', () => {
  const folder = path.join(built, 'tests'), tests = readdirSync(folder).filter(name => /^(benchmark-l|official-l|jahshan-l|file-|extra-)/.test(name)).map(name => JSON.parse(readFileSync(path.join(folder, name), 'utf8')) as TimedTest);
  const missing = tests.flatMap(item => item.parts.filter(part => { const sounds = part.sound?.length ? part.sound : item.sound ?? []; return sounds.some((sound, i) => !item.said?.[sound.t ?? -1]?.s.length || part.at?.[i] === undefined); }).map(part => `${item.id} ${part.name}`));
  expect(tests.filter(item => item.said).length).toBeGreaterThan(200); expect(missing).toEqual([]);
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
