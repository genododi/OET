import type { OetSubtest } from '../types';
import type { ModelAnswer, ModelAnswerFile } from './modelAnswers';

type StudyFile = { id: string; sha256: string; format: string; skills: string[] };
const audio = ['mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac', 'webm'];
export const answerSkill = (answer: ModelAnswer): 'writing' | 'speaking' => answer.kind === 'letter' ? 'writing' : 'speaking';

export function answersFor(answers: ModelAnswerFile | null, sha256: string, skill?: string) {
  return (answers?.bySha[sha256] ?? []).map(id => answers!.answers[id]).filter(answer => answer && (!skill || answerSkill(answer) === skill));
}

/** Files shown under a skill: the importer's own guess, plus every file that really holds such a card. */
export function belongsTo(file: StudyFile, skill: string, answers: ModelAnswerFile | null) {
  return file.skills.includes(skill) || answersFor(answers, file.sha256, skill).length > 0 || (skill === 'writing' && !!answers?.writingTasks?.[file.sha256]);
}

/**
 * The practice tab a file opens on. Files the importer could not classify are listed under all four skills and
 * used to open on Listening, which hid their case notes and answers; the content decides instead.
 */
export function openingSkill(file: StudyFile | undefined, answers: ModelAnswerFile | null): OetSubtest {
  if (!file) return 'writing';
  if (audio.includes(file.format)) return 'listening';
  const first = (file.skills[0] as OetSubtest) || 'writing';
  const letters = answersFor(answers, file.sha256, 'writing').length;
  const dialogues = answersFor(answers, file.sha256, 'speaking').length;
  if (file.skills.length === 1 && (first === 'writing' ? letters : first === 'speaking' ? dialogues : 0)) return first;
  if (letters || dialogues) return letters >= dialogues ? 'writing' : 'speaking';
  if (answers?.writingTasks?.[file.sha256] && file.skills.length !== 1) return 'writing';
  return first;
}

/** Work already saved for a file wins over the suggested tab, so a changed suggestion never hides a draft. */
export function skillWithSavedWork(fileId: string, suggested: OetSubtest): OetSubtest {
  const found = new Set<string>();
  try {
    const prefix = `oet-supplied-v1:${fileId}:`;
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(prefix)) continue;
      const draft = JSON.parse(localStorage.getItem(key) || 'null') as { response?: string; notes?: string } | null;
      if (draft?.response?.trim() || draft?.notes?.trim()) found.add(key.slice(prefix.length).split(':')[0]);
    }
  } catch { /* Without storage there is no earlier work to protect. */ }
  return !found.size || found.has(suggested) ? suggested : [...found][0] as OetSubtest;
}

export type AnswerCard = { answer: ModelAnswer; sha256: string; page?: number };
/** One entry per drafted card, pointing at the file that holds its case notes or role-play. */
export function answerCards(answers: ModelAnswerFile | null, skill: string, published: Set<string>): AnswerCard[] {
  if (!answers) return [];
  return Object.values(answers.answers).filter(answer => answerSkill(answer) === skill).flatMap(answer => {
    const sha256 = answer.file && published.has(answer.file) ? answer.file : Object.keys(answers.bySha).find(sha => published.has(sha) && answers.bySha[sha].includes(answer.id));
    return sha256 ? [{ answer, sha256, page: answer.pages?.[sha256]?.[0] }] : [];
  });
}

/** The first task of a file whose card has a drafted answer, when the answers are tied to pages of that file. */
export function answeredTask(answers: ModelAnswerFile | null, sha256: string, skill: string, units: { id: string; sourceSha256: string; pages: number[] }[]) {
  const drafted = answersFor(answers, sha256, skill);
  if (!drafted.length || drafted.some(answer => !answer.pages?.[sha256])) return undefined;
  return units.find(unit => unit.sourceSha256 === sha256 && unit.pages.some(page => drafted.some(answer => answer.pages![sha256].includes(page))))?.id;
}

type OpenTarget = { id: string; skill?: OetSubtest; page?: number; list?: 'writing' | 'speaking' };
let target: OpenTarget | null = null;
/** The library page remounts for each file, so the chosen tab and card page wait here for it. */
export function rememberOpenTarget(next: OpenTarget) { target = next; }
export function openTarget(id?: string) { return id && target?.id === id ? target : null; }

/** Opens the drafted answer of the card on screen and brings it into view. */
export function showModelAnswer() {
  const answer = document.querySelector<HTMLDetailsElement>('details.material-model-answer');
  if (!answer) return;
  answer.open = true;
  answer.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}
