"""Fetch new study files from the owner's three OET Telegram groups, for .github/workflows/telegram.yml.

Reads attachments only: never message text, senders or other chats, and never writes to Telegram. A file is left
out, and only counted, when Telegram or the group protects it from saving, when it is a video, a voice note or an
archive (those need a person to look first), when it looks personal rather than study material, or when it is a
photo without readable text. The owner chose to have photos of study pages added without looking at each one.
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
PHOTOS = {'.jpg', '.jpeg', '.png'}
PHOTO_WORDS = 12  # a photographed study page has many more; a selfie, sticker or meme has fewer
CATALOGS = ('src/data/desktopMaterials.generated.json', 'public/imported-resources/catalog.json')
# The owner's Mac reviewed everything up to its last finished check, including files it keeps private.
FIRST = datetime.datetime(2026, 12, 26, 15, 55, tzinfo=datetime.timezone.utc)
DAYS = 14
LARGEST = 200 * 1024 ** 2
PERSONAL_NAME = re.compile(r'passport|\bvisa\b|\bcv\b|resume|curriculum.?vitae|certificate|diploma|transcript of records|\bmy (?:result|score|letter)|score.?report|statement of results|invoice|receipt|payment|bank.?(?:statement|account)|salary|contract|\bid.?card|national.?id|boarding|ticket|registration form', re.I)
PERSONAL_TEXT = re.compile(r'statement of results[\s\S]{0,1500}(?:date of birth|candidate number)\W{0,4}\d|passport (?:no|number)\W{0,4}\w*\d|date of birth\W{0,4}\d{1,2}\W\d{1,2}\W(?:19|20)\d\d[\s\S]{0,400}(?:nationality|e-?mail\W)|curriculum vitae|\biban\b', re.I)
# A screenshot of someone's own result or papers. Photos carry no file name to judge by, so this is stricter.
PERSONAL_PHOTO = re.compile(r'statement\s+of\s+results|test\s+report\s+form|your\s+(?:oet\s+)?results?\b|(?:my|congratulations)[\s\S]{0,60}\bresults?\b|passport|identity\s+card|national\s+id\b|\biban\b|candidate\s+(?:number|no)\W{0,4}\d|(?:listening|reading|writing|speaking)\W{0,6}[2-5]\d0\b[\s\S]{0,120}(?:listening|reading|writing|speaking)\W{0,6}[2-5]\d0\b', re.I)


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


def file_name(message):
    """Telegram photos have no name of their own."""
    if getattr(message, 'photo', None):
        return f'photo_{message.date:%Y-%m-%d}_{message.id}.jpg'
    return message.file.name or ''


def why_left_out(message, group_protected=False):
    """None for a study document or recording, otherwise the reason it is only counted."""
    if group_protected or getattr(message, 'noforwards', False):
        return 'protected from saving'
    if getattr(message, 'voice', None) or getattr(message, 'video_note', None):
        return 'voice or video message'
    file = message.file
    name = file_name(message)
    suffix = os.path.splitext(name)[1].lower()
    if getattr(message, 'video', None) or getattr(message, 'gif', None) or getattr(message, 'sticker', None):
        return 'video or sticker'
    if suffix not in FORMATS | PHOTOS:
        return 'other kind of file'
    if not file.size or file.size > LARGEST:
        return 'too large'
    if PERSONAL_NAME.search(name):
        return 'may be personal'
    return None


def photo_problem(text):
    if PERSONAL_TEXT.search(text) or PERSONAL_PHOTO.search(text):
        return 'may be personal'
    answers = re.findall(r'(?<![A-Za-z0-9])(?:\d{1,2}\s*[-.:)]?\s*[A-D]|[A-D]\s*[-.:)]\s*\d{1,2})(?![A-Za-z0-9])', text)
    if len(re.findall(r'[A-Za-z]{3,}', text)) < PHOTO_WORDS and len(answers) < 5:  # an answer key has few words
        return 'photo without readable text'
    return None


def content_problem(path):
    """Read a downloaded file and say why it must not be published, or None."""
    suffix = path.suffix.lower()
    if suffix == '.pdf':
        result = subprocess.run(['pdftotext', '-l', '3', str(path), '-'], capture_output=True, timeout=60)
        return 'may be personal' if PERSONAL_TEXT.search(result.stdout.decode(errors='replace')) else None
    if suffix in PHOTOS:
        try:
            result = subprocess.run(['tesseract', str(path), 'stdout', '-l', 'eng', '--psm', '1'], capture_output=True, timeout=90, check=True)
        except subprocess.SubprocessError:
            return 'photo that could not be read'
        return photo_problem(result.stdout.decode(errors='replace'))
    return None


def complete(path, message):
    """Telegram states an exact size for files. For photos it can state another version's size, so check the picture's end."""
    if not path.exists():
        return False
    if getattr(message, 'photo', None):
        data = path.read_bytes()
        return data.startswith(b'\xff\xd8') and data.rstrip(b'\0').endswith(b'\xff\xd9')
    return path.stat().st_size == message.file.size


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
            name = safe_name(file_name(message))
            if (name, message.file.size) in known or (message.file.name, message.file.size) in known:
                continue
            folder = output / 'Telegram Inbox' / safe_name(chat.title) / message.date.strftime('%Y-%m-%d')
            folder.mkdir(parents=True, exist_ok=True)
            target = folder / name
            if target.exists():
                target = folder / f'{target.stem} ({message.id}){target.suffix}'
            partial = target.with_name('.' + target.name + '.partial')
            await client.download_media(message, file=str(partial))
            if not complete(partial, message):
                partial.unlink(missing_ok=True)
                problems.append('A file did not download completely; the next check tries again')
                continue
            partial.replace(target)
            size = target.stat().st_size
            if (name, size) in known:
                target.unlink()
                continue
            reason = content_problem(target)
            if reason:
                target.unlink()
                left[reason] = left.get(reason, 0) + 1
                continue
            known.add((name, size))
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
