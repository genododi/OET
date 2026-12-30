// The timed transcript of every recording the game uses, and the second where each part starts in it.
// The transcripts and the way part starts are found are the site's own (RecordingTranscriptPlayer).
import fs from 'node:fs/promises';
import path from 'node:path';
import { runnerImport } from 'vite';

const json = async file => JSON.parse(await fs.readFile(file, 'utf8'));

/* Checked by hand, by the start of the recording's sha256. Seconds, or null where the recording does not hold that extract. */
const CHECKED = {
  // Listening Test 7, two copies: the transcript lost the announcement, which follows the pause after Part A.
  '1ac122a4': { B: 602 }, '913aaa72': { B: 602 },
  // Listening Test 14: the other copy's transcript has it.
  '9d694993': { C: 1217.7 },
  // Two extracts in one recording: where the second one is introduced.
  '6f8a53c8': { 'Extract 2': 225.8 }, '0aace8b3': { 'Extract 2': 272.6 }, '2f16bcee': { 'Extract 2': 237.2 }, '1fbb835d': { 'Extract 2': 231.9 }, '05f04183': { 'Extract 2': 215.6 }, 'ffad2136': { 'Extract 2': 313.6 }, '144aeb7b': { 'Extract 2': 307 },
  '8fa11952': { 'Extract 2': 292.6 }, '5b10e270': { 'Extract 2': 430.5 }, '0a95309c': { 'Extract 2': 448 }, 'd9e4400d': { 'Extract 2': 424 }, 'b35c92f6': { 'Extract 2': 370.3 }, '0347417a': { 'Extract 2': 447.5 },
  // One extract only, although the paper has two.
  'cadc3b43': { 'Extract 2': null }, 'c5a67e24': { 'Extract 1': null, 'Extract 2': 0 },
};

/** @param files every supplied file, by sha256 */
export async function transcripts(files) {
  const { module: site } = await runnerImport(path.resolve('src/lib/listeningKeywords.ts'), { configFile: false, logLevel: 'error' });
  const unheard = new Set(), from = new Map(), jahshan = await json('src/data/jahshanCollection.json'), read = new Map();
  for (const f of files.values()) if (f.assetPath) from.set(f.assetPath, { file: `material-practice/transcripts/${f.sha256}`, sha: f.sha256, name: f.filename });
  for (const e of (await json('src/data/benchmarkCollection.json')).entries) if (e.audio) from.set(e.audio.url, { file: `benchmark/transcripts/${e.id}`, sha: e.audio.sha256, name: e.title });
  for (const t of (await json('src/data/jahshanListeningAudio.json')).tracks) from.set(t.path, { file: `jahshan-transcripts/${t.id}`, sha: t.sourceSha256, name: jahshan.files.find(f => f.id === t.id)?.name ?? '' });
  // The two official samples were joined from three recordings that each have a transcript.
  for (const t of (await json('src/data/realListeningAudio.generated.json')).tests) from.set(t.audioPath.replace(/^\//, ''), { joined: t.parts });

  const load = async ({ file, sha }) => { const d = await json(`public/${file}.json`); if (d.sourceSha256 !== sha) throw Error(`${file}.json belongs to another recording.`); return d; };
  const lines = (d, plus = 0) => d.segments.map(s => [+(s.start + plus).toFixed(2), s.text.trim(), ...(s.reviewTerms?.length ? [s.reviewTerms.join(', ')] : [])]);
  async function make(u) {
    const about = from.get(u); if (!about) return null;
    let s = [], starts = {}, medical = false;
    if (about.joined) {
      let plus = 0;
      for (const p of about.joined) { const d = await load({ file: `jahshan-transcripts/${jahshan.files.find(f => f.sha256 === p.sha256).id}`, sha: p.sha256 }); s.push(...lines(d, plus)); medical ||= !!d.recognitionProfile; starts[p.part] = plus; plus += p.durationSeconds; }
    } else {
      const d = await load(about).catch(e => { if (e.code === 'ENOENT') return null; throw e; }); if (!d) return null;
      s = lines(d); medical = !!d.recognitionProfile; starts = { ...site.detectListeningPartStarts(d.segments, about.name), ...CHECKED[about.sha.slice(0, 8)] };
      // A recording of one part starts at its beginning, even when the part is named a little later.
      if (Object.entries(starts).filter(([k, at]) => k.length === 1 && at > 0).length < 2) starts = { ...starts, A: 0, B: 0, C: 0 };
    }
    return { said: { s, w: site.extractListeningKeywords(s.map(x => x[1]).join(' ')), ...(medical ? { m: 1 } : {}) }, starts };
  }
  /** Adds the transcripts to a test, and to each part the second where it starts in each of its recordings. */
  return async function addTranscripts(test) {
    const said = [], at = new Map();
    // A part restored by game-questions.mjs keeps the paper's recording only if that part is heard in it.
    for (const p of test.parts) if (p.guess) { delete p.guess; const s = p.sound[0]; if (!read.has(s.u)) read.set(s.u, await make(s.u)); if (!(read.get(s.u)?.starts[p.part] > 0)) delete p.sound; }
    for (const s of [...(test.sound || []), ...test.parts.flatMap(p => p.sound || [])]) {
      if (!read.has(s.u)) read.set(s.u, await make(s.u)); const got = read.get(s.u); if (!got) continue;
      if (!at.has(s.u)) { at.set(s.u, said.length); said.push(got.said); } s.t = at.get(s.u);
    }
    if (!said.length) return;
    test.said = said;
    for (const p of test.parts) {
      const sounds = p.sound?.length ? p.sound : test.sound || [], extract = /Extract \d/.exec(p.name)?.[0];
      if (sounds.length) p.at = sounds.map(s => { if (!read.get(s.u)) return undefined; const starts = read.get(s.u)?.starts ?? {}, found = extract in starts ? starts[extract] : starts[p.part ?? 'A']; if (found === undefined) { unheard.add(`${p.name} in ${s.l}`); if (unheard.size > 12) throw Error(`No start for ${[...unheard].join('; ')}`); console.log(`NO START, to be added to CHECKED in scripts/game-transcripts.mjs: ${p.name} in ${s.l} (${s.a})`); p.notice = [p.notice, 'The start of this part was not found in the recording, so it plays from the beginning.'].filter(Boolean).join(' '); return 0; } return found && +found.toFixed(1); });
      if (p.at?.[0] === null) p.notice = [p.notice, `Your files hold no recording of ${extract}. The one above is the other extract.`].filter(Boolean).join(' ');
    }
  };
}
