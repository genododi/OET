import { isDesktop } from './desktop';
let registration: ServiceWorkerRegistration | undefined;
let registrationError = '';
export const webAppError = () => registrationError;
export const webAppChanged = () => window.dispatchEvent(new Event('oet-webapp-change'));
export const standaloneApp = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
// A newer version may replace the page only while nothing on it has been used:
// a letter, answer or voice recording in progress must never be lost to a reload.
let touched = false;
let updated = false;
if (typeof window !== 'undefined') for (const type of ['pointerdown', 'keydown', 'input', 'wheel']) window.addEventListener(type, () => { touched = true; }, { capture: true, passive: true });
export const webAppUpdated = () => updated;
const CHECK_EVERY = 60 * 60 * 1000;
export async function registerWebApp(reload = () => window.location.reload()) {
  if (isDesktop() || !import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) return;
  try {
    registrationError = '';
    // The first visit also gets a controller, but the page is already current.
    let controlled = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (controlled && !touched) return reload();
      updated = controlled; controlled = true; webAppChanged();
    });
    registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL, updateViaCache: 'none' });
    registration.addEventListener('updatefound', () => {
      registration?.installing?.addEventListener('statechange', webAppChanged);
      webAppChanged();
    });
    // A tab can stay open for days without a page load, which is when browsers check.
    let checked = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - checked < CHECK_EVERY) return;
      checked = Date.now(); void registration?.update().catch(() => {});
    });
    void navigator.serviceWorker.ready.then(webAppChanged);
    webAppChanged();
  } catch { registrationError = 'The core app could not be saved. Connect to the internet, allow website data, then retry the update check.'; webAppChanged(); }
}
export const webAppRegistration = () => registration;
export async function checkWebAppUpdate() {
  if (!registration) await registerWebApp();
  if (!registration) throw Error(registrationError || 'Offline installation needs a supported secure browser. Open this page in Safari.');
  await registration.update(); webAppChanged();
}
