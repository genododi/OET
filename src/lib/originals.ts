import { isDesktop } from './desktop';
import { originalName } from './originalName';
export { originalName };

/** Originals the website serves itself, under their real file names, by sha256. Built by scripts/publish-originals.mjs. */
export type OriginalsIndex = { version: number; files: Record<string, string> };
let cached: Promise<OriginalsIndex | null> | null = null;
export function loadOriginals() {
  cached ??= fetch(`${import.meta.env.BASE_URL}originals/index.json`)
    .then(response => response.ok ? response.json() as Promise<OriginalsIndex> : null)
    .then(data => data?.version === 1 && data.files && typeof data.files === 'object' ? data : null)
    .catch(() => null)
    .then(data => { if (!data) cached = null; return data; });
  return cached;
}
export function resetOriginalsForTests() { cached = null; }

const viewable = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'];
const converted = ['heic', 'heif', 'bmp', 'tif', 'tiff'];
export const isPhoto = (format: string) => viewable.includes(format) || converted.includes(format);
export const originalSha = (href: string) => /[a-f0-9]{64}/.exec(decodeURIComponent(href))?.[0];
export const isReleaseFile = (href: string) => /^(?:https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\/|[^?]*\/offline-file\?source=)/.test(href);
/** The readable picture of a photo: browsers cannot draw HEIC, BMP or TIFF, so the library keeps a PNG copy. */
export const photoSource = (href: string, format: string) => converted.includes(format) && originalSha(href) ? `${import.meta.env.BASE_URL}imported-resources/previews/${originalSha(href)}.png` : href;

/** Where a link to an original really points: the Mac library and the website both use the file's own name. */
export function originalHref(href: string, filename: string, format: string, index: OriginalsIndex | null) {
  const sha = originalSha(href);
  if (!sha) return href;
  if (isDesktop()) return href.replace(new RegExp(`(desktop/original/${sha})(?=\\?|$)`), `$1/${encodeURIComponent(originalName(filename, format))}`);
  const name = index?.files[sha];
  return name ? `${import.meta.env.BASE_URL}originals/${sha.slice(0, 12)}/${encodeURIComponent(name)}` : href;
}
