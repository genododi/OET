import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, session, shell, utilityProcess } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ProfileStore } from './profiles.mjs';
import { ProgressCopies } from './progress.mjs';
import { assetResponse, confined } from './assets.mjs';
import { openOriginal, parseOriginal } from './originals.mjs';
import { LocalMentor } from './mentor.mjs';
import { StartupChecks } from './startup-check.mjs';
import { readPrivateLibrary, privateUsmleResponse } from './usmle-library.mjs';
import { FirstAidLibrary } from './first-aid.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const installation = path.resolve(process.resourcesPath, '../../..');
let locations = {};
let build = null;
try { build = JSON.parse(fs.readFileSync(path.join(process.resourcesPath, 'build-info.json'), 'utf8')); } catch { /* Development build has no release stamp. */ }
try { locations = JSON.parse(fs.readFileSync(path.join(process.resourcesPath, 'offline-locations.json'), 'utf8')); } catch { /* Portable installation beside the library. */ }
const webRoot = process.env.OET_DESKTOP_WEB || path.join(process.resourcesPath, 'dist');
const aiRoot = process.env.OET_DESKTOP_AI || locations.ai || path.join(installation, 'local-ai');
if (process.env.OET_DESKTOP_USER_DATA) app.setPath('userData', process.env.OET_DESKTOP_USER_DATA);
app.setName('OET Study');
const libraryRoot = process.env.OET_DESKTOP_LIBRARY || locations.library || path.join(app.getPath('userData'), 'offline-library');
const sourceLibraryRoot = process.env.OET_DESKTOP_SOURCE_LIBRARY || locations.sourceLibrary || '/Volumes/GENODODI/OET/Mac App/offline-library';
app.commandLine.appendSwitch('disable-background-networking');
protocol.registerSchemesAsPrivileged([{ scheme: 'oet', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
const origin = 'oet://study';
const usmleRoot = process.env.OET_DESKTOP_USMLE || path.join(app.getPath('userData'), 'usmle-library');
const firstAid = new FirstAidLibrary(usmleRoot);
let usmleWorker = null;
let usmleImportStatus = { state: 'idle', message: 'Import your local study folder for offline practice.' };
let profiles, window, mentor, startup;
let workspaceReady = false;
const windows = new Map();
const readySessions = new Set();
let remoteAssets = {};
void fs.promises.readFile(path.join(libraryRoot, 'remote-assets.json'), 'utf8').then(data => { remoteAssets = JSON.parse(data); }).catch(() => {});
let bundledMedia = {};
try { bundledMedia = JSON.parse(fs.readFileSync(path.join(webRoot, 'offline-media.json'), 'utf8')); } catch { /* Development build. */ }
const originals = new Map();
try { for (const [sha, asset] of Object.entries(JSON.parse(fs.readFileSync(path.join(webRoot, 'bundled-assets.json'), 'utf8')))) originals.set(sha, { root: webRoot, asset }); } catch { /* Available with a complete build. */ }
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { window?.show(); window?.focus(); void startup?.run(); });

async function asset(request) {
  const url = new URL(request.url);
  if (url.host !== 'study') return new Response(null, { status: 403 });
  if (url.pathname === '/OET/desktop/ai/chat') return mentor.reply(request);
  if (url.pathname === '/OET/desktop/first-aid/search') return firstAid.response(request);
  try {
    const relative = decodeURIComponent(url.pathname).replace(/^\/OET\//, '');
    if (relative.startsWith('desktop/usmle/')) return privateUsmleResponse(usmleRoot, relative.slice('desktop/usmle/'.length), request);
    if (relative.startsWith('desktop/original/')) {
      const wanted = parseOriginal(relative.slice('desktop/original/'.length), url.searchParams.get('format'));
      return wanted ? originalResponse(await originalFile(wanted), request, wanted.name) : new Response(null, { status: 404 });
    }
    if (relative.startsWith('desktop/remote/')) {
      const original = relative.slice('desktop/remote/'.length);
      if (bundledMedia[original]) return assetResponse(await confined(webRoot, bundledMedia[original]), request);
      const entry = remoteAssets[original];
      return entry ? assetResponse(await confined(libraryRoot, entry), request) : new Response('This online resource was not supplied locally.', { status: 404 });
    }
    if (relative.startsWith('offline-library/')) return originalResponse(await confined(libraryRoot, relative.slice('offline-library/'.length)), request);
    return assetResponse(await confined(webRoot, !relative || relative === '/' ? 'index.html' : relative), request);
  } catch { return new Response(null, { status: 400 }); }
}

async function originalFile({ sha, format }) {
  const file = originals.get(sha);
  return file ? confined(file.root, file.asset) : confined(libraryRoot, `files/${sha}.${format}`);
}

async function originalResponse(path, request, name = '') {
  const response=await assetResponse(path,request);
  if (name && response.ok) response.headers.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(name)}`);
  const format=path.split('.').at(-1)?.toLowerCase();
  if (['html','htm','svg'].includes(format)) {
    response.headers.set('Content-Type','application/octet-stream');
    response.headers.set('Content-Disposition',`attachment; filename*=UTF-8''${encodeURIComponent(name || `original.${format}`)}`);
  }
  return response;
}

async function openProfile(id = null) {
  const selected = id ? profiles.get(id) : null;
  if (id && !selected) throw Error('This profile was not found.');
  const partition = selected ? `persist:oet-${selected.id}` : 'oet-profile-picker';
  const ses = session.fromPartition(partition);
  if (!readySessions.has(partition)) {
    ses.protocol.handle('oet', asset);
    // Every study request stays on device. References can be opened explicitly in the browser.
    ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (details, callback) => {
      const local = remoteAssets[details.url] || bundledMedia[details.url];
      callback(local ? { redirectURL: `${origin}/OET/desktop/remote/${encodeURIComponent(details.url)}` } : { cancel: true });
    });
    ses.setPermissionRequestHandler((contents, permission, callback, details) => callback(permission === 'media' && windows.has(contents.id) && details.requestingUrl.startsWith(origin) && !details.mediaTypes?.includes('video')));
    ses.setPermissionCheckHandler((contents, permission, requestingOrigin) => permission === 'media' && !!contents && windows.has(contents.id) && requestingOrigin === origin);
    ses.on('will-download', (_event, item) => {
      item.setSaveDialogOptions({ title: 'Save your OET file', defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename())) });
    });
    readySessions.add(partition);
  }
  const old = window;
  const next = new BrowserWindow({ width: 1440, height: 960, minWidth: 850, minHeight: 640, title: 'OET Study · Offline', show: false, backgroundColor: '#f5f7f5', webPreferences: { session: ses, preload: path.join(here, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true } });
  windows.set(next.webContents.id, selected?.id ?? null);
  window = next;
  const openExternal = url => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
  };
  next.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(origin + '/OET/')) {
      const viewer = new BrowserWindow({ parent: next, width: 1000, height: 900, webPreferences: { session: ses, nodeIntegration: false, contextIsolation: true, sandbox: true } });
      viewer.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      viewer.webContents.on('will-navigate', (event, target) => { if (!target.startsWith(origin + '/OET/')) event.preventDefault(); });
      void viewer.loadURL(url);
    } else openExternal(url);
    return { action: 'deny' };
  });
  next.webContents.on('will-navigate', (event, target) => { if (!target.startsWith(origin + '/OET/')) { event.preventDefault(); openExternal(target); } });
  const contentsId = next.webContents.id;
  next.on('closed', () => { windows.delete(contentsId); if (window === next) window = null; });
  await next.loadURL(origin + '/OET/');
  next.show();
  if (old && !old.isDestroyed()) { await old.webContents.session.flushStorageData(); old.close(); }
  return true;
}

function authorized(event) {
  if (!windows.has(event.sender.id) || !event.senderFrame?.url.startsWith(origin + '/OET/')) throw Error('This action is only available in OET Study.');
  return windows.get(event.sender.id);
}
app.whenReady().then(async () => {
  profiles = new ProfileStore(app.getPath('userData'));
  const progress = new ProgressCopies(app.getPath('userData'));
  mentor = new LocalMentor(aiRoot, app.getPath('logs'));
  startup = new StartupChecks({ sourceRoot: process.env.OET_DESKTOP_SOURCE || locations.source || '/Volumes/GENODODI/OET', libraryRoot: sourceLibraryRoot, localLibraryRoot: libraryRoot, webRoot, stateRoot: path.join(app.getPath('userData'), 'library-sync'), resourcesPath: process.resourcesPath, build,
    fetcher: (url, options) => net.fetch(url, options),
    onChange: status => { for (const target of BrowserWindow.getAllWindows()) if (!target.isDestroyed() && windows.has(target.webContents.id)) target.webContents.send('desktop:update-status', status); },
  });
  ipcMain.handle('desktop:info', event => { const id = authorized(event); return { profile: id ? profiles.get(id) : null, profiles: profiles.list(), offline: true, build, updates: startup.status }; });
  ipcMain.handle('desktop:open-original', (event, request) => {
    if (!authorized(event)) throw Error('Choose a profile first.');
    return openOriginal(request, { locate: originalFile, folder: path.join(app.getPath('temp'), 'oet-study-originals'), openPath: file => shell.openPath(file), showItem: file => shell.showItemInFolder(file) });
  });
  ipcMain.handle('desktop:check-updates', event => { authorized(event); return startup.run(); });
  ipcMain.handle('desktop:create-profile', (event, name) => { authorized(event); return profiles.create(name); });
  ipcMain.handle('desktop:switch-profile', (event, id) => { authorized(event); return openProfile(id); });
  ipcMain.handle('desktop:rename-profile', (event, name) => { const id = authorized(event); return profiles.rename(id, name); });
  // The profile picker has no profile and therefore nothing to copy.
  ipcMain.handle('desktop:save-progress', (event, data) => { const id = authorized(event); return id ? progress.save(id, data) : { copies: 0, savedAt: null }; });
  ipcMain.handle('desktop:recover-progress', (event, all) => { const id = authorized(event); return id ? progress.recover(id, all === true) : {}; });
  ipcMain.handle('desktop:progress-status', event => { const id = authorized(event); return id ? progress.status(id) : { copies: 0, savedAt: null }; });
  ipcMain.handle('desktop:ai-status', event => { authorized(event); return mentor.status(); });
  ipcMain.handle('desktop:usmle-library', event => { if (!authorized(event)) throw Error('Choose a profile first.'); return readPrivateLibrary(usmleRoot); });
  ipcMain.handle('desktop:usmle-status', event => { authorized(event); return usmleImportStatus; });
  ipcMain.handle('desktop:usmle-import', async event => {
    if (!authorized(event)) throw Error('Choose a profile first.');
    if (usmleWorker) return usmleImportStatus;
    const result = await dialog.showOpenDialog(window, { title: 'Choose your own USMLE study folder', properties: ['openDirectory'] });
    if (result.canceled || usmleWorker) return usmleImportStatus;
    usmleImportStatus = { state: 'importing', message: 'Preparing your USMLE study library…' };
    usmleWorker = utilityProcess.fork(path.join(here, 'usmle-import-worker.mjs'), [result.filePaths[0], usmleRoot], { serviceName: 'USMLE study import' });
    usmleWorker.on('message', value => { usmleImportStatus = value; if (['complete', 'failed'].includes(value.state)) usmleWorker?.postMessage({ type: 'acknowledged' }); });
    usmleWorker.on('exit', code => {
      if (usmleImportStatus.state === 'importing') usmleImportStatus = { state: 'failed', message: `The import stopped (${code}). Existing study files remain available.` };
      usmleWorker = null;
    });
    return usmleImportStatus;
  });
  ipcMain.handle('desktop:backup', async (event, data) => {
    const id = authorized(event); if (!id) throw Error('Choose a profile first.');
    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.values(data).some(value => typeof value !== 'string') || JSON.stringify(data).length > 20_000_000) throw Error('Invalid backup data.');
    const result = await dialog.showSaveDialog(window, { defaultPath: `${profiles.get(id).name.replace(/[^\p{L}\p{N} _-]/gu, '')}-OET-backup.json`, filters: [{ name: 'OET profile', extensions: ['json'] }] });
    if (result.canceled) return false;
    fs.writeFileSync(result.filePath, JSON.stringify({ format: 'oet-profile-backup', version: 1, name: profiles.get(id).name, savedAt: new Date().toISOString(), data }, null, 2), { mode: 0o600 }); return true;
  });
  ipcMain.handle('desktop:restore', async event => {
    if (!authorized(event)) throw Error('Choose a profile first.');
    const result = await dialog.showOpenDialog(window, { properties: ['openFile'], filters: [{ name: 'OET profile', extensions: ['json'] }] });
    if (result.canceled) return null;
    if (fs.statSync(result.filePaths[0]).size > 20_000_000) throw Error('The backup file is too large.');
    const backup = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'));
    if (backup.format !== 'oet-profile-backup' || backup.version !== 1 || !backup.data || typeof backup.data !== 'object' || Array.isArray(backup.data) || Object.values(backup.data).some(value => typeof value !== 'string')) throw Error('This is not a valid OET profile backup.');
    return backup.data;
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { label: 'Study', submenu: [{ label: 'Switch profile…', click: () => openProfile() }, { label: 'Check for file updates', click: () => { void startup.run(); } }, { label: 'Local AI status', click: () => dialog.showMessageBox(window, { message: 'Offline AI mentor', detail: JSON.stringify(mentor.status(), null, 2) }) }] }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }]));
  await openProfile();
  workspaceReady = true;
  // Never await remote or drive checks before showing offline study profiles.
  void startup.run();
}).catch(error => { dialog.showErrorBox('OET Study could not open', error.message); app.quit(); });
app.on('activate', () => {
  if (!BrowserWindow.getAllWindows().length && profiles) void openProfile();
  // Ignore activation caused by our own first window/profile switch. A later
  // Dock reopen checks again; explicit Check again always runs immediately.
  if (workspaceReady && Date.now() - startup.lastStartedAt > 30000) void startup.run();
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => mentor?.stop());
