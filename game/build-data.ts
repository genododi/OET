/** Builds the game's data and audio files from the app's own question bank. Run: npx tsx game/build-data.ts */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { bankBySubtest, oetTaskPart } from '../src/data/sessionTaskBank';
import { walkthroughs } from '../src/data/walkthroughs';
import { tips } from '../src/data/tips';
import { pearlsPitfalls } from '../src/data/pearlsPitfalls';
import { dailyPearls } from '../src/data/dailyPearls';
import { guideSections } from '../src/data/guide';
import { notebookLessons, notebookSource, notebookWritingChecklist } from '../src/data/notebookNotes';
import { mentorCurriculum } from '../src/data/mentorCurriculum';
import { mentorReferences } from '../src/data/mentorReferences';
import { bookPdfs } from '../src/data/books';
import { studyResources } from '../src/data/studyResources';
import { youtubeVideoSamples } from '../src/data/videoSamples';
import { eslLabListening, engVidLessons } from '../src/data/externalLearning';
import { usmleBankByStep } from '../src/data/usmleTaskBank';
import { usmleOfficialResources } from '../src/data/usmleCourses';
import { LAB_CATEGORIES } from '../src/data/labValues';
import { dailyOetProgression } from '../src/data/dailyOetProgression';
import { ashganGuideMeta, ashganRelatedTelegram } from '../src/data/ashganGuide';
import { studyTools, priorityCollections } from '../src/lib/studyNavigation';
import { practiceModules } from '../src/data/practice';
import { buildPracticeSession } from '../src/lib/sessionBuilder';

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
/** Model conversations written for these cards. */
const gameCards: Record<string, { turns: [number, string][] }> = JSON.parse(readFileSync(`${here}models/game-cards.json`, 'utf8'));
save('speaking', bankBySubtest.speaking.map(task => ({ id: task.id, title: asDoctor[task.id]?.title ?? task.title, card: cardFor(task.id, task.prompt!), points: task.speakingCriteria?.checklist ?? task.checklist ?? [], keys: task.speakingCriteria?.expectedKeywords ?? [], say: task.speakingCriteria?.samplePhrases ?? [], ...(gameCards[task.id] ? { turns: gameCards[task.id].turns, mine: 1 } : {}) })));
/** Which skill a study-guide section is about, from its title. */
const about = (title: string) => (['listening', 'reading', 'writing', 'speaking'] as const).find(skill => title.toLowerCase().includes(skill)) ?? '';
const booked = new Set(bookPdfs.map(book => book.pdfPath));
save('library', [
  ...guideSections.map(g => ({ kind: 'guide', skill: about(g.title), id: g.id, title: g.title, list: g.content })),
  ...mentorCurriculum.map(m => ({ kind: 'lesson', skill: m.subtest, id: m.id, title: m.title, text: m.goal, list: m.steps, check: m.checkpoint, ...(/^(?:listen|read)-[abc]$/.test(m.id) ? { part: m.id.slice(-1).toUpperCase() } : {}) })),
  ...notebookLessons.map((n, i) => ({ kind: 'note', skill: 'writing', id: `note-${i}`, title: n.title, text: n.text, practice: n.task })),
  { kind: 'note', skill: 'writing', id: 'note-checklist', title: 'Writing checklist', list: notebookWritingChecklist },
  { kind: 'note', skill: 'writing', id: 'note-report', title: notebookSource.title, text: `A report NotebookLM wrote from ${notebookSource.sourceCount} of your sources, brought in on ${notebookSource.importedAt}. Rules it could not support, such as fixed word limits, are marked in the summary.`, by: 'Study summary, text file', url: 'notebook-notes/oet-writing-guide.md' },
  { kind: 'note', skill: 'writing', id: 'note-notebook', title: 'Open the original notebook', text: 'Needs your own Google access. Later changes there do not reach this page.', by: 'NotebookLM', url: notebookSource.url },
  { kind: 'note', skill: 'reading', id: 'note-reading', title: 'Read for evidence', text: 'Note the setting and audience, read the question for its purpose, then go back to the passage for the proof.', list: ['Write your answer before you check the key.', 'Copy the phrase that supports it.', 'Explain why each wrong choice does not fit the passage.'] },
  { kind: 'note', skill: 'speaking', id: 'note-speaking', title: 'John Davies: explore the patient’s concerns', text: 'A busy accountant is worried about an investigation and about time away from work. Prepare for 3 minutes, then speak for 5. He says: “I’m worried about the procedure, and I can’t keep taking time off work.”', list: ['Open with a question and find out what worries him most.', 'Acknowledge the worry without making guarantees.', 'Ask permission to explain, then use short, clear sections.', 'Invite questions, check understanding and agree the next steps.'] },
  { kind: 'note', skill: 'listening', id: 'note-listening', title: 'Use original recordings', text: 'Written transcripts and AI audio overviews are not original OET recordings. Practise with the recorded tests, which come with their own questions and keys.', practice: 'Open Full tests, choose Listening and do one part with its key.' },
  ...bookPdfs.map(b => ({ kind: 'link', skill: about(b.title), id: b.id, title: b.title, text: b.description, by: `${b.author}, PDF`, url: b.pdfPath.slice(1) })),
  ...studyResources.filter(r => !r.localPath || !booked.has(r.localPath)).map(r => ({ kind: 'link', skill: r.subtest === 'general' ? '' : r.subtest, id: r.id, title: r.title, text: r.description, by: r.sourceLabel, url: r.localPath?.slice(1) ?? r.sourceUrl })),
  ...mentorReferences.map(r => ({ kind: 'link', skill: r.skills.length === 1 ? r.skills[0] : '', id: r.id, title: r.title, text: r.teachingNote ?? '', by: `${r.author}, ${r.kind.toLowerCase()}`, url: r.url })),
  ...youtubeVideoSamples.map((v, i) => ({ kind: 'link', skill: v.subtest, id: `video-${i}`, title: v.title, text: v.note, by: `${v.provider}, video`, url: v.url })),
  ...eslLabListening.map((x, i) => ({ kind: 'link', skill: 'listening', id: `esl-${i}`, title: x.title, text: x.use, by: `ESL Lab${x.level ? `, ${x.level.toLowerCase()}` : ''}`, url: x.url })),
  ...engVidLessons.map((x, i) => ({ kind: 'link', skill: x.skill === 'vocabulary' ? '' : x.skill ?? '', id: `engvid-${i}`, title: x.title, text: x.use, by: 'engVid, video lesson', url: x.url })),
  { kind: 'link', skill: '', id: 'ashgan-page', title: `${ashganGuideMeta.groupName}, Facebook page`, text: 'Dr Ashgan’s public OET page.', by: 'Study group', url: ashganGuideMeta.facebookPageUrl },
  ...ashganRelatedTelegram.map((t, i) => ({ kind: 'link', skill: '', id: `telegram-${i}`, title: t.label, text: t.visibility === 'private' ? 'A private Telegram study group. You join it with an invitation.' : t.note.replace(/^Public channel — /, 'A public channel: ').replace(/; preview at .*$/, '.'), by: 'Telegram', url: t.url })),
  ...walkthroughs.map(w => ({ kind: 'walkthrough', skill: w.skill, id: w.id, title: w.title, format: w.format, steps: w.steps, material: w.material, question: w.question, answer: w.answer, reasoning: w.reasoning, transfer: w.transfer })),
  ...dailyPearls.map((p, i) => ({ kind: 'daily', skill: p.skill, id: `daily-${i}`, title: p.title, text: p.pearl, avoid: p.pitfall, practice: p.practice })),
  ...pearlsPitfalls.map(p => ({ kind: p.type, skill: p.subtest, id: p.id, title: p.title, text: p.description })),
  ...tips.map(t => ({ kind: 'tip', skill: t.subtest, id: t.id, title: t.title, text: t.tip })),
]);
/** USMLE is a different exam, so it has its own page. The right answer comes first here; the page shuffles the choices. */
save('usmle', [
  ...Object.entries(usmleBankByStep).flatMap(([step, tasks]) => tasks.map(t => { const o = [...t.options!].sort((a, b) => +b.correct! - +a.correct!); return { id: t.id, step, topic: t.usmleDiscipline, title: t.title, q: t.prompt, o: o.map(x => x.label), no: o.map(x => x.explanation), why: t.explanation }; })),
  ...LAB_CATEGORIES.map(l => ({ lab: l.label, values: l.values.map(v => [v.name, v.range]) })),
  ...usmleOfficialResources.map(r => ({ link: r.name, text: r.description, by: `${r.step}. ${r.access}`, url: r.url })),
]);
save('tools', [...priorityCollections.map(c => ({ id: c.id, label: c.label, text: c.description, group: 'collections' })), { id: 'reviews', label: 'My test reviews', text: 'Mentor reviews of the tests you marked Done.', group: 'collections' }, ...studyTools.map(t => ({ id: t.id, label: t.label, text: t.description, group: t.category }))]);

/** Each daily stage of the site: its focus, the one thinking skill it adds, and one task for each OET skill. */
save('challenge', dailyOetProgression.map(d => ({ n: d.stage, f: d.focus, r: d.reasoningLayers.at(-1), l: [d.taskIds.listening, d.taskIds.reading, d.taskIds.writing, d.taskIds.speaking] })));

mkdirSync(`${here}audio`, { recursive: true });
for (const task of listening) {
  const out = `${here}audio/${task.id}.mp3`;
  if (!existsSync(out)) execFileSync('ffmpeg', ['-v', 'error', '-i', `${here}../public/audio/question-matched/${task.id}.mp3`, '-ac', '1', '-b:a', '56k', '-map_metadata', '-1', out]);
}

/** The site's Learning exercises. Each is a set of the questions, letters or role-plays above, so only their numbers are kept. The site retired its Listening ones. */
const known = { reading: new Set(bankBySubtest.reading.map(t => t.id)), writing: new Set(writing.map(t => t.id)), speaking: new Set(bankBySubtest.speaking.map(t => t.id)) };
const short = { reading: 'read-', writing: 'write-', speaking: 'speak-' };
save('exercises', practiceModules.flatMap(m => {
  if (m.subtest === 'listening') return [];
  const s = m.subtest, made = m.title.includes(' ['), ids = buildPracticeSession(m).tasks.filter(t => t.subtest === s).map(t => t.id.slice(m.id.length + 1));
  if (!ids.length || ids.some(id => !known[s].has(id) || !id.startsWith(short[s]))) throw Error(`${m.id} uses a task the game does not have`);
  // The text of the numbered sets repeats the title and names a source file, so only the hand-written ones keep it.
  return [{ id: m.id, s, t: m.title.replace(/ \[[^\]]*\]$/, ''), x: m.topic.replace(/ · original advanced scenario$/, ''), m: m.durationMinutes, ...(made ? {} : { d: m.description }), q: ids.map(id => id.slice(short[s].length)).join(' ') }];
}));
