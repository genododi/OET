import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, it } from 'node:test';
import { changes, hashes, recordings } from '../game-artifact-changes.mjs';

let folder = '';
beforeEach(async () => { folder = await mkdtemp(join(tmpdir(), 'game-')); await mkdir(join(folder, 'tests')); });
afterEach(() => rm(folder, { recursive: true, force: true }));

it('names only the files that changed, and never the two the artifact keeps itself', async () => {
  for (const [name, text] of [['game.js', 'a'], ['tests/index.json', 'b'], ['tests/sounds.json', 'c'], ['tests/built.json', 'd']]) await writeFile(join(folder, name), text);
  const before = await hashes(folder);
  assert.deepEqual(Object.keys(before), ['game.js', 'tests/index.json']);
  await writeFile(join(folder, 'tests/index.json'), 'new'); await writeFile(join(folder, 'tests/recent.json'), 'e'); await rm(join(folder, 'game.js'));
  assert.deepEqual(changes(before, await hashes(folder)), { files: ['tests/index.json', 'tests/recent.json'], remove: ['game.js'] });
});

it('finds the recordings of a whole test and of its parts', async () => {
  await writeFile(join(folder, 'tests/pack-1.json'), JSON.stringify({ one: { sound: [{ a: 'x', u: 'x.mp3' }], parts: [{ sound: [{ a: 'y', u: 'y.mp3' }] }, {}] } }));
  assert.deepEqual([...(await recordings(folder)).keys()], ['x', 'y']);
});
