import { describe, expect, it } from 'vitest';
import source from '../../game/study.js?raw';
import { GRADE_A_TRAINING_TARGETS } from './oetThresholds';

type Count = { p: string; c: number; n: number; pct: number };
type Ready = { target: number; tries: number; now: number | null; run: number; left: number; state: string };
type Move = { kind: string; s?: string; part?: string };
type StudyLogic = {
  TARGET: Record<string, number>;
  ready: (skill: string, scores: number[]) => Ready;
  nextMove: (due: number, skills: Record<string, { now: number | null; weak?: Count }>) => Move;
  weakest: (list: { p: string; c: number; n: number }[], target: number, min?: number) => Count | undefined;
  clues: (text: string, questions: { id: string; q: string }[]) => [number, number, string[]][];
  block: (pool: { id: string; y: number }[], count: number, mix: <T>(list: T[]) => T[]) => { id: string }[];
  markBlock: (list: { id: string; a: number; topic?: string }[], picks: Record<string, number>) => { right: number; blank: number; all: number; topics: Record<string, number[]> };
  totals: (rows: [string, number, number][]) => Count[];
};
const Study = new Function(`${source}; return Study;`)() as StudyLogic;

describe('Hospital Shift readiness', () => {
  it('uses the same targets as the OET site', () => expect(Study.TARGET).toEqual(GRADE_A_TRAINING_TARGETS));
  it('needs four tries before anything counts', () => {
    expect(Study.ready('reading', [])).toMatchObject({ now: null, left: 4, state: 'baseline' });
    expect(Study.ready('reading', [100, 100, 100])).toMatchObject({ now: 100, left: 1, state: 'baseline' });
  });
  it('needs the last three on target as well as the average', () => {
    expect(Study.ready('reading', [92, 92, 92, 92]).state).toBe('met');
    expect(Study.ready('reading', [100, 100, 100, 100, 80])).toMatchObject({ run: 0, state: 'building' });
  });
  it('puts old mistakes first, then a first measure, then the weakest skill', () => {
    const none = { now: null }, weak = { p: 'B', c: 4, n: 10, pct: 40 };
    expect(Study.nextMove(3, { reading: none })).toEqual({ kind: 'review' });
    expect(Study.nextMove(0, { reading: none, writing: none })).toEqual({ kind: 'baseline' });
    expect(Study.nextMove(0, { reading: { now: 80 }, writing: none })).toEqual({ kind: 'measure', s: 'writing' });
    expect(Study.nextMove(0, { listening: { now: 88 }, reading: { now: 60, weak } })).toMatchObject({ kind: 'part', s: 'reading', part: 'B' });
  });
  it('ignores a part with too few answers', () => expect(Study.weakest([{ p: 'A', c: 0, n: 1 }, { p: 'B', c: 3, n: 5 }], 90, 4)?.p).toBe('B'));
});

describe('Hospital Shift clue words', () => {
  const text = 'Older patients often fall at night. Regular balance training reduces the risk of a hip fracture in frail adults. Diet matters too.';
  it('marks the question’s words in the sentence that shares the most of them', () => {
    const found = Study.clues(text, [{ id: 'q1', q: 'What does balance training do to the risk of a fracture?' }]);
    expect(found.map(([from, to]) => text.slice(from, to))).toEqual(['balance', 'training', 'risk', 'fracture']);
    expect(found.every(x => x[2][0] === 'q1')).toBe(true);
  });
  it('does not send a question that prints its own text to another page', () => {
    const own = 'Physical restraints: attempt verbal intervention before considering seclusion, document cardiopulmonary status, tightness, pain, distress, monitoring intervals, consent, supervision, alternatives, debriefing, escalation, medication and discontinuation. The guidelines advise staff to';
    expect(Study.clues('Calling a consult. The guidelines advise physicians on several points.', [{ id: 'q1', q: own }])).toEqual([]);
  });
  it('marks nothing when the match is weak', () => expect(Study.clues(text, [{ id: 'q1', q: 'Which vaccine was given to the children?' }])).toEqual([]));
});

describe('Hospital Shift USMLE blocks', () => {
  it('takes the newest editions first', () => expect(Study.block([{ id: 'a', y: 2020 }, { id: 'b', y: 2026 }, { id: 'c', y: 2024 }], 2, list => [...list]).map(x => x.id)).toEqual(['b', 'c']));
  it('counts a blank answer as wrong and reports it apart', () => {
    const got = Study.markBlock([{ id: 'a', a: 0, topic: 'renal' }, { id: 'b', a: 1, topic: 'renal' }, { id: 'c', a: 2 }], { a: 0, b: 0 });
    expect(got).toEqual({ right: 1, blank: 1, all: 3, topics: { renal: [1, 2], other: [0, 1] } });
  });
  it('adds up counts with the weakest first', () => expect(Study.totals([['x', 1, 1], ['y', 0, 2], ['x', 1, 2]])).toEqual([{ p: 'y', c: 0, n: 2, pct: 0 }, { p: 'x', c: 2, n: 3, pct: 67 }]));
});
