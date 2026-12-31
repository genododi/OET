// Finds the writing papers and role-play cards inside the learner's supplied files that the site
// has no model answer for, so the game can offer them too. build-game.mjs calls it in each build.

// Lessons, personal corrections and scans that name a task but do not print a paper to do.
const NOT_PAPERS = /ALL NEEDED NOTES|Grammar-Writing|Writing guidance|OET-SUBSCRIPTION|corrected letters|writing مهم|Do and Don|Strategies you can use|Authentic Reading|JE PROMETS|Jane Simms plus/i;
// Pages that print only the end of a set of notes, or a scan too poor to use.
const PART_ONLY = /^(?:Tom Riddle|Robert Griffith|FB_IMG_1561640989298|FB_IMG_1560336843791|pg 1|IMG_20190628_104358|IMG_20190630_155028|IMG_20190624_104512)\.|^(?:Dr Ashgan - Writing L - Pharmacy.*#17|notes and letter\.pdf#3|Writing-Pharmacisits-Notes-1\.pdf#40)$/;
// Readers the task sentence names in a way that cannot be read by rule, or that the scan misspells.
const READERS = { 'OET-Writing for all professions': { 8: 'the maternal and child health nurse' }, 'oet_writing_tasks_final': { 7: 'Dr Andrew McDonald', 30: 'the patient’s daughter', 33: 'the Board', 35: 'the patient’s wife' }, 'Doctor’s_Guide': { 1649: 'Dr John Expert' }, 'Dr Ashgan': { 1: 'Mr Smith’s medical practitioner', 9: 'Mr Davidson', 30: 'Mrs Paloma’s oncologist' }, 'Kenneth Phillips': { 1: 'Dr Maureen Martinson' }, 'Writing Nurses1-10': { 15: 'Bill O’Riley' }, 'Kate-Murray': { 1: 'Kate Murray’s parents' }, 'Harry Kovacs': { 2: 'John Dyer' }, 'Alfred Billy': { 51: 'a physiotherapy centre' }, 'BenchmarkCASENOTES': { 35: 'the general surgery ward residential nurse', 52: 'the patient’s community health nurse' }, 'Rosalind Hinds': { 1: 'the community midwifery team' }, 'Margaret Helen Martin': { 1: 'the Director of Nursing' }, 'inform letter': { 1: 'the parents' } };
// Cards whose setting is printed apart from its label, or that need the topic to tell them apart.
const CARD_TITLES = { '4_5911077697513068252': { 3: 'Suburban Pharmacy: a teenager’s rash after climbing a tree', 4: 'Suburban Pharmacy: a red, itchy eye before a wedding', 6: 'Community Pharmacy: a chesty cough for more than a week', 7: 'Community Pharmacy: missed blood pressure tablets', 9: 'Community Pharmacy: a nasal spray that has stopped helping', 10: 'Community Pharmacy: “You gave me the wrong tablets”', 12: 'Community Pharmacy: athlete’s foot', 13: 'Hospital Pharmacy: going home on warfarin at 78', 15: 'Community Pharmacy: a first cold sore', 16: 'Hospital Pharmacy: forgotten and doubled diabetes tablets', 18: 'Hospital Pharmacy: a toddler going home on amoxicillin', 19: 'Community Pharmacy: a verruca on the foot' }, 'Doctor’s_Guide': { 1876: 'Medical Clinic: tiredness, joint pain and skin irritation', 2092: 'Suburban Clinic: a 47-year-old with gout' }, '1da8c4e6': { 4: 'Hospital Rehabilitation Unit: after a stroke', 5: 'Suburban Physiotherapy Clinic: a 63-year-old office worker', 2: 'Hospital Rehabilitation Unit: a broken thigh bone', 7: 'Hospital: a dislocated shoulder' }, 'photo_2026-11-12_1.': { 1: 'Emergency Department: a child with gastroenteritis' }, 'photo_2026-11-24_153.': { 1: 'Suburban Clinic: red, itchy eyes' }, 'speaking book': { 11: 'Psychiatric Ward: a patient who stops medication', 17: 'Gastroenterology Clinic: irritable bowel syndrome', 2: 'Suburban Clinic: a child’s broken forearm' }, 'IMG_20190624_181457': { 1: 'Hospital Ward: a doubt about medication' }, 'IMG_20190624_181434': { 1: 'Hospital Ward: new type 2 diabetes' }, 'New Oet Speaking Cards': { 22: 'Children’s Hospital Ward: a three-year-old’s admission', 32: 'Children’s Hospital Ward: a parent seeking reassurance', 38: 'State Primary School: chickenpox' }, 'speaking test samples': { 7: 'Aged Care Facility: an elderly father' }, 'NEW 15 CARDS': { 11: 'Hospital Ward: a 23-year-old Ph.D. student' } };
const LESSON = /section overview|will always be given|will often include short|type of letter specified in the task|falling outside of this word range|a letter of transfer or discharge, or|general healthcare setting|Dos and Don.ts|where is the consultation taking place|= HIGH performance/i;
const lesson = text => LESSON.test(text.replace(/\s+/g, ' '));
const TASK = /writing\s+task/i, ASK = /using the information|write (?:a|an) (?:\w+ ){0,3}letter|write a (?:discharge summary|referral)|expand the relevant/i;
// How a paper opens, and the weaker signs that a page holds notes at all.
const OPENS = /writing sub-?test|read (?:the|\(he) (?:following )?cases? notes|read the notes|assume that|today.?s date|^\W*(?:case )?notes\W*$|case notes?:|patient (?:details|history)|^\W*(?:patient|name|patient.?s name)\s*:|you are (?:\w+ ){0,3}(?:a|an|the) /im;
const NOTES = /date of birth|\bDOB\b|histor|diagnos|medication|treatment|admi(?:t|ssion)|discharge|patient/i;
const LETTER = /^\s*(?:\d+[ .)]*)?Dear\b/im, SIGNED = /yours (?:sincerely|faithfully)[^\n]*(?:\n[^\n]*){0,2}/gi;
// The heading a paper prints above its notes, which can be pages before its task.
const HEAD = /time allowed|read the [^.]{0,80}\bbelow/i;
/** Some pages print lines in a font whose letters were stored 25 places too low: "7VZ[" is "Post". */
const LOW = { '\u0003': ' ', ò: '–', '¶': '–', Ä: 'fi', Ɉ: 'ff', º: '‘', '»': '’', '\u082e': '•' };
export const unshift = text => /\u0003[^\n]*\u0003/.test(text) ? text.replace(/^([ \t]*\u082e *[^\n\u0003]{1,2})\n[ \t]*\u0003 ?/gm, '$1').split('\n').map(line => {
  if (!/\u0003|\u082e/.test(line)) return line;
  const plain = /^(?:[ \t]*[\d.]+(?=\u0003)|[^\u0003]*[b-z][^\u0003 ]*)?/.exec(line)[0];
  return plain + line.slice(plain.length).replace(/[^ \t]/g, c => LOW[c] ?? (c < 'b' ? String.fromCharCode(c.charCodeAt(0) + 25) : c));
}).join('\n') : text;
const words = text => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ');
/** Runs of four words, which still match when two scans of one paper differ a little. */
const runs = text => { const w = words(text), set = new Set(); for (let i = 0; i + 4 <= w.length; i++) set.add(w.slice(i, i + 4).join(' ')); return set; };

/** Remembers papers and says whether most of a new one is already there. */
function known(texts) {
  const where = new Map(); let count = 0;
  const add = set => { const id = count++; for (const x of set) { const list = where.get(x); if (!list) where.set(x, [id]); else if (list.length < 80) list.push(id); } };
  for (const text of texts) add(runs(text));
  return (text, most) => {
    const set = runs(text), hits = new Map(); for (const x of set) for (const id of where.get(x) ?? []) hits.set(id, (hits.get(id) ?? 0) + 1);
    const seen = Math.max(0, ...hits.values()) / (set.size || 1); if (seen < most) add(set); return seen >= most;
  };
}
/** How much of a scan is real words, judged by the words in the papers already in the game. */
function reader(texts) {
  const seen = new Map(); for (const text of texts) for (const w of new Set(text.toLowerCase().match(/[a-z]{3,}/g))) seen.set(w, (seen.get(w) ?? 0) + 1);
  return text => { const all = text.toLowerCase().match(/[a-z]{3,}/g) ?? []; return all.filter(w => seen.get(w) > 1).length / (all.length || 1); };
}
const tidy = text => text.replace(/\s+/g, ' ').replace(/[\s,.:;(–-]+$/, '').trim();
const NAME = '((?:[^.,;:•●®«]|(?<=\\b(?:Dr|Mr|Mrs|Ms|Or|St|Prof|K))\\.){3,80})';
const TO = [`letter[^.•●]{0,60}? to\\b\\s*:?,?\\s*${NAME}`, `address\\w* (?:the|your) letter to\\s*:?\\s*${NAME}`, `letter[^.•●]{0,40}? for\\b\\s*${NAME}`, `(?:refer|introduce)\\b[^.•●]{0,40}? to\\s*${NAME}`].map(x => new RegExp(x, 'i'));
const TAIL = /\s(?:(?:who|which|where|that|at|in|as|on|of \d+|with|from|outlining|detailing|informing|requesting|explaining|advising|suggesting|educating|about|regarding|summari[sz]ing|concerning|introducing|for|and|write|is|to|using|\d+)\b|\().*$/i;
/** "Dr Midori Yabe", read from the task sentence. */
function recipient(text) {
  const task = text.slice(Math.max(0, text.search(ASK))).replace(/\s+/g, ' ');
  for (const pattern of TO) { const name = tidy((pattern.exec(task)?.[1] ?? '').replace(/^(?:the|an?|your|his|her)\s+/i, '').replace(TAIL, '').replace(/^Or (?=[A-Z])/, 'Dr ')); if (name.length > 3 && !/^(?:him|her|them|it|write|refer|assess|advise|explain|be|task|others?|distribution|wife|instance|this|someone|sisters?)\b/i.test(name)) return name; }
  return '';
}
const JOBS = { Medicine: /medicine|doctors?|\bGP\b/gi, Nursing: /nurs(?:ing|es?)|midwi\w+/gi, Pharmacy: /pharmac\w+/gi, Physiotherapy: /physiotherap\w+/gi, Dentistry: /dent(?:al|ists?|istry)/gi, 'Occupational Therapy': /occupational therap\w+/gi, 'Speech Pathology': /speech patholog\w+/gi, Podiatry: /podiatr\w+/gi, Dietetics: /dieti[ct]\w+/gi, Radiography: /radiograph\w+/gi, 'Veterinary Science': /veterinar\w+/gi };
const job = text => Object.entries(JOBS).map(([name, re]) => [name, text.search(new RegExp(re.source, 'i'))]).filter(x => x[1] >= 0).sort((x, y) => x[1] - y[1])[0]?.[0];
/** The profession a paper is for: printed at its top, named in "you are a…", or in the file name. */
const profession = (text, name) => { const flat = text.replace(/\s+/g, ' '); return job(flat.slice(0, 170)) || job(/you (?:are|work)\b[^.]{0,90}/i.exec(flat)?.[0] ?? '') || job(name) || ''; };

/** The writing papers with no model letter. `files` holds { file, pages } for each supplied file. */
export function writingPapers(files, letters) {
  const seen = known(letters.map(l => l.notes)), readable = reader(letters.map(l => `${l.notes} ${l.model}`)), found = [];
  for (const { file, pages } of files) {
    if (NOT_PAPERS.test(file.filename)) continue;
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i].text; if (page.length > 9000 || !TASK.test(page) || !ASK.test(page)) continue;
      const task = page.search(ASK), end = page.slice(task).search(LETTER), own = end < 0 ? page : page.slice(0, task + end);
      // The notes often start a page or more before the task, so step back to where they open.
      let first = i, before = own.slice(0, own.search(TASK)); const opened = text => { const at = text.search(OPENS); return at >= 0 && words(text.slice(at)).length >= 70; };
      const stop = text => (TASK.test(text) && ASK.test(text)) || LETTER.test(text) || text.length > 9000;
      for (let back = i, text = before; back >= 0 && i - back <= 3; text = `${pages[--back]?.text ?? ''}\n\n${text}`) { if (opened(text)) { first = back; break; } if (!back || stop(pages[back - 1].text)) break; }
      // A model letter for the paper before can end at the top of the first page.
      const whole = [...pages.slice(first, i).map(p => p.text), own].join('\n\n'), signed = [...whole.matchAll(SIGNED)].at(-1); let text = whole.slice(signed ? signed.index + signed[0].length : 0).trim();
      const heading = text.search(/writing sub-?test|time allowed|read the (?:case )?notes/i); if (heading > 150 && !OPENS.test(text.slice(0, heading))) text = text.slice(heading);
      // Notes that run over several pages: go back to the page that prints the paper's heading.
      let start = first; const headed = at => HEAD.test((pages[at]?.text ?? '').slice(0, 500));
      if (!HEAD.test(text.slice(0, 500))) for (let at = first - 1; at >= Math.max(0, first - 3); at--) { const above = pages[at].text; if (above.length > 9000 || (TASK.test(above) && ASK.test(above)) || (LETTER.test(above) && !headed(at))) break; if (headed(at)) { start = at; text = [...pages.slice(start, first).map(p => p.text.trim()), text].join('\n\n'); break; } }
      if (lesson(text)) continue;
      if (!opened(text) && words(text).length < 170) continue;
      if (words(text).length < 110 || !NOTES.test(text) || seen(text, .45)) continue;
      const number = pages[first].number; if (PART_ONLY.test(file.filename) || PART_ONLY.test(`${file.filename}#${number}`)) continue;
      found.push({ file, page: number, at: pages[start].number, text, to: Object.entries(READERS).find(([name]) => file.filename.startsWith(name))?.[1][number] ?? recipient(own), job: profession(text, file.filename), clear: readable(text) });
    }
  }
  return found.filter(x => x.clear >= .66);
}

const BULLET = /(?:^|\n)\s*(?:[•·▪●*–►➢o©¢«e+®°]|-|\d\.)\s*\S/g;
const WORKER = '(?:nurse|doctor|pharmacist|physiotherapist|dentist|dietitian|podiatrist|optometrist|radiographer|vet|therapist|pathologist|gp)', PERSON = '(?:patient|parent|carer|client|customer|daughter|son|wife|husband|relative|mother|father)';
const THEIRS = /role-?\s?player.?s? card|interlocutor|examiner.?s? card|patient.?s card(?! has)/i, OURS = /candidate.?s? (?:cue|role|card)|candidate card/i;
const PATIENT = new RegExp(`\\b${PERSON}\\W{0,6}(?:I )?(?:you\\b|this morning, you|the patient is your|your (?:child|son|daughter)|the school nurse has)`, 'i'), CLINICIAN = new RegExp(`\\b${WORKER}\\W{0,6}(?:you\\b|your patient|a patient|the patient|this \\d+|a parent|an? \\d+|[A-Z]\\w+, aged)`, 'i');
const sideOf = text => { const theirs = text.search(PATIENT), ours = text.search(CLINICIAN); return OURS.test(text) ? 'doctor' : THEIRS.test(text) || (theirs >= 0 && (ours < 0 || theirs < ours)) ? 'patient' : 'doctor'; };
const isCard = text => words(text).length >= 45 && text.length <= 4500 && /\btasks?\b/i.test(text) && /\bsetting\b/i.test(text) && (text.match(BULLET) ?? []).length >= 2;
/** Drops the end of the card before, which a page can open with, and any model talk printed after the card. */
const alone = text => {
  const at = text.search(/role ?play(?:er)?\b[^\n]{0,14}\d|candidate|interlocutor|examiner|role-?\s?player|\bOET\b[^\n]*20\d\d|(?:^|\n)\W*setting\b/i), card = at > 60 ? text.slice(at) : text, task = Math.max(0, card.search(/\btasks?\b/i));
  const talk = card.slice(task).search(/\n\s*(?:N|D|P|Dr|Nurse|Doctor|Patient)\s*[:：]\s*\S/); return (talk < 0 ? card : card.slice(0, task + talk)).trim();
};
/** A short name for a card: its printed heading, or the setting and who the patient is. */
function cardTitle(text) {
  const flat = text.replace(/[|\[\]]/g, ' '), lead = flat.slice(0, Math.max(0, flat.search(/setting/i))).split('\n').map(x => x.trim()).find(x => /^[A-Z][A-Z ,'-]{4,60}$/.test(x) && !/OET|CARD|NURSING|MEDICINE|THERAPY|PATHOLOGY|SAMPLE|^SUB|OFFICIAL|PATIENT|TASK/.test(x));
  if (lead) return tidy(lead[0] + lead.slice(1).toLowerCase()).replace(/^Ar of/, 'Fear of');
  const setting = tidy((/setting\W*\s*([A-Z][^\n]{3,60})/i.exec(flat)?.[1] ?? '').replace(new RegExp(`\\s+(?:${WORKER}|${PERSON})\\b.*$`, 'i'), '').replace(/\s[A-Za-z]$/, ''));
  const about = /\b((?:an?|the|this|your)\s+[^.,;:]{0,24}\d+[- ]?(?:month|week|year)s?[- ]*old\b[^.,;:]{0,60}|parent of an? [^.,;:]{5,50}|(?:recently |been )?diagnosed with [^.,;:]{4,40})/i.exec(flat.replace(/-\s*\n\s*/g, '-').replace(/\s+/g, ' '))?.[1] ?? '';
  let who = tidy(about.replace(/^(?:the|this|your)\s+/i, '').replace(/^(?:elderly |middle-aged )?patient (?:(?:is|are)\s*)?/i, '').replace(/\s+(?:who|and|with|has|is|are|presents|patient)\b.*$/i, ''));
  if (who.length > 56) who = who.slice(0, 56).replace(/\s\S*$/, '');
  return [/^(?:patient|task|suburban$|physio)/i.test(setting) ? '' : setting, who].filter(Boolean).join(': ').replace(/^./, c => c.toUpperCase()) || 'Role-play card';
}
const cardJob = text => { const label = /\b(NURSING|MEDICINE|PHYSIOTHERAPY|PHARMACY|DENTISTRY|OCCUPATIONAL THERAPY|SPEECH PATHOLOGY|Occupational Therapy|Speech Pathology|Physiotherapy|Nursing|Medicine)\b/.exec(text)?.[1] ?? /(?:^|[\n|])\W*(?:\w+ ){0,3}(Nurse|Doctor)\W/i.exec(text)?.[1] ?? ''; return Object.keys(JOBS).find(name => new RegExp(JOBS[name].source, 'i').test(label)) ?? ''; };
/** A file of model talks prints each pair of cards as "Setting:, Patient:, Task:, Nurse:, Task:", often across two pages. */
function talks(pages) {
  let whole = ''; const starts = pages.map(p => { const at = whole.length; whole += `\n${p.text}`; return [at, p.number]; });
  const pairs = [...whole.matchAll(/\n[ \t]*([^\n]*)\n\s*Setting:[ \t]*([^\n]+)\n\s*Patient:([\s\S]{40,1600}?)\n\s*Nurse:([\s\S]{60,1600}?)(?=\n\s*(?:N|P|Nurse|Patient)\s*:|\n\s*\d+\.[^\n]*\n\s*Setting:|$)/g)]; if (pairs.filter(m => !/setting\s*:/i.test(m[3] + m[4])).length < 5) return null;
  return pairs.filter(m => /task/i.test(m[4]) && !/setting\s*:/i.test(m[3] + m[4])).flatMap(m => { const page = starts.findLast(([at]) => at <= m.index + 1)[1], name = /^\d+\.\s*(.{4,60})$/.exec(m[1].trim())?.[1]; return [['patient', 'Patient', m[3]], ['doctor', 'Nurse', m[4]]].map(([side, who, text]) => ({ page, side, title: name, text: `Setting: ${m[2].trim()}\n${who}: ${text.trim()}` })); });
}
/** Role-play cards with no model conversation. Where the file also prints the patient's card, it comes along as `patient`. */
export function rolePlays(files, cards) {
  const seen = known(cards.map(c => c.card)), readable = reader(cards.map(c => c.card)), found = [];
  for (const { file, pages } of files) {
    if (NOT_PAPERS.test(file.filename)) continue;
    // One page can print both cards, and otherwise the patient's card is usually the next page.
    const sides = talks(pages) ?? pages.flatMap(p => {
      if (lesson(p.text)) return [];
      const cuts = [0, ...[...p.text.matchAll(/(?:candidate|interlocutor|examiner|role-?\s?player)[^\n]{0,14}\bcard/gi)].map(m => m.index).filter(at => at > 200), p.text.length];
      return cuts.slice(1).map((end, i) => alone(p.text.slice(cuts[i], end))).filter(isCard).map(text => ({ page: p.number, text, side: sideOf(text), typed: p.extraction === 'text' }));
    });
    for (const [i, x] of sides.entries()) {
      const near = [sides[i - 1], sides[i + 1]].filter(y => y && y.side !== x.side && Math.abs(y.page - x.page) <= 1);
      // The patient's card is only worth a visit of its own when the clinician's card is not beside it.
      if (x.side === 'patient' && near.length) continue;
      // A typed card has no misread words, so a new subject's own words are not a poor scan.
      const clear = readable(x.text); if (clear < (x.typed && /^\W*SETTING\b/m.test(x.text) ? .72 : .8) || seen(x.text, .5)) continue;
      const place = text => words(/setting\W*([^\n]*)/i.exec(text)?.[1] ?? '').join('').slice(0, 10), theirs = near.find(y => y.page === x.page || (place(y.text).length > 5 && place(y.text) === place(x.text)));
      found.push({ file, page: x.page, text: x.text, side: x.side, title: Object.entries(CARD_TITLES).find(([name]) => file.filename.startsWith(name))?.[1][x.page] || x.title || cardTitle(x.text), job: x.side === 'patient' && /\bnurse/i.test(x.text) ? 'Nursing' : cardJob(x.text), clear, ...(theirs ? { patient: theirs.text } : {}) });
    }
  }
  return found;
}
