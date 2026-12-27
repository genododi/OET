import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

// The USMLE library, readiness, challenge, lessons, notes and offline pages of the game.
const built = path.resolve('tmp/hospital-shift-library');
type Row = [string, number, number, number, number, number, number, number, ...unknown[]];
type Question = { i: string; q: string; o: string[]; a?: number };
const usmle = <T,>(name: string) => JSON.parse(readFileSync(path.join(built, 'usmle', `${name}.json`), 'utf8')) as T;
const answerOf = (id: string) => { const row = usmle<{ rows: Row[] }>('list').rows.find(r => r[0] === id)!; return usmle<Question[]>(String(row[1])).find(q => q.i === id)!; };
const saved = <T,>(page: Page, key: string) => page.evaluate(k => JSON.parse(localStorage.getItem('oet-hospital-shift:' + k) || 'null'), key) as Promise<T>;

test.describe.configure({ mode: 'default' });
test.beforeAll(() => { execFileSync('node', ['scripts/build-game.mjs', built], { stdio: 'ignore' }); });
test.beforeEach(async ({ page }) => {
  await page.route(/fonts\.(?:googleapis|gstatic)\.com/, route => route.abort());
  await page.route(/raw\.githubusercontent\.com/, route => route.abort());
  await page.route(/\/OET\/game\//, route => { const file = path.join(built, new URL(route.request().url()).pathname.replace('/OET/game/', '')); return existsSync(file) && statSync(file).isFile() ? route.fulfill({ path: file }) : route.fulfill({ status: 404 }); });
});

test('every shared USMLE question reaches the game', () => {
  const list = usmle<{ rows: Row[]; labels: Record<string, string>; topics: string[] }>('list'), site = JSON.parse(readFileSync('public/usmle-library/index.json', 'utf8')) as { questions: { publicSharing?: boolean }[] };
  expect(list.rows.length).toBe(site.questions.filter(q => q.publicSharing).length);
  const packs = readdirSync(path.join(built, 'usmle')).filter(name => /^\d+\.json$/.test(name)), seen = new Set(packs.flatMap(name => usmle<Question[]>(name.slice(0, -5)).map(q => q.i)));
  expect(seen.size).toBe(list.rows.length); expect(usmle<string[]>('words').length).toBe(list.rows.length);
});

test('a library question is searched, answered, flagged and noted, and the work is kept', async ({ page }) => {
  await page.goto('game/index.html#usmle-library');
  await expect(page.locator('#uslist')).toContainText(/6,\d+ questions/);
  await page.getByLabel('Search').fill('troponin'); await page.locator('#uf-status').selectOption('scored');
  await expect(page.locator('#uslist p').first()).toContainText(/^\d+ questions/); await page.locator('#uslist li a').first().click();
  await expect(page.locator('.opts button').first()).toBeVisible(); const id = page.url().split('usq-')[1], right = answerOf(id).a!;
  await page.getByRole('button', { name: 'Flag for review' }).click(); await page.locator('.opts button').nth(right).click();
  await expect(page.locator('#verdict')).toHaveCount(0); await page.getByRole('button', { name: 'Check my answer' }).click();
  await expect(page.locator('#verdict h2')).toHaveText('Correct'); await page.getByLabel('My revision note').fill('Look for <b>new</b> changes');
  await page.reload(); await expect(page.locator('#verdict h2')).toHaveText('Correct'); await expect(page.getByLabel('My revision note')).toHaveValue('Look for <b>new</b> changes');
  expect(await saved(page, 'ulib-' + id[0])).toMatchObject({ i: { [id]: { ok: 1, n: 1, c: 1, f: 1 } } });
  await page.goto('game/index.html#usmle-library'); await page.locator('#uf-status').selectOption('flag'); await expect(page.locator('#uslist li')).toHaveCount(1);
  await page.goto('game/index.html#notes'); await expect(page.locator('#notelist')).toContainText('Look for <b>new</b> changes');
});

test('a USMLE block hides its answers until the end and adds nothing to the OET rank', async ({ page }) => {
  await page.goto('game/index.html#usmle-block');
  await page.getByLabel('Questions', { exact: true }).fill('3'); await page.getByRole('button', { name: 'Start the block' }).click();
  await expect(page.locator('#clock')).toHaveText(/^(30:00|29:\d\d)$/); await page.locator('.opts button').first().click();
  await expect(page.locator('.opts .right, .opts .wrong')).toHaveCount(0); await expect(page.locator('#ub-done')).toHaveText('1 answered');
  await page.reload(); await expect(page.locator('.opts button').first()).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Finish the block' }).click(); await expect(page.locator('#sure')).toContainText('2 questions unanswered');
  await page.getByRole('button', { name: 'Finish the block' }).click(); await expect(page.locator('h1')).toHaveText('Block finished');
  await expect(page.locator('.review > li')).toHaveCount(3); await expect(page.locator('.sheet')).toContainText('not a USMLE score');
  await page.goto('game/index.html#usmle-results'); await expect(page.locator('.facts')).toContainText('Blocks finished1'); await expect(page.locator('#hud')).toContainText('0 XP');
});

test('a block finishes by itself when the time is up', async ({ page }) => {
  await page.goto('game/index.html#usmle-block'); await page.getByLabel('Questions', { exact: true }).fill('2'); await page.getByRole('button', { name: 'Start the block' }).click(); await expect(page.locator('#clock')).toBeVisible();
  await page.evaluate(() => { const key = 'oet-hospital-shift:ublock', b = JSON.parse(localStorage.getItem(key)!); localStorage.setItem(key, JSON.stringify({ ...b, ends: Date.now() - 1000 })); });
  await page.reload(); await expect(page.locator('h1')).toHaveText('Block finished');
});

test('readiness starts with a baseline and then counts whole-skill results', async ({ page }) => {
  await page.goto('game/index.html#readiness'); await expect(page.locator('.move')).toContainText('Find your starting point'); await expect(page.locator('.ready > li')).toHaveCount(4);
  await page.getByRole('button', { name: 'Start my baseline' }).click(); await expect(page.locator('.exsteps li')).toHaveCount(4);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  for (let i = 0; i < 20; i++) { await page.locator('.opts button').first().click(); await page.getByRole('button', { name: i < 19 ? 'Next question' : 'See your results' }).click(); }
  await page.goto('game/index.html#readiness'); const listening = page.locator('.ready > li').first();
  await expect(listening.locator('.big')).toContainText(/^\d+%/); await expect(listening).toContainText('3 more results needed'); await expect(page.locator('.ready > li').nth(2)).toContainText('No result yet');
  await expect(page.locator('.sheet')).toContainText('no percentage here is an OET score');
});

test('a timed paper counts once in readiness, and a site session brings its marks', async ({ page }) => {
  const reading = JSON.parse(readFileSync('game/data/reading.json', 'utf8')) as { id: string; part: string }[], pick = ['A', 'B', 'C'].flatMap(part => reading.filter(q => q.part === part).slice(0, 4));
  const session = (id: string, tasks: { id: string }[]) => ({ id, completedAt: '2026-01-04T10:00:00Z', score: { correct: tasks.length, total: tasks.length }, review: { taskReviews: tasks.map(q => ({ taskId: 'round1-' + q.id, subtest: 'reading', passed: true })) } });
  const progress = JSON.stringify({ completed: [session('whole', pick), session('part', reading.filter(q => q.part === 'A').slice(0, 12))] });
  await page.addInitScript(text => localStorage.setItem('oet-study-partner-progress', text), progress);
  await page.goto('game/index.html#tools'); await page.getByRole('button', { name: 'Bring in my scores from this device' }).click(); await expect(page.locator('#imported')).toContainText('2 finished sessions');
  await page.goto('game/index.html#readiness'); const card = page.locator('.ready > li').nth(1); await expect(card).toContainText('Last results: 100%'); await expect(card).toContainText('3 more results needed');
  await page.goto('game/index.html#papers'); await page.locator('[data-do=mock][data-w=reading]').click(); await page.locator('.opts button').first().click();
  await page.evaluate(() => { const key = 'oet-hospital-shift:round', r = JSON.parse(localStorage.getItem(key)!); localStorage.setItem(key, JSON.stringify({ ...r, at: 1, ends: Date.now() - 1000 })); });
  await page.reload(); await expect(page.locator('h1')).toContainText(/finished|result/i);
  await page.goto('game/index.html#readiness'); await expect(card).toContainText(/Last results: 100%, \d+%\D/); await expect(card).toContainText('2 more results needed');
});

test('the daily challenge, a guided lesson and its note work without Claude', async ({ page }) => {
  await page.goto('game/index.html#challenge'); await expect(page.locator('.cases li')).toHaveCount(16);
  await page.locator('.move').getByRole('button').click(); await expect(page.locator('h1')).toContainText('Daily challenge, stage 17'); await expect(page.locator('.exsteps li')).toHaveCount(3);
  await page.goto('game/index.html#lessons'); await page.getByRole('link', { name: /Capture the missing detail/ }).click();
  await page.getByLabel('My plan and my attempt').fill('A number or a symptom'); await page.getByRole('button', { name: 'Show hint 1 of 3' }).click(); await expect(page.locator('.steps li')).toHaveCount(1);
  await page.getByRole('button', { name: /I have finished this lesson/ }).click(); await expect(page.locator('.lesson')).toContainText('You finished this lesson'); await expect(page.getByLabel('My plan and my attempt')).toHaveValue('A number or a symptom');
  await page.goto('game/index.html#notes'); await page.getByRole('link', { name: 'Listening: Capture the missing detail' }).click(); await expect(page.locator('h1')).toHaveText('Capture the missing detail');
});

test('the words of a Reading question are marked in its text', async ({ page }) => {
  await page.goto('game/index.html#test-benchmark-reading-1'); await expect(page.locator('.passage mark')).toHaveCount(0);
  await page.getByRole('button', { name: 'Find the place in the text for question 2', exact: true }).first().click();
  await expect(page.locator('.passage mark').first()).toBeInViewport(); await expect(page.locator('#clueq-0')).toHaveValue('A-2');
  await page.getByRole('button', { name: 'Hide the question words' }).first().click(); await expect(page.locator('.passage mark')).toHaveCount(0);
});

test('the work saved on the site comes over, and what is already here stays', async ({ page }) => {
  const row = usmle<{ rows: Row[] }>('list').rows.find(r => r[7])!, right = answerOf(row[0]).a!;
  await page.addInitScript(([id, letter]) => {
    localStorage.setItem('oet-hospital-shift:notes', JSON.stringify({ i: { 'skill-writing': { l: 1, t: 'x', x: 'Mine' } } }));
    localStorage.setItem('usmle-private-study-v1', JSON.stringify({ ['private-usmle-' + id]: { answer: letter, revealed: true, reviewed: true, flagged: true, note: 'From the site' } }));
    localStorage.setItem('usmle-analytics', JSON.stringify([{ id: 'x', step: 'step1', completedAt: '2026-01-03T10:00:00Z', percentCorrect: 75, total: 4, correct: 3, disciplineScores: [] }]));
    localStorage.setItem('oet-notebook-reading-v1', 'Copy the phrase'); localStorage.setItem('oet-notebook-writing-v1', 'Theirs');
    localStorage.setItem('oet-study-partner-mistake-notebook', JSON.stringify({ schemaVersion: 1, notes: { 'read-7': { reason: 'Other', rule: 'Read the whole line', updatedAt: '2026-01-01T00:00:00Z' } } }));
    localStorage.setItem('oet-virtual-patient-v1', JSON.stringify([{ taskId: 'speak-2', title: 'x', endedAt: '2026-01-02T10:00:00Z', seconds: 200, turns: [{ role: 'patient', text: 'Hello' }, { role: 'doctor', text: 'Good morning, I’m Dr Lee.' }, { role: 'patient', text: 'I feel ill.' }] }]));
  }, [row[0], String.fromCharCode(65 + right)]);
  await page.goto('game/index.html#tools'); await page.getByRole('button', { name: 'Bring in my scores from this device' }).click();
  await expect(page.locator('#imported')).toContainText('1 conversation, 1 USMLE question, 1 USMLE block and 2 notes');
  await expect.poll(async () => (await saved<{ i: Record<string, { ok?: number }> }>(page, 'ulib-' + row[0][0])).i[row[0]].ok).toBe(1);
  await page.goto('game/index.html#usmle-results'); await expect(page.locator('.sheet')).toContainText('3 of 4 right. Step 1, from your OET site');
  await page.goto('game/index.html#notes'); await expect(page.locator('#note-skill-writing')).toHaveValue('Mine'); await expect(page.locator('#note-skill-reading')).toHaveValue('Copy the phrase'); await expect(page.locator('#notelist')).toContainText('Read the whole line');
  await page.goto('game/index.html#reviews'); await expect(page.locator('.saved-review')).toContainText('I’m Dr Lee');
});

test('a second study profile starts empty and the first one comes back', async ({ page }) => {
  await page.goto('game/index.html#notes'); await page.locator('#note-skill-reading').fill('First profile');
  await page.goto('game/index.html#app'); await page.getByLabel('New profile name').fill('Night shifts'); await page.getByRole('button', { name: 'Create profile' }).click();
  const change = async (name: string) => { const button = page.locator('.hist li', { hasText: name }).getByRole('button'); await button.click(); await Promise.all([page.waitForEvent('load'), button.click()]); };
  await change('Night shifts'); await page.goto('game/index.html#notes'); await expect(page.locator('#note-skill-reading')).toHaveValue('');
  await page.goto('game/index.html#app'); await change('My study profile'); await page.goto('game/index.html#notes'); await expect(page.locator('#note-skill-reading')).toHaveValue('First profile');
});

test('a Claude key can be saved here, stays out of the backup and can be removed', async ({ page }) => {
  await page.goto('game/index.html#options'); await page.getByLabel('Anthropic API key').fill('sk-ant-' + 'x'.repeat(30)); await page.getByRole('button', { name: 'Save the key' }).click();
  await expect(page.getByRole('button', { name: 'Remove the key' })).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('oet-hospital-shift:') && localStorage.getItem(k)!.includes('sk-ant')))).toEqual([]);
  await page.getByRole('button', { name: 'Remove the key' }).click(); await expect(page.getByLabel('Anthropic API key')).toHaveValue(''); expect(await page.evaluate(() => localStorage.getItem('oet-study-partner-anthropic-key'))).toBeNull();
});
