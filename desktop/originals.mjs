import fs from 'node:fs';
import path from 'node:path';

// Documents handed to the Mac's own apps. Everything else (archives, web pages,
// decks) is only shown in Finder, so the app never starts an unknown file.
const DOCUMENTS = new Set(['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'rtf', 'odt', 'odp', 'ods', 'txt', 'csv', 'epub', 'pages', 'key', 'numbers', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif', 'tif', 'tiff', 'bmp']);

/** `<sha>` or `<sha>/<readable name>` after desktop/original/. The name only labels the file; the checksum finds it. */
export function parseOriginal(value, format) {
  const [sha, name = '', ...rest] = value.split('/');
  const type = (format || path.extname(name).slice(1) || 'pdf').toLowerCase();
  if (rest.length || !/^[a-f0-9]{64}$/.test(sha) || !/^[a-z0-9]{1,12}$/.test(type)) return null;
  return { sha, format: type, name: name ? safeName(name, type) : '' };
}

export function safeName(value, format) {
  const stem = String(value).normalize('NFC').replace(/\.[^.]{1,5}$/, '').replace(/[\p{Cc}\p{Cf}\\/:*?"<>|#%]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '');
  return `${[...stem].slice(0, 70).join('') || 'original'}.${format}`;
}

/** Opens a read-only copy under the file's real name, so the stored original can never be edited or renamed. */
export async function openOriginal(request, { locate, folder, openPath, showItem }) {
  const wanted = parseOriginal(String(request?.sha256 ?? ''), String(request?.format ?? ''));
  if (!wanted) throw Error('This file was not found in your library.');
  const source = await locate(wanted);
  let size;
  try { size = (await fs.promises.stat(source)).size; } catch { throw Error('This original is not on this Mac yet. The next library update can add it.'); }
  const copy = path.join(folder, wanted.sha.slice(0, 12), safeName(request.filename ?? '', wanted.format));
  await fs.promises.mkdir(path.dirname(copy), { recursive: true });
  let ready = false;
  try { ready = (await fs.promises.stat(copy)).size === size; } catch { /* First time this file is opened. */ }
  if (!ready) { await fs.promises.rm(copy, { force: true }); await fs.promises.copyFile(source, copy); await fs.promises.chmod(copy, 0o444); }
  if (DOCUMENTS.has(wanted.format) && !(await openPath(copy))) return { opened: 'app' };
  showItem(copy);
  return { opened: 'folder' };
}
