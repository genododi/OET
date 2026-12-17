// Opens Telegram photo, PDF and Word cards in the real Electron app and checks that they open on
// the right practice tab with their drafted answer, that every original opens as the exact file
// under its real name, and that saved work returns after the profile's storage is lost.
// Usage: npm run build && node scripts/verify-macos-originals.mjs
//        OET_SMOKE_EXECUTABLE="/Volumes/GENODODI/OET Study.app/Contents/MacOS/OET Study" node scripts/verify-macos-originals.mjs
import { _electron as electron } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const root = process.cwd();
const data = await fs.mkdtemp(path.join(os.tmpdir(), 'oet-mac-originals-'));
const installed = process.env.OET_SMOKE_EXECUTABLE;
const library = process.env.OET_DESKTOP_LIBRARY || path.join(os.homedir(), 'Library/Application Support/OET Study/offline-library');
const app = await electron.launch({
  ...(installed ? { executablePath: installed, args: [] } : { args: [path.join(root, 'desktop')] }),
  env: { ...process.env, OET_DESKTOP_USER_DATA: data, ...(!installed ? { OET_DESKTOP_WEB: path.join(root, 'dist'), OET_DESKTOP_LIBRARY: library } : {}) },
  timeout: installed?.startsWith("/Volumes/") ? 900000 : 300000,
});
const answers = JSON.parse(await fs.readFile(path.join(root, 'public/material-practice/model-answers.json'), 'utf8'));
const catalog = JSON.parse(await fs.readFile(path.join(root, 'public/imported-resources/catalog.json'), 'utf8')).files;
const photo = catalog.find(file => (answers.bySha[file.sha256] ?? []).some(id => answers.answers[id].kind === 'dialogue') && ['jpg', 'jpeg', 'png'].includes(file.format));
const pdf = catalog.find(file => file.format === 'pdf' && file.skills?.includes('speaking'));
const letters = file => (answers.bySha[file.sha256] ?? []).some(id => answers.answers[id].kind === 'letter');
const cards = ['docx', 'jpg', 'pdf'].map(format => catalog.filter(file => file.format === format && file.bytes < 3e6 && letters(file)).sort((a, b) => b.skills.length - a.skills.length)[0]);
assert(photo && pdf && cards.every(Boolean), 'A Telegram photo card, a speaking PDF and writing cards must be in the catalog');
try {
  let page = await app.firstWindow({ timeout: 180000 });
  await page.getByRole('heading', { name: 'Who is studying today?' }).waitFor({ timeout: 120000 });
  const profile = await page.evaluate(() => window.oetDesktop.createProfile('Originals check'));
  const opened = app.waitForEvent('window', { timeout: 120000 });
  void page.evaluate(id => window.oetDesktop.switchProfile(id), profile.id).catch(() => {});
  page = await opened; await page.waitForLoadState('domcontentloaded');
  await page.getByRole('button', { name: 'Profiles & backups' }).waitFor({ timeout: 120000 });

  await page.evaluate(id => { location.hash = `#materials/${id}`; }, photo.id);
  await page.getByRole('group', { name: 'Practice skill', exact: true }).getByRole('button', { name: 'Speaking', exact: true }).click();
  const image = page.getByAltText(`Original source: ${photo.filename}`).first();
  await image.evaluate(element => { element.closest('details').open = true; element.loading = 'eager'; });
  await page.waitForFunction(element => element.complete, await image.elementHandle(), { timeout: 30000 });
  const loaded = await image.evaluate(element => ({ src: element.getAttribute('src'), width: element.naturalWidth }));
  assert(loaded.width > 0, `Photo original did not load: ${loaded.src}`);
  assert(!loaded.src.includes('/OET//'), `Photo original has a doubled base path: ${loaded.src}`);
  const photoLink = await page.getByRole('link', { name: 'Open original ↗' }).first().getAttribute('href');
  const photoBytes = await page.evaluate(async href => (await (await fetch(href)).arrayBuffer()).byteLength, photoLink);
  assert.equal(photoBytes, photo.bytes, 'Photo "Open original" must serve the exact file');
  await page.getByText(/Show \/ hide drafted model answer/).first().waitFor();

  await page.evaluate(id => { location.hash = `#materials/${id}`; }, pdf.id);
  await page.getByRole('group', { name: 'Practice skill', exact: true }).getByRole('button', { name: 'Speaking', exact: true }).click();
  const pdfLink = await page.getByRole('link', { name: /Open original · page/ }).first().getAttribute('href');
  assert(!pdfLink.includes('/OET//'), `PDF original has a doubled base path: ${pdfLink}`);
  const pdfResponse = await page.evaluate(async href => { const response = await fetch(href.split('#')[0]); return { status: response.status, type: response.headers.get('content-type'), bytes: (await response.arrayBuffer()).byteLength }; }, pdfLink);
  assert.equal(pdfResponse.status, 200); assert.equal(pdfResponse.bytes, pdf.bytes, 'PDF "Open original" must serve the exact file');

  // Writing cards of each type: no tab is clicked, the content decides.
  await app.evaluate(({ shell }) => { globalThis.openedOriginals = []; shell.openPath = async file => { globalThis.openedOriginals.push(file); return ''; }; });
  for (const card of cards) {
    await page.evaluate(id => { location.hash = `#materials/${id}`; }, card.id);
    await page.getByRole('heading', { name: `1 · ${card.filename}` }).waitFor();
    await page.getByRole('button', { name: 'Show the model letter ↓' }).click();
    await page.locator('.material-model-letter').first().waitFor({ state: 'visible' });
    await page.getByLabel('Your letter').waitFor();
    const link = page.getByRole('link', { name: /^Open original/ }).first();
    if (card.format === 'pdf') {
      const viewer = app.waitForEvent('window', { timeout: 60000 }); await link.click();
      const name = decodeURIComponent(new URL((await viewer).url()).pathname.split('/').at(-1));
      assert(name.endsWith('.pdf') && !/^[a-f0-9]{64}/.test(name), `PDF window should show the real name, not ${name}`);
      await app.evaluate(({ BrowserWindow }) => { for (const item of BrowserWindow.getAllWindows()) if (item.webContents.getURL().includes('desktop/original')) item.close(); });
    } else if (card.format === 'jpg') {
      await link.click();
      const shown = page.getByAltText(`Original photo: ${card.filename}`);
      await page.waitForFunction(element => element.complete && element.naturalWidth > 0, await shown.elementHandle(), { timeout: 30000 });
      await page.getByRole('button', { name: 'Close' }).click();
    } else {
      await link.click(); await page.getByText('Opened in its own app.').first().waitFor({ timeout: 30000 });
      const copy = (await app.evaluate(() => globalThis.openedOriginals)).at(-1);
      assert(copy.endsWith('.docx') && !/[a-f0-9]{64}\.docx$/.test(copy), `Word file should open under its real name, not ${copy}`);
      assert.equal((await fs.stat(copy)).size, card.bytes, 'Word must receive the exact original');
    }
  }

  // Work survives the loss of the profile's storage.
  await page.getByLabel('Your letter').fill('Dear Dr Brown, this letter must survive an update.');
  await page.evaluate(async () => window.oetDesktop.saveProgress(Object.fromEntries(Object.keys(localStorage).filter(key => key.startsWith('oet-')).map(key => [key, localStorage.getItem(key)]))));
  // A stray entry written after the loss must not stop the restore.
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible' }); localStorage.clear(); localStorage.setItem('oet-stray-entry', 'x'); });
  await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows()[0].webContents.reload(); });
  await page.getByText(/entries were put back from the automatic safety copy/).waitFor({ timeout: 60000 });
  await page.waitForFunction(() => document.querySelector('#material-response')?.value.includes('must survive an update'), null, { timeout: 30000 });
  console.log(JSON.stringify({ cards: cards.map(card => card.filename), progressRestored: true, photo: { file: photo.filename, src: loaded.src, width: loaded.width }, pdf: { file: pdf.filename, href: pdfLink, ...pdfResponse } }));
} finally {
  await app.close();
  await fs.rm(data, { recursive: true, force: true });
}
