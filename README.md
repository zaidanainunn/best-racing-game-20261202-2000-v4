# SENJA HARBOR GP — CLEAR LINE

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/zaidanainunn/best-racing-game-20261202-2000-v4/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/zaidanainunn/best-racing-game-20261202-2000-v4/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A neon harbour championship racer: 2 tracks, 3 cars, 8 rivals, tyre wear,
ERS boost and a photo finish — drawn so every system reads at a glance.

## Play

`node serve.ts` then open http://localhost:8080. Arrow keys steer,
Up accelerates, Space fires nitro, Shift discharges the ERS boost.
Enter starts the race; R races again after the finish.

## What is in the game

- **2 tracks that play differently** — HARBOR DUSK (flowing, light rain)
  and STORM QUAY (tight, heavy rain, less grip).
- **3 cars that play differently** — KOMET GT (top speed), BADAK X (grip),
  ELANG S (balanced). Grip cars carry more speed through corners.
- **Championship** — 2 races, points 10-8-6-5-4-3-2-1, totalled on the receipt.
- **Tyre wear** — grip falls as the tyre wears; WORN! warns below 30%.
- **ERS boost** — braking recharges it, Shift spends it as a boost.
- **Nitro ×3, draft +4%, drift points, scrape time, sectors, best lap** —
  and a photo finish gap to a thousandth of a second on the receipt.
- **Readable by design** — decor never clips at the screen edge, labels
  never stack, bottom text always sits on a backing panel.

## Layout

- `game/index.html` — the page and canvas.
- `game/src/config.js` — all tunable numbers (tracks, cars, physics).
- `game/src/random.js` — seeded RNG for reproducible races.
- `game/src/track.js` — track segments, decor and skyline.
- `game/src/cars.js` — car definitions and race state.
- `game/src/race.js` — the simulation: physics, tyre, ERS, laps, points.
- `game/src/render.js` — all canvas drawing: sky, road, cars, HUD.
- `game/src/audio.js` — small WebAudio sounds, gesture-gated.
- `game/src/input.js` — keyboard and pointer input.
- `game/src/shots.js` — the four staged screenshot scenes.
- `game/src/main.js` — the loop and screen flow.
- `main.ts` — publishes game/ + screenshots/ and writes dossier.json.
- `serve.ts` — a tiny static server for local play.
