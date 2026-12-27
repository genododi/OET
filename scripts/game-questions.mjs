// Finds the questions of a printed Reading or Listening paper that the site's reader left out.
// The reader keeps a numbered line only when it opens like a question ("Which", "According to"…),
// so stems such as "Sandra believes that…" are missing from its sheets. Here a numbered line counts
// when it stands in the right order between the questions around it.
const BLOCK = /^(?:PART\s*[-:]?\s*[ABC]\b|Text\s*(?:[A-D1-4]\b)|Extract\s*(?:\d|one|two)|Questions?\s*\d+\s*(?:[-–—]|to)\s*\d|Now (?:look|turn|read)|You (?:hear|now have|will hear)|In this part of|For (?:each|questions)|Answer (?:each|all)|Complete (?:each|the)|That is the end|END OF|This is the end|SAMPLE$|\[CANDIDATE|Page\s+\d|www\.|©|Turn over|OET\b.{0,40}(?:Sample|Test)|Answer\s*Key)/i;
const START = /^(?:Question\s+|Q\.?\s*)?\(?(\d{1,2})(?:\s*[.,):]+\s*|\s*[-–]\s+|\s+|(?=_{2,}))(.*)$/i, ALONE = /^(?:Question\s+|Q\.?\s*)?\(?(\d{1,2})\s*[.):-]?$/i;
// Buttons and labels from screenshots of an online test.
const SCREEN = /^(?:Not yet answered|Marked out of.*|.{0,6}Flag question|Information|Select one:|Question text|Not answered|Mark [\d.]+ out of.*)$/i;
// Circled choice letters become "A.", and invisible characters go.
const tidy = text => text.replace(/[\u200b-\u200f\ufeff]/g, '').replace(/\u00a0/g, ' ').replace(/[Ⓐ-Ⓓ]/g, x => `${String.fromCharCode(x.charCodeAt(0) - 0x24b6 + 65)}. `).replace(/[ⓐ-ⓓ]/g, x => `${String.fromCharCode(x.charCodeAt(0) - 0x24d0 + 65)}. `);
// Some papers print the answer straight after the question.
const GIVEN = /\s*\b(?:Correct\s+)?Ans(?:wer)?\s*(?:is\s*)?[:=]\s*(?:[-–_. ]*\(?[A-D]\)?[-–_. ]*$|[-–]{3,}.*$|[A-D]\b.*$)/gim;
const plain = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '');
/** The question numbers a part should hold: the exam's own, or the paper's when it counts from 1 again. */
export function range(skill, part, numbers, extract) {
  const lo = Math.min(...numbers), hi = Math.max(...numbers), exam = skill === 'listening' ? { A: [1, 24], B: [25, 30], C: [31, 42] }[part] : { A: [1, 20], B: [1, 6], C: [7, 22] }[part];
  if (!numbers.length) return extract ? undefined : exam;
  if (!part || extract) return [lo <= 3 ? 1 : lo, hi];
  const inside = numbers.filter(n => n >= exam[0] && n <= exam[1]).length;
  if (inside < numbers.length || skill === 'listening' && part === 'A' && hi <= 12) return [lo <= 6 ? 1 : lo, hi <= 6 ? 6 : hi <= 12 && skill === 'listening' ? 12 : hi];
  return exam;
}
/** Numbers the paper surely has: the ones between questions, and the rest of the part when most of it is there. */
function surely(have, lo, hi) {
  const got = have.filter(n => n >= lo && n <= hi), most = got.length > (hi - lo + 1) / 2, from = most ? lo : Math.min(...got), to = most ? hi : Math.max(...got), out = [];
  for (let n = from; n <= to; n++) if (!have.includes(n)) out.push(n); return out.length > got.length ? [] : out;
}
/** Reads one part. `pages` is [{number, text}], `had` the site's own questions. Returns the questions in printed order: { n, had } or { n, text, page }. */
export function wholePart(pages, had, span, notes) {
  const lines = []; for (const p of pages) for (const raw of tidy(p.text).split('\n')) lines.push({ t: raw.trim(), page: p.number });
  // Where the questions we already have stand on the page.
  let from = 0; const marks = [];
  for (const q of had) {
    const first = plain(q.prompt).slice(0, 24); let at = -1;
    for (let i = from; i < lines.length && at < 0; i++) { const m = START.exec(lines[i].t); if (m && +m[1] === q.number && (plain(m[2]).slice(0, 12) === first.slice(0, 12) || first.startsWith(plain(m[2]).slice(0, 12)) && plain(m[2]).length > 3)) at = i; else if (ALONE.exec(lines[i].t)?.[1] === String(q.number) && plain(lines.slice(i + 1, i + 9).map(x => x.t).join('')).startsWith(first.slice(0, 12))) at = i; else if (lines[i].t.includes(`(${q.number})`) && q.kind === 'blank') at = i; }
    if (at >= 0) from = at; marks.push({ n: q.number, at, had: q });
  }
  const known = marks.filter(m => m.at >= 0), [lo, hi] = span ?? [1, 0], numbers = new Set(had.map(q => q.number)), found = [];
  // Notes leave the gap after "(4)" as dots, a line or plain white space.
  const gapAt = (n, line) => new RegExp(notes ? `\\(${n}\\)|(?:^|\\s)${n}\\)(?=\\s{3,}|\\s*$|\\s*[_.…]{2,})|\\(${n}\\s*_{2,}` : `\\(${n}\\)\\s*(?:[_.…·]{2,}|$)`).test(line);
  const look = (n, start, end) => {
    const hits = [];
    for (let i = start; i < end; i++) {
      const line = lines[i].t, m = START.exec(line), alone = ALONE.exec(line);
      if (gapAt(n, line)) { hits.push({ i, text: line, gap: 1, score: 3 }); continue; }
      const text = m && +m[1] === n ? m[2].replace(new RegExp(`^${n}\\s+(?=[A-Z])`), '') : alone && +alone[1] === n ? '' : null; if (text === null) continue;
      if (/^(?:[-–—]\s*\d|\d|%|\||mg\b|ml\b|kg\b|cm\b|mm\b|years?\b|months?\b|weeks?\b|days?\b|hours?\b|minutes?\b|per ?cent|million|patients\b|to \d|of \d)/i.test(text) || text && !/[a-z]{2}|_{2,}|\.{3,}/i.test(text)) continue;
      const next = lines.slice(i + 1, i + 30).map(x => x.t), stop = next.findIndex(x => START.exec(x)?.[1] === String(n + 1) || BLOCK.test(x)), body = next.slice(0, stop < 0 ? 14 : stop);
      const letters = new Set(body.map(x => /^\(?([A-Da-d])[).:]?\)?\s+\S/.exec(x)?.[1].toUpperCase()).filter(Boolean)).size;
      hits.push({ i, text, score: (letters >= 3 ? 3 : 0) + (/[?:_]|\.{3}|answer/i.test(text + (body[0] ?? '')) ? 1 : 0) + (next.some(x => START.exec(x)?.[1] === String(n + 1)) || n === hi ? 1 : 0) + (/^[A-Z“"'‘_]/.test(text) ? 1 : 0) });
    }
    return hits;
  };
  for (let n = lo; n <= hi; n++) {
    if (numbers.has(n)) continue;
    const before = [...known, ...found].filter(m => m.n < n && m.n >= lo).sort((a, b) => b.n - a.n)[0], after = known.filter(m => m.n > n && m.n <= hi && m.at > (before?.at ?? -1)).sort((a, b) => a.n - b.n)[0];
    let hits = look(n, before ? before.at + (notes ? 0 : 1) : 0, after ? after.at + (notes ? 1 : 0) : lines.length);
    // Columns can put the parts of a page out of order. Then only one clear place in the whole part will do.
    if (!hits.length) { hits = look(n, 0, lines.length).filter(h => h.score >= 3); if (hits.length > 1) hits = []; }
    if (hits.length) { const best = hits.reduce((a, b) => b.score > a.score ? b : a); found.push({ n, at: best.i, gap: best.gap, first: best.text, score: best.score }); }
  }
  // A lone number in a passage is not a paper: new questions need company or a clear shape.
  const sure = found.filter(f => f.score >= 2 || known.length >= 2 && f.score >= 1);
  const all = [...known, ...sure].sort((a, b) => a.at - b.at || a.n - b.n);
  for (const m of all) {
    if (m.gap) { const line = lines[m.at].t.replace(/\s*(\(?\d{1,2}\))\s*(?:[_.…·]\s*){0,}/g, ' $1 ______ ').trim(), above = lines.slice(0, m.at).findLast(x => x.t)?.t ?? ''; m.text = line.length < 55 && above.length > 2 && !/\(\d+\)/.test(above) && !BLOCK.test(above) ? `${above}\n${line}` : line; m.page = lines[m.at].page; continue; }
    const end = all.find(x => x.at > m.at)?.at ?? lines.length, out = [m.had ? (START.exec(lines[m.at].t)?.[2] ?? '') : m.first];
    for (let i = m.at + 1; i < end; i++) { if (BLOCK.test(lines[i].t)) break; out.push(lines[i].t); }
    m.text = out.filter(x => !SCREEN.test(x)).map(x => x.replace(/^\(?([A-Da-d])(?:\.\)|[.)])\s+/, (_, x) => `${x.toUpperCase()}. `)).join('\n').replace(GIVEN, '').replace(/\n{3,}/g, '\n\n').trim(); m.page = lines[m.at].page;
  }
  return { all, lost: marks.filter(m => m.at < 0).map(m => m.had), missing: surely([...numbers, ...sure.map(f => f.n)], lo, hi) };
}

const lettered = text => new Set([...text.matchAll(/^[ \t]*\(?([A-D])(?:[).:]|[ \t])[ \t.]*\S/gm)].map(m => m[1]));
/** Printed choices that have no letters: the first short paragraphs, or lines, under the question. */
function unlettered(text, want) {
  const [first, ...rest] = text.split('\n'); let stem = first, body = rest.join('\n');
  // The question itself may wrap.
  const wrap = /^([^\n]+)\n/.exec(body); if (wrap && !/[?:;.…]$/.test(stem.trim()) && /^[a-z]/.test(wrap[1])) { stem += ` ${wrap[1]}`; body = body.slice(wrap[0].length); }
  const paras = body.split(/\n\s*\n/).map(x => x.replace(/\s+/g, ' ').replace(/^\s*(?:[@©®○●•◦▪□☐]\)?|\(?[@©®]\))\s*/, '').trim()).filter(Boolean);
  // Without space between them, each choice is one line.
  const rows = body.split('\n').map(x => x.replace(/^\s*(?:[@©®○●•◦▪□☐]\)?|\(?[@©®]\))\s*/, '').trim()).filter(Boolean); if (paras.length < want && rows.length === want && rows.every(x => /^[A-Z(]/.test(x))) paras.splice(0, paras.length, ...rows);
  const got = paras.slice(0, want);
  if (got.length < want || got.some(x => x.length > 170 || x.length < 3 || /_{3}|^\W+$/.test(x))) return null;
  return { q: [stem.trim(), ...(paras.length > want ? ['', paras.slice(want).join('\n\n')] : [])].join('\n'), o: got };
}
/** What the site's sheet leaves out of one part, in the sheet's own shape, plus the numbers that cannot be read at all. */
export function complete(unit, pages, skill) {
  const had = unit.questions, numbers = had.map(q => q.number), span = range(skill, unit.part, numbers, unit.ranges?.length > 0);
  if (!span || !pages.length || new Set(numbers).size !== numbers.length) return { added: [], missing: [], had: new Map() };
  const { all, missing } = wholePart(pages, had, span, unit.part === 'A' && skill === 'listening'), want = unit.part === 'B' || unit.part === 'C' && skill === 'listening' ? 3 : 4, whole = pages.map(p => p.text).join('\n');
  const shape = (n, text) => {
    const letters = lettered(text); if (letters.size >= 3) return { prompt: text, choices: ['A', 'B', 'C', 'D'].slice(0, letters.has('D') ? 4 : 3) };
    if (unit.part === 'A') return { prompt: text, choices: skill === 'reading' && n <= 7 && /which text|information (?:comes|about)|In which text/i.test(whole) ? ['A', 'B', 'C', 'D'] : [] };
    const lines = unit.part && unlettered(text, want); return lines ? { prompt: lines.q, choices: ['A', 'B', 'C', 'D'].slice(0, want), options: lines.o, text } : { prompt: text, choices: [] };
  };
  let added = all.filter(x => !x.had && x.text.replace(/[\W_]/g, '').length > 3).map(x => ({ number: x.n, sourcePage: x.page, kind: x.gap ? 'blank' : 'question', ...(x.gap ? { prompt: x.text, choices: [] } : shape(x.n, x.text)) }));
  // An answer sheet has numbers too, but no questions.
  const real = q => q.choices.length || /[?_]|\.{4}|…/.test(q.prompt) || q.kind === 'blank' || q.prompt.length > 60;
  if (!had.length && (added.length < 3 || added.filter(real).length < added.length * .7 || unit.part !== 'A' && added.filter(q => q.choices.length).length < added.length * .6)) added = [];
  // Questions the site shows without their choices, where the print has them.
  const better = new Map(); if (unit.part && unit.part !== 'A') for (const x of all) if (x.had && !x.had.choices.length && x.had.kind === 'question') { const s = shape(x.n, x.text); if (s.options) better.set(x.had, s); }
  return { added, missing: unit.part && (had.length || added.length) ? missing : [], better };
}
/** The site's own way of reading a printed key (parse_key in build-material-practice.py). */
export function readKey(text) {
  const found = new Map(), unsure = new Set(); let part = null, previous = null;
  const accept = (n, value) => { const k = `${part}|${n}`; if (found.has(k) && found.get(k) !== value) unsure.add(k); found.set(k, value); };
  for (const line of text.replace(/\u00a0/g, ' ').split('\n').map(x => x.trim()).filter(Boolean)) {
    const marker = /\bPart\s+([ABC])\b/i.exec(line); if (marker) part = marker[1].toUpperCase();
    const pairs = [...line.matchAll(/(?<!\d)(\d{1,2})[.):\s]+([A-Da-d])(?=\s|[,;]|$)/g)]; if (pairs.length > 1) { for (const p of pairs) accept(+p[1], p[2].toUpperCase()); continue; }
    const one = /^(\d{1,2})(?:[.):-]\s*|\s+)(.+?)\s*$/.exec(line);
    if (one && +one[1] >= 1 && +one[1] <= 42 && one[2].length < 240) { if (!one[2].includes('?') && !/^(?:which|what|why|how|when|where)\b/i.test(one[2])) accept(+one[1], one[2]); previous = null; }
    else if (/^\d{1,2}$/.test(line)) previous = +line;
    else if (previous && /^[A-Da-d]$/.test(line)) { accept(previous, line.toUpperCase()); previous = null; }
  }
  for (const k of unsure) found.delete(k); return (p, n) => found.get(`${p}|${n}`) ?? found.get(`null|${n}`);
}

/** Where the last choice ends and the text printed after it begins: a Part B passage, or the heading of the next extract. */
export function lastChoice(text) {
  if (text.replace(/\s+/g, ' ').trim().length < 100) return [text, ''];
  const lines = text.trim().replace(/([a-z,])\s*\n\s*\n(?=\s*[a-z]{2,})/g, '$1\n').split('\n'), width = Math.max(...lines.map(x => x.trim().length)); let end = 1;
  for (; end < lines.length; end++) {
    const before = lines[end - 1].trim(), next = lines[end].trim();
    if (!next || /[.?!]$/.test(before) || /^(?:Extract|QUESTIONS?|Now look|Text|Part [ABC]\b|Manual|Memo|Guidelines?|To:|From:|Subject:)/i.test(next)) break;
    // A choice runs on in small letters, or after a line that fills the page.
    if (!/^[a-z(\d]/.test(next) && before.length < width * .75) break;
  }
  // The answer notes of an online test and the closing words of a recording are not part of a question.
  const rest = lines.slice(end).join('\n').replace(/^[ \t]*(?:Feedback|You now have two minutes|That is the end of)\b[\s\S]*/im, '').trim();
  if (!rest && end < lines.length) return [lines.slice(0, end).join('\n'), ''];
  return rest.length > 25 ? [lines.slice(0, end).join('\n'), rest] : [text, ''];
}

/**
 * Choices from a scanned page whose round letter marks were read as "@)", "©)" or not at all.
 * Returns { q, o } when the marks show where each choice starts, and nothing when that is unclear.
 */
export function scannedChoices(text, want) {
  const junk = /^[^A-Za-z(@©®¥]*(?:[a-z4i]{1,2}\s+)?(?=[(@©®¥QO0])/, mark = /^(?:\(?[@©®]\)?|\([a-d0Oo]\)|\(?[QO0¥]\))\)?\s*/;
  // A last short word of a choice ("be.") belongs to the line before it.
  const lines = text.replace(/([a-z])\n[^\w\n]*(be|it|in|so|to|up|of|on|do|go)\.(?=\n|$)/g, '$1 $2.').split('\n').map(x => x.trim()).filter(Boolean).filter(x => !/PRA[CG]TICE TEST|^\W*\w{0,2}\W*$/.test(x)).map(x => { const y = x.replace(junk, ''), m = mark.exec(y); return m && y.length > m[0].length + 2 ? { m: 1, t: y.slice(m[0].length) } : { t: x.replace(/^[^A-Za-z“‘"'(]+/, '').replace(/\s*[|;]\s*$/, '') }; }).map(x => ({ ...x, t: x.t.replace(/^(?:[b-z]|[B-HJ-Z])\s+(?=[a-z])/, '').replace(/(?<=[.?!])\s+\W*\d?\W*$/, '') }));
  const first = lines.findIndex((x, i) => i && x.m); if (first < 1) return null;
  const rest = lines.slice(first), third = rest.findIndex((x, i) => i > 1 && x.m); if (third !== 2) return null;
  const o = rest.slice(0, want).map(x => x.t.replace(/\s*[|;]\s*$/, '')); if (o.length < want || want === 4 && (rest.length !== 4 || !rest[3].m) || o.some(x => x.length > 130 || x.length < 3)) return null;
  // In Part B the text to read follows the choices, so its first line must not look like the rest of the last choice.
  if (want === 3 && rest[3] && /^[a-z]/.test(rest[3].t)) return null;
  return { q: [lines.slice(0, first).map(x => x.t).join('\n'), rest.slice(want).map(x => x.t).join('\n')].filter(Boolean).join('\n\n'), o: o.map((x, i) => ['ABCD'[i], x]) };
}

/* ---------- Choices ---------- */
const NOISE = /[A-Za-z]{3}/, SMALL = /^(?:a|an|as|at|be|by|do|go|he|if|in|is|it|me|my|no|of|on|or|so|to|up|us|we|i)$/i;
/** Drops what an online test prints around its questions, also where the scan misread it ("2©lect one:"). */
const FOOTER = /^\W*(?:Scanned by CamScanner|PRA[CG]TICE TEST \d+\b.{0,12}|Copyrights? @.*|\[CANDIDATE NO\.?\].*|(?:[SAMPLE] ){1,5}[SAMPLE]|SAMPLE)\W*$/;
export const offScreen = text => text.split('\n').filter(x => !FOOTER.test(x.trim()) && !SCREEN.test(x.trim()) && !(/answered|Marked|Flag|juestic/i.test(x) && /^\W*(?:\w{0,2}\W+)?(?:Not yet answered|Marked (?:out|ou\w*) (?:of|or)\b.*|\W*\w{0,2}\W*Flag question|juestic)\W*$/i.test(x.trim()))).map(x => x.replace(/^\s*Not yet answered\s+(?=\S)/i, '').replace(/\s*\bMarked out o[fr] [\d.]+.*$/i, '').replace(/\s*\S{0,3}(?:lect|elect) one:\s*$/i, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
/** What one printed line is: a choice with its letter, a choice whose round letter mark was misread, a letter alone, or text. */
function kindOf(raw) {
  const line = raw.trim(); let m = /^\(?([A-Ha-h])[).:]?\)?$/.exec(line);
  if (m) return { lone: m[1].toUpperCase(), t: '' };
  m = /^(.{0,9}?)(?<![A-Za-z0-9])[([]?([A-Ha-h])(?:[A-Ha-h]\)|[).:\]]|,(?=\s))\)?\s*(\S.*)$/.exec(line);
  if (m && !/[A-Za-z]{4}/.test(m[1]) && !/^[a-z]\.[a-z]\./i.test(line)) return { l: m[2].toUpperCase(), t: m[3] };
  m = /^([A-H])[a-h]?\s+([\w“‘"'(<>≥≤].*)$/.exec(line); if (m) return { l: m[1], bare: 1, t: m[2] };
  m = /^(.{0,9}?)(?:\(?[@©®¥]+\s*\)?|\(\s*\)|\(?[0OQ]\)|[•●○◦▪□☐])\s*(\S.*)$/.exec(line); if (m && !NOISE.test(m[1])) { const x = kindOf(m[2]); return x.l && !x.bare ? x : { mark: 1, t: m[2] }; }
  return { t: line };
}
/** Leading scraps of one or two characters that are not words. */
const unscrap = text => { let t = text.replace(/^[^\w“"'‘(<>≥≤£$€~±+°µα-ωÀ-ÿ]+(?=\S)/, ''); for (let m; (m = /^(\S{1,2})\s+(?=\S)/.exec(t)) && (m[1] === 'i' || !SMALL.test(m[1])) && !/^\d|^[A-Z]{2}$/.test(m[1]);) t = t.slice(m[0].length).replace(/^[^\w“"'‘(]+(?=\S)/, ''); return t.replace(/\s*[|;]\s*$/, '').replace(/\s+/g, ' ').trim(); };
/**
 * Reads the choices printed under a question when their letters stand alone on a line, were misread or are missing.
 * Every choice must be found and stand in order, otherwise the question keeps its print. Returns { q, o }.
 */
export function printedChoices(printed, want, loose = true) {
  const raw = offScreen(printed).split('\n'), rows = raw.map(kindOf).map((r, i) => ({ ...r, i, end: /[.?!]\s*$/.test(raw[i]) })).filter(r => r.t || r.lone);
  if (rows.length < want + 1) return null;
  const isMark = r => r.l || r.mark || r.lone, letters = 'ABCDEFGH';
  // The question ends where the choices begin: at A, at the first misread mark, or after its question mark.
  let first = rows.findIndex((r, i) => i && (r.l === 'A' || r.lone === 'A' || r.mark));
  const later = rows.findIndex((r, i) => i && (r.l === 'B' || r.lone === 'B'));
  if (first < 0 || later > 0 && later < first) { const stop = rows.findLastIndex((r, i) => i < (later > 0 ? later : rows.length) && /[?:]$/.test(r.t) && !isMark(r)); if (later === 2 && stop < 0) first = 1; else if (stop >= 0) first = stop + 1; else if (rows.length === want + 1 && !rows.some(isMark)) first = 1; else return null; }
  // A sentence that ends right above the first misread mark is choice A without its mark.
  if (first > 1 && rows[first]?.mark && rows[first - 1].end && !/[?!]$/.test(rows[first - 1].t) && !isMark(rows[first - 1])) first--;
  // Single capitals are the letters of a "SAMPLE" stamp or choice letters that lost their line.
  const lone = rows.slice(first).filter(r => r.lone).length, body = rows.slice(first).filter(r => r.t && !/^\W*\w?\W*$/.test(r.t)); if (body.length < want) return null;
  const clean = list => { const o = list.map(g => unscrap(g.map(r => r.t).join(' '))); return o.every(x => x.length > 1 && x.length <= 190 && !/_{3}|\b(?:You hear|You now have|Extract \d|Questions? \d)/i.test(x)) && new Set(o).size === o.length ? o : null; };
  const done = (o, used) => { if (!o) return null; const q = rows.slice(0, first).map(r => r.lone ?? raw[r.i].trim()).filter(x => !/^[A-Z](?: [A-Z])?$/.test(x)).join('\n').trim(), after = used < body.length ? raw.slice(body[used].i).join('\n').trim() : ''; if (want === 3 && /^\W*D[.)]/.test(after)) return null; return q.replace(/[\W\d_]/g, '').length < 5 ? null : { q, after, o: o.map((x, i) => [letters[i], x]) }; };
  // Without any letters, only a full set of sentences under a question counts, unless the part always has choices.
  if (!loose && rows.slice(first).filter(r => r.l || r.mark).length < 2 && !(body.length === want && (/[?:]$/.test(rows[first - 1].t) || first === 1 && !rows[0].end && rows[0].t.length > 25) && body.every(r => /^[A-Z(]/.test(r.t) && r.end))) return null;
  // One line, or one marked line, for each choice.
  const fits = list => list.every((r, i) => !r.l || r.bare && r.l === 'A' && i !== 0 || r.l === letters[i]) || list.filter((r, i) => r.l === letters[i]).length >= want - 1 && list.every(r => r.l);
  const starts = body.map((r, i) => isMark(r) ? i : -1).filter(i => i >= 0);
  if (body.length === want && fits(body)) return done(clean(body.map(r => [r])), want);
  if (starts.length >= want && starts[0] === 0) {
    const list = starts.slice(0, want).map(i => body[i]); if (fits(list) && !lone) {
      let last = starts[want - 1] + 1; const stop = starts[want] ?? body.length; const wide = Math.max(...body.slice(0, last).map(r => r.t.length));
      while (last < stop && !body[last - 1].end && (/^[a-z(]/.test(body[last].t) || body[last - 1].t.length > wide * .85) && !/^(?:Extract|Questions?|Now look|Text|Part [ABC]\b)/i.test(body[last].t)) last++;
      return done(clean(starts.slice(0, want).map((s, i) => body.slice(s, i === want - 1 ? last : starts[i + 1]))), last); } }
  // Some choices lost their letter: the lines between two known ones must split evenly.
  const near = body.slice(0, want); if (starts.length && (near[0] && isMark(near[0]) || !isMark(near[0])) && near.every((r, i) => !r.l || r.l === letters[i]) && near.some(isMark) && isMark(near[want - 1])) {
    let last = want; while (last < body.length && !isMark(body[last]) && !body[last - 1].end && /^[a-z(]/.test(body[last].t)) last++;
    return done(clean(near.map((r, i) => i === want - 1 ? body.slice(i, last) : [r])), last); }
  // No letters at all: whole sentences that end with a full stop.
  const groups = [[]]; let used = 0; for (const r of body) { if (isMark(r) && groups.at(-1).length) groups.push([]); groups.at(-1).push(r); used++; if (r.end) { if (groups.length >= want) break; groups.push([]); } }
  if (!groups.at(-1).length) groups.pop();
  if (groups.length === want && used === body.length && groups.every(g => g.length <= 2 && g.at(-1).end) && groups.every((g, i) => !g[0].l || g[0].l === letters[i])) return done(clean(groups), used);
  return null;
}
/**
 * The letter a printed answer stands for among these choices. An answer that spells its choice out must match it:
 * one file can hold several tests, and a key for another test must never mark this one.
 */
export function answerLetter(text, choices) {
  const m = /^\s*\(?([A-H])\)?(?:[).:\s]+|$)([\s\S]*)$/i.exec(text), letter = m && choices.some(c => c[0] === m[1].toUpperCase()) ? m[1].toUpperCase() : undefined, spelled = (m ? m[2] : text).trim();
  const words = x => new Set(x.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []), said = words(spelled); if (said.size < 3 || choices.some(c => !c[1])) return { letter };
  const like = choices.map(c => { const w = words(c[1]); let n = 0; for (const x of said) if (w.has(x)) n++; return [c[0], n / Math.max(1, Math.min(said.size, w.size))]; }), own = like.find(x => x[0] === letter)?.[1] ?? 0; if (own >= .4) return { letter };
  const best = [...like].sort((a, b) => b[1] - a[1]); return best[0][1] >= .7 && best[0][1] - best[1][1] >= .3 ? { letter: best[0][0] } : { other: 1 };
}
/** Leftovers of the scan around a choice: its own letter once more, a misread round mark, a stamp's single capital after the full stop. */
export const tidyChoice = (letter, text) => text.replace(/^[(\[]?(?:[0OQ]|[@©®¥]+)[)\]]\s*/, '').replace(new RegExp(`^${letter}[.)]\\s+`), '').replace(/^[.,;:|]+\s*(?=[A-Za-z])/, '').replace(/([.?!])\s+(?:[A-Z]|\W)$/, '$1').trim();

/* ---------- Other copies of the same paper ---------- */
const same = (a, b) => { const x = plain(a.slice(0, 160)).slice(0, 40), y = plain(b.slice(0, 160)).slice(0, 40); if (x.length < 8 || y.length < 8) return x === y && x.length > 3; if (x.slice(0, 24) === y.slice(0, 24)) return true; const w = t => new Set(t.toLowerCase().match(/[a-z]{3,}/g) ?? []), p = w(a.slice(0, 160)), q = w(b.slice(0, 160)); let n = 0; for (const t of p) if (q.has(t)) n++; return n >= 5 && n / Math.max(p.size, q.size) > .75; };
const full = q => !q.gone && (!q.o || q.o.every(c => c[1]));
const wordsOf = q => new Set([q.q.slice(0, 400), ...(q.o ?? []).map(c => c[1])].join(' ').toLowerCase().match(/[a-z]{4,}/g) ?? []);
/** Choices so badly scanned that a clean copy is better. */
const noisy = q => q.o?.some(c => /[®©~<>|\\]|MED ?C[A-Z]{2}|(?:\s\W){2}/.test(c[1]));
/** Runs of rising numbers: a part can hold two extracts that both count from 1. */
const runs = qs => { const out = [[]]; for (const q of qs) { if (out.at(-1).length && q.n <= out.at(-1).at(-1).n) out.push([]); out.at(-1).push(q); } return out; };
/** The clean question with the same number that shares most of its words with this one, if there is exactly one such. */
function alike(q, slot) {
  if (!slot) return null; const w = wordsOf(q), hits = [];
  for (const x of slot.values()) { const y = wordsOf(x); let n = 0; for (const t of y) if (w.has(t)) n++; if (n >= 7 && n / y.size >= .45) hits.push([x, n / y.size]); }
  hits.sort((a, b) => b[1] - a[1]); return hits.length && (hits.length < 2 || hits[0][1] - hits[1][1] > .15 || same(hits[0][0].q, hits[1][0].q)) ? hits[0][0] : null;
}
/**
 * A question that is unreadable or lost its choices in one scan is often whole in another copy of the same paper.
 * Two parts count as copies when at least three questions, and three quarters of those both can show, agree in number and wording.
 */
export function fromCopies(parts, donors) {
  const start = q => plain(q.q.slice(0, 90)).slice(0, 24), at = new Map(), stems = new Map(), clean = new Map(); let filled = 0;
  for (const d of donors) if (d.part) for (const qs of runs(d.qs)) {
    const copy = { part: d.part, by: new Map(qs.map(q => [q.n, q])) };
    for (const q of qs) { if (q.gone) continue; const k = start(q), key = `${d.part}|${q.n}|${k}`; if (k.length > 7) { if (!at.has(key)) at.set(key, []); at.get(key).push(copy); } if (d.part !== 'A' && q.o && full(q)) { const stem = plain(q.q.slice(0, 160)).slice(0, 40); if (stem.length > 24 && !stems.has(stem)) stems.set(stem, q); if (!noisy(q)) { const slot = `${d.part}|${q.n}`; if (!clean.has(slot)) clean.set(slot, new Map()); clean.get(slot).set(stem, q); } } }
  }
  const holes = p => qs => qs.filter(q => q.gone || (p.part === 'B' || p.part === 'C') && (!(q.o && full(q)) || noisy(q)));
  for (const p of parts) {
    if (!p.part) continue;
    for (const run of runs(p.qs)) {
      const bad = holes(p)(run); if (!bad.length) continue;
      const good = run.filter(q => !q.gone && start(q).length > 7), near = new Map(); let best = null;
      for (const q of good) for (const d of at.get(`${p.part}|${q.n}|${start(q)}`) ?? []) near.set(d, (near.get(d) ?? 0) + 1);
      for (const [d, hits] of near) {
        if (hits < 2) continue; const gives = bad.filter(q => { const x = d.by.get(q.n); return x && full(x) && (p.part === 'A' || x.o) && start(x).length > 7; }).length; if (!gives || best && gives < best.gives) continue;
        const both = good.filter(q => d.by.has(q.n)), agree = both.filter(q => same(q.q, d.by.get(q.n).q)).length; if (agree < 3 || agree < both.length * .75) continue;
        if (!best || gives > best.gives || agree > best.agree) best = { d, agree, gives };
      }
      for (const q of bad) {
        const twin = best?.d.by.get(q.n), k = plain(q.q.slice(0, 160)).slice(0, 40), x = twin && full(twin) && (p.part === 'A' || twin.o) && start(twin).length > 7 && (q.gone || same(q.q, twin.q)) ? twin : !q.gone && p.part !== 'A' ? stems.get(k) ?? alike(q, clean.get(`${p.part}|${q.n}`)) : null; if (!x || x === q || noisy(x)) continue;
        Object.assign(q, { q: x.q, copy: 1 }); if (x.o) q.o = x.o; else delete q.o; if (x.next) q.next = x.next; delete q.gone; delete q.note;
        // An answer marks the letters of the copy it came with.
        if (x.o && q.a && !x.o.some(c => c[0] === q.a)) delete q.a; if (!q.a && x.a) q.a = x.a; filled++;
      }
    }
  }
  return filled;
}
/** Some files print their key as "1. B It avoids…". That is no part to answer: it marks the part whose choices it spells out. */
export function keyParts(parts) {
  const out = [];
  for (const p of parts) {
    const read = p.qs.filter(q => !q.gone), lines = read.filter(q => !q.o && /^\(?[A-D]\)?[).:]?(?:\s+\S|$)/.test(q.q)); let used = false;
    if (read.length > 2 && lines.length >= read.length * .9) for (const t of out.filter(t => t.part === p.part)) {
      const queue = runs(p.qs), blocks = runs(t.qs), pairs = [];
      for (const [i, block] of blocks.entries()) for (const q of block) { const k = (queue[i] ?? []).find(k => k.n === q.n && !k.gone); if (k && q.o && full(q)) pairs.push([q, answerLetter(k.q, q.o), k]); }
      const spelled = pairs.filter(([, , k]) => k.q.length > 14); if (spelled.length < 3 || spelled.filter(([, x]) => x.letter && !x.other).length < spelled.length * .75) continue;
      for (const [q, x] of pairs) if (!q.a && x.letter) q.a = x.letter; used = true;
    }
    if (!used) out.push(p);
  }
  return out;
}
/** Note completion is always Part A of Listening, whatever a file's own headings say. */
export function notesPart(p) {
  if (p.part !== 'B' && p.part !== 'C' || !p.sound?.length && !/listening/i.test(p.name)) return;
  const read = p.qs.filter(q => !q.gone), gaps = read.filter(q => !q.o && /\(\d{1,2}\)|_{3,}/.test(q.q));
  if (gaps.length > 3 && gaps.length >= read.length * .8 && gaps.every(q => q.n <= 24)) { p.name = p.name.replace(/\bPart [BC]\b/, 'Part A'); p.part = 'A'; }
}
