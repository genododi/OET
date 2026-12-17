import { beforeEach, describe, expect, it } from 'vitest';
import { addMissing, bestCopy, planCopy, recoverMissingWork, restoreLostWork, type CopyStore } from './progressSafety';
import { earlierWork, keepMovedWork } from './earlierWork';

const store = (newest: Record<string, string>, all = newest): CopyStore => ({ save: async () => ({ copies: 1, savedAt: null }), status: async () => ({ copies: 1, savedAt: null }), recover: async every => every ? all : newest });
const many = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, n) => [`oet-supplied-v1:file-${n}:writing`, `{"response":"letter ${n}"}`]));
beforeEach(() => localStorage.clear());

describe('automatic safety copies', () => {
  it('puts work back when a profile opens empty, and leaves a working profile alone', async () => {
    expect(await restoreLostWork(store(many(20)))).toBe(20);
    localStorage.removeItem('oet-supplied-v1:file-3:writing');
    expect(await restoreLostWork(store(many(20)))).toBe(0);
    expect(localStorage.getItem('oet-supplied-v1:file-3:writing')).toBeNull();
    expect(await recoverMissingWork(store({}, many(20)))).toBe(1);
  });
  it('puts work back even when a few entries were written again after the loss', async () => {
    localStorage.setItem('oet-supplied-v1:file-0:writing', 'started again');
    expect(await restoreLostWork(store(many(3)))).toBe(2);
    expect(localStorage.getItem('oet-supplied-v1:file-0:writing')).toBe('started again');
    const copy = (savedAt: string, count: number) => ({ id: savedAt, profile: 'p', savedAt, data: many(count) });
    const after = { ...copy('2026-12-17', 1), data: { 'oet-supplied-v1:file-0:writing': 'newest' } };
    const best = bestCopy([after, copy('2026-12-16', 9), copy('2026-12-01', 10)]);
    expect(Object.keys(best)).toHaveLength(9);
    expect(best['oet-supplied-v1:file-0:writing']).toBe('newest');
    expect(bestCopy([])).toEqual({});
  });
  it('never replaces current answers and never restores keys or secrets', () => {
    localStorage.setItem('oet-a', 'newer');
    expect(addMissing({ 'oet-a': 'older', 'oet-b': 'kept', 'oet-anthropic-key': 'secret', other: 'x' })).toBe(1);
    expect(localStorage.getItem('oet-a')).toBe('newer');
    expect(localStorage.getItem('oet-anthropic-key')).toBeNull();
  });
  it('keeps a fuller copy when much of the work suddenly disappears', () => {
    const full = { id: 'p:2026-12-15', profile: 'p', savedAt: '2026-12-15T08:00:00.000Z', data: many(20) };
    expect(planCopy([full], 'p', many(21), new Date('2026-12-15T10:00:00Z'))!.write.id).toBe(full.id);
    expect(planCopy([full], 'p', many(2), new Date('2026-12-15T10:00:00Z'))!.write.id).not.toBe(full.id);
    expect(planCopy([full], 'p', {}, new Date())).toBeNull();
    const weeks = Array.from({ length: 12 }, (_, n) => ({ id: `p:d${n}`, profile: 'p', savedAt: `2026-11-${String(n + 10)}T00:00:00Z`, data: many(3) }));
    const plan = planCopy([{ ...full, id: 'p:old', savedAt: '2026-01-01T00:00:00Z' }, ...weeks], 'p', many(3), new Date('2026-12-15T10:00:00Z'))!;
    expect(plan.remove).toHaveLength(6); expect(plan.remove).not.toContain('p:old');
  });
});

describe('work saved before a file or task received a new id', () => {
  const file = { id: 'desktop-new', sha256: 'ab12'.repeat(16) };
  const prefix = file.sha256.slice(0, 16);
  const save = (key: string, response: string) => localStorage.setItem(key, JSON.stringify({ response, notes: '' }));
  it('follows the file into its new id and keeps the earlier entry', () => {
    save(`oet-supplied-v1:offline-${file.sha256.slice(0, 20)}:writing:${prefix}-p3`, 'Dear Dr Brown');
    localStorage.setItem(`oet-material-answers-v1:${file.sha256}:reading:${prefix}-p3`, '{"1":"B"}');
    keepMovedWork(file, [`${prefix}-p3-extract1`, `${prefix}-p4`]);
    expect(localStorage.getItem(`oet-supplied-v1:desktop-new:writing:${prefix}-p3-extract1`)).toContain('Dear Dr Brown');
    expect(localStorage.getItem(`oet-material-answers-v1:${file.sha256}:reading:${prefix}-p3-extract1`)).toBe('{"1":"B"}');
    expect(localStorage.getItem(`oet-supplied-v1:offline-${file.sha256.slice(0, 20)}:writing:${prefix}-p3`)).not.toBeNull();
    expect(earlierWork(file, [`${prefix}-p3-extract1`, `${prefix}-p4`])).toEqual([]);
  });
  it('offers work whose task no longer exists instead of hiding it, and never overwrites', () => {
    save(`oet-supplied-v1:desktop-new:writing:${prefix}-p9`, 'Orphan letter');
    save(`oet-supplied-v1:desktop-new:writing:${prefix}-p3`, 'Current letter');
    save(`oet-supplied-v1:offline-${file.sha256.slice(0, 20)}:writing:${prefix}-p3`, 'Other letter');
    keepMovedWork(file, [`${prefix}-p3`]);
    expect(localStorage.getItem(`oet-supplied-v1:desktop-new:writing:${prefix}-p3`)).toContain('Current letter');
    expect(earlierWork(file, [`${prefix}-p3`]).map(draft => draft.response).sort()).toEqual(['Orphan letter', 'Other letter']);
  });
});
