# Tests

Run these from the main folder. They need Node 22 or newer. GitHub runs all of them on every push, and also builds the Home Assistant image.

| Command | What it checks | Time |
|---|---|---|
| `npm test` | Scoring engine, server, and the camera maths on drawn scenes with known answers | ~1 min |
| `npm run test:e2e` | The real page in headless Chrome with a fake camera: line-up, scoring darts, two phones with dropped wifi, games by invite, offline use, menus, stats | ~1.5 min |
| `npm run test:all` | Both | |
| `npm run bench` | Not a test: prints how often the camera scores right. `npm run bench -- hard 40` uses worse angles and light, `straight` puts the phone facing the board | ~1 min |

The browser tests need Playwright (`npm i --no-save playwright && npx playwright install chromium`). They are skipped if it isn't installed.

- `engine.test.js`, `server.test.js`: scoring and the server.
- `vision.test.js`: lining up the board and finding darts. `board-watch.test.js`: darts pulled or falling out, light changes, people, a knocked phone.
- `fixtures/scene.js`: draws a board, darts and shadows as a phone would see them. The scenes are drawn, so real photos may score differently.
- `e2e/`: browser tests. `fixtures/make-video.js` draws their fake camera video.
