import { describe, expect, it } from 'vitest';
import benchmark from './benchmarkCollection.json';
import published from '../../public/material-practice/model-answers.json';
import { paperSamples } from './officialExamPractice';
import { writingTasks } from './sessionTaskBank';
import { evaluateWritingDraft } from '../lib/oetScoring';
import { letterCriteria } from '../lib/letterCriteria';

// Adding a writing test without its model letter fails here, so new tests always arrive with one.
describe('every writing test has a full model letter', () => {
  it.each(writingTasks.map(task => [task.id, task] as const))('%s', (_, task) => {
    const letter = task.modelAnswer ?? '';
    expect(letter).toMatch(/^Dear .+,\n\n/);
    expect(letter).toMatch(/\n\nYours (sincerely|faithfully),\n\n.+$/);
    expect(letter).not.toMatch(/\.\.\.|…/);
    // A named reader is closed with "sincerely", a role or team with "faithfully".
    expect(letter).toContain(/^Dear (Dr|Professor|Mr|Mrs|Ms) /.test(letter) ? '\n\nYours sincerely,' : '\n\nYours faithfully,');
    const review = evaluateWritingDraft(task, letter);
    expect(review.rubricScores.filter(score => score.gap).map(score => score.gap)).toEqual([]);
    const { bodyWords } = letterCriteria(letter.split('\n\n'));
    expect(bodyWords).toBeGreaterThanOrEqual(180);
    expect(bodyWords).toBeLessThanOrEqual(200);
    // Real exam notes give more than the letter needs, so the writer has to choose.
    expect((task.prompt ?? '').split(/\s+/).length).toBeGreaterThanOrEqual(100);
    // The app's own marker counts the greeting and sign-off as well.
    expect(review.evidenceQualified).toBe(true);
  });
  const tests = [...benchmark.entries.filter(entry => entry.skill === 'writing').map(entry => `benchmark:${entry.id}`), ...paperSamples.map(sample => `official:${sample.number}`)];
  it.each(tests)('%s', id => {
    const file = published as unknown as { answers: Record<string, { letter: string[]; kept?: string; left?: string }>; byTest: Record<string, string[]> };
    const answers = file.byTest[id].map(answer => file.answers[answer]);
    expect(answers).toHaveLength(1);
    const { bodyWords } = letterCriteria(answers[0].letter);
    expect(bodyWords).toBeGreaterThanOrEqual(180);
    expect(bodyWords).toBeLessThanOrEqual(205);
    expect(answers[0].kept && answers[0].left).toBeTruthy();
  });
});
