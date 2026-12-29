import { describe, expect, it } from 'vitest';
import source from '../../game/speak.js?raw';
import { splitCard, tasksOf, backgroundOf, readCards, cardText, tidy } from '../../scripts/game-tasks.mjs';

type Turn = { d: string; p?: string };
type Talk = {
  coach: (turns: Turn[]) => [string, string] | null;
  help: (turns: Turn[], say?: string[], over?: boolean) => { stage: string; lines: string[] };
  match: (want: string, got: string) => { ok: boolean; missed: string[]; words: [string, boolean][] };
  first: (text: string) => string;
  parse: (text: string) => Record<string, unknown> | null;
  mark: (c: { name: string; mark: unknown }) => { n: number; of: number } | null;
  covered: (ai: unknown, tasks: string[]) => ([number, string] | null)[];
  pins: (ai: unknown, turns: Turn[]) => Record<number, { good: boolean; better: string }[]>;
  focus: (talks: unknown[]) => { steps: { name: string; miss: number; of: number }[]; weak: { name: string } | null };
  ten: (done: Record<string, { ok?: number }>, own: [string, string][], day: string) => [string, string][];
  SAY: Record<string, [string, string][]>;
  PHRASES: Record<string, [string, string, string[]]>;
};
const Talk = new Function(`${source}; return Talk;`)() as Talk;

describe('the coach', () => {
  const upset = { d: 'Hello, I’m Dr Lee. What brought you in?', p: 'I’m really scared it’s cancer.' };
  it('names the most useful point first', () => {
    expect(Talk.coach([{ d: 'What is wrong?' }])).toEqual(['fix', expect.stringContaining('greeting')]);
    expect(Talk.coach([{ d: 'Hello, I’m Dr Lee. What brought you in today?' }])?.[0]).toBe('good');
    expect(Talk.coach([upset, { d: 'You need a scan next week.' }])?.[1]).toContain('Name the feeling');
    expect(Talk.coach([upset, { d: 'I can see this is worrying you.' }])?.[0]).toBe('good');
    expect(Talk.coach([{ d: 'Hi.', p: 'Fine.' }, { d: 'You have hypertension.' }])?.[1]).toContain('hypertension');
    expect(Talk.coach([{ d: 'Hi.', p: 'Fine.' }, { d: 'word '.repeat(80) }])?.[1]).toContain('80 words');
    expect(Talk.coach([])).toBeNull();
  });
  it('suggests the next stage and never a line already used', () => {
    expect(Talk.help([]).stage).toBe('opening'); expect(Talk.help([upset]).stage).toBe('reassuring'); expect(Talk.help([upset], [], true).stage).toBe('closing');
    expect(Talk.help([{ d: 'Hi', p: 'I’d rather not take tablets.' }]).stage).toBe('persuading');
    const used = Talk.PHRASES.opening[2][0]; expect(Talk.help([{ d: used, p: 'Okay.' }]).lines).not.toContain(used);
  });
});

describe('Say it', () => {
  it('accepts digits, units and either spelling', () => {
    for (const [want, got] of [['Take fifteen millilitres after each meal.', 'take 15 ml after each meal'], ['Take fifty milligrams once a day.', 'Take 50 mg once a day'], ['Your blood pressure is one hundred and sixty over ninety.', 'your blood pressure is 160/90'], ['Your temperature is thirty-eight point five.', 'Your temperature is 38.5'], ['Your appointment is on the fourteenth.', 'your appointment is on the 14th'], ['Your oxygen level is ninety-six percent.', 'your oxygen level is 96%'], ['anaemia', 'anemia'], ['diarrhoea', 'Diarrhea'], ['oedema', 'edema']]) expect(Talk.match(want, got), want).toMatchObject({ ok: true, missed: [] });
  });
  it('hears its own sentences, and tells confused numbers apart', () => {
    for (const [want] of [...Talk.SAY.numbers, ...Talk.SAY.words]) expect(Talk.match(want, want).ok, want).toBe(true);
    expect(Talk.match('Take fifteen millilitres after each meal.', 'take 50 ml after each meal')).toMatchObject({ ok: false, missed: ['fifteen'] });
    expect(Talk.match('Your appointment is on the fourteenth.', 'your appointment is on the 40th').ok).toBe(false);
  });
  it('gives ten different items a day, with missed ones first', () => {
    const ten = Talk.ten({ angina: { ok: 0 }, asthma: { ok: 1 } }, [['sputum', '']], '2026-12-29'); expect(ten).toHaveLength(10); expect(new Set(ten.map(x => x[0])).size).toBe(10);
    expect(ten.slice(0, 2).map(x => x[0])).toEqual(['angina', 'sputum']); expect(ten.map(x => x[0])).not.toContain('asthma');
  });
});

describe('the review', () => {
  it('starts speaking only after a whole sentence', () => {
    expect(Talk.first('Patient: I feel a bit bett')).toBe(''); expect(Talk.first('Patient: I feel better now. But my')).toBe('I feel better now.'); expect(Talk.first('I saw another doctor, Dr. Smith said')).toBe('');
  });
  it('keeps what arrived when the answer is cut off', () => {
    expect(Talk.parse('no data')).toBeNull(); expect(Talk.parse('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(Talk.parse('{"criteria":[{"name":"Fluency","evidence":"a } b"},{"name":"Appro')).toEqual({ criteria: [{ name: 'Fluency', evidence: 'a } b' }] });
  });
  it('shows marks only inside the published scale, and none for sound', () => {
    expect(Talk.mark({ name: 'Fluency', mark: 5 })).toEqual({ n: 5, of: 6 }); expect(Talk.mark({ name: 'Information giving', mark: 3 })).toEqual({ n: 3, of: 3 });
    for (const [name, mark] of [['Information giving', 5], ['Fluency', 4.5], ['Fluency', '5'], ['Intelligibility', 5], ['Total', 3]] as [string, unknown][]) expect(Talk.mark({ name, mark })).toBeNull();
  });
  it('matches tasks and notes to the card and the turns', () => {
    const ai = { tasks: [{ n: 2, state: 'Not done', evidence: '' }, { n: 1, state: 'Partly', evidence: 'x' }], notes: [{ turn: 2, kind: 'Improve', better: 'Say this.' }, { turn: 9, kind: 'Good', why: 'no such turn' }] };
    expect(Talk.covered(ai, ['a', 'b', 'c'])).toEqual([[1, 'x'], [0, ''], null]); expect(Talk.pins(ai, [{ d: 'a' }, { d: 'b' }])).toEqual({ 1: [expect.objectContaining({ good: false, better: 'Say this.' })] });
  });
  it('finds the step missed most often', () => {
    const talk = (a: boolean, b: boolean) => ({ rows: [[a, 'Relationship building: showed empathy', ''], [b, 'Information giving: checked understanding', '']] });
    expect(Talk.focus([talk(true, false), talk(true, false), talk(false, true)])).toEqual({ steps: [{ name: 'Information giving: checked understanding', miss: 2, of: 3 }], weak: null });
  });
});

describe('role-play cards', () => {
  const doctor = 'CANDIDATE CARD NO. 1 MEDICINE\nSETTING Suburban Clinic\nDOCTOR This 40-year-old patient has had a cough for three weeks and is worried that the cause is serious. You are seeing the patient for the first time today, and the chest is clear.\nTASK\n• Find out about the cough\n• Explain that it is likely to be viral\n• Reassure the patient\n';
  const patient = 'ROLEPLAYER CARD NO. 1 MEDICINE\nSETTING Suburban Clinic\nPATIENT You are 40 years old and you have had a cough for three weeks. You are worried because your uncle had lung cancer, and you want the doctor to send you for a scan today.\nTASK\n• Ask the doctor what is causing the cough\n• Ask the doctor for a scan\n';
  it('separates the two sides, whichever comes first', () => {
    for (const text of [doctor + patient, patient + doctor]) { const two = splitCard(text); expect(two?.card).toContain('Reassure the patient'); expect(two?.card).not.toContain('your uncle'); expect(two?.patient).toContain('your uncle'); }
    expect(splitCard(doctor)).toBeNull();
  });
  it('lists the tasks and the background', () => {
    const clean = tidy(doctor), tasks = tasksOf(clean); expect(tasks).toEqual(['Find out about the cough', 'Explain that it is likely to be viral', 'Reassure the patient']); expect(backgroundOf(clean, tasks)).toMatch(/^Suburban Clinic\nThis 40-year-old patient .* clear\.$/s);
  });
  it('keeps tasks that start with an adverb, and the word doctor in the background', () => {
    const card = 'SETTING Clinic\nDOCTOR This patient saw another doctor last week and is unhappy with the advice. The patient has come today to ask for antibiotics.\nTASK\n• Briefly explain the results.\n• Politely decline to give antibiotics.\n• Arrange a review.', tasks = tasksOf(card);
    expect(tasks).toEqual(['Briefly explain the results', 'Politely decline to give antibiotics', 'Arrange a review']); expect(backgroundOf(card, tasks)).toContain('saw another doctor last week');
  });
  it('clears what the scan added to a card', () => {
    const card = tidy('OCCUPATIONAL ENGLISH TEST\nSETTING Clinic\nPATIENT You have a concem about a graft , from last year.\nTASK\n© Ask what to do next.\n+» Say that you will retum.');
    expect(card).not.toMatch(/OCCUPATIONAL|©|»|concem|retum| ,/); expect(card).toContain('concern about a graft, from'); expect(card).toContain('• Ask what to do next.'); expect(card).toContain('• Say that you will return.');
  });
  it('reads the cards typed in from the page, and stops at a line it cannot read', () => {
    const cards = readCards('# note\n@ one two\nD Clinic | A patient has a cough.\n- Ask about it.\nP Clinic | PARENT | Your son has a cough.\n- Say so.\n\n@ three\n~ wrnog => wrong\n~ junk =>\n');
    expect(cardText(cards.get('two')!.D!, 'DOCTOR')).toBe('SETTING: Clinic\n\nDOCTOR: A patient has a cough.\n\nTASK\n• Ask about it.'); expect(cardText(cards.get('one')!.P!, 'PATIENT')).toContain('PARENT: Your son'); expect(cards.get('three')!.fix).toEqual([['wrnog', 'wrong'], ['junk', '']]);
    expect(() => readCards('@ one\n@ one')).toThrow('line 2'); expect(() => readCards('@ one\nD no parts')).toThrow('line 2'); expect(() => readCards('@ one\nwhat is this')).toThrow('line 2');
  });
});
