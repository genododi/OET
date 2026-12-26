/** Builds the game's data and audio files from the app's own question bank. Run: npx tsx game/build-data.ts */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { bankBySubtest, oetTaskPart } from '../src/data/sessionTaskBank';
import { walkthroughs } from '../src/data/walkthroughs';
import { tips } from '../src/data/tips';
import { pearlsPitfalls } from '../src/data/pearlsPitfalls';
import { dailyPearls } from '../src/data/dailyPearls';
import { studyTools, priorityCollections } from '../src/lib/studyNavigation';

const here = new URL('.', import.meta.url).pathname;
const save = (name: string, rows: unknown[]) => {
  writeFileSync(`${here}data/${name}.json`, `[\n${rows.map(row => JSON.stringify(row)).join(',\n')}\n]\n`);
  console.log(name, rows.length);
};
/** Answer missing from the recording, or two options that mean the same thing. */
const faulty = new Set(['lis-35', 'lis-38', 'lis-53', 'lis-88']);
const generic = /distractor — not stated|fully supported by the passage for|matches the recording — note/;
const useful = (text?: string) => {
  const clean = (text ?? '').replace(/^Answer: "[\s\S]*?"\.\s+/, '').trim();
  return clean && !generic.test(clean) ? clean : undefined;
};
const words = (text: string) => new Set((text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).map(word => word.replace(/(ing|ed|es|s)$/, '')));
const sentences = (text: string) => text.split(/\n+|(?<=[.;!?])\s+/).map(line => line.trim()).filter(line => line.length > 20);
/** Closest-worded sentence; offered as a likely clue, never as proof. */
function clue(passage: string, question: string, answer: string) {
  const a = words(answer), q = words(question);
  const best = sentences(passage).map(line => { const w = words(line); return { line, hit: [...a].filter(x => w.has(x)).length * 2 + [...q].filter(x => w.has(x)).length, a: [...a].filter(x => w.has(x)).length }; }).sort((x, y) => y.hit - x.hit)[0];
  return best && best.a >= Math.max(1, Math.ceil(a.size * 0.5)) ? best.line : undefined;
}
const cleanTitle = (title: string) => title.replace(/^Part [ABC][^—]*—\s*/, '');

const passages: { id: string; title?: string; text: string }[] = [];
const reading = bankBySubtest.reading.map(task => {
  const text = task.readingPassage!;
  let passage = passages.find(item => item.text === text);
  if (!passage) passages.push(passage = { id: `p${passages.length + 1}`, title: task.readingPassageTitle, text });
  const right = task.options!.findIndex(option => option.correct);
  return { id: task.id, part: oetTaskPart(task), title: cleanTitle(task.title), q: task.prompt!.replace(/^Complete:\s*/, '').replace(/^Synonym match:\s*(.+?)\s*≈\s*$/, 'Which phrase means the same as $1?'), gap: /___/.test(task.prompt!) || undefined, o: task.options!.map(option => option.label), a: right, why: useful(task.explanation), no: task.options!.some(o => useful(o.explanation)) ? task.options!.map(o => useful(o.explanation) ?? '') : undefined, p: passage.id, clue: clue(text, task.prompt!, task.options![right].label) };
});
save('passages', passages); save('reading', reading);
const listening = bankBySubtest.listening.filter(task => !faulty.has(task.id)).map(task => ({
  id: task.id, part: oetTaskPart(task), title: cleanTitle(task.title), q: task.prompt!.replace(/^Complete:\s*/, ''), gap: /___/.test(task.prompt!) || undefined,
  o: task.options!.map(option => option.label), a: task.options!.findIndex(option => option.correct), why: useful(task.explanation), said: task.audioTranscript, terms: task.audioEvidenceTerms,
}));
save('listening', listening);

const flat = (text: string) => text.toLowerCase();
const writing = bankBySubtest.writing.map(task => {
  const { requiredConceptGroups: need, irrelevantTerms: skip = [] } = task.writingCriteria!;
  const model = task.modelAnswer!, notes = task.prompt!.replace(/^Case notes:\s*/, '');
  const lines = notes.split('\n').map(line => line.trim()).filter(Boolean);
  const pieces = lines.flatMap(line => { const [, head = '', body = line] = line.match(/^([A-Z][\w/ ]{0,14}:)\s*(.+)$/) ?? []; return body.split(/;\s*/).map((part, i) => ({ head: i ? '' : head, part: part.trim() })); });
  const has = (text: string, term: string) => flat(text).includes(flat(term));
  const sort = pieces.flatMap(({ head, part }) => {
    if (/^write to|^task|^pt|^patient|^today/i.test(head + part) || part.length < 8) return [];
    const out = skip.find(term => has(part, term) && !has(model, term)), keep = need.find(group => group.some(term => has(part, term)));
    if (!!out === !!keep) return [];
    const proof = keep ? sentences(model).find(line => keep.some(term => has(line, term))) : undefined;
    return keep && !proof ? [] : [{ t: `${head} ${part}`.trim(), k: keep ? 1 : 0, w: proof }];
  });
  return { id: task.id, title: task.title, notes, model, need, skip, sort: sort.some(s => !s.k) && sort.filter(s => s.k).length >= 3 ? sort : undefined };
});
save('writing', writing); console.log('case-note rounds', writing.filter(w => w.sort).length);
/** The game is for doctors, so the two cards written for other professions become a doctor's conversation. */
const asDoctor: Record<string, { title: string; from: string; to: string }> = {
  'speak-11': { title: 'Recovery expectations after knee replacement', from: 'You are a physio. Patient', to: 'You are a GP. Patient had a total knee replacement and' },
  'speak-18': { title: 'Home safety after a stroke', from: 'You are an OT. Patient', to: 'You are a hospital doctor planning discharge. Patient' },
};
const cardFor = (id: string, card: string) => { const change = asDoctor[id]; if (!change) return card; if (!card.includes(change.from)) throw Error(`${id} card changed`); return card.replace(change.from, change.to); };
save('speaking', bankBySubtest.speaking.map(task => ({ id: task.id, title: asDoctor[task.id]?.title ?? task.title, card: cardFor(task.id, task.prompt!), points: task.speakingCriteria?.checklist ?? task.checklist ?? [], keys: task.speakingCriteria?.expectedKeywords ?? [], say: task.speakingCriteria?.samplePhrases ?? [] })));
save('library', [
  ...walkthroughs.map(w => ({ kind: 'walkthrough', skill: w.skill, id: w.id, title: w.title, format: w.format, steps: w.steps, material: w.material, question: w.question, answer: w.answer, reasoning: w.reasoning, transfer: w.transfer })),
  ...dailyPearls.map((p, i) => ({ kind: 'daily', skill: p.skill, id: `daily-${i}`, title: p.title, text: p.pearl, avoid: p.pitfall, practice: p.practice })),
  ...pearlsPitfalls.map(p => ({ kind: p.type, skill: p.subtest, id: p.id, title: p.title, text: p.description })),
  ...tips.map(t => ({ kind: 'tip', skill: t.subtest, id: t.id, title: t.title, text: t.tip })),
]);
save('tools', [...priorityCollections.map(c => ({ id: c.id, label: c.label, text: c.description, group: 'collections' })), { id: 'reviews', label: 'My test reviews', text: 'Mentor reviews of the tests you marked Done.', group: 'collections' }, ...studyTools.map(t => ({ id: t.id, label: t.label, text: t.description, group: t.category }))]);

mkdirSync(`${here}audio`, { recursive: true });
for (const task of listening) {
  const out = `${here}audio/${task.id}.mp3`;
  if (!existsSync(out)) execFileSync('ffmpeg', ['-v', 'error', '-i', `${here}../public/audio/question-matched/${task.id}.mp3`, '-ac', '1', '-b:a', '56k', '-map_metadata', '-1', out]);
}
