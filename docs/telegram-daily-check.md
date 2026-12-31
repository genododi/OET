# Daily Telegram check without the Mac or the drive

`.github/workflows/telegram.yml` runs on GitHub every day at 03:23 UTC. It reads
new study attachments in the owner's three OET groups and publishes them like any
other new file: originals on GitHub Releases, text and practice sheets on `main`,
then the website, the game and the iPhone app.

## Connect it once

The owner runs this on their own computer. It needs `uv` and a signed-in `gh`.

```sh
uv run https://raw.githubusercontent.com/genododi/OET/main/scripts/telegram-login.py
```

It asks for the API id and hash from <https://my.telegram.org>, the phone number and
the code Telegram sends. The login goes into the encrypted repository secret
`TELEGRAM_LOGIN`. It gives access to the whole Telegram account, so never print,
copy or commit it, and never reuse the Mac checker's login: Telegram ends a login
that is used in two places at once. To disconnect, end "OET daily check" in
Telegram under Settings, Devices, and delete the secret. Without the secret the
workflow does nothing.

## What it takes

- Only the three groups named in `scripts/fetch-telegram-files.py`, and only their
  attachments: no message text, senders or other chats. It never writes to Telegram.
- PDF, Word, PowerPoint, audio and photos from the last 14 days that are not published.
- Photos are added without anyone looking first, as the owner asked on 31 December
  2026. Each is read on GitHub before it is kept. One that looks personal (a result,
  a passport) or has almost no readable text (a face, a meme, some handwriting) is
  left out and only counted. This check is not perfect.
- It never downloads files Telegram protects from saving, videos, voice notes and
  archives. Documents that look personal are left out too.
- The job that holds the login installs only the pinned Telegram library and cannot
  write to GitHub. A second job, without the login, runs
  `scripts/sync-study-library.py` on macOS, as the Mac does while the drive is away.
- New recordings play at once but have no transcript until one is made on the Mac.

Tests: `scripts/tests/test_telegram_fetch.py`.
