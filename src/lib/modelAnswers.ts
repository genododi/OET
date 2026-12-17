import { materialUrl } from './materialPractice';

export type ModelAnswerTurn = { role: 'doctor' | 'patient'; text: string };
export type ModelAnswer = {
  id: string; kind?: 'dialogue' | 'letter'; title: string; source: string; phrases: string[];
  turns?: ModelAnswerTurn[]; letter?: string[];
  /** Which case notes the drafted letter keeps and leaves out, and why. */
  kept?: string; left?: string;
  /** Pages of a multi-card file that hold this card, by file sha256; absent = the whole file. */
  pages?: Record<string, number[]>;
  /** The published file that holds the card itself; other linked files are copies or replies. */
  file?: string;
};
/** A file that holds case notes: its page count, pages of any letter it prints, and whether it is for another profession. */
export type WritingTask = { pages: number; letters?: number[]; otherProfession?: boolean; guide?: boolean };
export type ModelAnswerFile = { version: number; answers: Record<string, ModelAnswer>; bySha: Record<string, string[]>; /** Letters for in-app writing tests, by test id. */ byTest?: Record<string, string[]>; writingTasks?: Record<string, WritingTask> };

export const modelAnswersPath = 'material-practice/model-answers.json';
let cached: Promise<ModelAnswerFile | null> | null = null;

function validFile(data: ModelAnswerFile) {
  return data?.version === 1 && typeof data.answers === 'object' && typeof data.bySha === 'object'
    && Object.values(data.answers).every(answer => typeof answer.title === 'string' && Array.isArray(answer.phrases)
      && (answer.kind === 'letter' ? Array.isArray(answer.letter) : Array.isArray(answer.turns)));
}

export function loadModelAnswers() {
  // Only a usable file is remembered: after a dropped connection the next card tries again.
  cached ??= fetch(materialUrl(modelAnswersPath))
    .then(response => response.ok ? response.json() as Promise<ModelAnswerFile> : null)
    .then(data => data && validFile(data) ? data : null)
    .catch(() => null)
    .then(data => { if (!data) cached = null; return data; });
  return cached;
}

export function resetModelAnswersForTests() { cached = null; }
