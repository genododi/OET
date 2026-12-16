/** A name that is safe in a link and on disk, with the true extension. */
export function originalName(filename: string, format: string) {
  const stem = filename.normalize('NFC').replace(/\.[^.]{1,5}$/, '').replace(/[\p{Cc}\p{Cf}\\/:*?"<>|#%]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '');
  return `${[...stem].slice(0, 70).join('') || 'original'}.${format}`;
}
