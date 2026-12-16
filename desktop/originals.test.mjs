import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { openOriginal, parseOriginal, safeName } from './originals.mjs';
import { isLargeSupplied, planOriginals, publishOriginals } from '../scripts/publish-originals.mjs';

const sha = 'a'.repeat(64);
test('an original is found by checksum and labelled with its real name', () => {
  assert.deepEqual(parseOriginal(sha, 'pdf'), { sha, format: 'pdf', name: '' });
  assert.deepEqual(parseOriginal(`${sha}/Jing Zu.docx`, null), { sha, format: 'docx', name: 'Jing Zu.docx' });
  for (const value of ['..', `${sha}/../x`, `${sha}/a/b.pdf`, 'abc']) assert.equal(parseOriginal(value, 'pdf'), null);
  assert.equal(safeName('../../etc/passwd', 'pdf'), 'etc passwd.pdf');
});

test('Word files open in their own app from a named copy; unknown types are only shown in Finder', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oet-original-'));
  const stored = path.join(root, 'stored'); fs.writeFileSync(stored, 'letter');
  const opened = [], shown = [];
  const tools = { locate: async () => stored, folder: path.join(root, 'copies'), openPath: async file => { opened.push(file); return ''; }, showItem: file => shown.push(file) };
  assert.deepEqual(await openOriginal({ sha256: sha, format: 'docx', filename: 'Jing Zu.docx' }, tools), { opened: 'app' });
  assert.equal(path.basename(opened[0]), 'Jing Zu.docx');
  assert.equal(fs.readFileSync(opened[0], 'utf8'), 'letter');
  await openOriginal({ sha256: sha, format: 'docx', filename: 'Jing Zu.docx' }, tools);
  assert.deepEqual(await openOriginal({ sha256: sha, format: 'zip', filename: 'set.zip' }, tools), { opened: 'folder' });
  assert.equal(opened.length, 2); assert.equal(shown.length, 1);
  assert.deepEqual(await openOriginal({ sha256: sha, format: 'docx', filename: 'x' }, { ...tools, openPath: async () => 'No application' }), { opened: 'folder' });
  await assert.rejects(openOriginal({ sha256: 'nope', format: 'docx', filename: 'x' }, tools), /not found/);
  await assert.rejects(openOriginal({ sha256: sha, format: 'pdf', filename: 'x' }, { ...tools, locate: async () => path.join(root, 'missing') }), /not on this Mac yet/);
  assert.equal(fs.readFileSync(stored, 'utf8'), 'letter');
  fs.rmSync(root, { recursive: true, force: true });
});

const release = name => `https://github.com/genododi/OET/releases/download/library/${name}`;
test('the website publishes verified originals under their names within the size budget', async () => {
  const body = Buffer.from('%PDF real file'); const good = createHash('sha256').update(body).digest('hex');
  const files = [
    { sha256: good, format: 'pdf', filename: 'Karen / Conway?.pdf', bytes: 14, assetPath: release('1.pdf') },
    { sha256: 'b'.repeat(64), format: 'pdf', filename: 'wrong.pdf', bytes: 20, assetPath: release('2.pdf') },
    { sha256: 'c'.repeat(64), format: 'pdf', filename: 'card.pdf', bytes: 45, assetPath: release('3.pdf') },
    { sha256: 'd'.repeat(64), format: 'pdf', filename: 'big.pdf', bytes: 40, assetPath: release('4.pdf') },
    { sha256: 'e'.repeat(64), format: 'html', filename: 'page.html', bytes: 1, assetPath: release('5.html') },
    { sha256: 'f'.repeat(64), format: 'pdf', filename: 'elsewhere.pdf', bytes: 1, assetPath: 'https://example.com/a.pdf' },
  ];
  const plan = planOriginals(files, new Set(['c'.repeat(64)]), 80);
  assert.deepEqual(plan.map(item => item.sha256[0]), [good[0], 'c', 'b']);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oet-pages-'));
  const result = await publishOriginals(plan, root, { attempts: 2, fetcher: async url => url.includes('3.pdf') ? new Response('', { status: 503 }) : new Response(body) });
  assert.equal(result.published, 1); assert.equal(result.skipped.length, 2);
  const index = JSON.parse(fs.readFileSync(path.join(root, 'originals/index.json'), 'utf8'));
  assert.deepEqual(index, { version: 1, files: { [good]: 'Karen Conway.pdf' } });
  assert.deepEqual(fs.readFileSync(path.join(root, 'originals', good.slice(0, 12), 'Karen Conway.pdf')), body);
  assert.ok(isLargeSupplied(`supplied-materials/files/${sha}.pdf`, 9e6));
  assert.ok(!isLargeSupplied(`supplied-materials/files/${sha}.pdf`, 1e6)); assert.ok(!isLargeSupplied(`supplied-materials/files/${sha}.png`, 9e6));
  fs.rmSync(root, { recursive: true, force: true });
});

test('the offline helper opens PDFs and photos instead of answering with the app home page', async () => {
  const handlers = {}; const calls = [];
  const network = { [`https://site/OET/supplied-materials/files/${sha}.pdf`]: 404, [`https://raw.githubusercontent.com/genododi/OET/main/public/supplied-materials/files/${sha}.pdf`]: 200, 'https://site/OET/originals/aa/Card.pdf': 200 };
  const context = vm.createContext({ URL, Response, Request, Headers, Blob, Promise,
    self: { location: { origin: 'https://site' }, addEventListener: (type, run) => { handlers[type] = run; } },
    caches: { open: async name => ({ match: async key => name.startsWith('oet-shell') && key === '/OET/index.html' ? new Response('APP') : undefined, put: async () => {}, keys: async () => [] }), match: async () => undefined },
    fetch: async request => { const url = request.url ?? request; calls.push(url); return new Response(`FILE ${url}`, { status: network[url] ?? 404 }); } });
  vm.runInContext(fs.readFileSync(new URL('../scripts/study-service-worker.js', import.meta.url), 'utf8').replace('__OET_VERSION__', '"t"').replace('__OET_SHELL_FILES__', '[]'), context);
  const navigate = async url => { let answer; handlers.fetch({ request: { method: 'GET', mode: 'navigate', url, headers: new Headers() }, respondWith: value => { answer = value; } }); return answer; };
  assert.equal(await (await navigate('https://site/OET/')).text(), 'APP');
  assert.equal(await (await navigate('https://site/OET/index.html')).text(), 'APP');
  assert.match(await (await navigate('https://site/OET/originals/aa/Card.pdf')).text(), /^FILE .*Card\.pdf$/);
  const large = await navigate(`https://site/OET/supplied-materials/files/${sha}.pdf`);
  assert.equal(large.status, 200); assert.equal(large.headers.get('Content-Type'), 'application/pdf');
});
