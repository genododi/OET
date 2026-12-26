import './lib/webProfileBoot';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { DesktopWorkspace } from './components/DesktopWorkspace';
import { registerWebApp } from './lib/webApp';
import { restoreWait, startProgressSafety } from './lib/progressSafety';
import { RestoredNotice } from './components/ProgressSafety';
import { UpdateNotice } from './components/UpdateNotice';

let shown = false;
// Work lost from storage is put back before any page reads it.
void Promise.race([startProgressSafety(undefined, () => shown), new Promise(resolve => setTimeout(resolve, restoreWait()))]).catch(() => {}).then(() => { shown = true; createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RestoredNotice />
    <UpdateNotice />
    <DesktopWorkspace><App /></DesktopWorkspace>
  </StrictMode>,
); });
void registerWebApp();
