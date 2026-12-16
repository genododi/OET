/**
 * Saved work is stored under a file and task id. When an update gives a file or task a new id,
 * the old entry would still exist but no page would show it. These helpers find it again.
 */
const DRAFTS = 'oet-supplied-v1:';
const ANSWERS = 'oet-material-answers-v1:';
type StudyFile = { id: string; sha256: string };
export type EarlierDraft = { key: string; skill: string; unit: string; response: string; notes: string };
const page = (unit: string) => /-p(\d+)(?:-|$)/.exec(unit)?.[1];
const keys = (prefix: string) => Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter((key): key is string => !!key?.startsWith(prefix));

function drafts(file: StudyFile): (EarlierDraft & { fileId: string })[] {
  return keys(DRAFTS).flatMap(key => {
    const [fileId, skill, ...rest] = key.slice(DRAFTS.length).split(':');
    const unit = rest.join(':');
    try {
      const saved = JSON.parse(localStorage.getItem(key)!) as { response?: unknown; notes?: unknown; source?: unknown };
      const response = typeof saved.response === 'string' ? saved.response : '', notes = typeof saved.notes === 'string' ? saved.notes : '';
      const same = fileId === file.id || fileId === `offline-${file.sha256.slice(0, 20)}` || saved.source === file.sha256 || unit.startsWith(file.sha256.slice(0, 16));
      return same && (response.trim() || notes.trim()) ? [{ key, fileId, skill, unit, response, notes }] : [];
    } catch { return []; }
  });
}
/** The task that now stands for an earlier task id: the same id, else the only task starting on the same page. */
function successor(unit: string, units: string[]) {
  if (units.includes(unit)) return unit;
  const matches = page(unit) ? units.filter(id => page(id) === page(unit)) : [];
  return matches.length === 1 ? matches[0] : undefined;
}
function copyUnambiguous(moves: { from: string; to: string }[]) {
  for (const to of new Set(moves.map(move => move.to))) {
    const sources = new Set(moves.filter(move => move.to === to).map(move => localStorage.getItem(move.from)!));
    if (sources.size === 1 && localStorage.getItem(to) === null) localStorage.setItem(to, [...sources][0]);
  }
}
/** Copies earlier work to the file's current task. The earlier entry is always kept. */
export function keepMovedWork(file: StudyFile, units: string[]) {
  try {
    copyUnambiguous(drafts(file).flatMap(({ key, fileId, skill, unit }) => {
      const target = unit ? successor(unit, units) : undefined;
      if (unit && !target) return [];
      const to = `${DRAFTS}${file.id}:${skill}${target ? `:${target}` : ''}`;
      return to === key || (!unit && fileId === file.id) ? [] : [{ from: key, to }];
    }));
    const prefix = `${ANSWERS}${file.sha256}:`;
    copyUnambiguous(keys(prefix).flatMap(key => {
      const [skill, ...rest] = key.slice(prefix.length).split(':');
      const unit = rest.join(':'), target = successor(unit, units);
      return target && target !== unit ? [{ from: key, to: `${prefix}${skill}:${target}` }] : [];
    }));
  } catch { /* Without storage there is no earlier work. */ }
}
/** Earlier work that belongs to this file but to none of the tasks now offered for it. */
export function earlierWork(file: StudyFile, units: string[]): EarlierDraft[] {
  try {
    const all = drafts(file);
    const shown = all.filter(draft => draft.fileId === file.id && (!draft.unit || units.includes(draft.unit)));
    const seen = new Set(shown.map(draft => `${draft.response}\n${draft.notes}`));
    return all.filter(draft => { const text = `${draft.response}\n${draft.notes}`; if (shown.includes(draft) || seen.has(text)) return false; seen.add(text); return true; });
  } catch { return []; }
}
/** Whether this file already holds written work under a skill. */
export function hasWork(file: StudyFile, skill: string) {
  try { return drafts(file).some(draft => draft.skill === skill); } catch { return false; }
}
