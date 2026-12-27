import { describe, expect, it } from 'vitest';
import { practiceModules } from '../data/practice';
import source from '../../game/reviews.js?raw';
import exercises from '../../game/data/exercises.json';
import reading from '../../game/data/reading.json';
import writing from '../../game/data/writing.json';
import speaking from '../../game/data/speaking.json';

type Row = { n: number; p: string; q: string; a: string; k: string; v?: number; near?: number };
type Review = { title: string; s: string; all: number; rows: Row[]; lim: string };
type Block = { h?: string; ul?: string[]; p?: string };
// The game's files are plain scripts without modules, so the test reads the one object it defines.
const Reviews = new Function(`${source}; return Reviews;`)() as {
  own(r: Review): { wrong: Row[]; right: number; open: Row[]; blank: number; spelling: Row[]; weak?: { p: string } };
  coverage(r: Review): string; prompt(r: Review, source: string): string; finish(reply: string, r: Review): string; blocks(text: string): Block[]; near(a: string, k: string): boolean;
};
const row = (n: number, p: string, v?: number, k = 'right leg'): Row => ({ n, p, q: `Question about swelling ${n}`, a: `answer ${n}`, k, ...(v === undefined ? {} : { v }) });
const review: Review = { title: 'Paper 1', s: 'Listening', all: 42, rows: [row(1, 'Part A', 1), row(2, 'Part A', 1), row(25, 'Part B', 0), row(26, 'Part B', 1), row(27, 'Part B', undefined, '')], lim: '' };

describe('test reviews in the game', () => {
  it('counts blanks apart from mistakes and finds the weakest part', () => {
    const got = Reviews.own(review);
    expect([got.right, got.wrong.length, got.open.length, got.blank]).toEqual([3, 1, 1, 37]);
    expect(got.weak?.p).toBe('Part B');
    expect(Reviews.coverage(review)).toBe('5 of 42 questions had saved answers. 37 were left blank and not counted as mistakes. 1 answer had no printed key.');
  });
  it('tells a spelling slip from a wrong answer', () => {
    expect(Reviews.near('shockwaive', 'shockwave')).toBe(true);
    expect(Reviews.near('grandaughter', 'niece / granddaughter')).toBe(true);
    expect(Reviews.near('left leg', 'right leg')).toBe(false);
    expect(Reviews.near('mild', 'mild')).toBe(false);
  });
  it('sends mistakes first, keeps the source short and never offers a missing key', () => {
    const passage = Array.from({ length: 4000 }, (_, i) => `Line ${i} about swelling and the question of the right leg.`).join('\n');
    const text = Reviews.prompt({ ...review, rows: [...review.rows, ...Array.from({ length: 200 }, (_, i) => row(100 + i, 'Part C', 1, 'x'.repeat(160)))], all: 300 }, passage);
    expect(text.length).toBeLessThan(16000);
    expect(text.indexOf('Part B, question 25')).toBeLessThan(text.indexOf('Part A, question 1'));
    expect(text).toContain('[not supplied; do not score]'); expect(text).toContain('mistakes first');
  });
  it('replaces the mentor’s own count with the real one', () => {
    const text = Reviews.finish('## Mistakes to revisit\n- One\n\n**Coverage and limits**\nAll 42 answered.', review);
    expect(text).not.toContain('All 42'); expect(text).toContain('5 of 42');
    expect(Reviews.blocks(text).map(x => x.h ?? x.ul ?? x.p)).toEqual(['Mistakes to revisit', ['One'], 'Coverage and limits', Reviews.coverage(review)]);
    expect(Reviews.blocks('My next practice:\n* Do\n\n* This\nThen rest').map(x => x.h ?? x.ul ?? x.p)).toEqual(['My next practice', ['Do', 'This'], 'Then rest']);
  });
});

it('the game holds every learning exercise of the site with tasks it can open', () => {
  const have = new Set([...reading, ...writing, ...speaking].map(x => x.id)), start: Record<string, string> = { reading: 'read-', writing: 'write-', speaking: 'speak-' }, sets: { id: string; s: string; t: string; q: string }[] = exercises;
  expect(sets.map(x => x.id)).toEqual(practiceModules.filter(m => m.subtest !== 'listening').map(m => m.id));
  expect(sets.filter(x => x.q.split(' ').some(n => !have.has(start[x.s] + n)) || /\[/.test(x.t))).toEqual([]);
});
