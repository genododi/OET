import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

type Sound = { u: string; a?: string };
type TimedTest = { id: string; sound?: { t?: number; u: string }[]; said?: { s: unknown[] }[]; parts: { name: string; at?: (number | null)[]; sound?: { t?: number; u: string }[] }[] };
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
  const partB = page.getByRole('region', { name: 'Part B' });
  await partB.getByRole('radio').first().check();
  await expect(page.getByRole('button', { name: 'Part B', exact: true })).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('#answered')).toHaveText('1 of 42 answered');
  await page.reload();
  await expect(partB.getByRole('radio').first()).toBeChecked();
  await page.getByRole('button', { name: 'Finish Part B' }).click();
  await page.getByRole('button', { name: 'Finish Part B' }).click();
  await expect(page.locator('#marked-1')).toContainText('of 6 right');
  await expect(page.locator('#marked-0')).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(localStorage).some(key => key === 'oet-hospital-shift:test-benchmark-listening-1'))).toBe(true);
});

test('typed answers accept the printed alternatives', async ({ page }) => {
  await page.goto('game/index.html#test-official-listening-1');
  await page.getByLabel('Answer 2', { exact: true }).fill('His right leg');
  await page.getByLabel('Answer 3', { exact: true }).fill('mild');
  await page.getByRole('button', { name: 'Finish Part A' }).click();
  await page.getByRole('button', { name: 'Finish Part A' }).click();
  await expect(page.locator('#marked-0')).toContainText('1 of 24 right');
  await page.locator('.tq').nth(2).getByRole('button', { name: 'Count it as right' }).click();
  await expect(page.locator('#marked-0')).toContainText('2 of 24 right');
});

test('every question of a Listening or Reading paper is on the page', async ({ page }) => {
  const numbers = () => page.locator('.fulltest .num').evaluateAll(all => all.map(x => Number(x.textContent)));
  const upTo = (n: number, from = 1) => Array.from({ length: n - from + 1 }, (_, i) => i + from);
  for (const id of ['benchmark-listening-1', 'jahshan-listening-3', 'official-listening-1', 'official-listening-2']) {
    await page.goto(`game/index.html#test-${id}`);
    await expect(page.locator('#answered')).toHaveText('0 of 42 answered');
    expect(await numbers(), id).toEqual(upTo(42));
  }
  await expect(page.getByRole('region', { name: 'Part B' }).locator('legend').first()).not.toHaveText('25');
  for (const id of ['benchmark-reading-1', 'official-reading-1']) {
    await page.goto(`game/index.html#test-${id}`);
    await expect(page.locator('#answered')).toHaveText('0 of 42 answered');
    expect((await numbers()).sort((a, b) => a - b), id).toEqual([...upTo(20), ...upTo(22)].sort((a, b) => a - b));
  }
  // A file with many papers shows one whole paper at a time.
  await page.goto('game/index.html#test-file-0300375e981d9b16');
  await expect(page.locator('#answered')).toHaveText('0 of 42 answered');
  await page.locator('#paper-pick').selectOption({ index: 1 });
  await expect(page.locator('#answered')).toHaveText('0 of 42 answered');
  expect(await numbers()).toEqual(upTo(42));
});

test('no paper from the library skips a question without saying so', () => {
  type Part = { name: string; gone?: number; qs: { id: string; q: string }[] };
  const folder = path.join(built, 'tests'), files = readdirSync(folder).filter(name => name.startsWith('file-')), wrong: string[] = []; let total = 0;
  for (const name of files) {
    const { parts } = JSON.parse(readFileSync(path.join(folder, name), 'utf8')) as { parts: Part[] }, ids = parts.flatMap(part => part.qs.map(q => q.id));
    total += ids.length; if (new Set(ids).size !== ids.length) wrong.push(`${name}: two questions share an id`);
    for (const part of parts) { const unread = part.qs.filter(q => q.q.startsWith('This question could not be read')).length; if (unread !== (part.gone ?? 0)) wrong.push(`${name} ${part.name}: ${unread} unread, the page says ${part.gone ?? 0}`); }
  }
  expect(wrong).toEqual([]);
  expect(total).toBeGreaterThan(35_000);
});

test('every collection is listed', async ({ page }) => {
  await page.goto('game/index.html#tests');
  for (const set of ['official', 'benchmark', 'jahshan', 'cards', 'more', 'files']) {
    await page.getByLabel('Collection').selectOption(set);
    await expect(page.locator('#testlist li').first()).toBeVisible();
  }
});

test('a writing paper from the files is checked beside its model letter', async ({ page }) => {
  await page.goto('game/index.html#tests-writing');
  await page.getByLabel('Collection').selectOption('more');
  await page.getByLabel('Search').fill('Helen Wu');
  await page.locator('#testlist a').first().click();
  await expect(page.locator('.notes .printed')).toContainText('DOCTORS');
  await page.getByLabel('Your letter').fill(`Dear Dr Wu,\n\nI am writing to refer this patient. ${'The patient needs your review soon. '.repeat(20)}\n\nYours sincerely,\nDoctor`);
  await page.getByRole('button', { name: 'Check my letter' }).click();
  await expect(page.locator('#marks')).toContainText('This model was written for this game');
  await expect(page.locator('#marks')).toContainText('XP');
});

test('a role-play with only the patient’s side says so, and the visit can be finished', async ({ page }) => {
  const list = JSON.parse(readFileSync(path.join(built, 'tests/index.json'), 'utf8')) as { id: string; set: string; side?: string; k: string; job?: string }[];
  // Every role-play now has both sides, so one is shown here without the nurse's.
  const id = list.find(item => item.set === 'more' && item.k === 'card' && item.job === 'Nursing')?.id;
  await page.route('**/tests/cards.json*', async route => { const cards = JSON.parse(readFileSync(path.join(built, 'tests/cards.json'), 'utf8')) as { id: string; card: string; patient?: string; side?: string }[]; const one = cards.find(x => x.id === id)!; one.side = 'patient'; one.card = one.patient!; await route.fulfill({ json: cards }); });
  await page.goto(`game/index.html#patient-${id}`);
  await expect(page.locator('.rolecard')).toContainText('Only the patient’s side came with this role-play. You are the nurse');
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
  await expect(page.locator('.passage').first()).toContainText('neurotechnology');
  await page.locator('.tq').first().getByRole('radio').nth(1).check();
  await page.getByRole('button', { name: /^Finish / }).first().click();
  await page.getByRole('button', { name: /^Finish / }).first().click();
  await expect(page.locator('#marked-0')).toContainText('of 6 right');
  await page.goto('game/index.html#test-extra-mini-listening');
  await expect(page.locator('audio')).toHaveAttribute('src', /\.mp3$/);
  await page.getByLabel('Answer 4', { exact: true }).fill('granddaughter');
  await page.getByRole('button', { name: /^Finish / }).first().click();
  await page.getByRole('button', { name: /^Finish / }).first().click();
  await expect(page.locator('#marked-0')).toContainText('1 of 12 right');
  await page.goto('game/index.html#test-extra-depression');
  await page.getByLabel('Answer 33', { exact: true }).fill('involvement');
  await page.getByRole('button', { name: /^Finish / }).first().click();
  await page.getByRole('button', { name: /^Finish / }).first().click();
  await expect(page.locator('#marked-0')).toContainText('no answer key came with this paper');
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
  // One player: it keeps playing while the page moves to other questions, in both directions.
  await player.evaluate((audio: HTMLAudioElement) => { audio.muted = true; return audio.play(); });
  await page.getByRole('button', { name: 'Part B', exact: true }).click();
  await expect.poll(now).toBeGreaterThan(612.4); expect(await now()).toBeLessThan(640);
  await expect.poll(() => player.evaluate((audio: HTMLAudioElement) => audio.paused)).toBe(false);
  await player.evaluate((audio: HTMLAudioElement) => { audio.currentTime = 1170; });
  await expect(page.locator('.parts-row [aria-current]')).toHaveText('Part C');
  await page.getByLabel('Questions follow the recording').uncheck();
  await page.locator('#ln-3').click();
  await expect.poll(now).toBeLessThan(60);
  await expect(page.locator('.parts-row [aria-current]')).toHaveText('Part C');
});

test('every test with a recording has its transcript and part starts', () => {
  const folder = path.join(built, 'tests'), tests = readdirSync(folder).filter(name => /^(benchmark-l|official-l|jahshan-l|file-|extra-)/.test(name)).map(name => JSON.parse(readFileSync(path.join(folder, name), 'utf8')) as TimedTest);
  // A recording that arrived today is transcribed after it is published, and plays without a transcript until then.
  const waiting = new Set<string>(), waits = (sound: { u: string }) => { const sha = /([0-9a-f]{64})\.\w+$/.exec(sound.u)?.[1], wait = !!sha && !existsSync(`public/material-practice/transcripts/${sha}.json`); if (wait) waiting.add(sha); return wait; };
  const missing = tests.flatMap(item => item.parts.filter(part => { const sounds = part.sound?.length ? part.sound : item.sound ?? []; return sounds.some((sound, i) => !waits(sound) && (!item.said?.[sound.t ?? -1]?.s.length || part.at?.[i] === undefined)); }).map(part => `${item.id} ${part.name}`));
  expect(tests.filter(item => item.said).length).toBeGreaterThan(200); expect(waiting.size).toBeLessThan(13); expect(missing).toEqual([]);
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

test('a finished paper is reviewed from its answers, without Claude', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('oet-test-reviews-v1', JSON.stringify([{ id: 'a-1', completionId: 'x', title: 'A review from the site', createdAt: '2026-01-02T10:00:00Z', state: 'complete', text: '## My next practice\n- Read <img src=x> aloud', answered: 3, total: 42 }])));
  await page.goto('game/index.html#test-official-listening-1');
  await page.getByLabel('Answer 2', { exact: true }).fill('His right leg'); await page.getByLabel('Answer 3', { exact: true }).fill('zzz');
  await page.getByRole('region', { name: 'Part B' }).getByRole('radio').first().check();
  for (const part of ['A', 'B', 'C']) { const finish = page.getByRole('button', { name: `Finish Part ${part}` }); await finish.click(); await finish.click(); await expect(finish).toHaveCount(0); }
  await page.locator('#marked-2').getByRole('link', { name: 'Read your review' }).click();
  await expect(page.locator('h1')).toHaveText('My test reviews'); const mine = page.locator('.saved-review').first();
  await expect(mine).toContainText('3 of 42 questions had saved answers. 39 were left blank'); await expect(mine.locator('.missed')).toContainText('You answered zzz');
  await expect(page.locator('.saved-review')).toHaveCount(2); await page.locator('.saved-review summary').nth(1).click();
  await expect(page.locator('.saved-review').nth(1)).toContainText('Read <img src=x> aloud');
  await page.getByLabel('Search my reviews').fill('from the site'); await expect(page.locator('.saved-review')).toHaveCount(1);
  await page.reload(); await expect(page.locator('.saved-review')).toHaveCount(2);
});

test('the learning exercises of the site can be done here', async ({ page }) => {
  await page.goto('game/index.html#tools');
  await page.locator('.tools li', { hasText: 'Learning exercises' }).getByRole('button').click();
  await expect(page.locator('#exlist')).toContainText('3,116 exercises');
  await page.getByLabel('Search').fill('catheter care bundle'); await page.locator('#exlist a').click();
  await page.getByRole('button', { name: 'Start', exact: true }).click(); await expect(page.locator('.monitor')).toContainText('1 of 20');
  for (let i = 0; i < 20; i++) { await page.locator('.opts button').first().click(); await page.getByRole('button', { name: i < 19 ? 'Next question' : 'See your results' }).click(); }
  await page.getByRole('link', { name: 'Back to the exercise' }).click(); await expect(page.locator('.sheet')).toContainText('Exercise finished');
  await page.getByRole('link', { name: 'Choose another exercise' }).click(); await expect(page.locator('#exlist')).toContainText(/Done, \d+ of 20 right/);
  await page.getByLabel('Search').fill('return to a retirement home'); await page.locator('#exlist a').first().click();
  await page.getByRole('link', { name: 'Write it' }).click(); await expect(page.locator('.exstrip')).toContainText('Discharge Letter: Return to a Retirement Home');
  await page.getByLabel('Your letter').fill(`Dear Nurse,\n\nI am writing to refer this patient. ${'The patient needs your review soon. '.repeat(20)}\n\nYours sincerely,\nDoctor`);
  await page.getByRole('button', { name: 'Check my letter' }).click(); await page.getByRole('link', { name: 'Exercise finished' }).click();
  await expect(page.locator('.exsteps')).toContainText('Done');
  await page.goto('game/index.html#exercises'); await page.locator('label:has(#exs-speaking)').click(); await page.getByRole('button', { name: 'Start Smart Practice: Speaking' }).click();
  await expect(page.locator('.exsteps li')).toHaveCount(2); await page.locator('.exsteps a').first().click(); await expect(page.locator('.exstrip')).toContainText('step 1 of 2');
});
