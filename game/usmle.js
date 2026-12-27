/* USMLE study: one question at a time, timed blocks, the shared question library, results and source PDFs.
   It is a different exam, so nothing here counts towards the OET rank, streak or plan.
   scripts/game-usmle.mjs prepares the library as usmle/list.json, usmle/words.json and packs of full questions. */
const Usmle = g => {
  const { $, esc, store, put, keep, queue, V, DO, D, PAGES, TICKS, head, icon, bar, plural, clock, route, render, go, toast, say, shuffle, order, ONSITE, MAC, outLink } = g;
  const STEPS = { step1: 'Step 1', step2: 'Step 2 CK', step3: 'Step 3' }, STEP = [, 'step1', 'step2', 'step3'];
  const [ID, PACK, AT, TOPIC, SUBJECT, YEAR, SOURCE, SCORED, , BLOCK, NUMBER, TEXT] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const thousands = n => n.toLocaleString('en-GB'), builtIn = () => D.usmle.filter(x => x.step), LETTER = i => String.fromCharCode(65 + i);

  /* ---------- Files, fetched when a page first needs them ---------- */
  const files = {}, asking = {}, broken = {}, rowOf = new Map();
  const load = name => asking[name] ||= fetch(`usmle/${name}.json`).then(r => { if (!r.ok) throw Error(name); return r.json(); }).then(d => {
    files[name] = d; delete broken[name];
    if (name === 'list') d.rows.forEach((r, i) => { r.at = i; rowOf.set(r[ID], r); });
  }, e => { broken[name] = 1; throw e; }).finally(() => { delete asking[name]; });
  /** The file, or nothing while it is on its way. The page is drawn again when it arrives. */
  const need = name => { if (files[name]) return files[name]; if (!broken[name]) load(name).catch(() => {}).then(() => { if (/^us/.test(route())) render(); }); return null; };
  const waitFor = name => broken[name] ? '<section class="in sheet"><p>The question library did not load. Check your connection.</p><button class="btn" data-do="usretry">Try again</button></section>' : '<p class="in loading" role="status">Fetching the questions…</p>';
  const topicName = slug => files.list?.labels[slug] || String(slug || 'other').replace(/[_-]/g, ' ').replace(/^./, c => c.toUpperCase());

  /* ---------- Saved work ---------- */
  const shelf = id => 'ulib-' + id[0], saved = id => store[shelf(id)]?.i?.[id] || {};
  let later;
  function save(id, x, typing) {
    const key = shelf(id), doc = { i: { ...store[key]?.i, [id]: { ...saved(id), ...x, l: Date.now() } } };
    if (!typing) return put(key, doc); store[key] = doc; keep(key); clearTimeout(later); later = setTimeout(() => queue(key), 1500);
  }
  const did = () => store.usmle?.a || {}, blocks = () => Object.values(store.usmle?.b || {}).sort((a, b) => b.l - a.l);
  const saveOwn = x => put('usmle', { t: Date.now(), a: did(), b: store.usmle?.b || {}, ...x });
  const count = (old, ok) => ({ n: (old.n || (old.ok === undefined ? 0 : 1)) + 1, c: (old.c ?? (old.ok ? 1 : 0)) + (ok ? 1 : 0), ok: ok ? 1 : 0 });
  const stepOf = r => saved(r[ID]).s || STEP[r[AT]] || '';
  const seen = x => !!(x.r || x.n), needsWork = x => !!x.f || seen(x) && !x.ok;

  /* ---------- Pieces ---------- */
  const TABS = [['usmle', 'One at a time'], ['usmle-block', 'Timed block'], ['usmle-library', 'Question library'], ['usmle-results', 'Results'], ['usmle-files', 'Source PDFs']];
  const top = (title, text) => head('', title, text, '#tools', 'Back to All tools') + `<nav class="in tabs" aria-label="USMLE study">${TABS.map(([h, n]) => `<a href="#${h}"${route() === h ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;
  const ext = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}${icon.out}<span class="sr"> (opens in a new window)</span></a>`;
  const RAW = 'https://raw.githubusercontent.com/genododi/OET/main/';
  const picture = p => MAC ? `../usmle-library/pages/${p.slice(1)}.webp` : RAW + (p[0] === 'p' ? 'public/usmle-library/pages/' : 'shared-usmle-media/') + p.slice(1) + '.webp';
  const pdf = (sha, page) => (MAC ? `../desktop/usmle/originals/${sha}.pdf` : `https://github.com/genododi/OET/releases/download/usmle-telegram-library-v1/${sha}.pdf`) + (page ? '#page=' + page : '');
  /** The site shows the pictures in place. A Claude app may not load them, so there each one is a link. */
  const pictures = (list, name) => !list?.length ? '' : ONSITE ? `<details class="key"><summary>${name} (${list.length})</summary><div class="shots">${list.map((p, i) => `<figure><a href="${picture(p)}" target="_blank" rel="noopener"><img src="${picture(p)}" loading="lazy" alt="${name}, ${i + 1} of ${list.length}"></a><figcaption>Choose the picture to see it full size.</figcaption></figure>`).join('')}</div></details>` : `<p class="links">${list.map((p, i) => ext(picture(p), `${name}${list.length > 1 ? ` ${i + 1}` : ''}`)).join('')}</p>`;
  const labs = () => `<h2>Normal lab values</h2><div class="labs">${D.usmle.filter(x => x.lab).map(l => `<details><summary>${esc(l.lab)}</summary><table><tbody>${l.values.map(([n, v]) => `<tr><th scope="row">${esc(n)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></details>`).join('')}</div>
<h2>Biostatistics calculator</h2><form class="filters" data-form="stats">${[['a', 'True positives'], ['b', 'False positives'], ['c', 'False negatives'], ['d', 'True negatives']].map(([k, n]) => `<label>${n}<input type="number" id="st-${k}" min="0" inputmode="numeric" required></label>`).join('')}<button class="btn alt">Work it out</button></form><div id="stats" role="status"></div>`;
  /** The four cells of a 2 by 2 table give every value; one that divides by zero is left as not defined. */
  function biostats(a, b, c, d) {
    const sens = a / (a + c), spec = d / (b + d), pc = x => Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : 'Not defined', no = x => Number.isFinite(x) ? x.toFixed(2) : 'Not defined';
    return [['Sensitivity', pc(sens), 'TP ÷ (TP + FN)'], ['Specificity', pc(spec), 'TN ÷ (TN + FP)'], ['Positive predictive value', pc(a / (a + b)), 'TP ÷ (TP + FP)'], ['Negative predictive value', pc(d / (c + d)), 'TN ÷ (TN + FN)'], ['Prevalence', pc((a + c) / (a + b + c + d)), '(TP + FN) ÷ total'], ['Accuracy', pc((a + d) / (a + b + c + d)), '(TP + TN) ÷ total'], ['Positive likelihood ratio', no(sens / (1 - spec)), 'Sensitivity ÷ (1 − specificity)'], ['Negative likelihood ratio', no((1 - sens) / spec), '(1 − sensitivity) ÷ specificity']];
  }
  const paras = text => String(text || '').split(/\n\s*\n/).map(p => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
  const options = (q, { over, pick, act, seq = q.o.map((_, i) => i) }) => `<div class="opts" role="group" aria-labelledby="ask">${seq.map((i, at) => `<button data-do="${act}" data-i="${i}" class="${over && i === q.a ? 'right' : over && i === pick ? 'wrong' : ''}" ${over ? 'aria-disabled="true"' : `aria-pressed="${i === pick}"`}><kbd>${LETTER(at)}</kbd><span>${esc(q.o[i])}</span>${over && i === q.a ? `<em>${icon.ok}Correct</em>` : over && i === pick ? `<em>${q.a === undefined ? 'Your answer' : `${icon.no}Your answer`}</em>` : ''}</button>`).join('')}</div>`;

  /* ---------- One at a time: the site's own questions ---------- */
  let U = { step: 'step1', id: '', pick: null };
  const nextOwn = () => { const a = did(), all = builtIn().filter(x => x.step === U.step); U.id = (all.find(x => !a[x.id]) || all.find(x => !a[x.id].ok && x.id !== U.id) || all[(all.findIndex(x => x.id === U.id) + 1) % all.length]).id; U.pick = null; };
  const whyOwn = q => `<p>${esc(q.why)}</p><details class="key"><summary>Why each choice is right or wrong</summary><ul>${q.o.map((o, i) => `<li><b>${esc(o)}.</b> ${esc(q.no[i])}</li>`).join('')}</ul></details>`;
  V.usmle = () => {
    if (!U.id) nextOwn(); const q = { ...builtIn().find(x => x.id === U.id), a: 0 }, a = did(), all = builtIn().filter(x => x.step === U.step), done = all.filter(x => a[x.id]), over = U.pick !== null;
    return top('USMLE study', 'Practice questions for the USMLE. This is a different exam, so it does not count towards your OET rank or plan.') + `<section class="in sheet"><fieldset class="seg"><legend>Step</legend>${Object.entries(STEPS).map(([k, n]) => `<label><input type="radio" name="ustep" id="us-${k}" data-us="${k}" value="${k}" ${U.step === k ? 'checked' : ''}><span>${n}</span></label>`).join('')}</fieldset><p>${done.length} of ${all.length} answered, ${done.filter(x => a[x.id].ok).length} right. <a href="#usmle-library">6,500 more questions are in the library</a>.</p>
<section class="card ask"><p class="tag">${esc(topicName(q.topic))}: ${esc(over ? q.title : 'question')}</p><h2 id="ask" tabindex="-1">${esc(q.q)}</h2>${options(q, { over, pick: U.pick, act: 'uspick', seq: order({ ...q, s: 'usmle' }, 'us') })}${over ? `<div id="verdict" class="verdict ${U.pick ? 'bad' : 'good'}" tabindex="-1"><h2>${U.pick ? icon.no + 'Not this time' : icon.ok + 'Correct'}</h2>${whyOwn(q)}<button class="btn" data-do="usnext">Next question</button></div>` : ''}</section>
${labs()}
<h2>Official and publisher links</h2><ul class="shelf">${D.usmle.filter(x => x.link).map(x => `<li><b>${ext(x.url, x.link)}</b><p>${esc(x.text)}</p><small>${esc(x.by)}</small></li>`).join('')}</ul></section>`;
  };
  DO.uspick = b => { if (U.pick !== null) return; U.pick = +b.dataset.i; const old = did()[U.id] || {}; saveOwn({ a: { ...did(), [U.id]: { ...count(old, !U.pick), l: Date.now() } } }); render(false); $('#verdict').focus(); };
  DO.usnext = () => { nextOwn(); render(false); $('#ask').focus(); };
  DO.usretry = () => { for (const k in broken) delete broken[k]; render(); };

  /* ---------- Question library ---------- */
  let F = { step: '', year: '', subject: '', source: '', status: 'all', q: '', show: 20 };
  function matches() {
    const words = F.q.toLowerCase().split(/\s+/).filter(Boolean), text = words.length ? need('words') : null, l = files.list;
    return l.rows.filter(r => {
      if (F.step && (F.step === 'none' ? stepOf(r) : stepOf(r) !== F.step) || F.year && (F.year === 'none' ? r[YEAR] : r[YEAR] !== +F.year) || F.subject !== '' && r[SUBJECT] !== +F.subject || F.source !== '' && r[SOURCE] !== +F.source) return false;
      if (F.status !== 'all') { const x = saved(r[ID]); if (F.status === 'scored' ? !r[SCORED] : F.status === 'unseen' ? seen(x) : F.status === 'work' ? !needsWork(x) : !x.f) return false; }
      if (!words.length) return true;
      const hay = `${text ? text[r.at] : r[TEXT].toLowerCase()} ${l.sources[r[SOURCE]].toLowerCase()} block ${r[BLOCK]} q${r[NUMBER]}`; return words.every(w => hay.includes(w));
    });
  }
  const place = r => `Block ${r[BLOCK] || '–'}, question ${r[NUMBER] || '–'}`, stepName = r => STEPS[stepOf(r)] || 'Step not stated';
  function rows() {
    const got = matches();
    return `<p role="status">${thousands(got.length)} ${got.length === 1 ? 'question' : 'questions'}${got.length > F.show ? `, showing the first ${F.show}` : ''}${F.q.trim() && !files.words ? '. Searching the full text…' : ''}</p>${got.length ? `<ul class="cases tests">${got.slice(0, F.show).map(r => { const x = saved(r[ID]); return `<li><a href="#usq-${r[ID]}"><small class="which">${place(r)}, ${stepName(r)}, ${r[YEAR] || 'year not stated'}</small><b>${esc(r[TEXT]) || 'Question on a picture'}</b><span>${esc(files.list.sources[r[SOURCE]])}${r[SUBJECT] >= 0 ? `. ${esc(files.list.subjects[r[SUBJECT]])}` : ''}${r[SCORED] ? '' : '. For review only'}</span>${seen(x) || x.f ? `<em>${x.f ? 'Flagged' : ''}${x.f && seen(x) ? ', ' : ''}${seen(x) ? x.n ? x.ok ? `${icon.ok}Right last time` : `${icon.no}Wrong last time` : 'Read' : ''}</em>` : ''}</a></li>`; }).join('')}</ul>` : '<p>No question matches. Try fewer filters or a shorter search.</p>'}${got.length > F.show ? '<button class="btn alt" data-do="usmore">Show more</button>' : ''}`;
  }
  const pickBox = (id, name, now, list) => `<label>${name}<select id="uf-${id}" data-uf="${id}">${list.map(([v, n]) => `<option value="${esc(v)}" ${String(now) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  V['usmle-library'] = () => {
    const l = need('list'), t = top('Question library', l ? `${thousands(l.rows.length)} questions from your shared USMLE files. ${thousands(l.rows.filter(r => r[SCORED]).length)} have a printed key and can be marked.` : 'Questions from your shared USMLE files.'); if (!l) return t + waitFor('list');
    const years = [...new Set(l.rows.map(r => r[YEAR]))].filter(Boolean).sort((a, b) => b - a), named = list => list.map((n, i) => [i, n]).sort((a, b) => a[1].localeCompare(b[1], 'en', { numeric: true }));
    return t + `<section class="in sheet"><div class="filters">${pickBox('step', 'Step', F.step, [['', 'All steps'], ['step1', 'Step 1'], ['step2', 'Step 2 CK'], ['none', 'Step not stated']])}${pickBox('year', 'Year', F.year, [['', 'All years, newest first'], ...years.map(y => [y, y]), ['none', 'Year not stated']])}${pickBox('subject', 'Subject', F.subject, [['', 'All subjects'], ...named(l.subjects)])}${pickBox('source', 'Question bank', F.source, [['', 'All sources'], ...named(l.sources)])}${pickBox('status', 'Show', F.status, [['all', 'All questions'], ['scored', 'Only ones with a key'], ['unseen', 'Not seen yet'], ['work', 'Wrong or flagged'], ['flag', 'Flagged']])}<label>Search<input type="search" id="uf-q" data-uf="q" value="${esc(F.q)}"></label></div><div id="uslist">${rows()}</div><p class="note">Step, subject and year come from the source files, and some were worked out from their names. You can change the step of any question for yourself.</p></section>`;
  };
  DO.usmore = () => { const n = F.show; F.show += 20; $('#uslist').innerHTML = rows(); document.querySelectorAll('#uslist li a')[n]?.focus(); };
  const libraryQ = (r, x) => ({ ...x, id: r[ID], topic: files.list.topics[r[TOPIC]], src: files.list.sources[r[SOURCE]] });
  const whyLibrary = q => `${q.k ? `<p>${q.r ? 'Answer matched from the source' : 'Printed key'}: <b>${esc(q.k)}</b></p>` : `<p><b>No letter key came with this question.</b> Read the original explanation.</p>${q.h ? `<p>The text points to <b>${esc(q.h)}</b>, but this is not confirmed.</p>` : ''}`}${paras(q.w)}${pictures(q.n, 'Pictures from the explanation')}${q.f && q.g?.[1] ? `<p>${ext(pdf(q.f, q.g[1]), 'Read the explanation in the original PDF')}</p>` : ''}`;
  let list = [];
  PAGES.usq = id => {
    const l = need('list'), r = l && rowOf.get(id); if (l && !r) return V['usmle-library']();
    const pack = r && need(String(r[PACK])), back = (t, x = '') => head('', t, x, '#usmle-library', 'Back to the question library'); if (!pack) return back(r ? place(r) : 'USMLE question') + waitFor(l ? String(r[PACK]) : 'list');
    if (!list.some(x => x[ID] === id)) { list = matches(); if (!list.includes(r)) list = l.rows; }
    const q = libraryQ(r, pack.find(x => x.i === id)), x = saved(id), at = list.indexOf(r), over = !!x.r, link = (i, t) => list[i] ? `<a class="btn alt small" href="#usq-${list[i][ID]}">${t}</a>` : '';
    return back(place(r), esc(`${stepName(r)}. ${r[SUBJECT] >= 0 ? l.subjects[r[SUBJECT]] : 'Subject not stated'}. ${r[YEAR] || 'Year not stated'}.`)) + `<section class="in sheet"><div class="row">${link(at - 1, 'Previous')}${link(at + 1, 'Next')}<span>${thousands(at + 1)} of ${thousands(list.length)}</span><button class="btn alt small" id="usflag" data-do="usflag" data-id="${id}" aria-pressed="${!!x.f}">${x.f ? 'Flagged. Remove the flag' : 'Flag for review'}</button></div>
<section class="card ask">${r[SCORED] ? '' : '<p class="note">This one is for reading only. Its question or its letter key is incomplete, so it is never marked or used in a block.</p>'}<div id="ask" class="stem" tabindex="-1">${q.q ? paras(q.q) : '<p>Read the question in the pictures below.</p>'}</div>${pictures(q.m, 'Pictures from the question')}${q.f ? `<p>${ext(pdf(q.f, q.g[0]), 'Open the original PDF')}</p>` : ''}
${options(q, { over, pick: x.a, act: 'uschoose' })}<div class="row">${over ? '<button class="btn alt" data-do="usagain">Try it again</button>' : `<button class="btn" data-do="usshow">${r[SCORED] ? 'Check my answer' : 'Show the explanation'}</button>`}</div>
${over ? `<div id="verdict" class="verdict ${!r[SCORED] || x.a === undefined ? '' : x.ok ? 'good' : 'bad'}" tabindex="-1"><h2>${!r[SCORED] || x.a === undefined ? 'The answer' : x.ok ? icon.ok + 'Correct' : icon.no + 'Not this time'}</h2>${whyLibrary(q)}${stepOf(r) === 'step1' ? `<p class="note">${MAC ? outLink('usmle', 'Open the First Aid pages in USMLE study') : 'First Aid revision pages are in the Mac app only.'}</p>` : ''}</div>` : ''}</section>
<div class="filters"><label>Step<select id="usstep" data-ustep="${id}"><option value="">${STEP[r[AT]] ? `${STEPS[STEP[r[AT]]]}, from the source` : 'Not stated in the source'}</option>${['step1', 'step2'].map(s => `<option value="${s}" ${x.s === s ? 'selected' : ''}>${STEPS[s]}, my choice</option>`).join('')}</select></label></div><label class="notebox">My revision note<textarea id="usnote" data-unote="${id}" rows="3" maxlength="4000" placeholder="Why I missed it, the key clue, what to review">${esc(x.note || '')}</textarea></label>
<details class="key"><summary>Where this question comes from</summary><p>${esc(q.src)}. ${esc(l.kinds[q.c] || '')}</p>${q.t ? `<p>${esc(q.t)}</p>` : ''}${q.v ? `<p>${esc(q.v)}</p>` : ''}${q.y ? `<ul class="phrases">${q.y.map(y => `<li>${esc(y)}</li>`).join('')}</ul><p>The year is the edition named by the source file, not the year a question was written.</p>` : ''}${q.by ? `<p>${esc(q.by)}. These are practice exercises, not official USMLE items. ${q.url ? ext(q.url, 'Open the source') : ''}</p>` : ''}</details></section>`;
  };
  const openId = () => route().slice(4);
  DO.uschoose = b => { const id = openId(); if (saved(id).r) return; save(id, { a: +b.dataset.i }); document.querySelectorAll('.opts button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
  DO.usshow = () => { const id = openId(), r = rowOf.get(id), x = saved(id), q = files[r[PACK]].find(y => y.i === id); if (r[SCORED] && x.a === undefined && Date.now() - sure > 8000) { sure = Date.now(); return toast('Choose an answer first, or press again to see it without one.'); } sure = 0; save(id, { r: 1, ...(r[SCORED] && x.a !== undefined ? count(x, x.a === q.a) : {}) }); render(false); $('#verdict').focus({ preventScroll: true }); $('#verdict').scrollIntoView({ block: 'nearest' }); };
  DO.usagain = () => { save(openId(), { a: undefined, r: 0 }); render(false); $('#ask').focus(); };
  DO.usflag = b => { const id = b.dataset.id; save(id, { f: saved(id).f ? 0 : 1 }); render(false); $('#usflag').focus(); };
  let sure = 0;

  /* ---------- Timed blocks ---------- */
  let P = { from: 'both', step: '', topic: '', n: 20, mins: 30 }, starting = false;
  const saveBlock = b => { if (b) { store.ublock = b; keep('ublock'); } else { delete store.ublock; keep('ublock'); } };
  /** Every question that can be marked and fits the choices: [{ id, y, r }]. */
  function pool() {
    const own = P.from === 'library' ? [] : builtIn().filter(q => (!P.step || q.step === P.step) && (!P.topic || q.topic === P.topic)).map(q => ({ id: q.id, y: 0 })), l = files.list;
    return P.from === 'own' ? own : [...l.rows.filter(r => r[SCORED] && (!P.step || stepOf(r) === P.step) && (!P.topic || l.topics[r[TOPIC]] === P.topic)).map(r => ({ id: r[ID], y: r[YEAR], r })), ...own];
  }
  const questionOf = ([id, pack]) => pack === undefined ? { ...builtIn().find(q => q.id === id), a: 0, own: 1 } : libraryQ(rowOf.get(id), files[pack].find(x => x.i === id));
  /** The questions of the open block, or the name of a file that is still missing. */
  const blockOf = b => { if (!need('list')) return 'list'; const miss = b.qs.find(x => x[1] !== undefined && !need(String(x[1]))); return miss ? String(miss[1]) : b.qs.map(questionOf); };
  V['usmle-block'] = () => {
    const b = store.ublock, l = need('list'); if (!l) return top('Timed block', 'Exam-style practice against the clock.') + waitFor('list');
    if (!b) return top('Timed block', 'Exam-style practice against the clock. Answers stay hidden until you finish.') + setup();
    const qs = blockOf(b); if (typeof qs === 'string') return top('Timed block', '') + waitFor(qs);
    if (!b.over && Date.now() > b.ends) finish(qs); return store.ublock.over ? result(store.ublock, qs) : playing(b, qs);
  };
  function setup() {
    const topics = [...new Set([...files.list.topics, ...builtIn().map(q => q.topic)])].filter(Boolean).map(t => [t, topicName(t)]).sort((a, b) => a[1].localeCompare(b[1])), n = pool().length;
    const box = (id, name, now, all) => pickBox(id, name, now, all).replaceAll('uf-', 'ub-').replace('data-uf', 'data-ub');
    return `<section class="in sheet"><div class="filters">${box('from', 'Questions from', P.from, [['both', 'Library and built-in'], ['library', 'Question library'], ['own', 'Built-in questions']])}${box('step', 'Step', P.step, [['', 'Any step, stated or not'], ...Object.entries(STEPS)])}${box('topic', 'Topic', P.topic, [['', 'All topics'], ...topics])}<label>Questions<input type="number" id="ub-n" data-ub="n" min="1" max="40" value="${P.n}"></label><label>Minutes<input type="number" id="ub-mins" data-ub="mins" min="5" max="120" value="${P.mins}"></label></div><p id="ub-count" role="status">${poolText(n)}</p><div class="row"><button class="btn" data-do="usstart" ${n && !starting ? '' : 'disabled'}>${starting ? 'Getting your questions…' : 'Start the block'}</button><span>A standard block is 20 questions in 30 minutes. The newest editions come first.</span></div><p class="note">You can flag questions, move back and forth, and use the lab values and calculator. The clock keeps running if you leave.</p></section>`;
  }
  const poolText = n => n ? `${thousands(n)} ${n === 1 ? 'question fits' : 'questions fit'}.${n < P.n ? ` The block will have ${n}.` : ''}` : 'No question fits these choices. Choose another step or topic.';
  DO.usstart = async () => {
    if (starting) return; const all = Study.block(pool(), P.n, shuffle); if (!all.length) return; starting = true; render(false);
    try { await Promise.all([...new Set(all.flatMap(x => x.r ? [String(x.r[PACK])] : []))].filter(p => !files[p]).map(load)); } catch { starting = false; render(false); return toast('Some questions did not load. Check your connection and try again.'); }
    starting = false; const now = Date.now(), id = 'b' + now.toString(36);
    saveBlock({ id, t0: now, ends: now + P.mins * 6e4, mins: P.mins, step: P.step, topic: P.topic, at: 0, picks: {}, flags: {}, qs: all.map(x => x.r ? [x.id, x.r[PACK]] : [x.id]) }); if (route() === 'usmle-block') render(); else go('usmle-block');
  };
  function playing(b, qs) {
    const q = qs[b.at], done = qs.filter(x => b.picks[x.id] !== undefined).length, seq = q.own ? order({ ...q, s: 'usmle' }, b.id) : undefined;
    return `<div class="play exam"><section class="monitor plain" aria-label="Block status"><div class="read"><p><b>Question ${b.at + 1} of ${qs.length}</b><small id="ub-done">${done} answered</small></p><p><b id="clock">${clock((b.ends - Date.now()) / 1000)}</b><small>Time left</small></p></div><a class="link" href="#usmle">Leave (the clock keeps running)</a></section>
<div class="desk"><section class="card ask"><h1 class="sr" tabindex="-1">Question ${b.at + 1} of ${qs.length}</h1><div id="ask" class="stem" tabindex="-1">${paras(q.q)}</div>${pictures(q.m, 'Pictures from the question')}${options(q, { pick: b.picks[q.id], act: 'ubpick', seq })}<div class="row">${b.at ? '<button class="btn alt" data-do="ubgo" data-i="-1">Previous</button>' : ''}${b.at + 1 < qs.length ? '<button class="btn" data-do="ubgo" data-i="1">Next</button>' : ''}<button class="btn alt" id="ub-flag" data-do="ubflag" aria-pressed="${!!b.flags[q.id]}">${b.flags[q.id] ? 'Flagged' : 'Flag it'}</button><button class="btn ${b.at + 1 < qs.length ? 'alt' : ''}" data-do="ubend">Finish the block</button></div><p id="sure" hidden></p></section></div>
<nav class="numbers in" aria-label="Questions">${qs.map((x, i) => { const has = b.picks[x.id] !== undefined, f = b.flags[x.id]; return `<button data-do="ubjump" data-i="${i}" class="${has ? 'filled' : ''} ${f ? 'flagged' : ''}" ${i === b.at ? 'aria-current="true"' : ''} aria-label="Question ${i + 1}${has ? ', answered' : ''}${f ? ', flagged' : ''}">${i + 1}</button>`; }).join('')}</nav><section class="in sheet"><details class="key"><summary>Lab values and calculator</summary>${labs()}</details></section></div>`;
  }
  const change = x => saveBlock({ ...store.ublock, ...x });
  DO.ubpick = b => { const B = store.ublock, id = B.qs[B.at][0]; change({ picks: { ...B.picks, [id]: +b.dataset.i } }); document.querySelectorAll('.opts button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#ub-done').textContent = `${Object.keys(store.ublock.picks).length} answered`; const n = $('.numbers [aria-current]'); n.classList.add('filled'); n.setAttribute('aria-label', `Question ${B.at + 1}, answered${B.flags[id] ? ', flagged' : ''}`); };
  DO.ubgo = b => { change({ at: store.ublock.at + +b.dataset.i }); render(); }; DO.ubjump = b => { change({ at: +b.dataset.i }); render(); };
  DO.ubflag = () => { const B = store.ublock, id = B.qs[B.at][0], flags = { ...B.flags }; if (flags[id]) delete flags[id]; else flags[id] = 1; change({ flags }); render(false); $('#ub-flag').focus(); };
  DO.ubend = () => { const B = store.ublock, open = B.qs.length - Object.keys(B.picks).length; if (open && Date.now() - sure > 8000) { sure = Date.now(); const s = $('#sure'); s.textContent = `${plural(open, 'question')} unanswered. Press the button again to finish anyway.`; s.hidden = false; return say(s.textContent); } sure = 0; finish(blockOf(B)); render(); };
  DO.ubnew = () => { saveBlock(null); render(); };
  function finish(qs) {
    const B = store.ublock, m = Study.markBlock(qs, B.picks), now = Math.min(Date.now(), B.ends); let own = did();
    for (const q of qs) { const pick = B.picks[q.id], ok = pick === q.a; if (q.own) { if (pick !== undefined) own = { ...own, [q.id]: { ...count(own[q.id] || {}, ok), l: Date.now() } }; } else if (pick !== undefined) save(q.id, { a: pick, r: 1, ...count(saved(q.id), ok), ...(B.flags[q.id] ? { f: 1 } : {}) }); else if (B.flags[q.id]) save(q.id, { f: 1 }); }
    const all = { ...store.usmle?.b, [B.id]: { l: Date.now(), n: m.all, c: m.right, b: m.blank, m: Math.max(1, Math.round((now - B.t0) / 6e4)), step: B.step, topic: B.topic } };
    saveOwn({ a: own, b: Object.fromEntries(Object.entries(all).sort((x, y) => y[1].l - x[1].l).slice(0, 60)) }); saveBlock({ ...B, over: 1, m });
  }
  const topicBars = rows => `<ul class="parts">${rows.map(x => `<li><b>${esc(topicName(x.p))}</b>${bar(x.c, x.n, `${x.pct}% right`)}<span>${x.c} of ${x.n} right, ${x.pct}%</span></li>`).join('')}</ul>`;
  function result(B, qs) {
    return top('Block finished', '') + `<section class="in sheet"><p class="big"><b>${B.m.right} of ${B.m.all}</b> right, ${Math.round(B.m.right / B.m.all * 100)}%</p>${B.m.blank ? `<p>${plural(B.m.blank, 'question')} left blank. Blank answers count as wrong. The USMLE takes no marks away for a wrong answer, so always choose one.</p>` : ''}<p class="note">This is practice accuracy. It is not a USMLE score and does not predict a pass.</p><div class="row"><button class="btn" data-do="ubnew">Set up another block</button><a class="btn alt" href="#usmle-results">All my results</a></div><h2>By topic, weakest first</h2>${topicBars(Study.totals(Object.entries(B.m.topics).map(([t, [c, n]]) => [t, c, n])))}
<h2>Review every question</h2><ol class="review">${qs.map((q, i) => { const pick = B.picks[q.id], ok = pick === q.a; return `<li><details><summary>${ok ? icon.ok : icon.no}<span class="sr">${ok ? 'Correct: ' : 'Missed: '}</span><span>${i + 1}. ${esc(Reviews.cut(q.q, 150))}${B.flags[q.id] ? ' <b>(flagged)</b>' : ''}</span></summary><div class="stem">${paras(q.q)}</div>${pictures(q.m, 'Pictures from the question')}<p>Your answer: <b>${pick === undefined ? 'none' : esc(q.o[pick])}</b>. Correct answer: <b>${esc(q.o[q.a])}</b>.</p>${q.own ? whyOwn(q) : whyLibrary(q) + `<p><a href="#usq-${q.id}">Open it in the library to add a note</a></p>`}</details></li>`; }).join('')}</ol></section>`;
  }
  TICKS['usmle-block'] = c => { const B = store.ublock; if (!B || B.over) return; c.textContent = clock((B.ends - Date.now()) / 1000); if (Date.now() > B.ends) { toast('Time is up. Here are your results.'); render(); } };

  /* ---------- Results ---------- */
  V['usmle-results'] = () => {
    const l = need('list'), t = top('USMLE results', 'Your answers from blocks, the library and single questions.'); if (!l) return t + waitFor('list');
    const own = builtIn().flatMap(q => { const x = did()[q.id]; return x ? [{ s: q.step, t: q.topic, c: x.c ?? +!!x.ok, n: x.n || 1 }] : []; }), lib = Object.keys(store).filter(k => k.startsWith('ulib-')).flatMap(k => Object.entries(store[k].i || {})).flatMap(([id, x]) => { const r = rowOf.get(id); return r && x.n ? [{ s: stepOf(r), t: l.topics[r[TOPIC]], c: x.c, n: x.n }] : []; }), all = [...own, ...lib], n = all.reduce((k, x) => k + x.n, 0), c = all.reduce((k, x) => k + x.c, 0), done = blocks();
    if (!n && !done.length) return t + '<section class="in sheet"><p>Nothing here yet. Finish a block or answer a question from the library.</p><p><a class="btn" href="#usmle-block">Start a timed block</a></p></section>';
    const topics = Study.totals(all.map(x => [x.t, x.c, x.n])), steps = Study.totals(all.map(x => [STEPS[x.s] || 'Step not stated', x.c, x.n]));
    return t + `<section class="in sheet"><dl class="facts"><div><dt>Questions answered</dt><dd>${thousands(n)}</dd></div><div><dt>Right</dt><dd>${n ? Math.round(c / n * 100) : 0}%</dd></div><div><dt>Blocks finished</dt><dd>${done.length}</dd></div><div><dt>Block average</dt><dd>${done.length ? `${Math.round(done.reduce((k, b) => k + b.c / b.n, 0) / done.length * 100)}%` : 'None yet'}</dd></div></dl><p class="note">This is practice accuracy. It is not a USMLE score and does not predict a pass.</p><h2>By topic, weakest first</h2>${topicBars(topics)}<h2>By step</h2>${topicBars(steps)}<p><a class="btn alt" href="#usmle-library" data-do="uswork">Review wrong and flagged questions</a></p>
${done.length ? `<h2>My blocks</h2><ul class="hist">${done.map(b => `<li><span>${b.c} of ${b.n} right${b.m ? ` in ${plural(b.m, 'minute')}` : ''}. ${STEPS[b.step] || 'Any step'}, ${b.m ? b.topic ? topicName(b.topic).toLowerCase() : 'all topics' : 'from your OET site'}</span><small>${new Date(b.l).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</small></li>`).join('')}</ul>` : ''}</section>`;
  };
  DO.uswork = () => { F = { step: '', year: '', subject: '', source: '', status: 'work', q: '', show: 20 }; };

  /* ---------- Source PDFs ---------- */
  let S = { q: '', left: false };
  const pdfDone = f => store.done?.i?.['us-' + f.f];
  function pdfs() {
    const got = files.list.files.filter(f => f.n.toLowerCase().includes(S.q.toLowerCase().trim()) && (!S.left || !pdfDone(f)));
    return `<p role="status">${plural(got.length, 'file')}</p><ul class="cases pdfs">${got.map(f => `<li class="card"><b>${f.f ? ext(pdf(f.f), f.n) : esc(f.n)}</b><small>${[f.y || 'Year not stated', f.p && plural(f.p, 'page'), f.q && plural(f.q, 'question'), f.mb && `${f.mb} MB`].filter(Boolean).join(', ')}</small>${f.f ? `<label class="tick"><input type="checkbox" data-updf="${f.f}" ${pdfDone(f) ? 'checked' : ''}> Finished<span class="sr"> ${esc(f.n)}</span></label>` : '<small>A question bank without a PDF. Its questions are in the library.</small>'}${f.s >= 0 ? `<button class="link" data-do="ussource" data-i="${f.s}">See its questions<span class="sr"> from ${esc(f.n)}</span></button>` : ''}</li>`).join('')}</ul>`;
  }
  V['usmle-files'] = () => { const l = need('list'), t = top('Source PDFs', 'The original question files, with their pages and worked explanations.'); return l ? t + `<section class="in sheet"><div class="filters"><label>Search<input type="search" id="up-q" data-up="q" value="${esc(S.q)}"></label><label class="tick"><input type="checkbox" id="up-left" data-up="left" ${S.left ? 'checked' : ''}> Hide finished ones</label></div><div id="uspdfs">${pdfs()}</div><details class="key"><summary>About these files</summary><ul class="phrases">${l.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></details></section>` : t + waitFor('list'); };
  DO.ussource = b => { F = { step: '', year: '', subject: '', source: b.dataset.i, status: 'all', q: '', show: 20 }; go('usmle-library'); };

  /* ---------- Typing and choosing ---------- */
  let wait;
  document.addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (d.unote) save(d.unote, { note: t.value }, true);
    else if (d.uf === 'q') { F.q = t.value; F.show = 20; list = []; clearTimeout(wait); wait = setTimeout(() => { const box = $('#uslist'); if (!box) return; if (F.q.trim() && !files.words && !broken.words) load('words').catch(() => {}).then(() => { const b = $('#uslist'); if (b) b.innerHTML = rows(); }); box.innerHTML = rows(); }, 200); }
    else if (d.up === 'q') { S.q = t.value; $('#uspdfs').innerHTML = pdfs(); }
    else if (d.ub === 'n' || d.ub === 'mins') { const [low, high] = d.ub === 'n' ? [1, 40] : [5, 120]; P[d.ub] = Math.min(high, Math.max(low, Math.round(+t.value) || low)); $('#ub-count').textContent = poolText(pool().length); }
  });
  document.addEventListener('change', e => {
    const t = e.target, d = t.dataset;
    if (d.us) { U = { step: d.us, id: '', pick: null }; render(false); $('#us-' + d.us)?.focus(); }
    else if (d.uf && d.uf !== 'q') { F[d.uf] = t.value; F.show = 20; list = []; $('#uslist').innerHTML = rows(); }
    else if (d.ub === 'n' || d.ub === 'mins') t.value = P[d.ub];
    else if (d.ub) { P[d.ub] = t.value; render(false); $('#ub-' + d.ub)?.focus(); }
    else if (d.ustep) { save(d.ustep, { s: t.value || undefined }); render(false); $('#usstep')?.focus(); }
    else if (d.up === 'left') { S.left = t.checked; $('#uspdfs').innerHTML = pdfs(); }
    else if (d.updf) { const i = { ...store.done?.i }; if (t.checked) i['us-' + d.updf] = { l: Date.now() }; else delete i['us-' + d.updf]; put('done', { i }); }
  });
  document.addEventListener('submit', e => { if (e.target.dataset.form !== 'stats') return; const v = ['a', 'b', 'c', 'd'].map(k => Math.max(0, +$('#st-' + k).value || 0)); $('#stats').innerHTML = `<table><tbody>${biostats(...v).map(([n, x, how]) => `<tr><th scope="row">${n}<small>${how}</small></th><td>${x}</td></tr>`).join('')}</tbody></table>`; });

  /** Brings in the site's own USMLE work: { id: { answer, revealed, reviewed, flagged, note, step } }. Work done here is kept. */
  function bringIn(raw) {
    let n = 0; const add = {};
    for (const [id, x] of Object.entries(raw || {})) {
      const key = /^private-usmle-([a-f0-9]{24})$/.exec(id)?.[1]; if (!key || !x || typeof x !== 'object' || saved(key).l) continue;
      const a = /^[A-L]$/.test(x.answer) ? x.answer.charCodeAt(0) - 65 : undefined, y = { ...(a === undefined ? {} : { a }), ...(x.revealed || x.reviewed ? { r: 1 } : {}), ...(x.flagged ? { f: 1 } : {}), ...(typeof x.note === 'string' && x.note.trim() ? { note: x.note.slice(0, 4000) } : {}), ...(STEPS[x.step] ? { s: x.step } : {}) };
      if (Object.keys(y).length) { (add[key[0]] ||= {})[key] = { ...y, l: Date.now() }; n++; }
    }
    for (const k in add) put('ulib-' + k, { i: { ...store['ulib-' + k]?.i, ...add[k] } });
    // The keys are in the packs, so answers that were already checked are marked when their packs arrive.
    const open = Object.values(add).flatMap(x => Object.entries(x)).filter(([, x]) => x.r && x.a !== undefined).map(([id]) => id); if (open.length) markLater(open).catch(() => {});
    return n;
  }
  /** The site's finished blocks: { step, completedAt, correct, percentCorrect, total }. It keeps no minutes and no blanks. */
  function bringBlocks(list) {
    const b = {};
    for (const x of Array.isArray(list) ? list : []) {
      const l = Date.parse(x?.completedAt), n = Number(x?.total), c = Number.isFinite(x?.correct) ? x.correct : Math.round(Number(x?.percentCorrect) * n / 100), id = `site-${l}`;
      if (l && l <= Date.now() && n > 0 && c >= 0 && c <= n && !store.usmle?.b?.[id]) b[id] = { l, n, c, step: STEPS[x.step] ? x.step : '', topic: '' };
    }
    const n = Object.keys(b).length; if (n) saveOwn({ b: { ...store.usmle?.b, ...b } }); return n;
  }
  async function markLater(ids) {
    if (!files.list) await load('list');
    for (const id of ids) { const r = rowOf.get(id); if (!r?.[SCORED]) continue; const p = String(r[PACK]); if (!files[p]) await load(p); const x = saved(id); if (!x.n) save(id, count({}, files[p].find(q => q.i === id).a === x.a)); }
  }
  return { bringIn, bringBlocks };
};
