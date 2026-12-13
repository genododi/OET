# OET Study for iPhone and iPad

A native SwiftUI shell that opens the published OET Study website
(`https://genododi.github.io/OET/`, built from GitHub `main`) in an app-bound
WebKit view.

## Independent of the Mac app

The iPhone app never depends on the Mac app, its offline library or the
GENODODI drive:

- Study content and Telegram-sourced materials reach the iPhone through the
  website as soon as GitHub Pages deploys them. Mac app releases neither
  trigger nor block it.
- The website's service worker keeps the core app and saved tests usable
  offline on the phone.
- Private originals (the local source vault) stay on the Mac and are labelled
  "Mac app only" on the phone. They are never published. Jahshan audio streams
  from the website. The books open from the original Google Drive links or from
  files you choose on the phone.

The Mac is needed for one thing only: Apple's free signing lasts 7 days, so
Xcode (on GENODODI) re-signs the app weekly.

## Jobs on the Mac

| Job | What it does |
| --- | --- |
| `com.mahmoudsami.apprenew` | Re-signs the installed app when 3 days or less remain |
| `com.oet-workstation.iphone-app-refresh` | Reinstalls the app after a commit on GitHub `main` changes this `ios/` folder |
| `oet-resign` (Terminal) | Re-signs now: `oet-resign`, `oet-resign all`, `oet-resign status` |

`refresh-iphone-app.sh` builds from the `ios/` tree on GitHub `main`, never from
uncommitted edits. Run `ios/refresh-iphone-app.sh --force` to reinstall now.
