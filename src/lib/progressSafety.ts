import { isDesktop } from './desktop';
import { canBackUpKey, webProfiles } from './webProfiles';

/** Automatic copies of the current profile's saved work, kept apart from the storage the study pages use. */
type Entries = Record<string, string>;
export type ProgressStatus = { copies: number; savedAt: string | null };
export interface CopyStore { save(data: Entries): Promise<ProgressStatus>; recover(all: boolean): Promise<Entries>; status(): Promise<ProgressStatus> }

export const currentWork = (): Entries => Object.fromEntries(Object.keys(localStorage).filter(canBackUpKey).map(key => [key, localStorage.getItem(key)!]));

/** Adds only entries this profile no longer has; nothing already saved is replaced. */
export function addMissing(entries: Entries) {
  let added = 0;
  for (const [key, value] of Object.entries(entries)) {
    if (!canBackUpKey(key) || typeof value !== 'string' || localStorage.getItem(key) !== null) continue;
    try { localStorage.setItem(key, value); added++; } catch { break; }
  }
  return added;
}

type Copy = { id: string; profile: string; savedAt: string; data: Entries };
/** The newest copy (given newest first) not made after work had disappeared, with any later answers on top. */
export function bestCopy(copies: Copy[]): Entries {
  const size = (copy: Copy) => Object.keys(copy.data).length;
  const fullest = Math.max(0, ...copies.map(size));
  const best = copies.findIndex(copy => size(copy) >= fullest * 0.6);
  return Object.assign({}, ...copies.slice(0, best + 1).reverse().map(copy => copy.data));
}
export function planCopy(copies: Copy[], profile: string, data: Entries, now: Date): { write: Copy; remove: string[] } | null {
  const count = Object.keys(data).length;
  if (!count) return null;
  const mine = copies.filter(copy => copy.profile === profile);
  const savedAt = now.toISOString(); const id = `${profile}:${savedAt.slice(0, 10)}`;
  const size = (copy: Copy) => Object.keys(copy.data).length;
  const today = mine.find(copy => copy.id === id);
  // A sudden drop is stored beside the fuller copy instead of replacing it.
  const write = { id: today && count < size(today) * 0.6 ? `${profile}:${savedAt}` : id, profile, savedAt, data };
  const after = [write, ...mine.filter(copy => copy.id !== write.id)].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const fullest = after.reduce((best, copy) => size(copy) > size(best) ? copy : best, after[0]);
  return { write, remove: after.slice(7).filter(copy => copy !== fullest).map(copy => copy.id) };
}

const request = <T,>(value: IDBRequest<T>) => new Promise<T>((resolve, reject) => { value.onsuccess = () => resolve(value.result); value.onerror = () => reject(value.error ?? Error('Storage unavailable')); });
async function database() {
  const open = indexedDB.open('oet-progress-copies', 1);
  open.onupgradeneeded = () => { open.result.createObjectStore('copies', { keyPath: 'id' }); };
  return request(open);
}
function webStore(profile: string): CopyStore {
  const read = async () => { const db = await database(); try { return (await request<Copy[]>(db.transaction('copies').objectStore('copies').getAll())).filter(copy => copy.profile === profile).sort((a, b) => b.savedAt.localeCompare(a.savedAt)); } finally { db.close(); } };
  const status = async () => { const copies = await read(); return { copies: copies.length, savedAt: copies[0]?.savedAt ?? null }; };
  return {
    status,
    async save(data) {
      const plan = planCopy(await read(), profile, data, new Date());
      if (plan) {
        const db = await database();
        try {
          const change = db.transaction('copies', 'readwrite');
          change.objectStore('copies').put(plan.write); plan.remove.forEach(id => change.objectStore('copies').delete(id));
          await new Promise<void>((resolve, reject) => { change.oncomplete = () => resolve(); change.onabort = change.onerror = () => reject(change.error ?? Error('Storage unavailable')); });
        } finally { db.close(); }
      }
      return status();
    },
    async recover(all) { const copies = await read(); return all ? Object.assign({}, ...copies.reverse().map(copy => copy.data)) : bestCopy(copies); },
  };
}

export function progressStore(): CopyStore | null {
  if (isDesktop()) {
    const api = window.oetDesktop!;
    return api.saveProgress && api.recoverProgress && api.progressStatus ? { save: data => api.saveProgress!(data), recover: all => api.recoverProgress!(all), status: () => api.progressStatus!() } : null;
  }
  if (typeof indexedDB === 'undefined') return null;
  try { return webStore(webProfiles().active); } catch { return null; }
}

let restored = 0;
/** Entries put back when the app opened; shown once to the learner. */
export const restoredAtStart = () => restored;

/** An empty-looking profile is worth a longer wait for a slow disk than one that still has its work. */
export const restoreWait = () => Object.keys(currentWork()).length <= 3 ? 15000 : 2500;

/** Refills a profile whose saved work has vanished. A normal or brand-new profile is left alone. */
export async function restoreLostWork(store: CopyStore) {
  const copy = Object.fromEntries(Object.entries(await store.recover(false)).filter(([key]) => canBackUpKey(key)));
  const keys = Object.keys(copy);
  // Pages may write a few entries again before this runs, so a loss is judged by how much of the copy is gone.
  return keys.filter(key => localStorage.getItem(key) === null).length >= keys.length * 0.6 ? addMissing(copy) : 0;
}

export async function startProgressSafety(store = progressStore(), shown = () => false) {
  if (!store) return;
  try {
    restored = await restoreLostWork(store);
    // Pages that opened before a late restore would still show empty answers.
    if (restored && shown()) { window.location.reload(); return; }
  } catch { /* A missing copy never stops the app from opening. */ }
  let last = '';
  const save = async () => {
    try {
      const data = currentWork(); const text = JSON.stringify(data);
      if (text === last) return;
      await store.save(data); last = text;
    } catch { /* The study pages report their own storage errors. */ }
  };
  window.setTimeout(() => void save(), 4000);
  window.setInterval(() => void save(), 120000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void save(); });
  window.addEventListener('pagehide', () => void save());
  if (!isDesktop()) void navigator.storage?.persist?.().catch(() => false);
}

export async function recoverMissingWork(store = progressStore()) { return store ? addMissing(await store.recover(true)) : 0; }
