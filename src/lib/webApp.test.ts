import { afterEach, beforeEach, expect, it, vi } from 'vitest';

class Worker extends EventTarget { controller: object | null = {}; register = vi.fn(async () => Object.assign(new EventTarget(), { waiting: null, installing: null, update: vi.fn(async () => {}) })); ready = Promise.resolve(); }
let worker: Worker; let reload: ReturnType<typeof vi.fn<() => void>>;
beforeEach(() => {
  vi.resetModules(); vi.stubEnv('PROD', true);
  worker = new Worker(); reload = vi.fn<() => void>();
  vi.stubGlobal('isSecureContext', true);
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: worker });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'serviceWorker'); });
async function open() { const app = await import('./webApp'); await app.registerWebApp(reload); return app; }

it('reloads a freshly opened page when a newer version takes over', async () => {
  const app = await open(); worker.dispatchEvent(new Event('controllerchange'));
  expect(reload).toHaveBeenCalledOnce(); expect(app.webAppUpdated()).toBe(false);
});
it.each(['pointerdown', 'keydown', 'input'])('never reloads after %s; it offers the new version instead', async type => {
  const app = await open(); const changed = vi.fn(); window.addEventListener('oet-webapp-change', changed);
  window.dispatchEvent(new Event(type)); changed.mockClear(); worker.dispatchEvent(new Event('controllerchange'));
  expect(reload).not.toHaveBeenCalled(); expect(app.webAppUpdated()).toBe(true); expect(changed).toHaveBeenCalled();
  window.removeEventListener('oet-webapp-change', changed);
});
it('does not reload or announce anything on the very first visit', async () => {
  worker.controller = null; const app = await open(); worker.dispatchEvent(new Event('controllerchange'));
  expect(reload).not.toHaveBeenCalled(); expect(app.webAppUpdated()).toBe(false);
});
