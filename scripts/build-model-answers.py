#!/usr/bin/env python3
"""Build public/material-practice/model-answers.json from content/model-answers/*.txt.

Each answer block is tied to the published Telegram card files (by sha256 prefix).
A prefix must match exactly one file already published in public/material-practice/index.json,
so drafted answers can never point at private (unpublished) originals.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'content/model-answers'
INDEX = ROOT / 'public/material-practice/index.json'
OUT = ROOT / 'public/material-practice/model-answers.json'
ROLES = {'D': 'doctor', 'P': 'patient'}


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
            current = answers[card_id] = {'id': card_id, 'title': '', 'source': '', 'phrases': [], 'turns': []}
            continue
        if current is None:
            sys.exit(f'{where}: text before the first "=== id" line')
        role = re.match(r'^([DP]):\s+(.+)$', line)
        if role:
            current['turns'].append({'role': ROLES[role.group(1)], 'text': role.group(2)})
            continue
        key = re.match(r'^(title|source|shas|phrases):\s*(.+)$', line)
        if not key:
            sys.exit(f'{where}: unrecognised line {line[:60]!r}')
        name, value = key.groups()
        if name == 'phrases':
            current['phrases'] = [item.strip() for item in value.split('|') if item.strip()]
        elif name == 'shas':
            for prefix in value.split():
                matches = [sha for sha in published if sha.startswith(prefix.lower())]
                if len(matches) != 1:
                    sys.exit(f'{where}: sha prefix {prefix} matches {len(matches)} published files')
                by_sha.setdefault(matches[0], []).append(current['id'])
        else:
            current[name] = value
    return answers, by_sha


def main():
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
    for card in answers.values():
        if not card['title'] or len(card['turns']) < 6 or card['turns'][0]['role'] != 'doctor':
            sys.exit(f"{card['id']}: needs a title and a doctor-led dialogue of 6+ turns")
        if not any(card['id'] in ids for ids in by_sha.values()):
            sys.exit(f"{card['id']}: not linked to any published card file")
    payload = {'version': 1, 'kind': 'drafted-model-answers', 'answers': answers, 'bySha': dict(sorted(by_sha.items()))}
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{len(answers)} model answers linked to {len(by_sha)} card files -> {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
