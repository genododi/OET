import { materialUrl } from './materialPractice';

export type ModelAnswerTurn = { role: 'doctor' | 'patient'; text: string };
export type ModelAnswer = {
  id: string; kind?: 'dialogue' | 'letter'; title: string; source: string; phrases: string[];
  turns?: ModelAnswerTurn[]; letter?: string[];
  /** Pages of a multi-card file that hold this card, by file sha256; absent = the whole file. */
  pages?: Record<string, number[]>;
};
export type ModelAnswerFile = { version: number; answers: Record<string, ModelAnswer>; bySha: Record<string, string[]> };

export const modelAnswersPath = 'material-practice/model-answers.json';
let cached: Promise<ModelAnswerFile | null> | null = null;

function validFile(data: ModelAnswerFile) {
  return data?.version === 1 && typeof data.answers === 'object' && typeof data.bySha === 'object'
    && Object.values(data.answers).every(answer => typeof answer.title === 'string' && Array.isArray(answer.phrases)
      && (answer.kind === 'letter' ? Array.isArray(answer.letter) : Array.isArray(answer.turns)));
}

export function loadModelAnswers() {
  cached ??= fetch(materialUrl(modelAnswersPath))
    .then(response => response.ok ? response.json() as Promise<ModelAnswerFile> : null)
    .then(data => data && validFile(data) ? data : null)
    .catch(() => { cached = null; return null; });
  return cached;
}

export function resetModelAnswersForTests() { cached = null; }
