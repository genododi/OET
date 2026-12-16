// Build a bounded Pages artifact; never remove source or Mac/offline assets.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isRepositoryStudyAsset } from '../src/lib/repositoryAssets.ts';
import { isLargeSupplied, planOriginals, publishOriginals } from './publish-originals.mjs';
const root = path.resolve('dist');
try { await fs.access(path.join(root, 'repository-assets.json')); throw Error('Rebuild dist before preparing another Pages artifact'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const tracked = new Set(execFileSync('git', ['ls-tree', '-r', '--name-only', revision, '--', 'public'], { encoding: 'utf8', maxBuffer: 10*1024*1024 }).trim().split('\n'));
const published = [];
let bytes = 0;
async function visit(folder) {
  for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isSymbolicLink()) throw Error('Pages must not contain symbolic links');
    if (entry.isDirectory()) { await visit(file); continue; }
    const relative = path.relative(root, file).split(path.sep).join('/');
    const { size } = await fs.stat(file);
    if (!isRepositoryStudyAsset(relative) && !isLargeSupplied(relative, size)) { bytes += size; continue; }
    const buffer = await fs.readFile(file);
    const original = await fs.readFile(path.join('public', relative));
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    if (sha256 !== createHash('sha256').update(original).digest('hex')) throw Error(`Modified original: ${relative}`);
    // This original must already exist in the same public source revision.
    if (!tracked.has(`public/${relative}`)) throw Error(`Original is not in public source: ${relative}`);
    published.push({ path: relative, bytes: buffer.length, sha256,
      url: `https://raw.githubusercontent.com/genododi/OET/${revision}/public/${relative}` });
    await fs.unlink(file);
  }
}
await visit(root);
const report = JSON.stringify({ gitCommit: revision, pagesBytes: bytes, files: published });
// The originals only use space the study pages leave free, so a growing library
// shortens this list instead of stopping the release.
const LIMIT = 950_000_000;
const catalog = JSON.parse(await fs.readFile(path.join(root, 'imported-resources/catalog.json'), 'utf8')).files;
const drafted = JSON.parse(await fs.readFile(path.join(root, 'material-practice/model-answers.json'), 'utf8'));
const cards = new Set([...Object.keys(drafted.bySha), ...Object.keys(drafted.writingTasks ?? {})]);
const free = LIMIT - 20_000_000 - bytes - Buffer.byteLength(report);
const originals = await publishOriginals(planOriginals(catalog, cards, Math.max(0, free)), root);
for (const item of originals.skipped) console.warn(`Original kept on GitHub only: ${item.sha256.slice(0, 12)} (${item.reason})`);
const total = bytes + originals.bytes + (await fs.stat(path.join(root, 'originals/index.json'))).size + Buffer.byteLength(report);
if (total >= LIMIT) throw Error('Pages artifact exceeds its 950 MB safety budget');
await fs.writeFile(path.join(root, 'repository-assets.json'), report);
console.log(JSON.stringify({ pagesBytes: total, originals: originals.published, originalBytes: originals.bytes, originalsSkipped: originals.skipped.length, repositoryFiles: published.length, repositoryBytes: published.reduce((n, f) => n+f.bytes, 0) }));
