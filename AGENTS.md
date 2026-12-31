# Mac app and GitHub parity

The user requires the installed macOS app to match the latest GitHub changes.
The application is currently at `/Volumes/GENODODI/OET Study.app`. Honor the
saved `installation.json` appPath and `OET_MAC_APP` override when building and
checking. Preserve its location, previous bundles and the Mac’s profile data.
After changing and publishing this project, complete this release sequence:

1. Run the checks relevant to the change, commit and push the source to GitHub main.
2. Run `npm run desktop:build` using Node.js 24 or later. It builds fresh web assets
   from clean committed source, records the commit and installs the signed app.
3. Run `npm run desktop:check`. It must compare the installed stamp with the live
   GitHub main commit and verify the application signature. Do not report parity
   if GitHub could not be reached or this check fails.
4. Run the installed-app smoke check when application behavior changes, and verify
   the GitHub Pages deployment. Rebuild again if any source changes afterwards.

Preserve local profiles, backups, model files and the external original library.
Do not interrupt a running app that might contain an unsaved speaking recording.
Tell the user to reopen it when an installed update needs a fresh launch.
The app must remain usable offline; GitHub checking is a release check, not a
network requirement for studying.

# iPhone app independence

The user requires the iPhone app (`ios/`) to stay independent of the Mac app:

- It loads the published website (GitHub Pages from `main`). Never make it read
  the Mac app, its offline library, the GENODODI drive or a Mac-only address
  (such as the `127.0.0.1` source gateway). Mac app releases must not trigger,
  block or gate it.
- Features that need Mac-only bytes (the private source vault, local AI) must
  show a clear "Mac app only" state on the hosted site, never a broken link.
- Private originals stay private: do not publish them to reach the iPhone.
- `ios/refresh-iphone-app.sh` reinstalls the app only when the `ios/` tree on
  GitHub `main` changes; `com.mahmoudsami.apprenew` (or `oet-resign`) renews the
  7-day signing. Commit and push `ios/` changes before expecting an install.

# Telegram study sources

New study files from the OET Telegram groups (OET beginners for all, OET study
group for all, OET SPEAKING MASTER) arrive through the daily Telegram checker into
`/Volumes/GENODODI/OET/Telegram Inbox` and are published by
`scripts/sync-study-library.py`. The user does not want this to depend on the drive:
while it is unplugged, files saved under `~/Library/Application Support/OET Study/new-study-files`
are published from there (`docs/supplied-library-updates.md`). The groups are also checked
on GitHub every day, without the Mac (`docs/telegram-daily-check.md`). Keep all paths working: a fetched file is only
done once it is committed to GitHub `main` and live on GitHub Pages, which is
also how it reaches the iPhone app.
