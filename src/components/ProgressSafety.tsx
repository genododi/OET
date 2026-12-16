import { useEffect, useState } from 'react';
import { progressStore, recoverMissingWork, restoredAtStart, type ProgressStatus } from '../lib/progressSafety';

/** Shown in the profile panels of the Mac app and the website. */
export function ProgressSafety() {
  const [store] = useState(() => progressStore());
  const [status, setStatus] = useState<ProgressStatus | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => { let live = true; void store?.status().then(value => { if (live) setStatus(value); }).catch(() => {}); return () => { live = false; }; }, [store]);
  if (!store) return null;
  const recover = async () => {
    try {
      const added = await recoverMissingWork(store);
      setMessage(added ? `${added} missing entries were put back. Your current answers were kept. Reopening the app…` : 'Nothing is missing. Every entry in the safety copies is already in this profile.');
      if (added) window.setTimeout(() => window.location.reload(), 1800);
    } catch { setMessage('The safety copies could not be read. Your current answers are unchanged.'); }
  };
  return <div className="progress-safety"><p><strong>Automatic safety copies</strong> · {status?.savedAt ? `${status.copies} kept, latest ${new Date(status.savedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : 'the first one is saved a few seconds after you start'}</p><p className="meta">Your answers, letters, notes and completed tests are copied while you study, and stay in place when the app or its files are updated.</p><button type="button" className="btn btn-secondary" disabled={!status?.copies} onClick={() => void recover()}>Recover missing work</button>{message && <p role="status">{message}</p>}</div>;
}

export function RestoredNotice() {
  const [open, setOpen] = useState(() => restoredAtStart() > 0);
  if (!open) return null;
  return <div className="progress-restored" role="status"><span>Your saved work was missing from this profile, so {restoredAtStart()} entries were put back from the automatic safety copy.</span><button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(false)}>OK</button></div>;
}
