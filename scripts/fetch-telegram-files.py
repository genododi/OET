"""Fetch new study files from the owner's three OET Telegram groups, for .github/workflows/telegram.yml.

Reads attachments only: never message text, senders or other chats, and never writes to Telegram. A file is left
out, and only counted, when Telegram or the group protects it from saving, when it is a photo, a video, a voice
note or an archive (those need a person to look first), or when it looks personal rather than study material.
"""
import argparse
import datetime
import json
import os
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
GROUPS = ('OET beginners for all', 'OET study group for all', 'OET SPEAKING MASTER')
FORMATS = {'.pdf', '.docx', '.doc', '.pptx', '.mp3', '.m4a', '.wav', '.ogg'}
CATALOGS = ('src/data/desktopMaterials.generated.json', 'public/imported-resources/catalog.json')
# The owner's Mac reviewed everything up to its last finished check, including files it keeps private.
FIRST = datetime.datetime(2026, 12, 26, 15, 55, tzinfo=datetime.timezone.utc)
DAYS = 14
LARGEST = 200 * 1024 ** 2
PERSONAL_NAME = re.compile(r'passport|\bvisa\b|\bcv\b|resume|curriculum.?vitae|certificate|diploma|transcript of records|\bmy (?:result|score|letter)|score.?report|statement of results|invoice|receipt|payment|bank.?(?:statement|account)|salary|contract|\bid.?card|national.?id|boarding|ticket|registration form', re.I)
PERSONAL_TEXT = re.compile(r'statement of results[\s\S]{0,1500}(?:date of birth|candidate number)\W{0,4}\d|passport (?:no|number)\W{0,4}\w*\d|date of birth\W{0,4}\d{1,2}\W\d{1,2}\W(?:19|20)\d\d[\s\S]{0,400}(?:nationality|e-?mail\W)|curriculum vitae|\biban\b', re.I)


def plain(title):
    return re.sub(r'[^a-z0-9]+', ' ', title.casefold()).strip()


def choose_groups(chats, wanted=GROUPS):
    """The one group for each wanted name. Two groups of the same name are never guessed between."""
    chosen, problems = [], []
    for name in wanted:
        found = [chat for chat in chats if plain(chat.title or '') == plain(name)]
        if len(found) == 1:
            chosen.append(found[0])
        else:
            problems.append(f'{name}: {"not found in this Telegram account" if not found else "more than one group has this name"}')
    return chosen, problems


def safe_name(name, limit=150):
    name = re.sub(r'[\x00-\x1f\x7f/\\:*?"<>|\u200b-\u200f\u202a-\u202e\u2066-\u2069]+', ' ', name).strip(' .')
    stem, suffix = os.path.splitext(name)
    while len((stem + suffix).encode()) > limit:
        stem = stem[:-1]
    return stem.strip() + suffix


def why_left_out(message, group_protected=False):
    """None for a study document or recording, otherwise the reason it is only counted."""
    if group_protected or getattr(message, 'noforwards', False):
        return 'protected from saving'
    if getattr(message, 'photo', None):
        return 'photo'
    if getattr(message, 'voice', None) or getattr(message, 'video_note', None):
        return 'voice or video message'
    file = message.file
    suffix = os.path.splitext(file.name or '')[1].lower()
    if getattr(message, 'video', None) or getattr(message, 'gif', None) or getattr(message, 'sticker', None):
        return 'video or sticker'
    if suffix not in FORMATS:
        return 'other kind of file'
    if not file.size or file.size > LARGEST:
        return 'too large'
    if PERSONAL_NAME.search(file.name):
        return 'may be personal'
    return None


def looks_personal(path):
    if path.suffix.lower() != '.pdf':
        return False
    result = subprocess.run(['pdftotext', '-l', '3', str(path), '-'], capture_output=True, timeout=60)
    return bool(PERSONAL_TEXT.search(result.stdout.decode(errors='replace')))


def published(root=ROOT):
    return {(row['filename'], row['bytes']) for name in CATALOGS for row in json.loads((root / name).read_text())['files']}


async def collect(client, output, known, since, wanted=GROUPS):
    """Save new files as Telegram Inbox/<group>/<date>/<file> and return the number saved, the counts and problems."""
    chats = [dialog.entity async for dialog in client.iter_dialogs() if dialog.is_group or dialog.is_channel]
    chosen, problems = choose_groups(chats, wanted)
    saved, left = 0, {}
    for chat in chosen:
        async for message in client.iter_messages(chat):
            if message.date < since:
                break
            if not message.file or getattr(message, 'web_preview', None):
                continue
            reason = why_left_out(message, getattr(chat, 'noforwards', False))
            if reason:
                left[reason] = left.get(reason, 0) + 1
                continue
            name = safe_name(message.file.name)
            if (name, message.file.size) in known or (message.file.name, message.file.size) in known:
                continue
            folder = output / 'Telegram Inbox' / safe_name(chat.title) / message.date.strftime('%Y-%m-%d')
            folder.mkdir(parents=True, exist_ok=True)
            target = folder / name
            if target.exists():
                target = folder / f'{target.stem} ({message.id}){target.suffix}'
            partial = target.with_name('.' + target.name + '.partial')
            await client.download_media(message, file=str(partial))
            if not partial.exists() or partial.stat().st_size != message.file.size:
                partial.unlink(missing_ok=True)
                problems.append('A file did not download completely; the next check tries again')
                continue
            partial.replace(target)
            if looks_personal(target):
                target.unlink()
                left['may be personal'] = left.get('may be personal', 0) + 1
                continue
            known.add((name, message.file.size))
            saved += 1
    return saved, left, problems


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    # Imported here so that the tests need no Telegram library.
    from telethon import TelegramClient
    from telethon.sessions import StringSession
    api_id, api_hash, session = os.environ.pop('TELEGRAM_LOGIN').strip().split(':', 2)
    client = TelegramClient(StringSession(session), int(api_id), api_hash, receive_updates=False)
    await client.connect()
    try:
        if not await client.is_user_authorized():
            raise SystemExit('Telegram no longer accepts this login. Run scripts/telegram-login.py again.')
        since = max(FIRST, datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=DAYS))
        saved, left, problems = await collect(client, Path(args.output), published(), since)
    finally:
        await client.disconnect()
    lines = [f'New study files: {saved}', *(f'Left out, {reason}: {count}' for reason, count in sorted(left.items())), *problems]
    print('\n'.join(lines))
    for variable, text in (('GITHUB_STEP_SUMMARY', '\n'.join(f'- {line}' for line in lines)), ('GITHUB_OUTPUT', f'count={saved}')):
        if os.environ.get(variable):
            with open(os.environ[variable], 'a') as stream:
                stream.write(text + '\n')
    if len(problems) and not saved:
        raise SystemExit(1)


if __name__ == '__main__':
    import asyncio
    try:
        asyncio.run(main())
    except SystemExit:
        raise
    except Exception as error:
        # This log is public. A full error could quote a chat or part of the login.
        sys.exit(f'The Telegram check stopped: {type(error).__name__}')
