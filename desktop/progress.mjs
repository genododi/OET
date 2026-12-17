import fs from 'node:fs';
import path from 'node:path';

const NAME = /^\d{4}-\d{2}-\d{2}(?:T\d{6})?\.json$/;
const KEEP = 30;

/**
 * Dated copies of each profile's saved work, beside the profile list and outside the app itself,
 * so replacing the app or losing browser storage cannot take the only copy with it.
 */
export class ProgressCopies {
  constructor(directory) { this.root = path.join(directory, 'progress-copies'); }
  folder(id) {
    if (!/^[a-f0-9-]{36}$/.test(String(id))) throw Error('Choose a profile first.');
    return path.join(this.root, id);
  }
  /** Newest first; a damaged copy is left on disk and skipped. */
  list(id) {
    let names = [];
    try { names = fs.readdirSync(this.folder(id)).filter(name => NAME.test(name)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    return names.flatMap(name => {
      try {
        const copy = JSON.parse(fs.readFileSync(path.join(this.folder(id), name), 'utf8'));
        return copy?.data && typeof copy.data === 'object' && typeof copy.savedAt === 'string' ? [{ name, savedAt: copy.savedAt, count: Object.keys(copy.data).length, data: copy.data }] : [];
      } catch { return []; }
    }).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }
  save(id, data, now = new Date()) {
    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.values(data).some(value => typeof value !== 'string') || JSON.stringify(data).length > 50_000_000) throw Error('Invalid progress data.');
    const count = Object.keys(data).length;
    if (!count) return this.status(id);
    const copies = this.list(id);
    const stamp = now.toISOString();
    const day = stamp.slice(0, 10);
    const today = copies.find(copy => copy.name === `${day}.json`);
    // A sudden drop is never allowed to replace the fuller copy made earlier that day.
    const shrunk = today && count < today.count * 0.6;
    const name = shrunk ? `${day}T${stamp.slice(11, 19).replaceAll(':', '')}.json` : `${day}.json`;
    const folder = this.folder(id);
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    const temporary = path.join(folder, `${name}.tmp`);
    fs.writeFileSync(temporary, JSON.stringify({ version: 1, savedAt: stamp, data }), { mode: 0o600 });
    fs.renameSync(temporary, path.join(folder, name));
    const all = this.list(id);
    const fullest = all.reduce((best, copy) => copy.count > best.count ? copy : best, all[0]);
    for (const old of all.slice(KEEP)) if (old !== fullest) fs.rmSync(path.join(folder, old.name), { force: true });
    return this.status(id);
  }
  /** The newest copy not made after work had disappeared with any later answers on top, or with `all` every entry found in any copy (the newest value of each). */
  recover(id, all = false) {
    const copies = this.list(id);
    const fullest = Math.max(0, ...copies.map(copy => copy.count));
    const used = all ? copies : copies.slice(0, copies.findIndex(copy => copy.count >= fullest * 0.6) + 1);
    return Object.assign({}, ...used.toReversed().map(copy => copy.data));
  }
  status(id) { const copies = this.list(id); return { copies: copies.length, savedAt: copies[0]?.savedAt ?? null }; }
}
