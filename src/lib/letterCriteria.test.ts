import { describe, expect, it } from 'vitest';
import { letterCriteria } from './letterCriteria';

const letter = ['Dr Lee', '1 March 2026', 'Dear Dr Lee,', 'Re: Mr Tom Hill, aged 60',
  'I am writing to refer Mr Hill for urgent review of chest pain. He is stable.',
  'He has smoked for 40 years.',
  'I would be grateful if you could see him today. Please call me with any questions.',
  'Yours sincerely,', 'Doctor'];
const note = (paragraphs: string[], name: string, extra = {}) => letterCriteria(paragraphs, extra).criteria.find(item => item.name === name)!.note;

describe('how a model letter meets the OET writing criteria', () => {
  it('names the six official criteria with their top marks', () => {
    expect(letterCriteria(letter).criteria.map(item => [item.name, item.max])).toEqual([
      ['Purpose', 3], ['Content', 7], ['Conciseness & Clarity', 7], ['Genre & Style', 7], ['Organisation & Layout', 7], ['Language', 7]]);
  });
  it('counts only the body, without the address, reference line or closing', () => {
    expect(letterCriteria(letter).bodyWords).toBe(38);
  });
  it('quotes the purpose and the request from the letter itself', () => {
    expect(note(letter, 'Purpose')).toContain('I am writing to refer Mr Hill for urgent review of chest pain.');
    expect(note(letter, 'Purpose')).toContain('I would be grateful if you could see him today.');
  });
  it('is honest about a letter that is shorter or longer than the exam guide', () => {
    expect(note(letter, 'Conciseness & Clarity')).toMatch(/38 words.*notes are shorter than real exam notes/);
    const long = [...letter.slice(0, 5), 'word '.repeat(230), ...letter.slice(6)];
    expect(note(long, 'Conciseness & Clarity')).toMatch(/aim for a slightly shorter letter/);
    const right = [...letter.slice(0, 5), 'word '.repeat(155), ...letter.slice(6)];
    expect(note(right, 'Conciseness & Clarity')).not.toMatch(/shorter/);
  });
  it('explains which case notes were kept and left out when the drafter recorded them', () => {
    const extra = { kept: 'The smoking history.', left: 'His hobbies.' };
    expect(note(letter, 'Content', extra)).toContain('The smoking history.');
    expect(note(letter, 'Conciseness & Clarity', extra)).toContain('Left out: His hobbies.');
  });
  it('matches the closing to the greeting', () => {
    expect(note(letter, 'Genre & Style')).toContain('“Dear Dr Lee,” is matched with “Yours sincerely,”');
  });
});
