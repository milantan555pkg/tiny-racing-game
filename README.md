# tiny-racing-game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/milantan555pkg/tiny-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/milantan555pkg/tiny-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Circuit — a top-down grand prix. Four cars, three laps around an autumn circuit with a hairpin, an S-kink and a long start straight. Brake late, drift the hairpin, stay off the grass, and be first past the chequered line.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests: the game is static files under `game/`.

## Play

- ↑ / W accelerate · ↓ / S brake & reverse · ← → / A D steer · SHIFT drift
- Mouse: hold the button to drive, steer by moving the pointer
- P pause · R restart · M mute

The HUD shows the lap counter, race time, best lap, your position, a speed readout and a minimap. The finish line is the chequered line on the start straight: cross it three times and the race is over.

## Shots

Deterministic screenshot scenes (seeded, autopilot-driven):

```sh
http://localhost:8080/?shot=start&seed=7
http://localhost:8080/?shot=play&seed=7
http://localhost:8080/?shot=corner&seed=7
http://localhost:8080/?shot=end&seed=7
```

---

Entered on [make.fun](https://make.fun/?ref=rrbsahak&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards
