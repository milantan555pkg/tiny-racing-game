// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, countdown, play, paused, results.
// ?seed=N fixes the circuit decorations and the race. ?shot=start|play|corner|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRace } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
const COUNTDOWN_STEP = 0.75;
const GO_HOLD = 0.6;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(seed);
const renderer = createRenderer(canvas, race.track);
const audio = createAudio();

function readBestMs() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBestMs(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, {
      bestMs: 0,
      position: race.playerPosition(),
      countdown: null,
      message: scene.screen === SCREEN_PLAY ? null : null,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let bestMs = readBestMs();
  let countdownT = 0;
  let countdownStage = 3;
  let goT = 0;
  let lastScrapeAt = -10;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and laps.
  function announce(message) {
    status.textContent = message;
  }

  function startCountdown() {
    race.reset();
    countdownT = 0;
    countdownStage = 3;
    goT = 0;
    screen = SCREEN_COUNTDOWN;
    announce('Ember Circuit. Lights out in three, two, one.');
  }

  function endRace() {
    screen = SCREEN_RESULTS;
    const best = race.player.bestLap;
    if (best !== null) {
      const ms = Math.round(best * 1000);
      if (bestMs === 0 || ms < bestMs) {
        bestMs = ms;
        saveBestMs(ms);
      }
    }
    audio.fanfare();
    const pos = race.results.find((r) => r.isPlayer)?.position ?? 4;
    announce(`Race over. You finished ${pos === 1 ? 'first' : `in position ${pos}`}.`);
  }

  function drainEvents() {
    for (const event of race.events.splice(0)) {
      if (event.type === 'lap') {
        audio.lapBeep();
        announce(`Lap ${event.lap + 1} of 3.`);
      } else if (event.type === 'scrape') {
        if (race.time - lastScrapeAt > 0.4) {
          audio.scrape();
          lastScrapeAt = race.time;
        }
      } else if (event.type === 'finish' && event.name === 'YOU') {
        // The fanfare waits for the results screen.
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_RESULTS)) {
      startCountdown();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_RESULTS)) {
      audio.ensure();
      startCountdown();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      countdownT += STEP;
      const stage = Math.floor(countdownT / COUNTDOWN_STEP);
      if (stage !== countdownStage && stage <= 3) {
        countdownStage = stage;
        audio.countBeep(stage === 3);
      }
      if (stage >= 3) {
        goT += STEP;
        if (goT >= GO_HOLD) {
          race.start();
          screen = SCREEN_PLAY;
          announce('Go! Lap 1 of 3.');
        }
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    race.update(STEP, input.drive());
    drainEvents();
    if (race.over) endRace();
  }

  function message() {
    if (screen !== SCREEN_PLAY) return null;
    if (race.player.wrongWay) return 'WRONG WAY!';
    if (race.player.lap === LAPS - 1) return 'FINAL LAP';
    return null;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const racing = screen === SCREEN_PLAY;
    audio.update(race.player.speedKmh, race.player.drifting, racing);
    renderer.draw(race, screen, {
      bestMs,
      position: race.playerPosition(),
      countdown: screen === SCREEN_COUNTDOWN ? Math.max(0, 3 - Math.floor(countdownT / COUNTDOWN_STEP)) : null,
      message: message(),
    });
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Circuit. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
