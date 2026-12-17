import { expect, it } from 'vitest';
import { buildPracticeSession } from '../lib/sessionBuilder';
import { practiceModules } from './practice';
import { bankBySubtest, careTeamLetterIds, pickTasks, writingTasks } from './sessionTaskBank';

it('practises the letters a doctor writes to community and care teams, but no other profession’s tasks', () => {
  expect(careTeamLetterIds).toEqual(['write-2', 'write-3', 'write-5', 'write-11', 'write-18', 'write-26', 'write-30']);
  const shown = new Set(bankBySubtest.writing.map(task => task.id));
  expect(careTeamLetterIds.filter(id => !shown.has(id))).toEqual([]);
  // The one writing task set in a pharmacy stays out.
  expect(writingTasks.filter(task => !shown.has(task.id)).map(task => task.id)).toEqual(['write-7']);
  const others = [...bankBySubtest.listening, ...bankBySubtest.reading, ...bankBySubtest.speaking].map(task => `${task.title} ${task.prompt ?? ''}`).join(' ');
  expect(others).not.toMatch(/\b(nurse|pharmacist|physiotherapist|dentist)\b/i);
});

it('gives each of those letters its own entry and leaves every other session’s letter as it was', () => {
  const own = practiceModules.filter(module => module.taskId);
  expect(own.map(module => module.taskId)).toEqual(careTeamLetterIds);
  expect(practiceModules.filter(module => module.subtest === 'writing').slice(0, own.length)).toEqual(own);
  for (const module of own) {
    const letters = buildPracticeSession(module).tasks.filter(task => task.subtest === 'writing');
    expect(letters.map(task => task.id)).toEqual([`${module.id}-${module.taskId}`]);
  }
  // Mentor chats are saved under a session's letter, so fixed sessions must not be reshuffled.
  expect(pickTasks('writing', 99, 'any', 'seed').some(task => careTeamLetterIds.some(id => task.id === `any-${id}`))).toBe(false);
});
