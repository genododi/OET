import { beforeEach, describe, expect, it } from 'vitest';
import { answerCards, answeredTask, belongsTo, openingSkill, skillWithSavedWork } from './cardAnswers';
import type { ModelAnswerFile } from './modelAnswers';

const base = { source: '', phrases: [] };
const answers: ModelAnswerFile = {
  version: 1,
  answers: {
    letter: { ...base, id: 'letter', kind: 'letter', title: 'Referral', letter: [], file: 'b', pages: { b: [3, 4] } },
    role: { ...base, id: 'role', kind: 'dialogue', title: 'Role-play', turns: [] },
  },
  bySha: { a: ['letter'], b: ['letter'], c: ['role'] },
  writingTasks: { a: { pages: 1 }, b: { pages: 9 }, d: { pages: 1 } },
};
const all = ['listening', 'reading', 'writing', 'speaking'];
const file = (sha256: string, format: string, skills = all) => ({ id: `offline-${sha256}`, sha256, format, skills });

describe('opening a card file', () => {
  beforeEach(() => localStorage.clear());
  it.each(['pdf', 'jpg', 'png', 'docx', 'doc', 'pptx', 'html'])('opens an unclassified %s writing card on Writing, not Listening', format => {
    expect(openingSkill(file('a', format), answers)).toBe('writing');
    expect(openingSkill(file('d', format), answers)).toBe('writing');
    expect(openingSkill(file('c', format), answers)).toBe('speaking');
  });
  it('keeps the known skill of other files and recordings', () => {
    expect(openingSkill(file('x', 'pdf', ['reading']), answers)).toBe('reading');
    expect(openingSkill(file('x', 'pdf'), answers)).toBe('listening');
    expect(openingSkill(file('a', 'mp3'), answers)).toBe('listening');
    expect(openingSkill(file('a', 'pdf', ['speaking']), answers)).toBe('writing');
  });
  it('never hides work that was saved under the earlier tab', () => {
    localStorage.setItem('oet-supplied-v1:offline-a:listening', JSON.stringify({ response: 'My draft', notes: '' }));
    expect(skillWithSavedWork('offline-a', 'writing')).toBe('listening');
    localStorage.setItem('oet-supplied-v1:offline-a:writing:task', JSON.stringify({ response: 'Dear Dr', notes: '' }));
    expect(skillWithSavedWork('offline-a', 'writing')).toBe('writing');
    expect(skillWithSavedWork('offline-b', 'writing')).toBe('writing');
  });
  it('opens a file of several cards on the first card that has an answer', () => {
    const unit = (id: string, pages: number[], sourceSha256 = 'b') => ({ id, pages, sourceSha256 });
    const units = [unit('cover', [1]), unit('other', [3], 'z'), unit('case', [3, 4]), unit('next', [5])];
    expect(answeredTask(answers, 'b', 'writing', units)).toBe('case');
    expect(answeredTask(answers, 'b', 'speaking', units)).toBeUndefined();
    expect(answeredTask(answers, 'a', 'writing', [unit('only', [1], 'a')])).toBeUndefined();
    expect(answeredTask(null, 'b', 'writing', units)).toBeUndefined();
  });
  it('lists each card once, at the file and page that hold it', () => {
    expect(answerCards(answers, 'writing', new Set(['a', 'b'])).map(({ sha256, page }) => [sha256, page])).toEqual([['b', 3]]);
    expect(answerCards(answers, 'writing', new Set(['a']))[0].sha256).toBe('a');
    expect(belongsTo(file('a', 'jpg', []), 'writing', answers)).toBe(true);
    expect(belongsTo(file('x', 'jpg', []), 'writing', answers)).toBe(false);
  });
});
