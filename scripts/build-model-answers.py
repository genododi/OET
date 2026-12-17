#!/usr/bin/env python3
"""Build public/material-practice/model-answers.json from content/model-answers/*.txt.

Each answer block is tied to published card files by sha256 prefix, optionally narrowed to the
pages that hold that card inside a multi-card PDF (``shas: d4fb0462@49 d4fb0462@52-53``).
A prefix must match exactly one file already published in public/material-practice/index.json,
so drafted answers can never point at private (unpublished) originals.

Blocks are role-play dialogues (``D:``/``P:`` lines) or, with ``kind: letter``, writing-task
model letters (``L:`` paragraph lines).

Letters can also belong to the app's own writing tests. Benchmark tests find theirs by book page;
other tests are named with a ``tests: official:1`` line, which needs no published file. ``kept:`` and
``left:`` explain which case notes the letter uses and which it omits.

``--pending FILE`` also writes the Telegram speaking cards and writing tasks that still have
no drafted answer, so new cards fetched by the daily sync are flagged for drafting.
"""
import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'content/model-answers'
INDEX = ROOT / 'public/material-practice/index.json'
OUT = ROOT / 'public/material-practice/model-answers.json'
ROLES = {'D': 'doctor', 'P': 'patient'}
RECENT = ROOT / 'public/recent-materials.json'
CATALOG = ROOT / 'public/imported-resources/catalog.json'
BENCHMARK = ROOT / 'src/data/benchmarkCollection.json'
OFFICIAL_TESTS = [f"official:{path.name.split('-')[1]}" for path in sorted((ROOT / 'public/official-exam-text').glob('sample-*-writing.json'))]


def parse(path, published):
    answers, by_sha, current = {}, {}, None
    for number, raw in enumerate(path.read_text(encoding='utf-8').splitlines(), 1):
        line = raw.strip()
        where = f'{path.name}:{number}'
        if not line or line.startswith('#'):
            continue
        if line.startswith('=== '):
            card_id = line[4:].strip()
            if not re.fullmatch(r'[a-z0-9-]+', card_id) or card_id in answers:
                sys.exit(f'{where}: bad or duplicate id {card_id!r}')
            current = answers[card_id] = {'id': card_id, 'kind': 'dialogue', 'title': '', 'source': '', 'phrases': [], 'turns': [], 'letter': [], 'pages': {}}
            continue
        if current is None:
            sys.exit(f'{where}: text before the first "=== id" line')
        role = re.match(r'^([DP]):\s+(.+)$', line)
        if role:
            current['turns'].append({'role': ROLES[role.group(1)], 'text': role.group(2)})
            continue
        paragraph = re.match(r'^L:\s+(.+)$', line)
        if paragraph:
            current['letter'].append(paragraph.group(1))
            continue
        key = re.match(r'^(title|source|shas|phrases|kind|tests|kept|left):\s*(.+)$', line)
        if not key:
            sys.exit(f'{where}: unrecognised line {line[:60]!r}')
        name, value = key.groups()
        if name == 'phrases':
            current['phrases'] = [item.strip() for item in value.split('|') if item.strip()]
        elif name == 'shas':
            for token in value.split():
                link = re.fullmatch(r'([0-9a-f]{8,64})(?:@(\d+)(?:-(\d+))?)?', token.lower())
                if not link:
                    sys.exit(f'{where}: bad sha link {token!r}')
                prefix, first, last = link.groups()
                matches = [sha for sha in published if sha.startswith(prefix)]
                if len(matches) != 1:
                    sys.exit(f'{where}: sha prefix {prefix} matches {len(matches)} published files')
                current.setdefault('file', matches[0])  # the file holding the card itself; the app opens this one
                ids = by_sha.setdefault(matches[0], [])
                if current['id'] not in ids:
                    ids.append(current['id'])
                if first:
                    pages = current['pages'].setdefault(matches[0], [])
                    pages.extend(n for n in range(int(first), int(last or first) + 1) if n not in pages)
        elif name == 'tests':
            current['tests'] = value.split()
        elif name == 'kind':
            if value not in ('dialogue', 'letter'):
                sys.exit(f'{where}: kind must be dialogue or letter')
            current['kind'] = value
        else:
            current[name] = value
    return answers, by_sha


def link_tests(answers, by_sha, entries, named):
    """The model letters for each in-app writing test, and the tests that still have none."""
    tests = {}
    for entry in entries:
        if entry['skill'] != 'writing':
            continue
        sha, pages = entry['sourceSha256'], set(range(entry['startPage'], entry['endPage'] + 1))
        tests[f"benchmark:{entry['id']}"] = [card for card in by_sha.get(sha, ()) if answers[card]['kind'] == 'letter' and pages & set(answers[card]['pages'].get(sha, ()))]
    for test in named:
        tests[test] = []
    for card_id, answer in answers.items():
        for test in answer.pop('tests', ()):
            if test not in tests:
                sys.exit(f'{card_id}: unknown writing test {test}')
            tests[test].append(card_id)
    return {test: ids for test, ids in tests.items() if ids}, [test for test, ids in tests.items() if not ids]


CANDIDATE = re.compile(r'candidate (card|cue)|role ?pl\w*\W{0,3}(card|yer)', re.I)
NOT_CARD = re.compile(r'listening|reading sub|plab|correction feedback|ticket id|criteria score|yours (sincerely|faithfully)'
                      r'|roleplay structure|roleplay preparation|sub-test overview|dos and don.?ts|overall communicative', re.I)


def is_card(text):
    """A role-play scenario card. Candidate and role-player cards describe the same scenario."""
    if NOT_CARD.search(text):
        return False
    return bool(CANDIDATE.search(text) or (re.search(r'\bsetting\b', text, re.I) and re.search(r'\btasks?\b', text, re.I)
                and re.search(r'\b(doctor|nurse|pharmacist|physiotherapist|dentist|patient|carer|parent)\b', text, re.I)))


SIGNED = re.compile(r'yours (sincerely|faithfully)', re.I)
# Guides, courses and collections that already print sample letters or answered role-plays.
ANSWERED = re.compile(r'sample|answer|model|grade ?a|corrected|benchmark|guide|advice|grammar|course|criteria|tips|vocab|phrases|recalls? with', re.I)
# A file holding real case notes is a task even when a sample letter follows them.
CASE_TASK = re.compile(r'case notes[\s\S]*writing task', re.I)
# Notes photographed or scanned too poorly to read still show in the filename.
NOTES_FILE = re.compile(r'(^|[\s_-])(case )?notes?([\s_.-]|$)', re.I)
# Photos of a marked or handwritten reply, saved beside the case notes, are not tasks themselves.
REPLY_PHOTO = re.compile(r'^(correction|suggestion|letter|score)\b', re.I)
TASK = re.compile(r'case notes|writing task|write (a|an) (letter|referral|discharge)|letter of (referral|advice)', re.I)


def pending_cards(published, answers, by_sha):
    """Telegram speaking cards / writing tasks (by page) that no drafted answer covers yet."""
    telegram = {f['sha256'] for f in json.loads(RECENT.resolve().read_text())['files']
                if any(s.get('kind') == 'telegram' for s in f.get('sources', []))}
    covered = {}
    for sha, ids in by_sha.items():
        for card_id in ids:
            pages = answers[card_id].get('pages', {}).get(sha)
            covered.setdefault(sha, set()).update(pages or {'all'})
    pending = []
    for file in json.loads(CATALOG.read_text())['files']:
        sha, skills = file['sha256'], set(file.get('skills', []))
        if sha not in telegram or sha not in published or file.get('duplicateOf') or not skills & {'speaking', 'writing'}:
            continue
        if ANSWERED.search(file['filename']):
            skills = skills - {'writing'}  # speaking cards still count: "guides" also print unanswered ones
        if 'all' in covered.get(sha, ()) or not skills & {'speaking', 'writing'}:
            continue
        try:
            data = json.loads((ROOT / 'public' / file['textPath']).read_text())
        except (OSError, ValueError, KeyError):
            data = {}
        pages = data.get('pages') or [{'number': 1, 'text': data.get('text', '')}]
        image = file['format'] in ('jpg', 'jpeg', 'png', 'heic', 'webp')
        if sum(len(SIGNED.findall(page.get('text') or '')) for page in pages) >= 3:
            skills = skills - {'writing'}  # the file already prints sample letters for its tasks
        whole = '\n'.join(page.get('text') or '' for page in pages)
        sampled = 'writing' in skills and len(pages) <= 4 and CASE_TASK.search(whole)
        found = []
        for page in pages:
            text = page.get('text') or ''
            kind = ('speaking' if 'speaking' in skills and is_card(text)
                    else 'writing' if 'writing' in skills and TASK.search(text) and not NOT_CARD.search(text) else None)
            if kind is None and sampled and TASK.search(text) and 'yours' in text.lower():
                kind = 'writing'
            if kind is None and image and len(text.strip()) < 80 and not REPLY_PHOTO.search(file['filename']):
                kind = 'unreadable photo'
            if kind and page['number'] not in covered.get(sha, ()):
                found.append({'page': page['number'], 'kind': kind, 'start': ' '.join(text.split())[:140]})
        if not found and sha not in covered and 'writing' in skills and len(pages) <= 4 and NOTES_FILE.search(file['filename']):
            found.append({'page': pages[0]['number'], 'kind': 'writing', 'start': 'Case notes by filename; read the original file'})
        if found:
            pending.append({'sha256': sha, 'filename': file['filename'], 'format': file['format'], 'pages': found})
    return pending


DESKTOP = ROOT / 'src/data/desktopMaterials.generated.json'
MEDIA = {'mp3', 'm4a', 'wav', 'ogg', 'flac', 'aac', 'webm', 'mp4', 'mov'}
INSTRUCTION = re.compile(r'using the information|write (a|an|the) ([\w-]+ ){0,4}letter (to|of|for)|writing task', re.I)
NOTES = re.compile(r"case ?notes|patient('s)? (details|history|record)|discharge (plan|summary)|today.?s visit|medical (record|history)", re.I)
OTHER_PROFESSION = re.compile(r'(sub\W?test|profession|test)[\W\d_]{0,60}(nurs|pharmac|physio|dentist|occupational therap|speech path|radiograph|podiat|optomet|dietet|veterin)'
                              r'|you are (a|an|the) ([\w-]+ ){0,4}(nurse|pharmacist|physiotherapist|dentist|occupational therapist|podiatrist|optometrist|dietitian|veterinarian)'
                              r'|you are \w+ \w+, (a|an|the) ([\w-]+ ){0,4}nurse', re.I)
MEDICINE = re.compile(r'(sub\W?test|profession)[\W\d_]{0,60}(medicine|doctor)|you are (a|an|the) ([\w-]+ ){0,4}(doctor|gp|general practitioner)', re.I)
# Files read by hand whose own text cannot say so: scans of nursing tasks, and guides without case notes.
KNOWN = SOURCE / 'without-letter.json'


def page_texts(file):
    try:
        data = json.loads((ROOT / 'public' / file['textPath']).read_text())
    except (OSError, ValueError, KeyError):
        data = {}
    return [(page['number'], page.get('text') or '') for page in data.get('pages') or [{'number': 1, 'text': data.get('text', '')}]]


def writing_tasks(files, by_sha, answers, known=None):
    """Case-note tasks found in the text of any published file (PDF, photo, Word...), with any letter the file itself prints.

    The app uses this to open such files on the Writing tab and to show their answers, whatever the importer's skill guess was.
    """
    tasks = {}
    for file in files:
        sha = file['sha256']
        if sha in tasks or file['format'] in MEDIA:
            continue
        texts = dict(page_texts(file))
        whole = '\n'.join(texts.values())
        drafted = any(answers[card]['kind'] == 'letter' for card in by_sha.get(sha, ()))
        # Without a drafted letter, a long book is a collection or a course rather than a writing card.
        if not drafted and (len(texts) > 40 or not (INSTRUCTION.search(whole) and NOTES.search(whole))):
            continue
        letters = [number for number, text in texts.items() if SIGNED.search(text)]
        entry = {'pages': len(texts)}
        # Books and corrected-letter collections print many letters; only a short file's letter answers its own task.
        if letters and len(texts) <= 8:
            # A letter often starts on the page before its signature.
            entry['letters'] = sorted({number for last in letters for number in (last - 1, last)
                                       if number in texts and (number == last or re.search(r'^\s*dear\b', texts[number], re.I | re.M))})
        if not drafted:
            listed = next((kind for kind, shas in (known or {}).items() if any(sha.startswith(prefix) for prefix in shas)), None)
            nursing = '(nurse)' in file.get('relativePath', '').lower() or (OTHER_PROFESSION.search(whole[:6000]) and not MEDICINE.search(whole[:6000]))
            if listed or nursing:
                entry[listed or 'otherProfession'] = True
        tasks[sha] = entry
    return dict(sorted(tasks.items()))


TITLE = r'(?:associate professor|professor|dr|mr|mrs|ms|miss|master|baby)\.?'


def case_identity(answer):
    """Who a drafted letter is about and who it is for, as loose patterns that survive scanning errors."""
    reference = next((line for line in answer['letter'] if line.startswith('Re:')), '')
    patient = re.match(rf"Re:\s*(?:{TITLE}\s+)?([A-Za-z' -]+)", reference, re.I)
    names = patient.group(1).split() if patient else []
    if not names:
        return None
    greeting = next((line for line in answer['letter'] if line.startswith('Dear')), '')
    to = re.match(rf"Dear\s+{TITLE}\s+([A-Za-z' ]+)", greeting, re.I)
    body = ' '.join(answer['letter'][answer['letter'].index(reference) + 1:]).lower()
    ignored = {word.lower() for word in names} | {'writing', 'further', 'assessment', 'management', 'referral', 'history', 'patient', 'yours', 'sincerely', 'faithfully'}
    facts = {word for word in re.findall(r'[a-z]{7,}|\d[\d./]+', body) if word not in ignored}
    surname = rf'{re.escape(names[-1][:5])}'
    full = rf'\b{re.escape(names[0][:4])}\w*\W+(?:\w+\W+)?{surname}' if len(names) > 1 else rf'\b{TITLE}\W+{surname}'
    return {'name': (names[0][:4].lower(), names[-1][:5].lower()), 'patient': re.compile(full, re.I),
            'recipient': re.compile(rf"{TITLE}\W+(?:\w+\W+){{0,2}}{re.escape(to.group(1).split()[-1][:6])}", re.I) if to else None, 'facts': facts}


def same_case(identity, text):
    """The same patient name is not enough: the recipient or most clinical details must match too."""
    if not identity['patient'].search(text):
        return False
    low = text.lower()
    addressed = bool(identity['recipient'] and identity['recipient'].search(text))
    if identity.get('shared') and not addressed:
        return False
    shared = sum(fact in low for fact in identity['facts']) / max(1, len(identity['facts']))
    return shared >= 0.45 or (shared >= 0.3 and addressed)


TASK_START = re.compile(r'time allowed|read the cases? ?notes|\btask \d+\b|candidate number', re.I)


def link_same_cases(files, answers, by_sha):
    """Link each drafted letter to every published copy of its case: duplicates, photos, Word files and collections."""
    identities = {card_id: identity for card_id, answer in answers.items() if answer['kind'] == 'letter' and ('file' in answer or 'tests' not in answer) and (identity := case_identity(answer))}
    people = [identity['name'] for identity in identities.values()]
    for identity in identities.values():
        # One patient can appear in two tasks (a transfer and a discharge); then the recipient must decide.
        identity['shared'] = people.count(identity['name']) > 1
    added = []
    for file in files:
        sha = file['sha256']
        if file['format'] in MEDIA:
            continue
        pages = page_texts(file)
        whole = '\n'.join(text for _, text in pages)
        low = whole.lower()
        matches = {}
        for card_id, identity in identities.items():
            if card_id in by_sha.get(sha, ()) or not all(part in low for part in identity['name']) or not identity['patient'].search(whole):
                continue
            if len(pages) <= 4:
                if same_case(identity, whole):
                    matches[card_id] = set()
                continue
            found = set()
            for index, (number, text) in enumerate(pages):
                if identity['patient'].search(text) and same_case(identity, '\n'.join(part for _, part in pages[index:index + 3])):
                    found.add(number)
                    for following, part in pages[index + 1:index + 3]:
                        if TASK_START.search(part):
                            break
                        found.add(following)
            if found:
                matches[card_id] = found
        for card_id, found in matches.items():
            by_sha.setdefault(sha, []).append(card_id)
            added.append((sha, card_id))
            # A short file about one patient is one task: its answer belongs to every page.
            if found and (len(pages) > 8 or len(matches) > 1):
                answers[card_id]['pages'][sha] = sorted(found)
    return added


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--pending', type=Path, help='write uncovered Telegram cards/tasks to this JSON file')
    args = parser.parse_args()
    published = set(json.loads(INDEX.read_text())['files'])
    answers, by_sha = {}, {}
    for path in sorted(SOURCE.glob('*.txt')):
        file_answers, file_shas = parse(path, published)
        clash = answers.keys() & file_answers.keys()
        if clash:
            sys.exit(f'{path.name}: duplicate ids {sorted(clash)}')
        answers.update(file_answers)
        for sha, ids in file_shas.items():
            by_sha.setdefault(sha, []).extend(ids)
    files = [file for path in (DESKTOP, CATALOG) if path.exists() for file in json.loads(path.read_text())['files'] if file['sha256'] in published]
    linked = link_same_cases(files, answers, by_sha)
    by_test, tests_without_letter = link_tests(answers, by_sha, json.loads(BENCHMARK.read_text())['entries'], OFFICIAL_TESTS)
    in_tests = {card_id for ids in by_test.values() for card_id in ids}
    for card in answers.values():
        if not card['title']:
            sys.exit(f"{card['id']}: needs a title")
        if card['kind'] == 'dialogue' and (len(card['turns']) < 6 or card['turns'][0]['role'] != 'doctor' or card['letter']):
            sys.exit(f"{card['id']}: needs a doctor-led dialogue of 6+ turns")
        if card['kind'] == 'letter' and (len(card['letter']) < 4 or card['turns']):
            sys.exit(f"{card['id']}: a model letter needs 4+ L: paragraphs and no dialogue turns")
        if not card['pages']:
            del card['pages']
        if card['kind'] == 'dialogue':
            del card['letter']
        else:
            del card['turns']
        if card['id'] not in in_tests and not any(card['id'] in ids for ids in by_sha.values()):
            sys.exit(f"{card['id']}: not linked to any published card file or writing test")
    tasks = writing_tasks(files, by_sha, answers, json.loads(KNOWN.read_text()))
    payload = {'version': 1, 'kind': 'drafted-model-answers', 'answers': answers, 'bySha': dict(sorted(by_sha.items())), 'byTest': by_test, 'writingTasks': tasks}
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    summary = {'modelAnswers': len(answers), 'letters': sum(a['kind'] == 'letter' for a in answers.values()), 'cardFiles': len(by_sha), 'linkedCopies': len(linked), 'writingTasks': len(tasks),
               'writingTests': len(by_test), 'testsWithoutLetter': len(tests_without_letter), 'withoutLetter': sum(1 for sha, task in tasks.items() if not task.get('guide') and not task.get('letters') and not task.get('otherProfession')
                                    and not any(answers[card]['kind'] == 'letter' for card in by_sha.get(sha, ())))}
    if args.pending:
        pending = pending_cards(published, answers, by_sha)
        args.pending.parent.mkdir(parents=True, exist_ok=True)
        args.pending.write_text(json.dumps({'version': 1, 'files': pending, 'tests': tests_without_letter}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        summary.update(pendingFiles=len(pending), pendingCards=sum(len(f['pages']) for f in pending) + len(tests_without_letter))
    print(json.dumps(summary))


if __name__ == '__main__':
    main()
