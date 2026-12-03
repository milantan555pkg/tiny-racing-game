// Deterministic screenshot scenes: ?shot=start|play|corner|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady. The
// player's car is driven by the autopilot, so every shot is a real race, not a pose:
// start is the grid before the lights, play is mid-race on lap 2, corner is the hairpin
// taken sideways, end is the results table after a full three laps.
import { STEP } from './config.js';
import { autopilotFor } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const MAX_SIM_SECONDS = 300;

function simulate(race, until, maxSeconds = MAX_SIM_SECONDS) {
  race.start();
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    race.update(STEP, autopilotFor(race.player, race.track));
    if (until(race)) break;
  }
}

export function stageShot(name, race) {
  race.reset();
  if (name === 'play') {
    simulate(race, (r) => r.player.lap === 1 && (r.player.continuous % r.track.count) > r.track.count * 0.3);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'corner') {
    // The hairpin lives around samples 100-180: brake late, drift through it.
    simulate(race, (r) => r.player.sample > 100 && r.player.sample < 180 && r.player.speedKmh > 150, 150);
    for (let i = 0; i < 45; i += 1) {
      race.update(STEP, { throttle: 1, brake: 0, steer: -1, drift: true });
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    simulate(race, (r) => r.over);
    return { screen: SCREEN_RESULTS, best: 0 };
  }
  // Anything else is the start: cars on the grid, title over the circuit.
  return { screen: SCREEN_TITLE, best: 0 };
}

export { SCREEN_COUNTDOWN };
