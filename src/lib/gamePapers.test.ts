import { describe, expect, it } from 'vitest';
// The game's paper finder is a build script, so it has no types.
// @ts-expect-error -- plain JavaScript module
import { unshift, writingPapers } from '../../scripts/game-papers.mjs';

type Model = { letter?: string; turns?: [number, string][]; say?: string[]; why?: string };
/** Stores the letters 25 places too low, as the font in one supplied file does. */
const hide = (text: string) => text.replace(/./g, c => c === ' ' ? '\u0003' : String.fromCharCode(c.charCodeAt(0) - 25));
const files = import.meta.glob<Record<string, Model>>('../../game/models/*.json', { eager: true, import: 'default' });

describe('writing papers in the supplied files', () => {
  it('reads a line printed in a shifted font and keeps its plain date', () => {
    const line = `15.07.17\u0003${hide('Plan for discharge')}`;
    expect(unshift(line)).toContain('15.07.17'); expect(unshift(line)).toContain('Plan for discharge');
    expect(unshift('Plain text stays as it is.')).toBe('Plain text stays as it is.');
  });
  it('starts a paper at the page with its printed heading', () => {
    const notes = 'The patient was admitted to the hospital with chest pain and has a history of high blood pressure. '.repeat(6);
    const pages = [{ number: 1, text: `OET Writing sub-test\nTime allowed: 40 minutes\nRead the case notes below and complete the writing task which follows.\nPatient history\nName: Pat Example\n${notes}` }, { number: 2, text: `Treatment record\n${notes}\nWriting task\nUsing the information in the case notes, write a letter of referral to Dr Ann Sample, Cardiologist.\nThe body of the letter should be approximately 180-200 words.` }];
    // The finder learns which words are real from the papers it already has.
    const known = { notes: pages.map(p => p.text).join(' ').split(/\s+/).reverse().join(' '), model: '' };
    const got = writingPapers([{ file: { filename: 'paper.pdf', sha256: 'a'.repeat(64), format: 'pdf', skills: ['writing'] }, pages }], [known, known]);
    expect(got).toHaveLength(1); expect(got[0].text).toContain('Pat Example'); expect(got[0].at ?? got[0].page).toBe(1);
  });
});

describe('model answers written for the game', () => {
  const all = Object.values(files).flatMap(file => Object.entries(file));
  it('gives each paper one answer', () => expect(new Set(all.map(([id]) => id)).size).toBe(all.length));
  it('keeps letters near the exam length, with a greeting and a close', () => {
    const wrong = all.filter(([, m]) => m.letter).filter(([, m]) => { const parts = m.letter!.split(/\n\n/), from = parts.findIndex(p => p.startsWith('Dear ')), to = parts.findIndex(p => /^Yours (sincerely|faithfully)/.test(p)), n = parts.slice(from + 1, to).filter(p => !/^(Re:|URGENT)/.test(p)).join(' ').split(/\s+/).length; return from < 0 || to < 0 || n < 165 || n > 250; });
    expect(wrong.map(([id]) => id)).toEqual([]);
  });
  it('lets the clinician lead every conversation, turn by turn', () => {
    const wrong = all.filter(([, m]) => m.turns).filter(([, m]) => m.turns!.length < 10 || m.turns!.some(([who], i) => who !== i % 2));
    expect(wrong.map(([id]) => id)).toEqual([]);
  });
});
