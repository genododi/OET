import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OriginalLink } from './OriginalLink';
import { resetOriginalsForTests } from '../lib/originals';

const sha = 'a'.repeat(64);
const release = (format: string) => `https://github.com/genododi/OET/releases/download/library/${sha}.${format}`;
const index = (files: Record<string, string>) => vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ version: 1, files }) }));
beforeEach(() => index({}));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetOriginalsForTests(); delete window.oetDesktop; });

describe('opening an original on the website', () => {
  it('shows a photo inside the app and closes with Escape', () => {
    render(<OriginalLink href={release('jpg')} filename="Marques.jpg" format="jpg">Open original</OriginalLink>);
    fireEvent.click(screen.getByRole('link', { name: 'Open original' }));
    const photo = screen.getByAltText('Original photo: Marques.jpg');
    expect(photo).toHaveAttribute('src', release('jpg'));
    fireEvent.error(photo);
    expect(screen.getByRole('alert')).toHaveTextContent('could not be loaded');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByAltText('Original photo: Marques.jpg')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('uses the readable copy of photo types that browsers cannot draw', () => {
    render(<OriginalLink href={release('heic')} filename="IMG.heic" format="heic">Open original</OriginalLink>);
    fireEvent.click(screen.getByRole('link', { name: 'Open original' }));
    expect(screen.getByAltText('Original photo: IMG.heic')).toHaveAttribute('src', expect.stringContaining(`imported-resources/previews/${sha}.png`));
  });
  it('opens a PDF at its page from the website copy with its real name', async () => {
    index({ [sha]: 'Jing Zu IHD.pdf' });
    render(<OriginalLink href={release('pdf')} filename="Jing Zu IHD.pdf" format="pdf" page={3}>Open original</OriginalLink>);
    await waitFor(() => expect(screen.getByRole('link')).toHaveAttribute('href', expect.stringMatching(/originals\/aaaaaaaaaaaa\/Jing%20Zu%20IHD\.pdf#page=3$/)));
  });
  it('saves a Word file under its real name', async () => {
    index({ [sha]: 'Jing Zu.docx' });
    render(<OriginalLink href={release('docx')} filename="Jing Zu.docx" format="docx">Open original</OriginalLink>);
    await waitFor(() => expect(screen.getByRole('link')).toHaveAttribute('download', 'Jing Zu.docx'));
  });
  it('explains a file that is too large for the website instead of opening a coded download', () => {
    render(<OriginalLink href={release('pdf')} filename="Huge book.pdf" format="pdf">Open original</OriginalLink>);
    fireEvent.click(screen.getByRole('link', { name: 'Open original' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('cannot be opened inside the website');
    expect(screen.getByRole('link', { name: 'Download the original PDF' })).toHaveAttribute('href', release('pdf'));
  });
  it('explains a large file behind the offline address too, but opens the copy saved on this device', async () => {
    const address = `/OET/offline-file?source=${encodeURIComponent(release('pdf'))}`;
    const match = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('caches', { open: async () => ({ match }) });
    const view = render(<OriginalLink href={address} filename="Huge book.pdf" format="pdf">Open original</OriginalLink>);
    await waitFor(() => expect(match).toHaveBeenCalledWith(release('pdf')));
    fireEvent.click(screen.getByRole('link', { name: 'Open original' }));
    expect(screen.getByRole('link', { name: 'Download the original PDF' })).toHaveAttribute('href', release('pdf'));
    view.unmount(); match.mockResolvedValue(new Response('saved'));
    render(<OriginalLink href={address} filename="Huge book.pdf" format="pdf">Open original</OriginalLink>);
    await waitFor(() => { const link = screen.getByRole('link', { name: 'Open original' }); expect(link).toHaveAttribute('href', address); expect(link).toHaveAttribute('data-saved', 'true'); });
  });
});

describe('opening an original in the Mac app', () => {
  it('opens Word files in their own app and PDFs under their real name', async () => {
    const openOriginal = vi.fn().mockResolvedValue({ opened: 'app' });
    window.oetDesktop = { openOriginal } as unknown as NonNullable<typeof window.oetDesktop>;
    const local = (format: string) => `/OET/desktop/original/${sha}?format=${format}`;
    render(<><OriginalLink href={local('docx')} filename="Jing Zu.docx" format="docx">Word</OriginalLink><OriginalLink href={local('pdf')} filename="Foukles IBD.pdf" format="pdf" page={2}>PDF</OriginalLink></>);
    fireEvent.click(screen.getByRole('link', { name: 'Word' }));
    expect(openOriginal).toHaveBeenCalledWith({ sha256: sha, format: 'docx', filename: 'Jing Zu.docx' });
    expect(await screen.findByText('Opened in its own app.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PDF' })).toHaveAttribute('href', `/OET/desktop/original/${sha}/Foukles%20IBD.pdf?format=pdf#page=2`);
  });
});
