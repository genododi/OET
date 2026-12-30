// Copies the Hospital Shift game (game/) into the site build and turns every OET
// test on the site into the one shape the game plays. It runs in each build, so
// newly supplied study files reach the game without extra work.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { runnerImport } from 'vite';
import { extraTests } from './game-extra-tests.mjs';
import { answerLetter, complete, fromCopies, keyParts, notesPart, lastChoice, offScreen, printedChoices, readKey, scannedChoices, tidyChoice } from './game-questions.mjs';
import { transcripts } from './game-transcripts.mjs';
import { usmleLibrary } from './game-usmle.mjs';
import { rolePlays, unshift, writingPapers } from './game-papers.mjs';
import { backgroundOf, cardText, readCards, splitCard, tasksOf, tidy } from './game-tasks.mjs';

// Usage: node scripts/build-game.mjs [folder] [--packs]. An artifact takes fewer files than a website, so --packs groups the tests.
const packed = process.argv.includes('--packs'), out = process.argv.slice(2).find(x => !x.startsWith('--')) || 'dist/game';
const json = async file => JSON.parse(await fs.readFile(file, 'utf8'));
await fs.mkdir(path.join(out, 'tests'), { recursive: true });
for (const name of ['index.html', 'style.css', 'art.js', 'reviews.js', 'study.js', 'usmle.js', 'more.js', 'speak.js', 'game.js']) await fs.copyFile(`game/${name}`, path.join(out, name));
const mentorModel = /MENTOR_MODEL = '([\w.-]+)'/.exec(await fs.readFile('src/lib/mentorApi.ts', 'utf8'))?.[1]; if (!mentorModel) throw Error('The mentor model name was not found.');
await fs.writeFile(path.join(out, 'voice.js'), (await fs.readFile('game/voice.js', 'utf8')).replace('__MENTOR_MODEL__', mentorModel));
for (const folder of ['data', 'audio']) await fs.cp(`game/${folder}`, path.join(out, folder), { recursive: true });

await usmleLibrary(out);

/* Every supplied file, once */
const supplied = (await json('src/data/desktopMaterials.generated.json')).files, imported = (await json('public/imported-resources/catalog.json')).files, files = new Map();
for (const f of [...supplied, ...imported]) if (!files.has(f.sha256)) files.set(f.sha256, f);
const addTranscripts = await transcripts(files);

const index = [], packs = [], copies = [];
const tight = text => text.replace(/\n[ \t]*(?:\n[ \t]*)+/g, '\n');
const add = async (entry, test) => {
  if (test) {
    if (entry.set !== 'files') copies.push(...test.parts.map(p => ({ part: p.part, qs: p.qs })));
    await addTranscripts(test);
    // A printed page often serves several parts, so each page is stored once and the parts point to it.
    const pages = [], seen = new Map(), point = list => list?.map(p => { const k = `${p.u}|${p.x}`; if (!seen.has(k)) { seen.set(k, pages.length); pages.push(p); } return seen.get(k); });
    for (const p of test.parts) p.qs.forEach((q, i) => { const heading = q.next; delete q.next; if (heading && p.qs[i + 1]) p.qs[i + 1].g ||= heading; });
    for (const p of test.parts) { if (p.left) p.left = point(p.left); if (p.print) p.print = point(p.print); }
    test.pages = pages;
    const body = { ...entry, ...test };
    // Names the artifact's own copy of each recording (build-game-sound.mjs).
    if (packed) for (const s of [...(body.sound || []), ...body.parts.flatMap(p => p.sound || [])]) s.a = createHash('sha256').update(s.u).digest('hex').slice(0, 16);
    if (packed) { const size = JSON.stringify(body).length; if (!packs.length || packs.at(-1).size + size > 1.8e6) packs.push({ size: 0, tests: {} }); packs.at(-1).size += size; packs.at(-1).tests[entry.id] = body; entry.pack = packs.length; }
    else await fs.writeFile(path.join(out, 'tests', `${entry.id}.json`), JSON.stringify(body)); entry.n = test.parts.reduce((n, p) => n + p.qs.length, 0); entry.keyed = test.parts.reduce((n, p) => n + p.qs.filter(q => q.a).length, 0);
    // Some papers came without any answers, so the list must not send the player to a printed key.
    if (!entry.keyed && !test.parts.some(p => p.key)) entry.nokey = 1;
  }
  index.push(entry);
};
/** What follows a question belongs to it only up to the next question's number. */
const rest = (text, n) => { const at = text.search(new RegExp(`^[ \\t]*${n + 1}(?:[.)]|[ \\t]*$|[ \\t]+[A-Z])`, 'm')); return (at < 0 ? text : text.slice(0, at)).trim(); };
/** Splits "A. one  B. two" options out of a printed question, or keeps the print as it is. `free` holds how many choices such a question has when its sheet did not say it had any. */
const question = (...given) => { const got = readQuestion(...given); return got.o ? { ...got, o: got.o.map(([letter, text]) => [letter, tidyChoice(letter, text)]) } : got; };
function readQuestion(n, printed, extra = {}, free = null) {
  // Some papers print "ANSWER:" after each question, and some put choice D on C's line.
  const text = offScreen(printed.replace(/^[ \t]*Feedback\s*\n\s*Your answer is[\s\S]*/im, '')).replace(/[ \t]*\bANSWERS?(?:\s*:(?!\s*_)|\s*-{3}|[ \t]*$|[ \t]+Part [ABC]\b)[^\n]*/gm, '').replace(/^([ \t]*C[.)].+?)[ \t]+(D[.)][ \t]+\S)/gm, '$1\n$2').trim();
  const at = letter => [...text.matchAll(new RegExp(`(^|\\n)[ \\t]*(?:\\([${letter}${letter.toLowerCase()}]\\)|[${letter}${letter.toLowerCase()}][).:]${letter < 'E' ? `|${letter}(?=[ \\t]+\\S)` : ''})[ \\t]*`, 'g'))].map(m => [letter, m.index, m.index + m[0].length]);
  // Read backwards from the last options, so "A patient…" at the start of a question is not taken for option A.
  let whole = null;
  const sets = extra.o || free ? [...(free?.includes(5) ? ['ABCDEFGH', 'ABCDEFG', 'ABCDEF', 'ABCDE'] : []), 'ABCD', 'ABC'] : [];
  // A few prints run into the next question, where only reading forwards from the first options works.
  for (const forwards of [false, true]) for (const letters of sets) {
    let end = forwards ? 0 : Infinity; const found = [];
    for (const letter of forwards ? letters : [...letters].reverse()) { const hits = at(letter), hit = forwards ? hits.find(m => m[1] > end) : hits.filter(m => m[1] < end).at(-1); if (!hit) break; if (forwards) found.push(hit); else found.unshift(hit); end = hit[1]; }
    if (found.length !== letters.length || !found[0][1]) continue;
    const [last, after] = lastChoice(text.slice(found.at(-1)[2])), next = /^(?:Now look at|Extract \d|QUESTIONS? \d)/i.test(after);
    const got = { n, ...extra, q: `${text.slice(0, found[0][1]).trim()}${after && !next ? `\n\n${rest(after, n)}` : ''}`.trim(), o: found.map(([letter, , start], i) => [letter, (i === found.length - 1 ? last : text.slice(start, found[i + 1][1])).replace(/\s+/g, ' ').trim()]), ...(next ? { next: after } : {}) };
    if (got.o.every(x => x[1] && x[1].length < 170 && !/(?:^|\s)[(]?[B-E][.)]\s+\S/.test(x[1]))) return got;
    if (!forwards && letters.length < 5) whole ??= got;
  }
  // The plain reading failed, so look for letters that stand alone, were misread or are missing.
  if (extra.o || free) for (const want of [...new Set([...(free ?? []), ...(extra.o ? [extra.o.length] : [])])]) {
    const got = printedChoices(text, want, !free || free.length < 3); if (!got) continue; const next = /^(?:Now look at|Extract \d|QUESTIONS? \d)/i.test(got.after);
    return { n, ...extra, q: `${got.q}${got.after && !next ? `\n\n${rest(got.after, n)}` : ''}`.trim(), o: got.o, ...(next ? { next: got.after } : {}) };
  }
  return whole ?? { n, ...extra, q: text, ...(extra.o ? { o: extra.o.map(letter => [letter, '']) } : {}) };
}
const watermark = /^(?:edubenchmark\.com(?:\/.*)?|(?:om|k\.c|ar|m|ch|en|ub|ed))$/i;
const clean = text => text.split('\n').map(x => x.trim()).filter(x => !watermark.test(x)).join('\n').replace(/\n{3,}/g, '\n\n').trim();

/* Benchmark Listening and Reading */
const benchmark = await json('src/data/benchmarkCollection.json');
for (const e of benchmark.entries.filter(e => ['listening', 'reading'].includes(e.skill))) {
  const sheet = await json(`public/benchmark/questions/${e.id}.json`), listening = e.skill === 'listening';
  const parts = ['A', 'B', 'C'].map(part => {
    const qs = sheet.questions.filter(q => q.part === part).map(q => question(q.number, q.prompt, { id: `${part}-${q.number}`, g: q.group, ...(part === 'A' ? {} : { o: q.choices }), ...(e.answers?.[q.number] ? { a: e.answers[q.number] } : {}), ...(q.sourceNote || q.numberingNote ? { note: q.sourceNote || q.numberingNote } : {}) }));
    return { name: `Part ${part}`, part, qs,
      ...(listening && part === 'A' ? { flow: sheet.notes.flatMap(note => [{ h: note.group }, ...note.content.map(c => c.number ? { q: `A-${c.number}` } : tight(c.text))]) } : {}),
      ...(listening ? {} : { left: sheet.readingParts[part].map(p => ({ p: p.number, x: clean(p.text), u: `${e.assetPath}#page=${p.number}` })) }),
      ...(e.keyParts?.[part] ? { key: `${e.assetPath}#page=${e.keyParts[part]}` } : e.keyPath ? { key: e.keyPath } : {}) };
  });
  await add({ id: `benchmark-${e.id}`, k: 'test', s: e.skill, set: 'benchmark', title: `Benchmark ${e.title}`, ...(listening ? { audio: 1 } : {}) }, { parts, ...(e.audio ? { sound: [{ u: e.audio.url, l: 'Full recording' }] } : {}) });
}

/* Official samples: two complete Listening papers with the site's accepted answers, then the papers that open on the site or at OET */
const { module: real } = await runnerImport(path.resolve('src/data/realListeningTests.ts'), { configFile: false, logLevel: 'error' });
const officialListening = real.realListeningTests, officialAt = index.length;
const link = (id, s, title, url, about) => index.push({ id, k: 'link', s, set: 'official', title, url, about });
const authentic = await json('src/data/authenticListening.json');
for (const [i, t] of authentic.tests.entries()) link(`official-soundcloud-${i + 1}`, 'listening', `${t.title} (OET’s own player)`, '#listening', 'The recording streams from OET, so it needs the internet.');
for (const i of [1, 2, 3, 4]) link(`official-computer-${i}`, 'reading', `Official Medicine computer sample ${i}`, `https://training.prod.prometric.mindgrb.io/CBLA-Tutorial/OETNew_SampleTest${i}_Med/launch_html_delivery.html`, 'Listening and Reading in the real computer test screen, at the test provider’s site.');

/* Jahshan Reading */
const collection = await json('src/data/jahshanCollection.json'), pages = await json('src/data/jahshanReadingPages.json');
const layout = async page => { try { return (await json(`public/jahshan-reading-layouts/${page}.json`)).text.trim(); } catch { return ''; } };
for (const t of (await json('src/data/jahshanReadingQuestions.json')).tests) {
  const about = collection.readingTests.find(x => x.number === t.number), where = pages.tests.find(x => x.number === t.number), parts = [];
  for (const s of t.sections) {
    const left = [];
    // Part A opens at its instructions and texts, not at the book's cover page. Test 1 keeps its strategy lesson.
    for (const page of where.parts[s.part].filter(page => t.number === 1 || s.part !== 'A' || page >= where.firstTextPage - 1)) left.push({ p: page, x: await layout(page), i: `jahshan-reading-pages/${page}.webp`, u: `jahshan-reading-pages/${page}.webp` });
    parts.push({ name: `Part ${s.part}${t.sections.length > 3 ? `: ${s.label}` : ''}`, part: s.part, left, key: `jahshan-reading-pages/${about.answerPage}.webp`,
      qs: s.questions.map(q => { const got = question(q.number, q.prompt, { id: q.id, g: q.group || undefined, ...(q.kind === 'choice' ? { o: s.part === 'B' ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'] } : {}), ...(q.answer ? { a: q.answer } : {}) }); return s.part !== 'A' && got.o && !got.o.some(x => x[1]) ? { ...got, ...scannedChoices(got.q, got.o.length) } : got; }) });
  }
  // Books 3 and 4 hold the two official samples, word for word, with their answers.
  const sample = { 3: 1, 4: 2 }[t.number]; if (sample) { await add({ id: `official-reading-${sample}`, k: 'test', s: 'reading', set: 'official', title: `Official OET Reading sample ${sample}` }, { parts: structuredClone(parts).map(p => ({ ...p, paper: `official-exam-papers/sample-${sample}-reading-${p.part === 'A' ? 'a' : 'bc'}.pdf` })) }); index.splice(officialAt + sample - 1, 0, index.pop()); }
  await add({ id: `jahshan-reading-${t.number}`, k: 'test', s: 'reading', set: 'jahshan', title: `Jahshan Reading ${about.title.replace(/^(\d+)\s*-\s*/, '$1: ')}` }, { parts });
}

async function official(i, typed) {
  const t = officialListening[i], qs = typed.flatMap(p => p.qs.map(q => ({ ...q, part: p.part })));
  const parts = ['A', 'B', 'C'].map(part => ({ name: `Part ${part}`, part, ...(part === 'A' ? { flow: typed.find(p => p.part === 'A').flow } : {}), qs: t.answers.filter(a => a.part === part).map(a => {
    const same = qs.find(q => q.part === part && q.n === a.number); if (!same || part !== 'A' && same.a !== a.accepted[0]) throw Error(`Official Listening ${i + 1} question ${a.number} does not match its typed copy.`);
    return { id: `${part}-${a.number}`, n: a.number, ...(same.g ? { g: same.g } : {}), q: same.q, a: a.accepted.join(' / '), ...(part === 'A' ? {} : { o: same.o }) }; }) }));
  await add({ id: `official-listening-${i + 1}`, k: 'test', s: 'listening', set: 'official', title: `Official OET Listening sample ${i + 1}`, audio: 1 }, { sound: [{ u: t.audioPath.replace(/^\//, ''), l: 'Full recording' }], paper: t.questionPdf.replace(/^\//, ''), parts });
  index.splice(officialAt + i, 0, index.pop());
}
/* Jahshan Listening: one test for each numbered set, one part for each original recording */
const heard = await json('src/data/jahshanListeningQuestions.json'), keys = await json('src/data/jahshanListeningAnswers.json'), sound = await json('src/data/jahshanListeningAudio.json');
for (const group of collection.groups) {
  const sheets = heard.worksheets.filter(w => w.setNumber === group.number); if (!sheets.length) continue;
  const parts = [];
  for (const w of sheets) {
    const file = collection.files.find(f => f.id === w.trackId), track = sound.tracks.find(t => t.id === w.trackId), marks = keys.worksheets.find(k => k.trackId === w.trackId);
    for (const p of w.parts) {
      const answers = marks?.parts.find(k => k.part === p.part)?.questions ?? [], qs = [], flow = []; let open = null, group_ = '';
      for (const c of p.content) {
        if (c.questionId) { const key = answers.find(a => a.id === c.questionId); open = { id: c.questionId, n: key?.number ?? +c.questionId.split('-')[1], text: '', key, g: group_ }; group_ = ''; qs.push(open); flow.push({ q: c.questionId }); }
        else { if (p.part !== 'A' && open) open.text += c.text; else if (p.part !== 'A') group_ += c.text; flow.push(tight(c.text)); }
      }
      parts.push({ name: sheets.length > 3 ? file.name.replace(/\.\w+$/, '') : `Part ${p.part}`, part: p.part, sound: [{ u: track.path, l: 'Original recording' }], ...(p.part === 'A' ? { flow } : {}),
        qs: qs.map(q => question(q.n, q.text, { id: q.id, g: q.g.trim() || undefined, ...(p.part === 'A' ? {} : { o: ['A', 'B', 'C'] }), ...(q.key?.answer ? { a: q.key.answer } : {}), ...(q.key?.note ? { note: q.key.note } : {}) })) });
    }
  }
  parts.sort((a, b) => sheets.length > 3 ? a.name.localeCompare(b.name, 'en', { numeric: true }) : a.part.localeCompare(b.part));
  const names = new Set(), seen = p => { let id = p.part; for (let i = 2; names.has(id); i++) id = p.part + i; names.add(id); return id; };
  for (const p of parts) { const slot = seen(p); if (slot === p.part) continue; for (const q of p.qs) q.id = `${slot}:${q.id}`; for (const f of p.flow ?? []) if (f.q) f.q = `${slot}:${f.q}`; }
  // Sets 3 and 4 are the two official samples with their questions typed out, so the official papers show the same wording.
  const twin = { 3: 0, 4: 1 }[group.number]; if (twin !== undefined) await official(twin, structuredClone(parts));
  await add({ id: `jahshan-listening-${group.number}`, k: 'test', s: 'listening', set: 'jahshan', title: `Jahshan Listening ${group.title.replace(/^(\d+)\s*-\s*/, '$1: ')}`, audio: 1 }, { parts });
}

/* Writing and Speaking cards that already have a model answer */
const texts = new Map();
const textOf = async file => { if (!texts.has(file.textPath)) texts.set(file.textPath, await json(`public/${file.textPath}`).then(d => d.pages?.length ? d.pages : d.text && file.format !== 'zip' ? [{ number: 1, text: d.text }] : [], () => [])); return texts.get(file.textPath); };
const models = await json('public/material-practice/model-answers.json'), forTest = Object.fromEntries(Object.entries(models.byTest).flatMap(([test, ids]) => ids.map(id => [id, test])));
const usedIn = {}; for (const [sha, ids] of Object.entries(models.bySha)) for (const id of ids) (usedIn[id] ??= []).push(sha);
const letters = [], cards = [];
for (const a of Object.values(models.answers)) {
  const test = forTest[a.id], [origin, number] = (test ?? '').split(':');
  let text = '', original = '';
  if (test) { const e = benchmark.entries.find(e => e.id === number), file = origin === 'benchmark' ? e.textPath : `official-exam-text/sample-${number}-writing.json`; text = (await json(`public/${file}`)).pages.map(p => p.text).join('\n\n'); original = e ? `${e.assetPath}#page=${e.startPage}` : `official-exam-papers/sample-${number}-writing.pdf`; }
  else for (const [sha, on] of Object.entries(a.pages ?? Object.fromEntries((usedIn[a.id] ?? []).map(sha => [sha, null]))).sort(([x], [y]) => (y === a.file) - (x === a.file))) {
    const file = files.get(sha); if (!file) continue; const wanted = on === null ? (await textOf(file)).slice(0, 6).map(p => p.number) : [on].flat(), printed = (await textOf(file)).filter(p => wanted.includes(p.number)).map(p => p.text).join('\n\n').trim();
    original ||= `${file.assetPath}${file.format === 'pdf' ? `#page=${wanted[0] ?? 1}` : ''}`; if (printed.length > text.length && printed.length > 200) { text = printed; original = `${file.assetPath}${file.format === 'pdf' ? `#page=${wanted[0] ?? 1}` : ''}`; if (text.length > 600) break; }
  }
  const base = { id: a.id, title: a.title, src: a.source, original }, set = origin === 'benchmark' ? 'benchmark' : origin === 'official' ? 'official' : 'cards';
  if (a.kind === 'letter') { letters.push({ ...base, notes: clean(text), model: a.letter.join('\n\n'), say: a.phrases, kept: a.kept, left: a.left, need: [], skip: [] }); index.push({ id: a.id, k: 'letter', s: 'writing', set, title: test ? `${origin === 'official' ? 'Official OET Writing' : 'Benchmark Writing'} ${number.replace(/\D/g, '')}: ${a.title}` : a.title }); }
  else { cards.push({ ...base, card: clean(text), points: [], keys: [], say: a.phrases, turns: a.turns.map(t => [t.role === 'doctor' ? 0 : 1, t.text]) }); index.push({ id: a.id, k: 'card', s: 'speaking', set, title: a.title }); }
}
for (const i of [1, 2]) {
  const card = await json(`public/official-exam-text/sample-${i}-speaking-candidate.json`), title = `Official OET Speaking sample ${i}`;
  cards.push({ id: `official-speaking-${i}`, title, src: 'Official OET sample test, Medicine', original: `official-exam-papers/sample-${i}-speaking-candidate.pdf`, card: card.text.split('\n').map(x => x.trim()).join('\n').replace(/\n{3,}/g, '\n\n'), points: [], keys: [], say: [], turns: [] });
  index.push({ id: `official-speaking-${i}`, k: 'card', s: 'speaking', set: 'official', title });
}
/* Writing papers and role-play cards in the supplied files that have no model answer */
// Some files draw their bullets with a symbol font, which has no meaning outside that font.
const paperText = text => clean(text.replace(/[\uE000-\uF8FF\u007F\u082E\u085B]|(?![\t\n\r])[\u0000-\u001F]/g, '•'));
const readable = await Promise.all([...files.values()].filter(f => f.textPath).map(async file => ({ file, pages: (await textOf(file)).map(p => ({ ...p, text: unshift(p.text) })) })));
const more = (kind, list, shape) => {
  // Medicine first, because the game is for doctors.
  const order = job => ['Medicine', '', 'Nursing'].indexOf(job) + 1 || 9, used = new Map();
  for (const [x] of list.map((x, i) => [x, i]).sort(([a, i], [b, j]) => order(a.job) - order(b.job) || i - j)) {
    const name = x.file.filename.replace(/\.\w{2,4}$/, '').replace(/[_\s]+/g, ' ').trim(), page = `more-${x.file.sha256.slice(0, 12)}-${x.page}`, again = used.get(page) ?? 0, id = again ? `${page}-${again + 1}` : page; used.set(page, again + 1);
    const item = { id, src: name, original: `${x.file.assetPath}${x.file.format === 'pdf' ? `#page=${x.at ?? x.page}` : ''}`, ...(x.job ? { job: x.job } : {}), ...shape(x, name) };
    (kind === 'letter' ? letters : cards).push(item); index.push({ id, k: kind, s: kind === 'letter' ? 'writing' : 'speaking', set: 'more', title: item.title, from: name, ...(x.job ? { job: x.job } : {}), ...(x.side === 'patient' ? { side: 'patient' } : {}) });
  }
};
const modelLetters = letters.length, modelCards = cards.length;
more('letter', writingPapers(readable, letters), (x, name) => ({ title: x.to ? `Letter to ${x.to}` : name, notes: paperText(x.text), model: '', say: [], need: [], skip: [] }));
more('card', rolePlays(readable, cards), x => ({ title: x.title, card: paperText(x.text), ...(x.patient ? { patient: paperText(x.patient) } : {}), ...(x.side === 'patient' ? { side: 'patient' } : {}), points: [], keys: [], say: [], turns: [] }));
// One supplied booklet prints its own answers at the back, so they are shown under the model for comparison.
const PRINTED = { 3: 24, 4: 25, 7: 26, 8: 27, 10: 28, 12: 29, 14: 30, 16: 31, 19: 32, 20: 33, 22: 34 }, booklet = readable.find(f => f.file.filename.startsWith('OET-Writing for all professions') && f.pages.length === 34);
for (const x of letters) { const at = booklet && x.id.startsWith(`more-${booklet.file.sha256.slice(0, 12)}-`) && PRINTED[x.id.split('-')[2]]; if (at) x.printed = paperText(booklet.pages[at - 1].text.replace(/^.*(?:ANSWERS|OET) – [^\n]*\n/, '').replace(/\n[^\n]*CANDIDATE INFORMATION[^\n]*/g, '')).replace(/[ \t]{2,}/g, '  '); }
/* Model answers written for the papers that came without one: game/models/*.json, by paper id */
const ours = {}; for (const name of (await fs.readdir('game/models')).filter(n => n.endsWith('.json') && n !== 'game-cards.json')) for (const [id, m] of Object.entries(await json(`game/models/${name}`))) { if (ours[id]) throw Error(`${id} has two model answers.`); ours[id] = m; }
let written = 0; const listed = new Map(index.map(x => [x.id, x]));
for (const x of [...letters, ...cards]) { const m = ours[x.id]; if (m && !x.model && !x.turns?.length) { delete ours[x.id]; if (m.why) x.why = m.why; else { if (m.letter) x.model = m.letter; else x.turns = m.turns; x.say = m.say ?? []; x.mine = 1; written++; } } if (x.model || x.turns?.length) listed.get(x.id).model = x.mine ? 2 : 1; }
if (Object.keys(ours).length) console.log(`Model answers whose paper was not found: ${Object.keys(ours).join(', ')}`);
console.log(`${written} model answers written for this game added; ${[...letters, ...cards].filter(x => !x.model && !x.turns?.length).length} papers have none.`);
await fs.writeFile(path.join(out, 'tests/letters.json'), JSON.stringify(letters));
// In the exam the doctor never sees the patient's card, so a print that holds both is separated here.
const byEye = readCards(await fs.readFile('scripts/game-cards.txt', 'utf8'));
for (const x of cards) {
  const eye = byEye.get(x.id), row = listed.get(x.id); byEye.delete(x.id); if (x.side === 'patient' && !eye?.D) { x.card = tidy(x.card); continue; }
  // The scan gave only the patient's side, and the clinician's was typed in from the page.
  if (x.side) { delete x.side; delete row.side; } if (eye?.D?.role === 'NURSE') x.job = row.job = 'Nursing';
  // A correction also finds its words where the print breaks the line between them.
  for (const [wrong, right] of eye?.fix ?? []) { const at = new RegExp(wrong.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'), 'g'), was = `${x.card}\n${x.patient ?? ''}`; x.card = x.card.replace(at, () => right); if (x.patient) x.patient = x.patient.replace(at, () => right); if (`${x.card}\n${x.patient ?? ''}` === was) throw Error(`${x.id} has no “${wrong}” to correct.`); }
  const two = !x.patient && splitCard(x.card); if (two) Object.assign(x, two);
  if (eye?.P) x.patient = cardText(eye.P, 'PATIENT'); else if (x.patient) x.patient = tidy(x.patient);
  if (eye?.D) { const role = { Physiotherapy: 'PHYSIOTHERAPIST', Nursing: 'NURSE', 'Occupational Therapy': 'OCCUPATIONAL THERAPIST' }[x.job] ?? 'DOCTOR'; x.card = cardText(eye.D, role); x.tasks = eye.D.tasks.map(t => t.replace(/(?<!etc|e\.g|i\.e)\.$/, '')); x.back = `${eye.D.setting}\n${eye.D.text}`; }
  else { x.card = tidy(x.card); x.tasks = tasksOf(x.card); const back = backgroundOf(x.card, x.tasks); if (back) x.back = back; }
}
// What only a scan prints.
const SCAN = /[©®¢«»¥|~\\\uE000-\uF8FF]|concem|retum/;
if (byEye.size) throw Error(`game-cards.txt names cards that do not exist: ${[...byEye.keys()].join(', ')}`);
{
  const own = cards.filter(x => x.side !== 'patient'), none = own.filter(x => !x.tasks.length || !x.back), both = own.filter(x => /role\s?-?player|answer the doctor|you are the patient|ask the doctor/i.test(x.card)), marks = own.filter(x => SCAN.test(`${x.card}${x.patient ?? ''}${x.back}${x.tasks?.join('')}`)), theirs = cards.filter(x => x.side);
  console.log(`${own.filter(x => x.patient).length} of ${own.length} role-plays keep the patient's card apart; ${none.length} have no tasks or background.`);
  // New study files arrive every day. One card that cannot be laid out waits outside the game (its file still opens); many mean a fault here.
  const aside = [...new Set([...none, ...both, ...marks, ...theirs])], why = aside.map(x => x.id).join(', '); if (aside.length > 12) throw Error(`Role-play cards were not separated: ${why}`);
  for (const x of aside) { cards.splice(cards.indexOf(x), 1); index.splice(index.indexOf(listed.get(x.id)), 1); }
  if (aside.length) console.log(`SET ASIDE, to be typed into scripts/game-cards.txt from the original page: ${why}`);
}
await fs.writeFile(path.join(out, 'tests/cards.json'), JSON.stringify(cards));

/* The learner's own OET and AMR files: every file with questions, minus copies of the tests above */
const own = new Set(benchmark.entries.map(e => e.sourceSha256)), byQuestions = new Map();
const skillOf = u => u.recordings.length || u.skills.includes('listening') && !u.skills.includes('reading') ? 'listening' : 'reading';
for (const [sha, about] of Object.entries((await json('public/material-practice/index.json')).files)) {
  // The mini mock's Part C has one readable question here and all three in game-extra-tests.mjs.
  if (own.has(sha) || !files.has(sha) || sha.startsWith('47a6498b')) continue;
  const sheet = await json(`public/${about.sheetPath}`), name = files.get(sha).filename, tests = sheet.units.filter(u => u.skills.some(x => x === 'reading' || x === 'listening') || u.questions.length);
  const found = new Map(); // what the sheet leaves out, by part
  for (const u of tests) {
    const doc = sheet.documents.find(d => d.sha256 === u.sourceSha256); if (!doc || !u.questions.length && !u.part) continue;
    const only = new Map((u.ranges ?? []).map(r => [r.page, r])), printed = (await textOf(doc)).filter(p => u.pages.includes(p.number) && !p.needsReview).map(p => ({ number: p.number, text: only.has(p.number) ? p.text.slice(only.get(p.number).start, only.get(p.number).end) : p.text }));
    const hears_ = printed.some(p => /\b(?:you(?:’|')?(?: wi)?ll hear|you hear|LISTENING (?:SUB|QUESTION|PART|TEST))/i.test(p.text)), kind = [doc.filename, name].map(x => /listening/i.test(x) ? 'listening' : /reading/i.test(x) ? 'reading' : '').find(Boolean);
    const skill = hears_ ? 'listening' : kind || (u.recordings.length || u.questions.some(q => q.number > 24) || !u.skills.includes('reading') ? 'listening' : 'reading');
    const more = complete(u, printed, skill);
    if (more.added.length) {
      // The same key that marks this part's other questions, if it agrees with them.
      const marked = u.questions.find(q => q.answer?.text), from = marked?.answer ?? (u.questions.length || u.answerSources.length !== 1 ? null : { source: u.answerSources[0] }), keyDoc = from && (sheet.documents.find(d => d.sha256 === from.source.sha256) ?? files.get(from.source.sha256));
      if (keyDoc) { const keyPages = (await textOf(keyDoc)).filter(p => !p.needsReview && (keyDoc.sha256 !== u.sourceSha256 || p.number === from.page)), look = readKey(keyPages.map(p => p.text).join('\n')), agrees = u.questions.every(q => !q.answer?.text || look(u.part ?? null, q.number) === q.answer.text);
        if (u.part && agrees && (marked || more.added.every(q => !q.choices.length || /^\(?[A-D]\b/i.test(look(u.part ?? null, q.number) ?? '')))) for (const q of more.added) { const text = look(u.part ?? null, q.number); if (text) q.answer = { text, source: from.source, page: from.page ?? 1 }; } }
    }
    found.set(u, more);
  }
  const units = sheet.units.filter(u => u.questions.length || found.get(u)?.added.length), old_ = units.flatMap(u => u.questions); if (!units.length) continue;
  const same = (old_.length ? old_ : units.flatMap(u => found.get(u).added)).map(q => q.prompt.slice(0, 60)).join('|'), score = old_.filter(q => q.answer?.text).length * 2 + (units.some(u => u.recordings.length) ? 1 : 0), old = byQuestions.get(same);
  if (!old || score > old.score) byQuestions.set(same, { sha, sheet, units, score, found });
}
/** Puts the added questions between the ones around them, and leaves the others where they were. */
const inOrder = (had, added) => { const out = [...had]; for (const q of [...added].sort((a, b) => a.number - b.number)) { let at = -1; for (const [i, [x]] of out.entries()) if (x.number < q.number && (at < 0 || x.number >= out[at][0].number)) at = i; out.splice(at + 1, 0, [q]); } return out; };
const original = (doc, page) => `${doc.assetPath}${doc.format === 'pdf' && page ? `#page=${page}` : ''}`, ownTests = [];
for (const { sha, sheet, units, found } of byQuestions.values()) {
  const docs = new Map(sheet.documents.map(d => [d.sha256, d])), pagesOf = async (source, numbers) => { const doc = docs.get(source) ?? files.get(source); return doc ? (await textOf(doc)).filter(p => numbers.includes(p.number) && p.text.trim()).map(p => ({ p: p.number, x: clean(p.text), u: original(doc, p.number) })) : []; };
  const parts = [];
  // Saved answers know a part by its place among the site's own parts, so parts added here get names of their own.
  let place = 0, extra = 0; const hears = [...new Set(units.flatMap(u => u.recordings))];
  for (const u of units) {
    const own_ = u.questions.length > 0, at = own_ ? place++ : `x${extra++}`, more = found.get(u);
    const left = []; for (const passage of u.passages ?? []) left.push(...await pagesOf(passage.sourceSha256, passage.pages));
    const key = u.questions.find(q => q.answer)?.answer ?? null, keyDoc = key?.source ?? u.answerSources[0];
    parts.push({ name: u.label || `Part ${parts.length + 1}`, m: String(at), ...(u.part ? { part: u.part } : {}), ...(u.notice ? { notice: u.notice } : {}), ...(left.length ? { left, ...(more?.missing.length ? { print: await pagesOf(u.sourceSha256, u.pages) } : {}) } : { print: await pagesOf(u.sourceSha256, u.pages) }),
      ...(u.recordings.length || !own_ && hears.length === 1 ? { ...(u.recordings.length ? {} : { guess: 1 }), sound: (u.recordings.length ? u.recordings : hears).map(id => sheet.documents.find(d => d.id === id || d.sha256 === id)).filter(Boolean).map(d => ({ u: d.assetPath, l: d.filename })) } : {}), ...(keyDoc?.assetPath ? { key: original(keyDoc, key?.page) } : {}),
      qs: inOrder(u.questions.map((q, i) => [q, `${at}-${i}`]), [...more?.added ?? [], ...(more?.missing ?? []).map(n => ({ number: n, gone: 1 }))]).map(([q, id]) => {
        if (q.gone) return { n: q.number, id: `${at}-n${q.number}`, gone: 1, q: 'This question could not be read from your file. Find it by its number on the printed page.', ...(u.part === 'B' || u.part === 'C' ? { o: ['A', 'B', 'C', ...(u.questions.some(x => x.choices.includes('D')) || more.added.some(x => x.choices.includes('D')) ? ['D'] : [])].map(x => [x, '']) } : {}) };
        const print = more?.better?.get(q) ?? q, about = { id: id ?? `${at}-n${q.number}`, ...(print.choices.length > 1 ? { o: print.choices } : {}) };
        // Part A of the exam has no printed choices. Elsewhere the sheet may have missed them.
        const read = question(q.number, print.text ?? print.prompt, about, u.part === 'A' ? ((print.text ?? print.prompt).match(/^\s*(?:@|©|\(?[A-D][).])\s*\S/gm)?.length ?? 0) >= 3 ? [4, 3] : null : u.part === 'B' ? [3, 4] : u.part ? skillOf(u) === 'listening' ? [3, 4] : [4, 3] : [5, 4, 3]);
        const got = print.options && !read.o?.every(x => x[1]) && !print.options.some(x => /^[A-H][.)]\s/.test(x)) ? { n: q.number, ...about, q: print.prompt, o: print.choices.map((x, i) => [x, print.options[i]]) } : read;
        const key_ = q.answer?.text && got.o ? answerLetter(q.answer.text, got.o) : {}, a = got.o ? key_.letter : q.answer?.text;
        return { ...got, ...(a ? { a } : {}), ...(q.answer?.text && !a && !key_.other ? { note: `Printed answer: ${q.answer.text}` } : {}) }; }) });
  }
  const skills = (units.some(u => u.questions.length) ? units.filter(u => u.questions.length) : units).flatMap(u => u.skills), sound_ = parts.some(p => p.sound?.length), order = sound_ ? ['listening', 'reading'] : ['reading', 'listening'];
  ownTests.push([{ id: `file-${sha.slice(0, 16)}`, k: 'test', s: order.sort((a, b) => skills.filter(x => x === b).length - skills.filter(x => x === a).length)[0], set: 'files', title: files.get(sha).filename.replace(/\.\w{2,4}$/, '').replace(/[_\s]+/g, ' ').trim(), ...(sound_ ? { audio: 1 } : {}) }, { paper: files.get(sha).assetPath, parts: keyParts(parts) }]);
}
ownTests.push(...await extraTests(start => [...files.values()].find(f => f.sha256.startsWith(start)), textOf));
const whole = copies.concat(ownTests.flatMap(([, t]) => t.parts)); let filled = 0;
// A copy that was completed first can complete the next one.
const ownParts = ownTests.flatMap(([, t]) => t.parts); ownParts.forEach(notesPart); for (let i = 0, got = 1; i < 3 && got; i++) filled += got = fromCopies(ownParts, whole);
for (const [, t] of ownTests) {
  const moved = t.parts.some((p, i) => p.m !== undefined && p.m !== String(i));
  for (const p of t.parts) { const gone = p.qs.filter(q => q.gone).length; if (gone) p.gone = gone; else if (p.left) delete p.print; if (!moved) delete p.m; for (const q of p.qs) { delete q.gone; delete q.copy; } }
}
console.log(`${filled} questions completed from other copies of the same paper.`);
const share = ([, t]) => { const qs = t.parts.flatMap(p => p.qs); return qs.filter(q => q.a).length / qs.length; };
for (const [entry, test] of ownTests.sort((a, b) => share(b) - share(a) || a[0].title.localeCompare(b[0].title, 'en', { numeric: true }))) await add(entry, test);

for (const [i, p] of packs.entries()) await fs.writeFile(path.join(out, `tests/pack-${i + 1}.json`), JSON.stringify(p.tests));
await fs.writeFile(path.join(out, 'tests/index.json'), JSON.stringify(index));
/* The recently added list, with a way into the test made from each file */
const tested = new Set(index.map(x => x.id)), skillNames = ['listening', 'reading', 'writing', 'speaking'];
const recent = (await json('public/recent-materials.json')).files.map(f => { const test = `file-${f.sha256.slice(0, 16)}`; return { id: f.id, name: f.filename, t: f.addedAt.slice(0, 10), fmt: f.format, s: f.skills.filter(x => skillNames.includes(x)), from: [...new Set(f.sources.map(x => x.kind))], at: Date.parse(f.addedAt), ...(tested.has(test) ? { test } : {}) }; }).sort((a, b) => b.at - a.at || a.name.localeCompare(b.name)).map(({ at, ...x }) => (void at, x));
await fs.writeFile(path.join(out, 'tests/recent.json'), JSON.stringify(recent));
const count = {}; for (const x of index) count[`${x.set} ${x.k} ${x.s}`] = (count[`${x.set} ${x.k} ${x.s}`] ?? 0) + 1;
if ((count['benchmark test listening'] ?? 0) < 20 || (count['benchmark test reading'] ?? 0) < 20 || (count['jahshan test reading'] ?? 0) < 26 || (count['jahshan test listening'] ?? 0) < 25 || modelLetters < 150 || modelCards < 120 || letters.length - modelLetters < 100 || cards.length - modelCards < 80 || new Set(index.map(x => x.id)).size !== index.length) throw Error(`The game is missing tests: ${JSON.stringify(count)}`);
console.log(`Hospital Shift game prepared: ${index.length} full tests and cards.`, JSON.stringify(count));
