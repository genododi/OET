import { expect, it } from 'vitest';
import { bankBySubtest } from '../data/sessionTaskBank';
import { scriptedPatientReply } from './scriptedPatient';

const task = bankBySubtest.speaking.find(t => t.id === 'speak-2')!; // gout dietary advice

it('plays a patient who raises the card’s concerns one at a time and never repeats itself', () => {
  const history: { doctor: string; patient: string }[] = [];
  const say = (doctor: string) => { const patient = scriptedPatientReply(task, doctor, history); history.push({ doctor, patient }); return patient; };
  expect(say('Hello, I’m Dr Ahmed. What brings you in today?')).toMatch(/gout/i);
  const second = say('Gout flares can be triggered by foods high in purines, such as red meat and seafood.');
  const third = say('You could swap beer for water and add more vegetables.');
  expect(second).not.toBe(third);
  expect(say('Can you tell me what you will change this week?')).toMatch(/so|understand|I’ll|I will/i);
  expect(new Set(history.map(turn => turn.patient)).size).toBe(history.length);
  // Never invents numbers, doses or results.
  expect(history.map(turn => turn.patient).join(' ')).not.toMatch(/\d/);
});

it('works for every live speaking card', () => {
  for (const card of bankBySubtest.speaking) expect(scriptedPatientReply(card, 'Hello, how can I help?', []).length).toBeGreaterThan(10);
});
