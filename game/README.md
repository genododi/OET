# Hospital Shift

The game version of OET Study. It is part of the website at `/OET/game/index.html` (so it is also in the Mac and iPhone apps), and the same files are published as a claude.ai artifact.

- `index.html`, `style.css`, `art.js` and `game.js` are plain files with no build step.
- `build-data.ts` makes `data/` and `audio/` from the site's own question bank: `npx tsx game/build-data.ts` (needs ffmpeg). Four Listening items are left out because their answers are not fairly supported by the recording; see `faulty` in that file.
- `scripts/build-game.mjs` runs in `npm run build`. It copies the game to `dist/game` and writes `tests/`: every Benchmark, Jahshan, official and supplied paper with questions, plus the letters and role-plays with model answers. New study files are picked up by the next build.
- To try it locally with the full tests, run `npm run build` and `npm run preview`, then open `/OET/game/index.html`.
- For the artifact, `node scripts/build-game.mjs tmp/artifact --packs` groups the tests into about 20 files. Then `node scripts/build-game-sound.mjs tmp/artifact` adds small copies of the recordings, because an artifact may only play its own files. Publish the whole folder.
- On the site, progress is saved under `oet-hospital-shift:` so the site's study profiles and backups include it.
