import './lib/webProfileBoot';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { DesktopWorkspace } from './components/DesktopWorkspace';
import { registerWebApp } from './lib/webApp';
import { startProgressSafety } from './lib/progressSafety';
import { RestoredNotice } from './components/ProgressSafety';

// Work lost from storage is put back before any page reads it. Study never waits long for this check.
void Promise.race([startProgressSafety(), new Promise(resolve => setTimeout(resolve, 2500))]).catch(() => {}).then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RestoredNotice />
    <DesktopWorkspace><App /></DesktopWorkspace>
  </StrictMode>,
));
void registerWebApp();
