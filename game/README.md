# Hospital Shift

The game version of OET Study, published as a claude.ai artifact (not part of the GitHub Pages build).

- `build-data.ts` makes `data/` and `audio/` from the site's own question bank: `npx tsx game/build-data.ts` (needs ffmpeg).
- `index.html`, `style.css`, `art.js` and `game.js` are plain files with no build step. Serve this folder to try it locally.
- Four Listening items are left out because their answers are not fairly supported by the recording; see `faulty` in `build-data.ts`.
