// Turns the shared USMLE collection (public/usmle-library/index.json, 39 MB) into files the game can load a little
// at a time: one short list for the filters, one word file for searching, and packs of full questions.
// The packs stay outside game/data so that the offline copy of the site does not fetch all of them.
import fs from 'node:fs/promises';
import path from 'node:path';
import { runnerImport } from 'vite';

const PACK = 40, sha = /([a-f0-9]{64})\.(?:webp|pdf)$/;
const short = (text, max) => { const line = text.replace(/\s+/g, ' ').trim(); return line.length > max ? `${line.slice(0, max).replace(/\s+\S*$/, '')}…` : line; };
/** 'p' marks a page kept in this library and 's' one in the shared folder, because their addresses differ. */
const picture = url => `${url.startsWith('usmle-library/') ? 'p' : 's'}${sha.exec(url)[1]}`;

export async function usmleLibrary(out) {
  const library = JSON.parse(await fs.readFile('public/usmle-library/index.json', 'utf8')), folder = path.join(out, 'usmle');
  if (library.version !== 1) throw Error('The USMLE library has a version the game does not know.');
  await fs.rm(folder, { recursive: true, force: true }); await fs.mkdir(folder, { recursive: true });
  const questions = library.questions.filter(q => q.publicSharing).map((q, i) => [q, i]).sort(([a, i], [b, j]) => (b.productionYear ?? 0) - (a.productionYear ?? 0) || i - j).map(([q]) => q);
  const names = () => { const all = []; return { all, at: value => { if (value == null) return -1; const i = all.indexOf(value); return i < 0 ? all.push(value) - 1 : i; } }; };
  const sources = [], sourceAt = new Map(), subjects = names(), topics = names(), kinds = names();
  const rows = [], words = []; let pack = [], count = 0;
  const close = async () => { if (pack.length) await fs.writeFile(path.join(folder, `${count++}.json`), JSON.stringify(pack)); pack = []; };
  for (const q of questions) {
    if (!sourceAt.has(q.sourceId)) { sourceAt.set(q.sourceId, sources.length); sources.push(q.sourceName); }
    const id = q.id.replace(/^private-usmle-/, ''), right = q.options.flatMap((o, i) => o.correct ? [i] : []), scored = !q.reviewOnly && !!q.key && right.length === 1;
    if (!/^[a-f0-9]{24}$/.test(id) || q.options.some((o, i) => o.id !== String.fromCharCode(65 + i))) throw Error(`USMLE question ${q.id} has a shape the game does not know.`);
    // id, pack, step, topic, subject, year, source, can be scored, has pictures, block, number, first words
    rows.push([id, count, { step1: 1, step2: 2, step3: 3 }[q.step] ?? 0, topics.at(q.discipline), subjects.at(q.subject || null), q.productionYear ?? 0, sourceAt.get(q.sourceId), scored ? 1 : 0, q.questionImages?.length ? 1 : 0, q.block ?? 0, q.number ?? 0, short(q.prompt, 130)]);
    words.push(q.prompt.replace(/\s+/g, ' ').toLowerCase());
    const original = q.originalAsset && sha.exec(q.originalAsset)?.[1];
    pack.push({ i: id, q: q.prompt, o: q.options.map(o => o.label), ...(scored ? { a: right[0] } : {}), ...(q.key ? { k: q.key } : {}), w: q.explanation ?? '',
      ...(q.questionImages?.length ? { m: q.questionImages.map(picture) } : {}), ...(q.answerImages?.length ? { n: q.answerImages.map(picture) } : {}),
      c: kinds.at(q.classification), ...(q.sourceNote ? { t: q.sourceNote } : {}), ...(q.yearEvidence?.length ? { y: q.yearEvidence } : {}), ...(original ? { f: original, g: [q.questionPages?.[0] ?? 1, q.answerPages?.[0] ?? 0] } : {}),
      ...(q.unverifiedAnswerHint ? { h: q.unverifiedAnswerHint } : {}), ...(q.answerProvenance ? { v: q.answerProvenance } : {}), ...(q.sourceKeyReference ? { r: 1 } : {}),
      ...(q.sourceOrigin ? { by: `${q.sourceOrigin === 'generated' ? 'Generated practice from the source publisher' : 'Source-authored practice'}. ${q.sourceAttribution ?? ''}. ${q.sourceLicense ?? ''}`, ...(q.sourceUrl?.startsWith('https://') ? { url: q.sourceUrl } : {}) } : {}) });
    if (pack.length === PACK) await close();
  }
  await close();
  const files = library.resources.filter(r => r.publicSharing).map(r => ({ n: r.name, k: r.kind, q: r.questions ?? r.expectedQuestions ?? 0, p: r.pageCount ?? 0, y: r.productionYear ?? 0, mb: Math.round((r.size ?? 0) / 1e5) / 10, s: sourceAt.get(r.id) ?? sourceAt.get(r.sha256) ?? -1, ...(r.asset ? { f: sha.exec(r.asset)[1] } : {}) })).sort((a, b) => b.y - a.y || a.n.localeCompare(b.n, 'en', { numeric: true }));
  const { usmleDisciplines } = (await runnerImport('./src/data/usmleDisciplines.ts')).module;
  await fs.writeFile(path.join(folder, 'list.json'), JSON.stringify({ labels: Object.fromEntries(usmleDisciplines.map(d => [d.id, d.label])), sources, subjects: subjects.all, topics: topics.all, kinds: kinds.all, files, notes: library.warnings, rows }));
  await fs.writeFile(path.join(folder, 'words.json'), JSON.stringify(words));
  const scored = rows.filter(r => r[7]).length;
  if (rows.length < 6500 || scored < 3500) throw Error(`The game is missing USMLE questions: ${rows.length}, ${scored} scored.`);
  console.log(`USMLE library prepared: ${rows.length} questions in ${count} packs, ${scored} scored, ${files.length} files.`);
}
if (process.argv[1]?.endsWith('game-usmle.mjs')) await usmleLibrary(process.argv[2]);
