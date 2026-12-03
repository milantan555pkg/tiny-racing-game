// The race itself: car physics, the three AI rivals, lap counting, timing, particles and
// skid marks. Pure state — no DOM, no audio — so a headless run can play a whole race.
// The player drives with { throttle, brake, steer, drift }; rivals steer themselves.
import {
  BRAKE_ACCEL, CAR_LENGTH, ENGINE_ACCEL, FIELD, GRASS_ACCEL,
  GRASS_MAX_SPEED, KMH_PER_PX_S, LAPS, MAX_SPEED, REVERSE_MAX_SPEED,
  TRACK_HALF_WIDTH, TURN_RATE, WALL_PAD,
} from './config.js';
import { createTrack } from './track.js';

const TWO_PI = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}

function wrapIndexDelta(d, count) {
  while (d > count / 2) d -= count;
  while (d < -count / 2) d += count;
  return d;
}

function makeCar(spec, track, gridSlot) {
  // Grid: two columns, staggered, behind the start line (sample 0), facing down the straight.
  const back = 70 + Math.floor(gridSlot / 2) * 62;
  const side = gridSlot % 2 === 0 ? -22 : 22;
  const idx = (track.count - Math.round(back / track.segLen) + track.count) % track.count;
  const x = track.points[idx][0] + track.nx[idx] * side;
  const y = track.points[idx][1] + track.ny[idx] * side;
  return {
    ...spec,
    x, y,
    angle: Math.atan2(track.ty[idx], track.tx[idx]),
    vx: 0, vy: 0,
    sample: idx,
    continuous: idx - track.count, // unwrapped progress, in samples (0 = start line)
    lap: -1, // -1 until the first crossing of the line; lap 0 is the first racing lap
    totalProgress: 0,
    lapStartTime: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    offTrack: false,
    drifting: false,
    wrongWay: false,
    wrongWayFor: 0,
    offset: spec.isPlayer ? 0 : -18 + (gridSlot % 3) * 18,
    speedKmh: 0,
  };
}

/** One AI decision per step: steer at a lookahead point, brake for the bend ahead. */
function rivalInput(car, track, raceTime, playerProgress) {
  const ahead = Math.max(10, Math.round((Math.hypot(car.vx, car.vy) * 0.55) / track.segLen));
  const targetIdx = (car.sample + ahead) % track.count;
  const tx = track.points[targetIdx][0] + track.nx[targetIdx] * car.offset;
  const ty = track.points[targetIdx][1] + track.ny[targetIdx] * car.offset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  const speed = Math.hypot(car.vx, car.vy);
  // Rubber-band: a rival far ahead eases off, one far behind pushes, so the field stays close.
  const gap = playerProgress - car.totalProgress;
  const band = gap > 500 ? 1.04 : gap < -500 ? 0.965 : 1.0;
  const target = Math.min(track.cornerSpeed(car.sample) * car.skill, MAX_SPEED * car.skill) * band;
  return {
    throttle: speed < target ? 1 : 0,
    brake: speed > target + 25 ? 1 : 0,
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    drift: Math.abs(diff) > 0.55 && speed > 300,
  };
}

/** The autopilot: drives a car the way a rival would. Used for the player's car in the
 * deterministic screenshot scenes, so the shots stage a real race. */
export function autopilotFor(car, track) {
  return rivalInput(car, track, 0, car.totalProgress);
}

export function createRace(seed) {
  const track = createTrack(seedRandom(seed));
  // Grid order: the rivals ahead, the player last — a race to fight through.
  const grid = [...FIELD].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  const cars = grid.map((spec, i) => makeCar(spec, track, i));
  const player = cars.find((c) => c.isPlayer);
  const state = {
    track,
    cars,
    player,
    time: 0,
    running: false,
    over: false,
    results: null,
    particles: [],
    skids: [],
    events: [],
  };

  function seedRandom(s) {
    // mulberry32 inlined here so race.js stays dependency-light for the headless test.
    let a = s | 0;
    return function random() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function addParticles(car, kind, n) {
    for (let i = 0; i < n; i += 1) {
      state.particles.push({
        x: car.x - Math.cos(car.angle) * 14 + (Math.random() - 0.5) * 10,
        y: car.y - Math.sin(car.angle) * 14 + (Math.random() - 0.5) * 10,
        vx: -car.vx * 0.12 + (Math.random() - 0.5) * 90,
        vy: -car.vy * 0.12 + (Math.random() - 0.5) * 90,
        life: 0.45 + Math.random() * 0.35,
        max: 0.8,
        kind,
      });
    }
    if (state.particles.length > 320) state.particles.splice(0, state.particles.length - 320);
  }

  function stepCar(car, input, dt) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    let fwd = car.vx * fx + car.vy * fy;

    // Steering bites harder the faster the car goes, and less at the very top end.
    const speedAbs = Math.abs(fwd);
    const steerAuthority = Math.min(1, speedAbs / 130) * (1 - Math.min(0.55, speedAbs / MAX_SPEED) * 0.55);
    car.angle += input.steer * TURN_RATE * steerAuthority * dt * (fwd >= 0 ? 1 : -1);

    // Recompute the forward axis after steering, then apply the pedals.
    const nfx = Math.cos(car.angle);
    const nfy = Math.sin(car.angle);
    fwd = car.vx * nfx + car.vy * nfy;
    const near = track.nearest(car.x, car.y, car.sample);
    car.sample = near.index;
    car.offTrack = near.distance > track.halfWidth;
    const maxSpeed = car.offTrack ? GRASS_MAX_SPEED : MAX_SPEED;
    const accel = car.offTrack ? GRASS_ACCEL : ENGINE_ACCEL;
    if (input.throttle > 0 && fwd < maxSpeed) {
      car.vx += nfx * accel * input.throttle * dt;
      car.vy += nfy * accel * input.throttle * dt;
    }
    if (input.brake > 0) {
      if (fwd > 12) {
        car.vx -= nfx * BRAKE_ACCEL * dt;
        car.vy -= nfy * BRAKE_ACCEL * dt;
      } else if (fwd > -REVERSE_MAX_SPEED) {
        car.vx -= nfx * accel * 0.6 * dt;
        car.vy -= nfy * accel * 0.6 * dt;
      }
    }
    // Drag and rolling resistance. Grass drags much harder: a car that runs wide bleeds
    // its speed down toward the grass pace instead of keeping road speed on the lawn.
    const drag = 1 - (0.22 + (car.offTrack ? 0.9 : 0) + 0.00045 * Math.abs(fwd)) * dt;
    car.vx *= drag;
    car.vy *= drag;
    // Lateral grip: the tyres scrub sideways speed away. Drifting (or grass) grips less,
    // so the car slides — and leaves skid marks.
    const grip = input.drift ? 2.1 : car.offTrack ? 4.2 : 8.5;
    const decay = Math.exp(-grip * dt);
    const fwd2 = car.vx * nfx + car.vy * nfy;
    const lat2 = car.vx * -nfy + car.vy * nfx;
    const keptLat = lat2 * decay;
    car.vx = nfx * fwd2 + -nfy * keptLat;
    car.vy = nfy * fwd2 + nfx * keptLat;

    car.x += car.vx * dt;
    car.y += car.vy * dt;

    // The wall: the track's outer edge. Push the car back out and take away only the
    // velocity pointing into the wall, so it slides along it; a hard hit costs speed
    // and throws sparks, a light graze just scrubs a little pace.
    const after = track.nearest(car.x, car.y, car.sample);
    car.sample = after.index;
    if (after.distance > track.halfWidth + WALL_PAD) {
      const over = after.distance - (track.halfWidth + WALL_PAD);
      const sgn = after.lateral >= 0 ? 1 : -1;
      car.x -= track.nx[after.index] * sgn * over;
      car.y -= track.ny[after.index] * sgn * over;
      const vn = car.vx * track.nx[after.index] * sgn + car.vy * track.ny[after.index] * sgn;
      if (vn > 0) {
        car.vx -= track.nx[after.index] * sgn * vn;
        car.vy -= track.ny[after.index] * sgn * vn;
        if (vn > 120) {
          car.vx *= 0.82;
          car.vy *= 0.82;
          addParticles(car, 'spark', 8);
          state.events.push({ type: 'scrape', at: state.time });
        }
      }
    }

    // Progress along the track is advanced by stepProgress, from the stored sample.
    car.speedKmh = Math.round(Math.hypot(car.vx, car.vy) * KMH_PER_PX_S);
    car.drifting = input.drift || Math.abs(lat2) > 130;
    if (car.drifting && Math.abs(fwd2) > 190) {
      const bx = car.x - nfx * (CAR_LENGTH / 2);
      const by = car.y - nfy * (CAR_LENGTH / 2);
      state.skids.push({ x: bx, y: by, angle: car.angle, life: 5 });
      if (state.skids.length > 420) state.skids.shift();
    }
    if (car.offTrack && Math.abs(fwd2) > 120) addParticles(car, 'dust', 1);
  }

  function stepProgress(car) {
    // Called after stepCar: advance the unwrapped sample count from the stored sample.
    const idx = car.sample;
    const prev = car.prevSample ?? idx;
    const d = wrapIndexDelta(idx - prev, track.count);
    car.prevSample = idx;
    car.continuous += d;
    const lap = Math.floor(car.continuous / track.count);
    if (lap !== car.lap) {
      if (d > 0) {
        const lapTime = state.time - car.lapStartTime;
        if (car.lap >= 0 && lapTime > 5) {
          car.lapTimes.push(lapTime);
          if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
          if (car.isPlayer) state.events.push({ type: 'lap', lap, time: lapTime, at: state.time });
        }
        car.lapStartTime = state.time;
      }
      car.lap = lap;
    }
    car.totalProgress = car.continuous * track.segLen;
    // Wrong way: the unwrapped progress is falling, step after step, not just jitter.
    // Standing still holds the count; only forward progress clears it.
    if (d < 0) car.wrongWayFor += 1;
    else if (d > 0) car.wrongWayFor = Math.max(0, car.wrongWayFor - 3);
    car.wrongWay = car.wrongWayFor > 12;
    if (car.lap >= LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = state.time;
      state.events.push({ type: 'finish', name: car.name, at: state.time });
    }
  }

  // Return the live state object itself (not a spread copy), so race.time, race.over and
  // race.results stay current as update() runs.
  return Object.assign(state, {
    reset() {
      state.time = 0;
      state.running = false;
      state.over = false;
      state.results = null;
      state.particles.length = 0;
      state.skids.length = 0;
      state.events.length = 0;
      state.cars.forEach((c, i) => {
        const fresh = makeCar(grid[i], track, i);
        Object.assign(c, fresh);
        c.prevSample = c.sample;
      });
    },
    start() {
      state.running = true;
    },
    /** Advance the race one fixed step. `playerInput` drives the player's car. */
    update(dt, playerInput) {
      if (!state.running || state.over) return;
      state.time += dt;
      for (const car of state.cars) {
        if (car.finished) continue;
        const input = car.isPlayer ? playerInput : rivalInput(car, track, state.time, player.totalProgress);
        stepCar(car, input, dt);
        stepProgress(car);
      }
      // Particles age; skid marks fade.
      for (let i = state.particles.length - 1; i >= 0; i -= 1) {
        const p = state.particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) state.particles.splice(i, 1);
      }
      for (let i = state.skids.length - 1; i >= 0; i -= 1) {
        state.skids[i].life -= dt;
        if (state.skids[i].life <= 0) state.skids.splice(i, 1);
      }
      if (player.finished && !state.over) {
        state.over = true;
        const order = [...state.cars].sort((a, b) => {
          if (a.finished && b.finished) return a.finishTime - b.finishTime;
          if (a.finished) return -1;
          if (b.finished) return 1;
          return b.totalProgress - a.totalProgress;
        });
        state.results = order.map((c, i) => ({
          position: i + 1,
          name: c.name,
          number: c.number,
          color: c.color,
          isPlayer: c.isPlayer,
          totalTime: c.finishTime,
          bestLap: c.bestLap,
        }));
      }
    },
    /** Live positions, best first. */
    positions() {
      return [...state.cars].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.totalProgress - a.totalProgress;
      });
    },
    playerPosition() {
      return this.positions().findIndex((c) => c.isPlayer) + 1;
    },
  });
}
