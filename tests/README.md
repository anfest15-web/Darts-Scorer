# Tests

Run these from the `darts` folder. They need Node 22 or newer.

| Command | What it checks | Time |
|---|---|---|
| `npm test` | Scoring engine (all game modes, stats, checkouts, board maths, computer opponent, fixing turns) and the server (page serving, saving players and games, bad input, crash-safe data file, phone-to-phone relay) | ~5 s |
| `npm run test:e2e` | The real page in headless Chrome with a fake camera: two-phone scoring, typed scores, no-camera mode, menus, scorecard fixes, rematch, history, backup, calibration, layouts, and HTML injection | ~1 min, plus ~30 s the first time to make the fake camera video |
| `npm run test:all` | Both | |

The browser tests need Playwright (`npm i -D playwright && npx playwright install chromium`). They are skipped if it isn't installed.

Files:
- `engine.test.js`: unit tests that load the scoring code straight from `index.html`.
- `server.test.js`: starts `server.js` on a spare port with a temporary data folder.
- `e2e.test.js`: browser tests.
- `fixtures/make-video.js`: draws the fake camera video (a board with three darts landing) and its calibration.
