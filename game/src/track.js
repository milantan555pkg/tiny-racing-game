// The circuit: a closed Catmull-Rom loop through hand-placed control points, sampled into
// a dense centreline. The track's shape is the game: a long start straight, a tight right
// hairpin, a fast top sweeper, an infield S-kink and a left-hander back onto the straight.
// Pure geometry — no DOM, so Node can drive it for tests.
import { TRACK_HALF_WIDTH, WORLD_H, WORLD_W } from './config.js';

// Control points, clockwise from the start/finish line mid-way along the bottom straight,
// so the grid sits on the straight and the first corner is a proper braking zone.
const CONTROL = [
  [1100, 1520], [1800, 1500], [2200, 1400],
  [2380, 1150], [2300, 850], [2050, 680], [1650, 600],
  [1300, 650], [1100, 850], [1250, 1050], [1050, 1250],
  [750, 1180], [480, 1000], [380, 1250], [500, 1500],
];

const SAMPLES_PER_SEGMENT = 40;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function createTrack(random) {
  const n = CONTROL.length;
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const count = points.length;
  // Tangents, normals, cumulative length and curvature at every sample.
  const tx = new Float64Array(count);
  const ty = new Float64Array(count);
  const nx = new Float64Array(count);
  const ny = new Float64Array(count);
  const cum = new Float64Array(count + 1);
  const curve = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = points[(i - 1 + count) % count];
    const b = points[(i + 1) % count];
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    tx[i] = dx;
    ty[i] = dy;
    nx[i] = -dy;
    ny[i] = dx;
    const prev = points[i];
    const next = points[(i + 1) % count];
    cum[i + 1] = cum[i] + Math.hypot(next[0] - prev[0], next[1] - prev[1]);
  }
  const totalLength = cum[count];
  const segLen = totalLength / count;
  for (let i = 0; i < count; i += 1) {
    const a = Math.atan2(ty[(i - 2 + count) % count], tx[(i - 2 + count) % count]);
    const b = Math.atan2(ty[(i + 2) % count], tx[(i + 2) % count]);
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curve[i] = Math.abs(d);
  }

  // Decorations, placed once from the seed: autumn trees clear of the asphalt, tyre stacks
  // guarding the outside of the two tightest corners, a grandstand on the start straight.
  const trees = [];
  let guard = 0;
  while (trees.length < 90 && guard < 4000) {
    guard += 1;
    const x = 60 + random() * (WORLD_W - 120);
    const y = 60 + random() * (WORLD_H - 120);
    const near = nearestIndex(x, y, points, count, 0);
    if (distanceTo(x, y, points[near]) > TRACK_HALF_WIDTH + 90) {
      trees.push({ x, y, r: 14 + random() * 16, autumn: random() < 0.55, shade: random() });
    }
  }
  const tyreStacks = [];
  for (let i = 0; i < count; i += 1) {
    // Outside of tight corners only: a stack every ~26 samples where the bend is sharp.
    if (curve[i] > 0.055 && i % 26 === 0) {
      const side = curveSign(i, tx, ty, count);
      tyreStacks.push({
        x: points[i][0] + nx[i] * side * (TRACK_HALF_WIDTH + 26),
        y: points[i][1] + ny[i] * side * (TRACK_HALF_WIDTH + 26),
      });
    }
  }

  function curveSign(i, txArr, tyArr, c) {
    const a = Math.atan2(tyArr[(i - 2 + c) % c], txArr[(i - 2 + c) % c]);
    const b = Math.atan2(tyArr[(i + 2) % c], txArr[(i + 2) % c]);
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d >= 0 ? 1 : -1;
  }

  function distanceTo(x, y, p) {
    return Math.hypot(x - p[0], y - p[1]);
  }

  // Nearest centreline sample to (x, y). Searches a window around a hint first (cars move
  // little per step), and falls back to a full scan when the hint is stale.
  function nearestIndex(x, y, pts, c, hint) {
    let best = hint;
    let bestD = Infinity;
    const scan = (from, to) => {
      for (let i = from; i < to; i += 1) {
        const idx = ((i % c) + c) % c;
        const dx = x - pts[idx][0];
        const dy = y - pts[idx][1];
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = idx;
        }
      }
    };
    if (Number.isInteger(hint)) scan(hint - 60, hint + 60);
    if (bestD === Infinity || bestD > 120 * 120) scan(0, c);
    return best;
  }

  return {
    points,
    count,
    totalLength,
    segLen,
    tx,
    ty,
    nx,
    ny,
    cum,
    curve,
    trees,
    tyreStacks,
    halfWidth: TRACK_HALF_WIDTH,
    /** { index, distance, along } for (x, y); `hint` is the caller's last index. */
    nearest(x, y, hint) {
      const index = nearestIndex(x, y, points, count, hint);
      const dx = x - points[index][0];
      const dy = y - points[index][1];
      // Signed lateral distance: positive is to the left of the driving direction.
      const lateral = dx * nx[index] + dy * ny[index];
      return { index, distance: Math.abs(lateral), lateral, along: cum[index] };
    },
    /** Target speed (px/s) for a car at sample `index`, from the bend ahead. */
    cornerSpeed(index) {
      let worst = 0;
      for (let k = 0; k < 46; k += 1) worst = Math.max(worst, curve[(index + k) % count]);
      if (worst > 0.075) return 235;
      if (worst > 0.05) return 320;
      if (worst > 0.03) return 430;
      return 545;
    },
  };
}
