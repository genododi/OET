# /// script
# requires-python = ">=3.10"
# dependencies = ["telethon==1.46.0"]
# ///
"""Connect the daily Telegram check to your own account. Run it yourself, on your own computer:

    uv run https://raw.githubusercontent.com/genododi/OET/main/scripts/telegram-login.py

It asks for your API id and hash (my.telegram.org, "API development tools"), your phone number, the code Telegram
sends you and your two-step password if you have one. The new login goes straight into this repository's encrypted
GitHub secrets as TELEGRAM_LOGIN. It is never printed or saved on this computer. To end it at any time: Telegram,
Settings, Devices, "OET daily check".
"""
import asyncio
from getpass import getpass
import subprocess

from telethon import TelegramClient
from telethon.sessions import StringSession

REPOSITORY = 'genododi/OET'
GROUPS = ('OET beginners for all', 'OET study group for all', 'OET SPEAKING MASTER')


async def main():
    if subprocess.run(['gh', 'auth', 'status'], capture_output=True).returncode:
        raise SystemExit('Sign in to GitHub on this computer first: gh auth login')
    api_id = int(input('API id: ').strip())
    api_hash = getpass('API hash (hidden while you type): ').strip()
    client = TelegramClient(StringSession(), api_id, api_hash, device_model='OET daily check', receive_updates=False)
    await client.start(phone=lambda: input('Phone number with country code: ').strip(), password=lambda: getpass('Two-step password (hidden while you type): '))
    try:
        titles = [(dialog.name or '').casefold() async for dialog in client.iter_dialogs() if dialog.is_group or dialog.is_channel]
        for name in GROUPS:
            print(('Found: ' if any(name.casefold() in title for title in titles) else 'NOT FOUND in this account: ') + name)
        login = f'{api_id}:{api_hash}:{client.session.save()}'
        subprocess.run(['gh', 'secret', 'set', 'TELEGRAM_LOGIN', '--repo', REPOSITORY], input=login, text=True, check=True)
    finally:
        await client.disconnect()
    subprocess.run(['gh', 'workflow', 'run', 'telegram.yml', '--repo', REPOSITORY], check=True)
    print('Done. The first check has started and runs by itself every day from now on.')


asyncio.run(main())
