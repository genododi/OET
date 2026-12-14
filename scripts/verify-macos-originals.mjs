// Opens Telegram photo cards and PDF papers in the real Electron app and checks that
// "View original image" and "Open original" load the exact original files.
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
const photo = catalog.find(file => answers.bySha[file.sha256] && ['jpg', 'jpeg', 'png'].includes(file.format));
const pdf = catalog.find(file => file.format === 'pdf' && file.skills?.includes('speaking'));
assert(photo && pdf, 'A Telegram photo card and a speaking PDF must be in the catalog');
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
  console.log(JSON.stringify({ photo: { file: photo.filename, src: loaded.src, width: loaded.width }, pdf: { file: pdf.filename, href: pdfLink, ...pdfResponse } }));
} finally {
  await app.close();
  await fs.rm(data, { recursive: true, force: true });
}
