// An artifact may only play its own files, so its full tests need their own copies of the recordings.
// Usage: node scripts/build-game-sound.mjs <folder built with build-game.mjs --packs>
// Makes a small speech copy (mono MP3) of every recording the tests use. Finished copies are kept. Needs ffmpeg.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile), out = process.argv[2];
if (!out) throw Error('Name the folder that build-game.mjs --packs wrote.');
const wanted = new Map();
for (const name of (await fs.readdir(path.join(out, 'tests'))).filter(x => x.startsWith('pack-'))) for (const test of Object.values(JSON.parse(await fs.readFile(path.join(out, 'tests', name), 'utf8')))) for (const s of [...(test.sound || []), ...test.parts.flatMap(p => p.sound || [])]) wanted.set(s.a, s.u);
await fs.mkdir(path.join(out, 'sound'), { recursive: true });
const length = async file => Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])).stdout);
const jobs = [...wanted], failed = [];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let job; (job = jobs.shift());) {
    const [name, url] = job, file = path.join(out, name), part = file.replace(/\.mp3$/, '.part.mp3'), source = /^https:/.test(url) ? url : path.join('public', url);
    if (await fs.stat(file).catch(() => null)) continue;
    try {
      await run('ffmpeg', ['-v', 'error', '-y', '-i', source, '-map', '0:a:0', '-map_metadata', '-1', '-ac', '1', '-ar', '22050', '-c:a', 'libmp3lame', '-b:a', '32k', part]);
      if (Math.abs(await length(part) - await length(source)) > 2) throw Error('the copy is not the full length');
      await fs.rename(part, file);
    } catch (error) { failed.push(`${url}: ${error.message.slice(0, 200)}`); await fs.rm(part, { force: true }); }
  }
}));
if (failed.length) throw Error(`${failed.length} recordings were not copied. Run this again.\n${failed.join('\n')}`);
console.log(`${wanted.size} recordings ready in ${path.join(out, 'sound')}`);
