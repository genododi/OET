import { useEffect, useState } from 'react';
import { webAppUpdated } from '../lib/webApp';

/** Offers a new version to someone already studying; an untouched page reloads by itself. */
export function UpdateNotice() {
  const [ready, setReady] = useState(webAppUpdated);
  const [later, setLater] = useState(false);
  useEffect(() => {
    const sync = () => setReady(webAppUpdated());
    window.addEventListener('oet-webapp-change', sync);
    return () => window.removeEventListener('oet-webapp-change', sync);
  }, []);
  if (!ready || later) return null;
  return <div className="progress-restored" role="status"><span>A new version is ready. Finish your letter or save your voice recording first. Your saved work stays.</span><button type="button" className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>Load new version</button><button type="button" className="btn btn-secondary btn-sm" onClick={() => setLater(true)}>Later</button></div>;
}
