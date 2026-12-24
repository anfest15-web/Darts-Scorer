# Darts scorer

Scores darts automatically from a phone camera pointed at the board, or by hand. It runs as an app on Home Assistant.

- Camera scoring: tap the board once to line up, and each dart is scored as it lands. Works best with the phone a little to one side
- Pull the darts out and the next player's turn starts
- Goes on the home screen and works offline
- Two-phone mode: one phone films the board, another phone or tablet keeps score
- X01 (legs, sets, double/master/straight out, double in, handicaps), Cricket, Around the Clock, 121, Bob's 27, Shanghai, Killer, Halve-It, Count Up, JDC Challenge and more practice games
- Teams: 2 v 2, 3 v 3 or 4 v 4, sharing one score
- Home tournaments for 3 to 16 players: knockout or everyone plays everyone
- A camera picture of each dart (the last 300, kept for up to 2 days)
- Computer opponent with 12 levels
- Player profiles with averages, first 9, doubles %, heatmaps and match history, saved on the Home Assistant server
- Score caller, light and dark themes, backup and restore

## Install on Home Assistant
1. Settings → Apps (Add-ons) → App store → ⋮ → Repositories → add `https://github.com/anfest15-web/Darts-Scorer`.
2. Install **Darts scorer**, set your Home Assistant's IP address in its Configuration tab, and start it.
3. Open `https://<that IP>:8443` on your phones, or put it behind a Cloudflare tunnel to port 8099.

### Already installed as a local app?
Update from the Home Assistant Terminal (your players and stats are kept):

```
curl -fsSL https://raw.githubusercontent.com/anfest15-web/Darts-Scorer/main/update-ha.sh | sh
```

## Developing
- `darts_scorer/index.html`: the whole app in one page. `darts_scorer/server.js`: serves it, links the phones and stores players and games (no dependencies).
- Tests (Node 22+): `npm test` runs the engine, server and camera tests. `npm run bench` measures how often the camera scores right. `npm run test:e2e` runs the browser tests (needs Playwright). See [tests/README.md](tests/README.md).
