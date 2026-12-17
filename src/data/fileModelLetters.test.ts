import { describe, expect, it } from 'vitest';
import published from '../../public/material-practice/model-answers.json';
import { letterCriteria } from '../lib/letterCriteria';

type Answer = { id: string; kind: string; letter?: string[]; kept?: string; left?: string };
const letters = (Object.values(published.answers) as Answer[]).filter(answer => answer.kind === 'letter');

// Covers every letter for Telegram and My OET & AMR files, including letters added later.
describe('model letters for study files', () => {
  it.each(letters.map(answer => [answer.id, answer] as const))('%s is exam length and explains its choice of case notes', (_, answer) => {
    const { bodyWords } = letterCriteria(answer.letter!);
    expect(bodyWords).toBeGreaterThanOrEqual(170);
    expect(bodyWords).toBeLessThanOrEqual(205);
    expect(answer.kept?.length ?? 0).toBeGreaterThan(40);
    expect(answer.left?.length ?? 0).toBeGreaterThan(30);
  });
});
