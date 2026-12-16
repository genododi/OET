// Serve library originals from the website under their real file names.
// GitHub release links always download under the checksum, so "Open original"
// looked like a corrupted file. The site has a size limit, so the most useful
// files are chosen first and the rest keep their GitHub download.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { originalName } from '../src/lib/originalName.ts';

// Web pages and drawings could run code on the app's own address, so they stay downloads.
const FORMATS = new Set(['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'rtf', 'odt', 'txt']);
/** Supplied files above this size are opened from public GitHub source by the service worker. */
export const LARGE_SUPPLIED = 8_000_000;
export const isLargeSupplied = (relative, bytes) => bytes > LARGE_SUPPLIED && /^supplied-materials\/files\/[a-f0-9]{64}\.(?:pdf|docx?|pptx?|apkg|zip)$/.test(relative);

export function planOriginals(files, cards, budget) {
  const chosen = []; const seen = new Set(); let bytes = 0;
  const candidates = files.filter(file => FORMATS.has(file.format) && /^[a-f0-9]{64}$/.test(file.sha256) && /^https:\/\/github\.com\/genododi\/OET\/releases\/download\//.test(file.assetPath));
  // Small files first; a file that holds a writing or speaking card counts as a third of its size.
  const weight = file => file.bytes / (cards.has(file.sha256) ? 3 : 1);
  for (const file of candidates.sort((a, b) => weight(a) - weight(b) || a.sha256.localeCompare(b.sha256))) {
    if (seen.has(file.sha256) || bytes + file.bytes > budget) continue;
    seen.add(file.sha256); bytes += file.bytes;
    chosen.push({ sha256: file.sha256, url: file.assetPath, bytes: file.bytes, name: originalName(file.filename, file.format) });
  }
  return chosen;
}

export async function publishOriginals(plan, root, { fetcher = fetch, workers = 8, attempts = 3 } = {}) {
  const files = {}; const skipped = []; let bytes = 0;
  const queue = [...plan];
  await Promise.all(Array.from({ length: workers }, async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      let done = false;
      for (let attempt = 1; attempt <= attempts && !done; attempt++) {
        try {
          const response = await fetcher(item.url, { signal: AbortSignal.timeout(120_000) });
          if (!response.ok) throw Error(`HTTP ${response.status}`);
          const data = Buffer.from(await response.arrayBuffer());
          if (createHash('sha256').update(data).digest('hex') !== item.sha256) throw Error('checksum differs');
          const folder = path.join(root, 'originals', item.sha256.slice(0, 12));
          await fs.mkdir(folder, { recursive: true });
          await fs.writeFile(path.join(folder, item.name), data);
          files[item.sha256] = item.name; bytes += data.length; done = true;
        } catch (error) { if (attempt === attempts) skipped.push({ sha256: item.sha256, reason: error.message }); }
      }
    }
  }));
  await fs.mkdir(path.join(root, 'originals'), { recursive: true });
  await fs.writeFile(path.join(root, 'originals/index.json'), JSON.stringify({ version: 1, files: Object.fromEntries(Object.entries(files).sort()) }));
  return { published: Object.keys(files).length, bytes, skipped };
}
