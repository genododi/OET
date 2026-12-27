# Hospital Shift

The game version of OET Study. It is part of the website at `/OET/game/index.html` (so it is also in the Mac and iPhone apps), and the same files are published as a claude.ai artifact.

- `index.html`, `style.css`, `art.js` and `game.js` are plain files with no build step.
- `build-data.ts` makes `data/` and `audio/` from the site's own question bank: `npx tsx game/build-data.ts` (needs ffmpeg). Four Listening items are left out because their answers are not fairly supported by the recording; see `faulty` in that file.
- `scripts/build-game.mjs` runs in `npm run build`. It copies the game to `dist/game` and writes `tests/`: every Benchmark, Jahshan, official and supplied paper with questions, plus the letters and role-plays, with model answers where there are any. `scripts/game-papers.mjs` finds the writing papers and role-play cards that have no model answer, and `scripts/game-extra-tests.mjs` holds a few papers whose layout had to be read by hand. New study files are picked up by the next build.
- `scripts/game-questions.mjs` finds the questions that the site's own practice sheets leave out of a paper, by reading its printed pages again. A number that the paper has but that cannot be read is shown as unread, with an answer box and the printed page. Added questions have their own ids, so answers saved earlier still belong to the same questions.
- `scripts/game-transcripts.mjs` adds each recording's timed transcript and the second where each part starts. Both come from the site's own transcripts and part finder; a few starts that the finder misses are listed there by hand. The build stops if a part has a recording but no start, so a new recording may need a line in `CHECKED`.
- To try it locally with the full tests, run `npm run build` and `npm run preview`, then open `/OET/game/index.html`.
- For the artifact, `node scripts/build-game.mjs tmp/artifact --packs` groups the tests into about 20 files. Publish that folder. An artifact may only play its own files, so `node scripts/build-game-sound.mjs tmp/artifact tmp/recordings` makes small copies of the recordings for its media store, and `tests/sounds.json` in the artifact lists them. A later version keeps both, so only new recordings need this step.
- On the site, progress is saved under `oet-hospital-shift:` so the site's study profiles and backups include it.
