/* Study maths and text rules that never touch the page: practice targets, the next best step, clues in a reading text
   and USMLE blocks. They follow the OET site (src/lib/oetThresholds.ts, readingEvidence.ts, usmleSessionBuilder.ts). */
const Study = (() => {
  /** The site's own demanding practice targets, in percent. They are not OET scores. */
  const TARGET = { listening: 90, reading: 90, writing: 85, speaking: 85 }, NEED = { tries: 4, run: 3, recent: 8 };

  /** One great result is not enough: it takes four tries, a recent average on target and the last three on target. */
  function ready(skill, scores) {
    const all = scores.filter(x => Number.isFinite(x) && x >= 0 && x <= 100), recent = all.slice(-NEED.recent), weight = recent.reduce((n, _, i) => n + i + 1, 0), target = TARGET[skill];
    const now = recent.length ? Math.round(recent.reduce((n, x, i) => n + x * (i + 1), 0) / weight) : null;
    let run = 0; while (run < all.length && all[all.length - 1 - run] >= target) run++;
    const left = Math.max(0, NEED.tries - all.length);
    return { target, tries: all.length, now, run, left, recent, state: left ? 'baseline' : now >= target && run >= NEED.run ? 'met' : 'building' };
  }
  /** What to do next: old mistakes, then a first measure of every skill, then the weakest skill and its weakest part. */
  function nextMove(due, skills) {
    if (due) return { kind: 'review' };
    const names = Object.keys(skills);
    if (names.every(s => skills[s].now === null)) return { kind: 'baseline' };
    const blank = names.find(s => skills[s].now === null); if (blank) return { kind: 'measure', s: blank };
    const s = names.sort((a, b) => (skills[a].now - TARGET[a]) - (skills[b].now - TARGET[b]))[0], weak = skills[s].weak;
    return weak ? { kind: 'part', s, part: weak.p, pct: weak.pct } : { kind: 'skill', s, pct: skills[s].now };
  }
  /** The weakest of several counted groups: [{ p, c, n }], each needing at least `min` answers. */
  const weakest = (list, target, min = 2) => list.filter(x => x.n >= min).map(x => ({ ...x, pct: Math.round(x.c / x.n * 100) })).filter(x => x.pct < target).sort((a, b) => a.pct - b.pct)[0];

  const STOP = new Set('the and for has had was were are not but can his her its all any you may who how than most more some such each been about after also answer present before being between could detail does following from given have into main most name patient patients question questions reading should statement text that their them then there these they this what when where which with would your according author writer information paragraph passage'.split(' '));
  const keywords = text => [...new Set((String(text).toLowerCase().match(/[a-z][a-z'-]{2,}/g) || []).filter(w => !STOP.has(w)))];
  const flat = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function sentences(text) {
    const even = text.replace(/(?<!\n)\n(?!\n)/g, ' '), cut = self.Intl?.Segmenter ? [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(even)].map(x => [x.index, x.segment.length]) : [...even.matchAll(/[^.!?\n]+(?:[.!?]+|\n+|$)\s*/g)].map(x => [x.index, x[0].length]);
    return cut.map(([at, n]) => { const raw = text.slice(at, at + n); return { text: raw.trim(), from: at + raw.match(/^\s*/)[0].length }; }).filter(x => x.text.length > 16 && !x.text.includes('?') && !/^\s*[A-D][).]\s/.test(x.text));
  }
  /** Words of a question found together in one sentence of the text. It points to a likely place and never proves an answer.
      Returns [[from, to, [question ids]]] in order, and nothing at all when the match is weak.
      A long question often prints its own text, so two of its many words somewhere else would mean nothing. */
  function clues(text, questions) {
    const lines = sentences(text), found = [];
    for (const q of questions) {
      const words = keywords(q.q), asked = flat(q.q), need = Math.max(2, Math.min(8, Math.ceil(words.length / 6))); let best = null;
      for (const line of lines) {
        if (asked.includes(flat(line.text))) continue;
        const hits = words.filter(w => new RegExp(`\\b${w}\\b`, 'i').test(line.text)); if (hits.length < need || hits.join('').length < 11) continue;
        const score = hits.length * 3 - line.text.length / 1500; if (!best || score > best.score) best = { line, score };
      }
      if (best) for (const m of best.line.text.matchAll(/[a-z][a-z'-]{2,}/gi)) if (words.includes(m[0].toLowerCase())) found.push([best.line.from + m.index, best.line.from + m.index + m[0].length, [q.id]]);
    }
    const out = []; for (const x of found.sort((a, b) => a[0] - b[0])) { const last = out.at(-1); if (last && x[0] <= last[1]) { last[1] = Math.max(last[1], x[1]); last[2] = [...new Set([...last[2], ...x[2]])]; } else out.push([x[0], x[1], [...x[2]]]); }
    return out;
  }

  /** A USMLE block: the newest edition first, in a random order inside each year. `pool` rows are { id, y: year }. */
  const block = (pool, count, mix) => mix(pool).sort((a, b) => (b.y || 0) - (a.y || 0)).slice(0, count);
  /** Marks a block. Blank answers count as wrong, as in the exam, and are reported apart. */
  function markBlock(list, picks) {
    const topics = {}; let right = 0, blank = 0;
    for (const q of list) { const pick = picks[q.id], ok = pick === q.a, t = topics[q.topic || 'other'] ||= [0, 0]; t[1]++; if (pick === undefined) blank++; if (ok) { right++; t[0]++; } }
    return { right, blank, all: list.length, topics };
  }
  /** Adds up counts by a name and puts the weakest first: [[name, right, tried]] in, [{ p, c, n, pct }] out. */
  function totals(rows) {
    const by = new Map(); for (const [p, c, n] of rows) { const x = by.get(p) || { p, c: 0, n: 0 }; x.c += c; x.n += n; by.set(p, x); }
    return [...by.values()].map(x => ({ ...x, pct: Math.round(x.c / x.n * 100) })).sort((a, b) => a.pct - b.pct || b.n - a.n);
  }
  return { TARGET, NEED, ready, nextMove, weakest, keywords, clues, block, markBlock, totals };
})();
