// Separates the doctor's card from the patient's card where a scan prints both, and lists the tasks on the
// doctor's card, so the player sees only their own side and can check which tasks they covered.

const HEAD = /(?:^|\n)[^\n]{0,14}?(?:R?ROLE\s?-?\s?PLAY(?:ER)?(?:[’'`]?S)?[^\n]{0,4}\s?CARD|(?:C\s?|E[CG] ?|C?A)?ANDID\w{2,5}\s?(?:[’'`]?S)?\s?CARD|(?<=ROLEPLA)YER CARD|YER CARD)[^\n]*/gi;
const SETTING = /(?:^|\n)[^\nA-Za-z]{0,6}SETTING\b/gi, THEIRS = 'PATIENT|CUSTOMER|CARER|PARENT|RELATIVE|MOTHER|FATHER|DAUGHTER|SON', OURS = 'DOCTOR|NURSE|PHARMACIST|PHYSIOTHERAPIST|SURGEON';
const label = names => new RegExp(`(?:^|\\n)[^\\w\\n]*(?:${names})(?:\\/\\w+)?[^\\w\\n]*(?:\\n|:|\\s{3,}|\\s(?=You|The|This|An?\\b))`, 'i');
const count = (text, re) => (text.match(re) ?? []).length, wordy = text => count(text, /[a-z]{3,}/gi) >= 30;
/** Above 0 when the text is written to the patient ("Ask the doctor…"), below 0 when it is written to the clinician. */
const voice = text => count(text, /\b(?:the|your|this) (?:doctor|nurse|pharmacist|physiotherapist)\b/gi) + count(text, /\byou(?:'re| are) (?:a |the |an )?(?:\d|\w+ years|parent|mother|father|worried|anxious|concerned)/gi) * 2 + (label(THEIRS).test(text) ? 2 : 0) + (/ROLE\s?-?\s?PLAY\w*\W{0,3}S?\W?\s*CARD|^\W*YER CARD/im.test(text) ? 3 : 0)
  - count(text, /\b(?:the|your|this) (?:patient|parent|carer)\b/gi) - count(text, /\bhe\s?\/\s?she|his\s?\/\s?her|him\s?\/\s?her\b/gi) - (label(OURS).test(text) ? 2 : 0) - (/ANDID\w{2,5}\W{0,3}S?\W?\s*CARD/i.test(text) ? 3 : 0);
/** A card often ends with the heading of the next one. */
const ends = text => { const at = [...text.matchAll(HEAD)].at(-1)?.index ?? 0; return (at > text.length * .6 && !wordy(text.slice(at)) ? text.slice(0, at) : text).trim(); };

/** Returns { card, patient } when the print holds both sides, or null when it holds one. */
export function splitCard(text) {
  const cuts = [0, ...[HEAD, SETTING].flatMap(re => [...text.matchAll(re)].map(m => m.index)), ...[...text.matchAll(/END OF SPEAKING TEST|PRACTICE TEST \d+/g)].map(m => m.index), text.length].sort((a, b) => a - b), bits = []; let from = 0;
  // A heading on its own belongs to the card under it.
  for (const at of cuts.slice(1)) { const bit = text.slice(from, at); if (wordy(bit) || at === text.length) { bits.push(bit.trim()); from = at; } }
  const all = bits.filter(wordy).map((bit, i) => ({ i, bit, v: voice(bit) })), ours = all.filter(x => x.v < 0), theirs = all.filter(x => x.v > 0); if (!ours.length || !theirs.length) return null;
  const card = ours.map(x => ({ ...x, n: Math.min(6, tasksOf(x.bit).length) + (label(OURS).test(x.bit) ? 10 : 0) })).sort((a, b) => b.n - a.n || a.i - b.i)[0], side = x => Math.abs(x.i - card.i) - (label(THEIRS).test(x.bit) ? 10 : 0), near = theirs.sort((a, b) => side(a) - side(b))[0];
  return near.v - card.v > 3 ? { card: ends(card.bit), patient: ends(near.bit) } : null;
}

/** Cards read by eye from the original pages (scripts/game-cards.txt): id -> { D, P, fix }. */
export function readCards(text) {
  const all = new Map(); let ids = [], side = null;
  for (const [n, line] of text.split('\n').entries()) {
    const bad = why => { throw Error(`game-cards.txt line ${n + 1}: ${why}`); }, rest = line.slice(2).trim(); if (!line.trim() || line[0] === '#') continue;
    if (line[0] === '@') { ids = rest.split(/\s+/); const card = { fix: [] }; for (const id of ids) { if (all.has(id)) bad(`${id} is there twice`); all.set(id, card); } side = null; continue; }
    const card = all.get(ids[0]) ?? bad('no card id above this line');
    if (line[0] === '~') { const [wrong, right] = rest.split(/ =>(?: |$)/); if (!wrong || right === undefined) bad('expected "wrong => right"'); card.fix.push([wrong, right]); }
    else if (/^[DP] /.test(line)) { const bits = rest.split(' | '); if (bits.length !== 3 && !(line[0] === 'D' && bits.length === 2)) bad(`${bits.length} parts`); side = card[line[0]] = { setting: bits[0], role: bits.length > 2 ? bits[1] : '', text: bits.at(-1), tasks: [] }; }
    else if (line.startsWith('- ') && side) side.tasks.push(rest); else bad('not understood');
  }
  return all;
}
/** One side written out as a card. */
export const cardText = (side, role) => `SETTING: ${side.setting}\n\n${side.role || role}: ${side.text}\n\nTASK\n${side.tasks.map(x => `• ${x}`).join('\n')}`;

const SLIPS = [[/\b([Cc])oncem/g, '$1oncern'], [/\b([Rr])etum(s|ed|ing)?\b/g, '$1eturn$2'], [/\b([Bb])um(s|ed|ing)\b/g, '$1urn$2'], [/\b([Tt])um(s|ed|ing)?\b(?! my)/g, '$1urn$2'], [/\btreatrnent/g, 'treatment'], [/[@€¢6(]\s?\.g[.,]+,?(?=\s)/g, x => (x[0] === '(' ? '(' : '') + 'e.g.,'], [/\be\.9\./g, 'e.g.'], [/\bhis[/\\]ner\b/g, 'his/her'], [/\bhin\/her\b/g, 'him/her'], [/\bwil!/g, 'will'], [/\bina\b/g, 'in a'], [/(\S[^\S\n]|[(“‘"])\|(?=['’]?[a-z ])/g, '$1I'], [/\bSampie\b/g, 'Sample'], [/[E€]xpiain|€xplain/g, 'Explain'], [/([a-z)]|[A-Z]{2})\.([A-Z][a-z])/g, '$1. $2'], [/([a-z]) ([,;]) /g, '$1$2 '], [/\be\.g(?=[, ])/g, 'e.g.'], [/(\w)-\s(?=(?:old|op|operative|the-counter)\b)/g, '$1-'], [/mmol\/[|lI1](?=\W)/g, 'mmol/L'], [/ \|s /g, ' is ']];
// Printed around the card, never part of it.
const AROUND = /cambridge|boxhill|language ass|lang\w+ ass|sub-?test|speaking (?:t(?:ask|est)|module)|practice test|sample (?:role|test|answer|material)|time allowed|www\.|https?:|jump to|page \d+ of|last modified|scanned by|role-?play developed|logical language|interlocutor (?:cue|role)|role player|occupational english|\d\d\/\d\d\/\d{4}|candidate information|tests \d+ .{1,3} \d+ with|^[\W_]*$|^\W*\w{0,2}\W*(?:MEDICINE|NURSING|PHYSIOTHERAPY)\W*$|^\W*(?:\d+\.?|[a-z])\W*$/i, AROUND_CAPS = /\b(?:JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|[NM]OVEMBER|DECEMBER|UNE \d)\b|^\W*(?!(?:an|as|at|be|by|do|go|he|if|in|is|it|me|my|no|of|on|or|so|to|up|us|we|GP|ED)\b)[A-Za-z]{2}\W*$|\bCARD\b|\bOET\b|O ?E ?T\]?\W+E?@?|LANGUAGE|Role ?play \d+$|Cue[ -]?[Cc]ard|^\W*Role ?Play\w* Card|Nursing Task Card/;
/** The card without the scan's headings, stray marks and usual misread letters. */
export function tidy(text) {
  for (const [wrong, right] of [...SLIPS, [/[\uE000-\uF8FF]/g, '•'], [/^[^\S\n]*(?:I |\W)?[^\S\n]*(TASKS?|Tasks?)\b[^\S\n]*[:.]?[^\S\n]*(?:g[E€]\b)?/gm, '$1\n'], [/^(\s*\d)\.(?=[A-Za-z])/gm, '$1. ']]) text = text.replace(wrong, right);
  return text.split('\n').filter(x => !x.trim() || !(AROUND.test(x) || AROUND_CAPS.test(x))).map(x => x.replace(/^(\s*)[|{}_~\\]+\s*/, '$1').replace(/^\s*I\s+(?=(?:SETTING|PATIENT|DOCTOR|Setting|Patient|Doctor|Nurse)\b|[©®¢°«»*■▪●·•]\s|e [A-Z])/, '').replace(/^(\s*)(?:[©®¢°«»*■▪●·◦]|[eo+](?:[@©»])?|[@©]|[-–])\s+(?=[A-Z‘“'"(])/, '$1• ').replace(/^\s*[*.,–-]\s+(?=[a-z])/, '').replace(/(?:\s+[|_~\\.,‘’©«]+)+\s*$/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim()
    // Some scans read the headings as a column of their own, before all the text.
    .replace(/^\W*SETTING\W*\n+\W*(DOCTOR|PATIENT|CARER|PARENT)\W*\n+(?:\W*TASKS?\W*\n+)([^\n]{4,60})\n+([^]*)$/, (all, who, place, rest) => { const at = rest.search(/^\s*•/m); return at < 0 ? all : `SETTING ${place}\n\n${who} ${rest.slice(0, at).trim()}\n\nTASK\n\n${rest.slice(at)}`; }).replace(/\n{3,}/g, '\n\n').trim();
}

const VERB = '(?:accept|acknowledge|address|advise|agree|allay|apologi[sz]e|answer|ask|assure|be|begin|break|calm|caution|check|clarify|conclude|confirm|congratulate|continue|convince|counsel|deal|decline|describe|determine|discuss|display|educate|elicit|emphasi[sz]e|empathi[sz]e|encourage|enquire|ensure|establish|explain|explore|express|find|finish|gather|give|go over|greet|highlight|identify|impress|include|inform|inquire|instruct|insist|introduce|invite|listen|maintain|make|mention|negotiate|obtain|offer|outline|persuade|point|promote|provide|question|re-?assure|recommend|refer|refuse|remind|request|resist|respond|review|say|seek|show|speak|state|stress|suggest|summari[sz]e|support|sympathi[sz]e|take|talk|tell|try|urge|use|validate|warn)';
const START = new RegExp(`^(?:(?:briefly|sensitively|tactfully|gently|firmly|politely|strongly|clearly|sympathetically|\\w+ly),? )?(?:do not |don’t )?${VERB}\\b`, 'i'), MARK = /^\s*(?:•|\d\d?[.)])\s+(?=\S)/;
/** The tasks on a clinician's card, one line each. */
export function tasksOf(card) {
  const from = /(?:^|\n)\W*TASKS?\b\W*/i.exec(card), lines = card.slice(from ? from.index : 0).replace(/^\W*TASKS?\b[^\S\n]*[:.]?/i, '').split('\n'), out = []; let open = false;
  // A list with its bullets intact says where each task starts. Where the scan lost some, a new sentence that starts with a task verb does.
  const marks = lines.filter(x => MARK.test(x)).length, sure = marks > 1 && !lines.slice(0, lines.findIndex(x => MARK.test(x))).some(x => x.trim());
  for (const raw of lines) {
    const line = raw.replace(MARK, '').replace(/\s+/g, ' ').trim(), done = !out.length || /[.?!)]\W{0,3}$/.test(out.at(-1)); if (!line) { open = open && !done; continue; }
    const starts = MARK.test(raw) ? sure || START.test(line) || done : /^[A-Z]/.test(line) && START.test(line) && (!open || done && !sure);
    if (starts) { out.push(line); open = true; } else if (open || sure && out.length) { out[out.length - 1] += ' ' + line; open = true; }
  }
  // Some scans join two tasks with a misread bullet: "… walker + Educate the patient".
  const each = out.flatMap(x => x.split(new RegExp(`\\s(?:[+*•°«¢©®]|e|\\d\\.)\\s(?=(?:[A-Z][a-z]+ly )?(?:${VERB})\\b)`)).flatMap(y => y.split(/\s[+*•°«¢©®]\s(?=[A-Z])/)));
  return each.map(x => x.replace(/\s*[|~_©®¢«»*•°]+\s*/g, ' ').replace(/ ([,.;:)])/g, '$1').replace(/\( /g, '(').replace(/(\w)- (?=(?:the|old|op|[a-z]+ectomy)\b)/g, '$1-').trim().replace(/[\s,;:.–-]+$/, '').replace(/(\betc|\be\.g|\bi\.e)$/, '$1.').replace(/^./, c => c.toUpperCase())).filter((x, i, all) => x.split(' ').length > 1 && all.indexOf(x) === i);
}

/** The setting and background above the tasks, without the scan's headings, or '' when they cannot be told apart. */
export function backgroundOf(card, tasks) {
  if (!tasks.length) return ''; const first = tasks[0].split(' ').slice(0, 3).map(w => w.replace(/[^\w]/g, '.')).join('\\W+'), at = card.search(new RegExp(first, 'i')); if (at < 0) return '';
  const OUR = `(?:(?:School|Coronary Care) )?(?:Nurse|NURSE|Doctor|DOCTOR|Pharmacist|PHARMACIST|Physiotherapist|PHYSIOTHERAPIST|PHYSIO|Physio|Surgeon|SURGEON)`, top = card.slice(0, at);
  const setting = /SETTING[^\S\n]*:?[^\S\n]*([A-Za-z][^\n]{4,70})/i.exec(top)?.[1].replace(new RegExp(`^(?:${OUR}|TASK)\\b.*`), '').trim() || (top.split('\n').map(x => x.trim()).find(x => x.length < 60 && /^[A-Z][^.]*\b(?:Clinic|Practice|Hospital|Department|Ward|Surgery|Centre|Unit|Room|Home)\b[^.]*$/.test(x)) ?? '');
  // A heading is cut from its line. The word "doctor" where a sentence runs on to a new line stays.
  const drop = new RegExp(`^\\W*(?:[a-zI] )?(?:(?:SETTING|Setting)\\b\\W*|(?:TASKS?|Tasks?)\\b\\W*$|${OUR}(?=\\s*:|\\s*$|\\s{3,}|\\s+(?:You|Your|The|This|A|An|He|She|It)\\b)\\W*)`);
  const lines = top.split('\n').map((x, i, all) => { const cut = x.replace(drop, ''); return cut !== x && !cut.trim() && /^\s*\w+\.\s*$/.test(x) && i && all[i - 1].trim() ? x : cut; }).map(x => x.replace(/\s+/g, ' ').trim()).filter(x => /[a-z0-9]{2}/i.test(x) && x !== setting);
  const text = lines.join(' ').replace(/[\s*•°©¢«]+$/, '').replace(/^[^\w‘'"]+/, ''); return count(text, /[a-z]{3,}/gi) >= 14 && /[.?!)]\W*$/.test(text) && count(text, /[^\w\s.,;:()'’‘“”"/&%?!–—°+-]/g) < 3 ? `${setting ? setting.replace(/\s+/g, ' ').replace(/^./, c => c.toUpperCase()) + '\n' : ''}${text.replace(/^./, c => c.toUpperCase())}` : '';
}
