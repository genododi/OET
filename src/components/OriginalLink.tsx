import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { isDesktop } from '../lib/desktop';
import { STUDY_CACHE } from '../lib/offlineStudy';
import { isPhoto, isReleaseFile, loadOriginals, originalHref, originalName, originalSha, photoSource, type OriginalsIndex } from '../lib/originals';
import './originalLink.css';

type Props = { href: string; filename: string; format: string; page?: number; download?: boolean; className?: string; children: ReactNode };

/** Opens an original file or photo in the way its type and this device allow, under its real name. */
export function OriginalLink({ href, filename, format: givenFormat, page, download = false, className, children }: Props) {
  const format = givenFormat.toLowerCase();
  const desktop = isDesktop();
  const release = !desktop && isReleaseFile(href);
  const [index, setIndex] = useState<OriginalsIndex | null>(null);
  const [dialog, setDialog] = useState<'photo' | 'large' | null>(null);
  const [message, setMessage] = useState('');
  // The offline address only holds files saved on this device; otherwise it forwards to GitHub's coded download.
  const source = href.includes('offline-file?source=') ? decodeURIComponent(href.split('source=')[1]) : href;
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (source === href || typeof caches === 'undefined') return;
    let live = true;
    void caches.open(STUDY_CACHE).then(cache => cache.match(source)).then(found => { if (live) setSaved(!!found); }).catch(() => {});
    return () => { live = false; };
  }, [source, href]);
  useEffect(() => {
    if (!release || isPhoto(format)) return;
    let live = true;
    void loadOriginals().then(next => { if (live) setIndex(next); });
    return () => { live = false; };
  }, [release, format]);
  const target = saved ? href : originalHref(href, filename, format, index);
  const onSite = saved || target !== href || !release;
  const pdf = format === 'pdf';
  const openOffice = desktop && !pdf && !isPhoto(format) && !!window.oetDesktop?.openOriginal;
  // A browser cannot show Word, PowerPoint or archive files; saving them under their own name is the useful action.
  const save = download || (!pdf && !isPhoto(format));
  const click = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || download) return;
    if (isPhoto(format)) { event.preventDefault(); setDialog('photo'); return; }
    if (openOffice) {
      event.preventDefault(); setMessage('Opening…');
      void window.oetDesktop!.openOriginal!({ sha256: originalSha(href) ?? '', format, filename: originalName(filename, format) })
        .then(result => setMessage(result.opened === 'app' ? 'Opened in its own app.' : 'No app on this Mac opens this type, so the file is shown in Finder.'))
        .catch((error: unknown) => setMessage(error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : 'This file could not be opened.'));
      return;
    }
    if (!onSite) { event.preventDefault(); setDialog('large'); }
  };
  return <>
    <a className={className} data-saved={saved || undefined} href={`${target}${pdf && page ? `#page=${page}` : ''}`} {...(save && onSite ? { download: originalName(filename, format) } : { target: '_blank', rel: 'noopener noreferrer' })} onClick={click}>{children}</a>
    {message && <span className="original-link-message" role="status"> {message}</span>}
    {dialog && <OriginalDialog title={filename} onClose={() => setDialog(null)}>
      {dialog === 'photo' ? <Photo src={photoSource(href, format)} href={href} filename={filename} /> : <div className="original-dialog-text">
        <p>This original cannot be opened inside the website. Its text is on this page, and you can download the original from the library on GitHub.</p>
        <p className="meta">It is saved under its library code, not its title: {originalSha(href)?.slice(0, 12)}….{format}</p>
        <a className="btn btn-primary" href={source} target="_blank" rel="noopener noreferrer">Download the original {format.toUpperCase()}</a>
      </div>}
    </OriginalDialog>}
  </>;
}

function Photo({ src, href, filename }: { src: string; href: string; filename: string }) {
  const [full, setFull] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  return <>
    <div className="original-dialog-actions"><button type="button" className="btn btn-secondary btn-sm" aria-pressed={full} onClick={() => setFull(!full)}>{full ? 'Fit to window' : 'Full size'}</button><a className="btn btn-secondary btn-sm" href={href} download={filename} target="_blank" rel="noopener noreferrer">Download photo</a></div>
    {failed ? <div role="alert" className="original-dialog-text"><p>This photo could not be loaded. Check your connection, then try again.</p><button type="button" className="btn btn-primary" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Try again</button></div>
      : <div className={`original-photo${full ? ' original-photo-full' : ''}`}><img key={attempt} src={src} alt={`Original photo: ${filename}`} onError={() => setFailed(true)} /></div>}
  </>;
}

function OriginalDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  const leave = useRef(onClose);
  useEffect(() => { leave.current = onClose; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') leave.current(); };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); before?.focus?.(); };
  }, []);
  return createPortal(<div className="original-dialog-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="original-dialog" role="dialog" aria-modal="true" aria-label={`Original file: ${title}`}>
      <header><h3>{title}</h3><button ref={close} type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Close</button></header>
      {children}
    </section>
  </div>, document.body);
}
