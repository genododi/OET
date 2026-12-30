// Says what the claude.ai copy of the game needs after new study files reach main.
// Usage: node scripts/game-artifact-changes.mjs <folder built with build-game.mjs --packs> <built.json from the artifact> <sounds.json from the artifact>
// built.json is the artifact's own record: the commit it was built from and a short hash of each file.
// Prints { files, remove, recordings } and writes the next tests/built.json into the folder. `recordings` are
// new ones without a copy in the artifact's media store: make them with build-game-sound.mjs ... <sounds.json>.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** Files the artifact keeps for itself; the build does not make them. */
const OWN = ['tests/built.json', 'tests/sounds.json'];
export const hashes = async folder => Object.fromEntries(await Promise.all((await fs.readdir(folder, { recursive: true, withFileTypes: true })).filter(x => x.isFile()).map(x => path.relative(folder, path.join(x.parentPath, x.name)).split(path.sep).join('/')).filter(x => !OWN.includes(x)).sort().map(async x => [x, createHash('sha256').update(await fs.readFile(path.join(folder, x))).digest('hex').slice(0, 12)])));
export const changes = (before, after) => ({ files: Object.keys(after).filter(x => after[x] !== before[x]), remove: Object.keys(before).filter(x => !(x in after)) });
/** Every recording that the grouped tests play, by name. */
export async function recordings(folder) {
  const all = new Map(), tests = path.join(folder, 'tests');
  for (const name of (await fs.readdir(tests)).filter(x => x.startsWith('pack-'))) for (const test of Object.values(JSON.parse(await fs.readFile(path.join(tests, name), 'utf8')))) for (const s of [...(test.sound || []), ...test.parts.flatMap(p => p.sound || [])]) all.set(s.a, s.u);
  return all;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [folder, built, sounds] = process.argv.slice(2);
  if (!sounds) throw Error('Name the built folder, then built.json and sounds.json from the artifact.');
  const read = async file => JSON.parse(await fs.readFile(file, 'utf8')), files = await hashes(folder), have = await read(sounds);
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  await fs.writeFile(path.join(folder, 'tests/built.json'), JSON.stringify({ commit, files }));
  console.log(JSON.stringify({ commit, ...changes((await read(built)).files, files), recordings: [...(await recordings(folder)).keys()].filter(x => !have[x]) }, null, 1));
}
