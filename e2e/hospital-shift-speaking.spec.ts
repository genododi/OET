import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Speaking, model answers and the study pages of the game, in their own build so both files can run at once.
const built = path.resolve('tmp/hospital-shift-speaking');
test.use({ launchOptions: { ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } });
test.describe.configure({ mode: 'serial' });
test.beforeAll(() => { execFileSync('node', ['scripts/build-game.mjs', built], { stdio: 'ignore' }); });
test.beforeEach(async ({ page }) => {
  await page.route(/fonts\.(?:googleapis|gstatic)\.com/, route => route.abort());
  await page.route(/\/OET\/game\//, route => route.fulfill({ path: path.join(built, new URL(route.request().url()).pathname.replace('/OET/game/', '')) }));
});
const LINES = ['Hello, my name is Dr Lee. How are you feeling today?', 'I am sorry to hear that. What worries you most?', 'First, let me explain what is happening.', 'Can you tell me the plan in your own words?'];
const quiet = (page: Page) => page.addInitScript(() => localStorage.setItem('oet-hospital-shift:me', JSON.stringify({ voice: false, t: 1 })));
async function type(page: Page, lines = LINES) { for (const line of lines) { await page.locator('#line').fill(line); await page.getByRole('button', { name: 'Say it' }).click(); await expect(page.locator('.log')).toContainText(line); await expect(page.getByRole('button', { name: 'Say it' })).toBeEnabled(); } }

test('a spoken visit is heard, recorded and played back', async ({ page }) => {
  await page.addInitScript(lines => {
    let n = 0;
    class Ear { onstart?: () => void; onend?: () => void; onresult?: (e: unknown) => void; timer = 0;
      start() { setTimeout(() => { this.onstart?.(); this.timer = window.setTimeout(() => { const word = Object.assign([{ transcript: lines[Math.min(n++, lines.length - 1)] }], { isFinal: true }); this.onresult?.({ results: [word] }); }, 250); }, 10); }
      stop() { clearTimeout(this.timer); setTimeout(() => this.onend?.(), 20); } }
    Object.assign(window, { SpeechRecognition: Ear, webkitSpeechRecognition: Ear });
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak: (u: { onend?: () => void }) => setTimeout(() => u.onend?.(), 30) } });
  }, LINES);
  await page.goto('game/index.html#patient-speak-2');
  await page.locator('label:has(#micset)').click();
  await expect(page.locator('#micset')).toBeChecked(); await expect(page.locator('#meter')).toBeVisible();
  await page.getByRole('button', { name: 'Start talking' }).click();
  for (const line of LINES) { await expect(page.locator('#line')).toHaveValue(new RegExp(line.slice(0, 20))); await page.getByRole('button', { name: 'I’ve finished' }).click(); await expect(page.locator('.log')).toContainText(line); }
  await page.getByRole('button', { name: 'End the visit' }).click();
  await expect(page.locator('#view')).toContainText('How the visit went');
  await expect(page.locator('.marks audio')).toHaveAttribute('src', /^blob:/);
  await expect(page.locator('.turns li.you button')).toHaveCount(4); await expect(page.locator('.replay')).toContainText('Your own voice was recorded');
  await page.locator('.turns li.you button').first().click(); await expect(page.locator('.turns [aria-current]')).toBeVisible();
  await expect(page.locator('#view')).toContainText('nothing here is an OET score');
});

test('the switches stay in place while the microphone opens', async ({ page }) => {
  await page.addInitScript(() => { class Ear { start() {} stop() {} } Object.assign(window, { SpeechRecognition: Ear, webkitSpeechRecognition: Ear }); });
  await page.goto('game/index.html#patient-speak-2');
  const pause = page.locator('label:has(#free)'), before = await pause.boundingBox();
  await page.locator('label:has(#micset)').click(); await expect(page.locator('#meter')).toBeVisible();
  expect(await pause.boundingBox()).toEqual(before);
});

test('without a microphone the visit can still be typed', async ({ page }) => {
  await quiet(page);
  await page.addInitScript(() => { Object.assign(window, { SpeechRecognition: undefined, webkitSpeechRecognition: undefined }); navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; });
  await page.goto('game/index.html#patient-speak-2');
  await page.locator('label:has(#micset)').click();
  await expect(page.locator('#micset')).not.toBeChecked();
  await page.getByRole('button', { name: 'Start talking' }).click(); await type(page, LINES.slice(0, 1));
  await expect(page.locator('.log')).toContainText('Patient');
});

test('the Speaking test runs from warm-up to feedback', async ({ page }) => {
  await quiet(page); await page.goto('game/index.html#exam-speaking');
  await page.getByRole('button', { name: 'Begin the test' }).click();
  await expect(page.locator('h1')).toHaveText('Warm-up'); await type(page, ['I work on a busy ward.', 'I like helping people.', 'Plain words are hard to find.']);
  await page.locator('#line').fill('I hope to work in a hospital.'); await page.getByRole('button', { name: 'Say it' }).click();
  await expect(page.locator('#view')).toContainText('The warm-up is finished');
  for (const n of [1, 2]) {
    await page.getByRole('button', { name: `Open role card ${n}` }).click();
    await expect(page.locator('h1')).toContainText(`Role-play ${n} of 2`); await expect(page.locator('#view')).not.toContainText('model answer');
    await expect(page.getByText('Show the patient’s card')).toHaveCount(0); await expect(page.locator('#coach')).toHaveCount(0);
    await page.getByRole('button', { name: 'I’m ready' }).click(); await type(page);
    await page.getByRole('button', { name: 'End the visit' }).click();
  }
  await expect(page.locator('h1')).toHaveText('Speaking test'); await expect(page.locator('#view')).toContainText('Test finished');
  await expect(page.getByRole('heading', { name: 'Model conversation' })).toHaveCount(2);
});

test('Claude plays the patient and reviews the talk, and a refused key falls back', async ({ page }) => {
  await quiet(page); await page.addInitScript(() => localStorage.setItem('oet-study-partner-anthropic-key', 'test-key'));
  let refuse = false; const prompts: string[] = [];
  await page.route('https://api.anthropic.com/**', route => {
    if (refuse) return route.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' }, body: '{}' });
    const prompt = (JSON.parse(route.request().postData() ?? '{}') as { messages: { content: string }[] }).messages[0].content; prompts.push(prompt);
    const text = prompt.includes('Return only JSON') ? JSON.stringify({ criteria: [{ name: 'Fluency', level: 'Strong', evidence: 'You said “hello”.', next: '' }], missed: [], language: [], practise: 'Ask more open questions.' }) : `Patient: Live answer ${prompts.length}.`;
    return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: `data: ${JSON.stringify({ delta: { text } })}\n\n` });
  });
  await page.goto('game/index.html#patient-speak-2'); await expect(page.getByRole('radio', { name: /Live patient/ })).toBeChecked();
  await page.getByRole('button', { name: 'Start talking' }).click(); await type(page);
  await expect(page.locator('.log')).toContainText('Live answer 4.'); expect(prompts[0]).toContain('stay the patient');
  await page.getByRole('button', { name: 'End the visit' }).click(); await page.getByRole('button', { name: 'Review me on all nine' }).click();
  await expect(page.locator('.nine')).toContainText('Fluency');
  refuse = true; await page.getByRole('button', { name: 'See this patient again' }).click(); await page.getByRole('button', { name: 'Start talking' }).click(); await type(page, LINES.slice(0, 1));
  await expect(page.locator('.log')).toContainText('Patient'); await expect(page.locator('.log')).not.toContainText('Live answer');
});

test('every letter and role-play has a model answer, or says why not', async ({ page }) => {
  const read = (name: string) => JSON.parse(readFileSync(path.join(built, 'tests', name), 'utf8')) as { id: string; model?: string; turns?: unknown[]; why?: string }[];
  const letters = read('letters.json'), cards = read('cards.json');
  // Files that arrive after the models were written get theirs later. Until then the game offers to ask Claude for one.
  const fresh = new Set((JSON.parse(readFileSync('public/recent-materials.json', 'utf8')) as { files: { sha256: string; addedAt: string }[] }).files.filter(f => f.addedAt > '2026-12-26').map(f => f.sha256.slice(0, 12))), old = (x: { id: string }) => !fresh.has(x.id.split('-')[1]);
  expect(letters.filter(x => !x.model && old(x)).map(x => x.why ?? x.id)).toEqual([expect.stringContaining('case notes are not in the file')]);
  expect(cards.filter(x => !x.turns?.length && old(x)).map(x => x.id)).toEqual([]);
  await page.goto('game/index.html#models'); await page.locator('#models a').first().click();
  await expect(page.getByRole('heading', { name: 'Model conversation' })).toBeVisible();
  await page.getByRole('button', { name: /^Hide the doctor/ }).click(); await expect(page.locator('.you p:visible')).toHaveCount(0);
  await page.getByRole('button', { name: 'Say it, then show' }).first().click(); await expect(page.locator('.you p:visible')).toHaveCount(1);
});

test('the study pages of the site are in the game', async ({ page }) => {
  await page.goto('game/index.html#library');
  for (const [shelf, text] of [['Study guide', 'The Four Sub-tests'], ['Mentor lessons', 'Capture the missing detail'], ['NotebookLM notes', 'Writing checklist'], ['Books, videos and links', 'OET Ready Study Guide']]) { await page.getByText(shelf, { exact: true }).click(); await expect(page.locator('#shelf')).toContainText(text); }
  await page.goto('game/index.html#recent'); await expect(page.locator('#recentlist li').first()).toBeVisible();
  await page.goto('game/index.html#ask'); await expect(page.locator('#view')).toContainText('The mentor needs Claude');
  await page.goto('game/index.html#usmle'); await page.locator('.opts button').first().click(); await expect(page.locator('#verdict')).toBeVisible(); await expect(page.locator('.sheet')).toContainText('1 of 15 answered');
});

test('the mentor reviews a finished paper by itself, and a failed review can be tried again', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('oet-study-partner-anthropic-key', 'test-key'));
  let status = 429; const prompts: string[] = [];
  await page.route('https://api.anthropic.com/**', route => {
    prompts.push((JSON.parse(route.request().postData() ?? '{}') as { messages: { content: string }[] }).messages[0].content);
    return route.fulfill({ status, headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' }, body: `data: ${JSON.stringify({ delta: { text: '## Mistakes to revisit\n- **Question 2**: listen for the side.\n\n## Coverage and limits\nAll 42 answered.' } })}\n\n` });
  });
  await page.goto('game/index.html#test-official-listening-1'); await page.getByLabel('Answer 2', { exact: true }).fill('left leg');
  for (const part of ['A', 'B', 'C']) { const finish = page.getByRole('button', { name: `Finish Part ${part}` }); await finish.click(); await finish.click(); await expect(finish).toHaveCount(0); }
  await page.getByRole('link', { name: 'Read your review' }).first().click(); await expect(page.locator('.saved-review')).toContainText('Too many requests just now');
  await expect(page.locator('.missed')).toContainText('left leg'); status = 200;
  await page.getByRole('button', { name: 'Try the mentor review again' }).click();
  await expect(page.locator('.mentor')).toContainText('Question 2: listen for the side.'); await expect(page.locator('.mentor')).toContainText('1 of 42 questions had saved answers'); await expect(page.locator('.mentor')).not.toContainText('All 42 answered');
  expect(prompts).toHaveLength(2); expect(prompts[1]).toContain('Learner: left leg'); expect(prompts[1]).toContain('SOURCE');
  await page.locator('label:has(#autoreview)').click(); await page.reload(); await expect(page.locator('#autoreview')).not.toBeChecked(); await expect(page.locator('.mentor')).toBeVisible();
});

const CARD = 'patient-new-diabetes-doubting';
test('a coached talk gives help, keeps the notes, and can be replayed line by line', async ({ page }) => {
  await page.addInitScript(() => { const said: string[] = []; Object.assign(window, { said, SpeechSynthesisUtterance: class { constructor(public text: string) {} } }); Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak: (u: { text: string; onend?: () => void }) => { said.push(u.text); setTimeout(() => u.onend?.(), 400); } } }); });
  await page.goto(`game/index.html#${CARD}`); await expect(page.locator('.rolecard')).toContainText('Your tasks'); await expect(page.getByText('Show the patient’s card')).toHaveCount(0);
  await page.locator('label:has(#coach)').click(); await page.getByRole('button', { name: 'Prepare for 3 minutes' }).click(); await page.getByLabel('Notes on your card').fill('greet, then ask');
  await page.getByRole('button', { name: 'I’m ready' }).click(); await expect(page.getByLabel('Notes on your card')).toHaveValue('greet, then ask');
  await page.getByRole('button', { name: 'Help me' }).click(); await expect(page.locator('#coach')).toContainText('Opening'); await expect(page.locator('#coach li')).toHaveCount(2);
  await type(page, ['What is wrong?', ...LINES]); await expect(page.locator('#coach')).toContainText('You checked what they understood'); await page.getByRole('button', { name: 'End the visit' }).click();
  await expect(page.locator('.turns')).toContainText('Start with a greeting'); await expect(page.getByText('Show the patient’s card')).toHaveCount(1);
  await page.evaluate(() => { (window as unknown as { said: string[] }).said.length = 0; });
  await page.locator('.turns li.you button').nth(1).click(); await expect(page.locator('.turns [aria-current]')).toContainText('Hello, my name is Dr Lee'); await expect(page.locator('.turns [aria-current]')).toContainText('Patient'); await page.getByRole('button', { name: 'Stop', exact: true }).click(); await expect(page.locator('.turns [aria-current]')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { said: string[] }).said[0])).toContain('Hello, my name is Dr Lee');
  await page.locator('.tasklist label').first().click(); await expect(page.locator('.tasks')).toContainText('1 of 5 ticked');
  await page.goto('game/index.html#reviews'); await expect(page.locator('.tasklist input').first()).toBeChecked(); await expect(page.locator('.turns')).toContainText('Hello, my name is Dr Lee');
  await page.goto('game/index.html#speaking'); await expect(page.locator('#view')).toContainText('Work on next'); await expect(page.locator('.nextup, .sheet p').first()).toBeVisible();
});

test('the patient starts to answer before the whole reply has arrived, and the review pins its notes', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('oet-study-partner-anthropic-key', 'test-key');
    const said: [string, boolean][] = [], state = { ended: false }; Object.assign(window, { said, SpeechSynthesisUtterance: class { constructor(public text: string) {} } });
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak: (u: { text: string; onend?: () => void }) => { said.push([u.text.trim(), state.ended]); setTimeout(() => u.onend?.(), 50); } } });
    const real = window.fetch;
    window.fetch = async (url, init) => {
      if (!String(url).includes('api.anthropic.com')) return real(url, init);
      const review = String(init?.body).includes('Return only JSON'), text = review ? [JSON.stringify({ criteria: [{ name: 'Intelligibility', mark: 6, level: 'Not judged', evidence: 'Listen back.', next: '' }, { name: 'Fluency', mark: 4, level: 'Developing', evidence: 'Clear.', next: '' }], tasks: [{ n: 1, state: 'Covered', evidence: 'Said early.' }, { n: 2, state: 'Not done', evidence: '' }], notes: [{ turn: 2, kind: 'Improve', said: 'sorry', better: 'That must have been a shock.', why: 'It names the feeling.' }], misheard: ['anaemia'], practise: 'Explain one result.' })] : ['Patient: I don’t believe this result. ', 'Could it be a mistake?'];
      state.ended = false; const code = new TextEncoder();
      return new Response(new ReadableStream({ async start(c) { for (const [i, t] of text.entries()) { if (i) await new Promise(r => setTimeout(r, 900)); c.enqueue(code.encode(`data: ${JSON.stringify({ delta: { text: t } })}\n\n`)); if (!i && text.length > 1) c.enqueue(code.encode(`data: ${JSON.stringify({ delta: { text: 'C' } })}\n\n`)); } state.ended = true; c.close(); } }), { status: 200 });
    };
  });
  await page.goto(`game/index.html#${CARD}`); await page.getByRole('button', { name: 'Start talking' }).click(); await type(page, LINES.slice(0, 1));
  const said = () => page.evaluate(() => (window as unknown as { said: [string, boolean][] }).said);
  await expect.poll(async () => (await said()).length).toBeGreaterThan(1); const heard = await said(); expect(heard[0]).toEqual(['I don’t believe this result.', false]); expect(heard.map(x => x[0]).join(' ')).toBe('I don’t believe this result. CCould it be a mistake?');
  await type(page, LINES.slice(1)); await page.getByRole('button', { name: 'End the visit' }).click();
  await expect(page.locator('.nine')).toContainText('Practice mark 4 of 6'); await expect(page.locator('.nine li').first()).toContainText('Not judged'); await expect(page.locator('#view')).toContainText('not OET marks');
  await expect(page.locator('.tasks')).toContainText('1 of 5 covered'); await expect(page.locator('.pin')).toContainText('That must have been a shock.');
  await page.getByRole('button', { name: 'Practise these in Say it' }).click(); await expect(page.locator('.sayword')).toHaveText('anaemia');
});

test('Say it shows what was understood, and works by hand without a microphone', async ({ page, browser, baseURL }) => {
  await page.addInitScript(() => { class Ear { onstart?: () => void; onend?: () => void; onresult?: (e: unknown) => void; start() { setTimeout(() => { this.onstart?.(); setTimeout(() => this.onresult?.({ results: [Object.assign([{ transcript: (window as unknown as { sayNow: string }).sayNow }], { isFinal: true })] }), 50); }, 10); } stop() { setTimeout(() => this.onend?.(), 10); } } Object.assign(window, { SpeechRecognition: Ear, webkitSpeechRecognition: Ear, sayNow: 'take 50 ml after each meal' }); });
  await page.goto('game/index.html#sayit'); await page.getByText('Numbers', { exact: true }).click(); await page.getByRole('button', { name: 'Say it', exact: true }).click();
  await expect(page.locator('#sayres')).toContainText('Not understood: fifteen'); await page.evaluate(() => { (window as unknown as { sayNow: string }).sayNow = 'take 15 ml after each meal'; });
  await page.getByRole('button', { name: 'Say it again' }).click(); await expect(page.locator('#sayres')).toContainText('Understood.'); await expect(page.locator('.saybar')).toContainText('1 of 10 today');
  await page.getByLabel('Add your own word or phrase').fill('sputum'); await page.getByRole('button', { name: 'Add', exact: true }).click(); await page.getByText('My words', { exact: true }).click(); await expect(page.locator('.sayword')).toHaveText('sputum');
  await page.goto('game/index.html#phrases'); await page.getByRole('link', { name: 'Checking' }).click(); await expect(page.locator('.bank')).toContainText('in your own words'); await page.getByRole('button', { name: 'Say it' }).first().click(); await expect(page.locator('.sayword')).toContainText('in your own words');
  const bare = await browser.newPage({ baseURL }); await bare.route(/\/OET\/game\//, route => route.fulfill({ path: path.join(built, new URL(route.request().url()).pathname.replace('/OET/game/', '')) }));
  await bare.addInitScript(() => Object.assign(window, { SpeechRecognition: undefined, webkitSpeechRecognition: undefined })); await bare.goto('game/index.html#sayit'); await bare.getByRole('button', { name: 'It was clear' }).click(); await expect(bare.locator('.saybar')).toContainText('1 of 10 today'); await bare.close();
});

test('no role-play shows the doctor what the patient’s card says', () => {
  const cards = (JSON.parse(readFileSync(path.join(built, 'tests/cards.json'), 'utf8')) as { id: string; card: string; side?: string; patient?: string; tasks?: string[]; turns?: unknown[]; back?: string; original?: string }[]);
  expect(cards.length).toBeGreaterThan(210); expect(cards.filter(x => x.side).map(x => x.id)).toEqual([]); expect(cards.filter(x => /answer the doctor|you are the patient|ask the doctor/i.test(x.card)).map(x => x.id)).toEqual([]);
  // A new study file may bring only the doctor's card, and has no model conversation yet.
  expect(cards.filter(x => !x.patient && x.turns?.length).length).toBeLessThan(5); expect(cards.filter(x => x.turns?.length && (x.tasks?.length ?? 0) < 3).length).toBeLessThan(4);
  // Nothing that only a scan prints is left on either side.
  expect(cards.filter(x => !x.back || /[©®¢«»¥|~\\\uE000-\uF8FF]|concem|retum/.test(`${x.card}${x.patient ?? ''}${x.back}${x.tasks?.join('')}`)).map(x => x.id)).toEqual([]);
});
