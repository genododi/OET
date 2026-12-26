// An artifact may only play its own files, so its full tests need their own copies of the recordings.
// Usage: node scripts/build-game-sound.mjs <folder built with build-game.mjs --packs> <folder for the copies>
// Makes a small speech copy of every recording the tests use, and keeps one copy where several tests hold
// the same recording. The copies go in the artifact's media store (upload_asset), because one version of an
// artifact holds at most 256 MB. copies.json in the second folder says which copy each recording uses;
// tests/sounds.json in the artifact then maps each recording to the id its copy got. Needs ffmpeg.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile), [packs, out] = process.argv.slice(2);
if (!out) throw Error('Name the folder that build-game.mjs --packs wrote, then a folder for the copies.');
const wanted = new Map();
for (const name of (await fs.readdir(path.join(packs, 'tests'))).filter(x => x.startsWith('pack-'))) for (const test of Object.values(JSON.parse(await fs.readFile(path.join(packs, 'tests', name), 'utf8')))) for (const s of [...(test.sound || []), ...test.parts.flatMap(p => p.sound || [])]) wanted.set(s.a, s.u);
await fs.mkdir(out, { recursive: true });
const length = async file => Number((await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])).stdout);
/** The loudness of every tenth of a second: the same speech gives the same shape whatever the file format. */
async function shape(file) {
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '4000', '-f', 's16le', '-'], { encoding: 'buffer', maxBuffer: 1e9 });
  const all = new Int16Array(stdout.buffer, stdout.byteOffset, stdout.length >> 1), levels = [];
  for (let i = 0; i + 400 <= all.length; i += 400) { let sum = 0; for (let j = i; j < i + 400; j++) sum += all[j] * all[j]; levels.push(Math.sqrt(sum / 400)); }
  return levels;
}
const mean = l => l.reduce((a, b) => a + b, 0) / l.length;
function alike(a, b) {
  const n = Math.min(a.length, b.length); if (Math.abs(a.length - b.length) > 3) return false;
  const x = a.slice(0, n), y = b.slice(0, n), mx = mean(x), my = mean(y); let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < n; i++) { xy += (x[i] - mx) * (y[i] - my); xx += (x[i] - mx) ** 2; yy += (y[i] - my) ** 2; }
  return xy / Math.sqrt(xx * yy) > 0.97;
}
const shapes = new Map(), failed = [], jobs = [...wanted];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let job; (job = jobs.shift());) {
    const [name, url] = job, file = path.join(out, `${name}.mp4`), part = path.join(out, `${name}.part.mp4`), source = /^https:/.test(url) ? url : path.join('public', url);
    try {
      if (!await fs.stat(file).catch(() => null)) {
        await run('ffmpeg', ['-v', 'error', '-y', '-i', source, '-map', '0:a:0', '-map_metadata', '-1', '-ac', '1', '-ar', '24000', '-c:a', 'aac', '-b:a', '40k', '-movflags', '+faststart', part]);
        // A dropped download still leaves a playable but shorter file.
        if (await length(part) < await length(source) - 6) throw Error('the copy is not the full length');
        await fs.rename(part, file);
      }
      const levels = await shape(file);
      if (mean(levels) < 20) throw Error('the copy is silent');
      shapes.set(name, levels);
    } catch (error) { failed.push(`${name} ${url}: ${error.message.slice(0, 300)}`); await fs.rm(part, { force: true }); }
  }
}));
const kept = [], copies = {};
for (const name of [...wanted.keys()].filter(x => shapes.has(x))) { const same = kept.find(x => alike(shapes.get(x), shapes.get(name))); copies[name] = same || name; if (!same) kept.push(name); }
await fs.writeFile(path.join(out, 'copies.json'), JSON.stringify(copies));
let bytes = 0; for (const name of kept) bytes += (await fs.stat(path.join(out, `${name}.mp4`))).size;
console.log(`${wanted.size} recordings use ${kept.length} copies, ${Math.round(bytes / 1e6)} MB.`);
if (failed.length) throw Error(`${failed.length} recordings were not copied. Run this again.\n${failed.join('\n')}`);
