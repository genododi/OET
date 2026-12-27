import { describe, expect, it } from 'vitest';
// The game's question reader is a build script, so it has no types.
// @ts-expect-error -- plain JavaScript module
import { answerLetter, fromCopies, keyParts, offScreen, printedChoices } from '../../scripts/game-questions.mjs';

const texts = (got: { o: [string, string][] } | null) => got?.o.map(x => x[1]);

describe('choices in a printed question', () => {
  it('reads letters that stand alone on a line, past a page stamp', () => {
    const got = printedChoices('S A\nBecause Ted seemed uninterested, Anna decided to focus on\nA\nB\nwhat he could achieve most easily.\nallowing him to try and help himself.\nC making him come to terms with his injuries.', 3);
    expect(got.q).toBe('Because Ted seemed uninterested, Anna decided to focus on');
    expect(texts(got)).toEqual(['what he could achieve most easily.', 'allowing him to try and help himself.', 'making him come to terms with his injuries.']);
  });
  it('reads round letter marks that were scanned as signs', () => {
    expect(texts(printedChoices('The potential for harm is increased by\n4 i @ a change in the method of manufacture.\ni the way it reacts with other substances.\n3 © the fact that it is used so extensively.\ni | @) its presence in recently constructed buildings.', 4))).toEqual(['a change in the method of manufacture.', 'the way it reacts with other substances.', 'the fact that it is used so extensively.', 'its presence in recently constructed buildings.']);
  });
  it('keeps the print when the choices are unclear', () => {
    expect(printedChoices('Simple infection is treated by\nTrimethoprim or Nitrofurantoin\nRegardless of history', 4)).toBeNull();
    expect(printedChoices('What is your advice?\nthe most important advice is to choose carefully and\nto like what they do for the rest of\ntheir life doing it.', 3, false)).toBeNull();
  });
  it('drops the buttons of an online test', () => {
    expect(offScreen('What is said?\nNot yet answered\nMarked out of 1.00 2©lect one:\n\\P Flag question\nA. One')).toBe('What is said?\nA. One');
  });
});

describe('printed answers', () => {
  const choices = [['A', 'An advanced technique like an MRI.'], ['B', 'A non-magnetic technique for the brain.'], ['C', 'A technique in which a patient is given a radioactive injection.']];
  it('uses the words of an answer, not its first letter', () => expect(answerLetter('A technique in which a patient is given a radioactive injection.', choices)).toEqual({ letter: 'C' }));
  it('refuses the key of another test', () => expect(answerLetter('B Arises spontaneously and its cause is unknown.', choices)).toEqual({ other: 1 }));
  it('takes a bare letter', () => expect(answerLetter('B', choices).letter).toBe('B'));
  it('uses a part that is only a key to mark the part before it', () => {
    const o = (x: string) => [['A', `${x} first choice here`], ['B', `${x} second choice here`]];
    const qs = ['liver', 'heart', 'lungs'].map((x, i) => ({ n: i + 1, q: `Question about ${x}`, o: o(x) })) as { n: number; q: string; o: string[][]; a?: string }[];
    const key = ['liver', 'heart', 'lungs'].map((x, i) => ({ n: i + 1, q: `B ${x} second choice here` }));
    expect(keyParts([{ part: 'C', qs }, { part: 'C', qs: key }])).toHaveLength(1);
    expect(qs.map(q => q.a)).toEqual(['B', 'B', 'B']);
  });
});

it('completes an unreadable question from another copy of the same paper only', () => {
  const stems = ['Why was the first patient referred to the clinic', 'How did the second patient describe the symptoms', 'What did the surgeon recommend for recovery', 'Which treatment does the doctor now prefer'];
  const o = [['A', 'one thing'], ['B', 'another thing'], ['C', 'a third thing']];
  const copy = { part: 'C', qs: stems.map((q, i) => ({ n: i + 31, q, o, a: 'B' })) };
  const torn = () => ({ part: 'C', qs: stems.map((q, i) => i === 2 ? { n: 33, q: 'unread', gone: 1 } : { n: i + 31, q, o }) as { n: number; q: string }[] });
  const mine = torn(); expect(fromCopies([mine], [copy, mine])).toBe(1); expect(mine.qs[2]).toMatchObject({ q: stems[2], a: 'B' });
  const other = torn(), foreign = { part: 'C', qs: copy.qs.map(q => ({ ...q, q: `Something else entirely about number ${q.n}` })) };
  expect(fromCopies([other], [foreign, other])).toBe(0);
});
