// Supplied papers whose layout the site's own question finder cannot read. Each was checked by hand
// against its file. The texts and recordings are still read from the study library at build time.

const letters = (...texts) => texts.map((text, i) => ['ABCD'[i], text]);
const lines = text => text.split('\n').map(x => x.trim()).filter(Boolean);
const WHICH = letters('Text A', 'Text B', 'Text C', 'Text D');
const partA = (which, which_, short, complete) => [
  ...which.map((q, i) => ({ id: `A-${i + 1}`, n: i + 1, q, o: WHICH, ...(i ? {} : { g: `Questions 1 to 7: decide which text (A, B, C or D) the information comes from.\n${which_}` }) })),
  ...short.map((q, i) => ({ id: `A-${i + 8}`, n: i + 8, q, ...(i ? {} : { g: 'Questions 8 to 13: answer with a word or short phrase from one of the texts.' }) })),
  ...complete.map((q, i) => ({ id: `A-${i + 14}`, n: i + 14, q, ...(i ? {} : { g: 'Questions 14 to 20: complete each sentence with a word or short phrase from one of the texts.' }) })),
];
/** Turns "text ___ text" into the flow the game draws, with one gap for each run of underscores. */
const gaps = (text, prefix, first = 1) => { let n = first - 1; return text.split(/(_{3,})/).filter(Boolean).map(x => /^_/.test(x) ? { q: `${prefix}-${++n}` } : x); };
const gapQs = (prefix, from, to, answers = []) => Array.from({ length: to - from + 1 }, (_, i) => ({ id: `${prefix}-${from + i}`, n: from + i, q: `Gap ${from + i}`, ...(answers[i] ? { a: answers[i] } : {}) }));

/* A Word file of Part C practice: a passage, its questions with the options run together, and the printed keys. */
function partC(text) {
  const parts = [], keys = []; let passage = [], qs = []; const all = lines(text);
  const close = () => { if (qs.length) { parts.push({ passage, qs }); passage = []; qs = []; } };
  for (let i = 0; i < all.length; i++) {
    const line = all[i], q = /^(\d+)\.\s+(.+)$/.exec(line);
    // The key prints as "1. B2. A3. B".
    if (/^\d+\.\s*[A-D](?:\d+\.\s*[A-D])+$/.test(line)) { keys.push([...line.matchAll(/\d+\.\s*([A-D])/g)].map(m => m[1])); continue; }
    if (q && /^A\./.test(all[i + 1] ?? '')) { qs.push({ n: +q[1], q: q[2], o: [...all[++i].matchAll(/([A-D])\.\s*(.*?)(?=(?<=[a-z.”’)])[B-D]\.\s|$)/g)].map(m => [m[1], m[2].trim()]) }); continue; }
    close(); passage.push(line);
  }
  close();
  if (parts.length !== 10 || keys.length !== 10 || parts.some((p, i) => p.qs.length !== keys[i].length || p.qs.some(q => q.o.length !== 4))) throw Error('The Part C practice file has changed. Check scripts/game-extra-tests.mjs.');
  return parts.map(({ passage, qs }, at) => {
    const head = passage.findIndex(x => /^(?:T?opic:|extract \d+:)/i.test(x)), body = passage.slice(head < 0 ? 1 : head + 1).filter(x => !/questions \d+.\d+|^choose /i.test(x));
    const topic = head < 0 ? 'Brain technology that predicts mental health' : passage[head].replace(/^[^:]*:\s*/, '');
    return { topic, body: body.join('\n\n'), qs: qs.map((q, i) => ({ id: `${at}-${q.n}`, ...q, a: keys[at][i] })) };
  });
}

/** Returns [entry, test] pairs. `byStart` finds a supplied file by the start of its SHA-256; `pagesOf` reads its text. */
export async function extraTests(byStart, pagesOf) {
  const file = start => { const f = byStart(start); if (!f) throw Error(`The library no longer holds ${start}`); return f; };
  const textOf = async start => (await pagesOf(file(start))).map(p => p.text).join('\n\n');
  const sheet = async (start, label) => [{ p: label, x: (await textOf(start)).replace(/\n\s*\n/g, '\n').trim(), u: file(start).assetPath }];
  const tests = [], add = (id, s, title, parts, start, more = {}) => tests.push([{ id: `extra-${id}`, k: 'test', s, set: 'files', title, ...more }, { paper: file(start).assetPath, parts }]);

  const c = partC(await textOf('094d7d62'));
  for (const [i, [from, to, title]] of [[0, 3, 'Part C practice 1: three texts'], [3, 5, 'Part C practice 2: two texts'], [5, 10, 'Part C practice 3: five very hard texts']].entries())
    add(`part-c-${i + 1}`, 'reading', title, c.slice(from, to).map((p, n) => ({ name: `Text ${n + 1}`, part: 'C', notice: 'ChatGPT wrote this text, its questions and its key. It is practice, not an OET paper.', left: [{ p: p.topic, x: p.body, u: file('094d7d62').assetPath }], qs: p.qs })), '094d7d62');

  add('mini-reading', 'reading', 'Mini mock Reading Part A: childhood anaemia', [{ name: 'Part A', part: 'A', notice: 'The supplied file has no answer key for this part. The supplied files for Parts B and C lost most of their options.', left: await sheet('dcbbc7f6', 'Texts A to D'),
    qs: partA(['areas of the body not suitable for injection?', 'optimal nutrition for children with anaemia?', 'appropriate age ranges for additional iron intake?', 'the effects of inappropriately administered iron?', 'whether to check if the child’s mother has a history of anaemia?', 'recommended daily doses of iron for breastfed babies?', 'how best to weigh children under 2 years of age?'], 'In which text can you find information about',
      ['How long should pressure be maintained after an injection of iron?', 'For how long should a parent be encouraged to breastfeed?', 'Where should haemoglobin levels be checked?', 'What two types of milk should be avoided if the child is under 1 year of age?', 'How much iron does a 6 year old child require if they are not anaemic?', 'What areas of the body are best avoided for iron injections?'],
      ['Children who are … still require supplementation if solely breastfed.', 'For children older than 6 months, one dose of … should be given if iron deficiency anaemia is suspected.', 'After the injection it is advised that the patient ….', 'In certain ethnic populations, … may be more prevalent.', 'If safe storage is a concern, … should be done twice per week.', 'Children over the age of 12 months may need diet modification to reach … the recommended daily dose of iron.', 'Along with weight, length and height, a child’s … should also be recorded.']) }], 'fb180dfe');

  const pair = (g, q, a, b, answer) => ({ g, q, o: letters(a, b), ...(answer ? { a: answer } : {}) }), numbered = (part, first, qs) => qs.map((q, i) => ({ id: `${part}-${first + i}`, n: first + i, ...q }));
  const heard = (start, label) => ({ sound: [{ u: file(start).assetPath, l: label }] });
  add('mini-listening', 'listening', 'Mini mock Listening: Parts A, B and C', [
    { name: 'Part A', part: 'A', ...heard('d4eeade2', 'Part A recording'), key: file('8df2354c').assetPath,
      flow: [{ h: 'You hear an orthopaedic surgeon talking to a patient named Gavin Massey. Complete the notes with a word or short phrase.' }, ...gaps(`
Patient: Gavin Massey
Reason for referral: revision surgery

Background
• first noticed pain in back ___ ago
• initially suspected sciatica
• now think radiating from ___
• hip replacement surgery 16 years ago

Impact on daily life
• trouble sitting for periods over 10 minutes
• feeling of ___ when sitting
• cannot lift ___
• difficulty sleeping
• dislikes ___

Medical history
• hypertension (10 years +)
• ___ (5 years)
• adult-onset asthma (6 years)
• ___ (1 month)
• ___ (especially winter or dry weather)

Patient concerns from previous surgery
• anxious about anaesthetic (spinal block)
• ___ (not as expected)
• could not ___ at work
• restricted ___
• regrets lack of ___ post-surgery`, 'A')],
      qs: gapQs('A', 1, 12, ['14 months', 'right hip', 'pressure', 'grand daughter / granddaughter', 'taking so much medication', 'irritable bowel syndrome', 'pre diabetes / prediabetes', 'eczema', 'recovery time', 'meet deadlines', 'hobbies', 'physiotherapy']) },
    { name: 'Part B', part: 'B', ...heard('abb04977', 'Part B recording'), notice: 'The supplied file kept two options for each question.', qs: numbered('B', 13, [
      pair('You hear two nurses discussing their work attire.', 'What do they agree about?', 'A uniform provides a more professional appearance.', 'Scrubs provide a higher standard of hygiene.', 'B'),
      pair('You hear a podiatrist giving advice to a patient about her Achilles tendonitis.', 'The podiatrist instructs the patient to avoid running', 'for extended periods of time.', 'barefoot on hard surfaces.', 'B'),
      pair('You hear a radiographer briefing a patient about the importance of remaining still during a procedure.', 'What is the patient concerned about?', 'falling asleep during the procedure', 'a sudden numbness of the arm', 'B'),
      pair('You hear a ward manager reminding a group of nursing assistants of their role and responsibility.', 'The manager explains that', 'they must document any change in patient conduct or condition.', 'their patient care must be assigned by a senior member of staff.', 'B'),
      pair('You hear a registered nurse providing a handover of a patient’s progress.', 'What does her colleague need to do?', 'Confirm with the doctor before giving the patient his medication.', 'Contact the appropriate staff member who will transfer the patient.', 'B'),
      pair('You hear a consultant discussing the history of a patient’s injured shoulder.', 'What does the consultant think is the most likely cause of the injury?', 'insufficient preparation before playing sport', 'an overuse of the joint during an activity', 'B')]) },
    { name: 'Part C', part: 'C', ...heard('4867ee9d', 'Part C recording'), notice: 'Only questions 21 to 23 are here, with two options each and no key. The supplied file lost the other options for 19, 20 and 24.', qs: numbered('C', 21, [
      pair('You hear Professor Beth Cartmill giving a presentation on traumatic brain injury (TBI) to a group of medical professionals.', 'Professor Cartmill feels that recognising someone’s emotional state is', 'more than simply mirroring their feelings.', 'central in establishing a bond between people.'),
      pair(undefined, 'Professor Cartmill mentions the case of her first participant in order to', 'illustrate the emotional torment resulting from TBI.', 'show a marked contrast between the features of TBI.'),
      pair(undefined, 'What point does Professor Cartmill make about treatment options?', 'Further research into emotion recognition is needed.', 'All available interventions should be trialled.')]) },
  ], '8df2354c', { audio: 1 });

  const kidney = (await pagesOf(file('bde62165'))).find(p => p.number === 2);
  add('organ-donation', 'reading', 'Reading Part A: organ donation (two of its four texts)', [{ name: 'Part A', part: 'A', notice: 'The supplied file holds only two of the four texts and no key, so some questions cannot be answered from it.', left: [{ p: 'The two supplied texts', x: kidney.text.trim(), u: `${file('bde62165').assetPath}#page=2` }],
    qs: partA(['Australians generally view organ donation in a positive light?', 'In 2011, exactly about 1000 individuals were awaiting an organ transplant?', 'A person might be born with an organ that has a defect in its functions?', 'Not every patient with organ failure is suited to a transplant?', 'At present, machines are not available to stand in for organs like the heart, liver, lungs or pancreas?', 'Factors predicting the willingness of patients to talk to people about death or live donations?', 'The rate of consent for organ donation is below 60 per cent?'], 'In which text can you find information about',
      ['In Australia, what is the percentage ready for organ donations?', 'For what reason may a person’s organ fail?', 'In what conditions can a donation be made?', 'What precautions are made before the transplant?', 'What are the advantages of living kidney transplant?', 'Why is the rate of family approval low?'],
      ['The majority of Australians show their acceptance to donate their ….', 'Examples of the organs that may require transplant are … and ….', 'An organ may fail when a person develops a disease such as …, which occurs when the … of a person’s heart muscles is greatly inhibited.', 'Transplantation will be greatly considered if it is likely to be a …, and a full … of possible organ recipients will be undertaken first.', 'Seeking a kidney from a living donor is always a(n) ….', 'Researchers found that less than half the patients were willing to talk to others who tended to be ….', 'A vast majority of those who were aware of the consent approach are ….']) }], 'bde62165');

  add('depression', 'reading', 'Reading summary: depression in teenagers', [{ name: 'Summary', part: 'A', notice: 'This is the older OET summary task, with no key in the supplied file. Fill each gap with a word or short phrase from the texts.',
    left: (await pagesOf(file('e40471bf'))).map(p => ({ p: `Texts, page ${p.number}`, x: p.text.replace(/\n\s*\n/g, '\n').trim(), u: `${file('e40471bf').assetPath}#page=${p.number}` })),
    flow: gaps(`National mental health statistics show that children as young as ___ can have mental problems. Therefore it is very important that parents be aware of the ___ of mental problems including depression. This is particularly important for adolescents as the highest ___ of mental problems and disorders is among the ___ age group.

However, parents are not always the first to notice the signs of ___. In the case of Ben, ___ was first to notice that Ben ___ in his usual activities. In the case of ___, her friends were the first to notice her ___ interest in daily life.

Parents should seek professional advice if they notice a sudden change in their children’s eating or ___ patterns. ___ teenagers may suddenly ___ weight. Likewise, they may ___ sleeping at night or they may sleep more than usual. In Ben’s case, he suffered from ___ and often slept up to ___ per night. On the other hand, Mary ___ insomnia caused by her ___ control negative thinking.

School ___ are often first to suspect depression because young people who are depressed often have poor ___ so they cannot pay attention in class. As a result, grades often ___. Falling grades only add to the depression as affected youth already feel ___ and ___.

Depression should be taken ___ by parents and both ___ checks are recommended. Although ___ medication has become a common treatment for adolescents ___ from depression, recent research from Monash University indicates that ___ may lead to a more ___ improvement. This therapy helps the student develop more positive ___ as well as ways ___ to different situations. Teenagers are taught techniques to help them ___ and interact ___. ___ in group activities is also encouraged.`, 'S'), qs: gapQs('S', 1, 33) }], '887a2c9c');
  return tests;
}
