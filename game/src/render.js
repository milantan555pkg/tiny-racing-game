// The renderer: paints the autumn circuit, the cars, the particles and the HUD onto one
// canvas. The camera follows the player's car; the HUD is screen-space, off the road.
import { CAR_LENGTH, CAR_WIDTH, LAPS, PALETTE, TRACK_HALF_WIDTH, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

const POSITION_WORDS = ['1st', '2nd', '3rd', '4th'];

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;

  // The track as one path, built once; kerb dashes where the bend is sharp.
  const path = new Path2D();
  track.points.forEach((p, i) => {
    if (i === 0) path.moveTo(p[0], p[1]);
    else path.lineTo(p[0], p[1]);
  });
  path.closePath();
  const kerbs = [];
  for (let i = 0; i < track.count; i += 1) {
    if (track.curve[i] > 0.038 && i % 3 === 0) {
      const side = kerbSide(i);
      kerbs.push({ i, side, red: Math.floor(i / 3) % 2 === 0 });
    }
  }
  function kerbSide(i) {
    const a = Math.atan2(track.ty[(i - 2 + track.count) % track.count], track.tx[(i - 2 + track.count) % track.count]);
    const b = Math.atan2(track.ty[(i + 2) % track.count], track.tx[(i + 2) % track.count]);
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d >= 0 ? 1 : -1;
  }
  // Grass speckle and mow stripes, fixed for the session.
  const speckles = [];
  const rnd = createRandom(20261203);
  for (let i = 0; i < 500; i += 1) {
    speckles.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, r: 1 + rnd() * 2.4, light: rnd() < 0.5 });
  }
  // Minimap scale, from the track's bounds.
  const xs = track.points.map((p) => p[0]);
  const ys = track.points.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const mapScale = Math.min(220 / (maxX - minX), 150 / (maxY - minY));

  function drawGrass(camX, camY) {
    ctx.fillStyle = PALETTE.grassA;
    ctx.fillRect(camX, camY, VIEW_W, VIEW_H);
    ctx.fillStyle = PALETTE.grassB;
    for (let x = 0; x < WORLD_W; x += 260) {
      if (x % 520 === 0) ctx.fillRect(x - camX, camY, 260, VIEW_H);
    }
    for (const s of speckles) {
      if (s.x < camX - 10 || s.x > camX + VIEW_W + 10 || s.y < camY - 10 || s.y > camY + VIEW_H + 10) continue;
      ctx.fillStyle = s.light ? 'rgba(255,255,220,0.10)' : 'rgba(0,40,0,0.12)';
      ctx.beginPath();
      ctx.arc(s.x - camX, s.y - camY, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTrack() {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Verge, then asphalt with pale edge lines.
    ctx.strokeStyle = '#26292f';
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 18;
    ctx.stroke(path);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 2;
    ctx.stroke(path);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 - 2;
    ctx.stroke(path);
    // Centre dashes.
    ctx.strokeStyle = PALETTE.centreLine;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    ctx.stroke(path);
    ctx.setLineDash([]);
    // Kerbs: red and white dashes on the outside of the tight corners.
    for (const k of kerbs) {
      const p = track.points[k.i];
      const s = k.side;
      ctx.fillStyle = k.red ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(Math.atan2(track.ty[k.i], track.tx[k.i]));
      ctx.fillRect(-7, s * (TRACK_HALF_WIDTH - 2), 15, 10);
      ctx.restore();
    }
    // The name of the circuit, painted on the start straight.
    ctx.save();
    ctx.translate(1150, 1492);
    ctx.rotate(0.015);
    ctx.fillStyle = 'rgba(232,228,216,0.55)';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EMBER CIRCUIT', 0, 0);
    ctx.restore();
  }

  function drawStartLine() {
    const p = track.points[0];
    const angle = Math.atan2(track.ty[0], track.tx[0]);
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(angle);
    const cols = 8;
    const rows = 2;
    const cell = (TRACK_HALF_WIDTH * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111214' : '#f5f2e8';
        ctx.fillRect(-9 + r * 9, -TRACK_HALF_WIDTH + c * cell, 9, cell);
      }
    }
    ctx.restore();
  }

  function drawDecor() {
    // Grandstand along the start straight, with a crowd.
    ctx.fillStyle = PALETTE.grandstand;
    ctx.fillRect(880, 1620, 420, 46);
    ctx.fillStyle = '#6d727c';
    ctx.fillRect(880, 1620, 420, 10);
    const crowd = createRandom(77);
    for (let i = 0; i < 90; i += 1) {
      ctx.fillStyle = ['#e33e3e', '#3f8cff', '#ffc531', '#f2efe4', '#37c978'][Math.floor(crowd() * 5)];
      ctx.fillRect(888 + crowd() * 404, 1634 + crowd() * 26, 4, 4);
    }
    // Tyre stacks guarding the corners.
    for (const t of track.tyreStacks) {
      ctx.fillStyle = PALETTE.tyre;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f2efe4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Autumn trees.
    for (const t of track.trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(t.x + 5, t.y + 7, t.r, t.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = t.autumn ? (t.shade < 0.5 ? PALETTE.treeAutumn : PALETTE.treeAutumn2) : PALETTE.tree;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSkids(skids) {
    ctx.strokeStyle = 'rgba(15,15,18,0.4)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const s of skids) {
      ctx.globalAlpha = Math.min(0.5, s.life / 5);
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(s.angle) * 10, s.y - Math.sin(s.angle) * 10);
      ctx.lineTo(s.x + Math.cos(s.angle) * 10, s.y + Math.sin(s.angle) * 10);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles(particles) {
    for (const p of particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255,205,60,${a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(190,165,110,${a * 0.55})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5 + (1 - a) * 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(3, 5, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 2, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    if (car.isPlayer) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, CAR_LENGTH / 2 + 7, CAR_WIDTH / 2 + 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body: nose, cabin, rear wing, number roundel.
    ctx.fillStyle = car.dark;
    roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
    ctx.fill();
    ctx.fillStyle = car.color;
    roundRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 2, CAR_LENGTH - 4, CAR_WIDTH - 4, 5);
    ctx.fill();
    ctx.fillStyle = '#1b2430';
    roundRect(-4, -CAR_WIDTH / 2 + 3, 12, CAR_WIDTH - 6, 3);
    ctx.fill();
    ctx.fillStyle = car.dark;
    ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 5, CAR_WIDTH + 2);
    ctx.fillStyle = '#f5f2e8';
    ctx.beginPath();
    ctx.arc(2, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#16181c';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), 2, 0.5);
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(12,14,20,0.72)';
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawHud(race, position, countdown, message) {
    const p = race.player;
    const displayLap = Math.min(LAPS, Math.max(1, p.lap + 1));
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap, race time, best lap, last lap.
    panel(16, 14, 250, 108);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffc531';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(`LAP ${displayLap}/${LAPS}`, 30, 50);
    ctx.fillStyle = '#f2efe4';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(`TIME  ${formatTime(race.time)}`, 30, 78);
    ctx.fillStyle = '#b9bec9';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(`BEST  ${formatTime(p.bestLap)}`, 30, 100);
    const last = p.lapTimes[p.lapTimes.length - 1];
    if (last) ctx.fillText(`LAST  ${formatTime(last)}`, 150, 100);
    // Top-right: position.
    panel(VIEW_W - 166, 14, 150, 108);
    ctx.textAlign = 'center';
    ctx.fillStyle = position === 1 ? '#ffc531' : '#f2efe4';
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillText(POSITION_WORDS[position - 1], VIEW_W - 91, 62);
    ctx.fillStyle = '#b9bec9';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(`of ${race.cars.length} cars`, VIEW_W - 91, 88);
    ctx.fillText(p.offTrack ? 'OFF TRACK' : '', VIEW_W - 91, 110);
    // Top-centre: countdown lights or a message.
    if (countdown !== null) {
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i += 1) {
        ctx.fillStyle = i < countdown ? '#e33e3e' : 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.arc(VIEW_W / 2 - 44 + i * 44, 52, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (countdown === 0) {
        ctx.fillStyle = '#37c978';
        ctx.font = '800 46px system-ui, sans-serif';
        ctx.fillText('GO!', VIEW_W / 2, 118);
      }
    } else if (message) {
      ctx.textAlign = 'center';
      ctx.fillStyle = message === 'WRONG WAY!' ? '#e33e3e' : '#ffc531';
      ctx.font = '800 34px system-ui, sans-serif';
      ctx.fillText(message, VIEW_W / 2, 58);
    }
    // Bottom-right: speed.
    panel(VIEW_W - 226, VIEW_H - 96, 210, 80);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f2efe4';
    ctx.font = '800 46px system-ui, sans-serif';
    ctx.fillText(String(p.speedKmh), VIEW_W - 76, VIEW_H - 40);
    ctx.fillStyle = '#b9bec9';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText('km/h', VIEW_W - 28, VIEW_H - 40);
    const barW = 178;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(VIEW_W - 210, VIEW_H - 28, barW, 7);
    ctx.fillStyle = p.speedKmh > 300 ? '#e33e3e' : '#ffc531';
    ctx.fillRect(VIEW_W - 210, VIEW_H - 28, barW * Math.min(1, p.speedKmh / 345), 7);
    drawMinimap(race);
    // Speed streaks at the edges when flat out.
    if (p.speedKmh > 300) {
      ctx.strokeStyle = 'rgba(255,255,255,0.20)';
      ctx.lineWidth = 2;
      const streak = createRandom(Math.floor(race.time * 24));
      for (let i = 0; i < 8; i += 1) {
        const y = streak() * VIEW_H;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(26 + streak() * 40, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(VIEW_W, y);
        ctx.lineTo(VIEW_W - 26 - streak() * 40, y);
        ctx.stroke();
      }
    }
  }

  function drawMinimap(race) {
    const ox = 16;
    const oy = VIEW_H - 176;
    panel(ox, oy, 252, 162);
    ctx.strokeStyle = '#e8e4d8';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.points.forEach((pt, i) => {
      const x = ox + 16 + (pt[0] - minX) * mapScale;
      const y = oy + 10 + (pt[1] - minY) * mapScale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of race.cars) {
      const x = ox + 16 + (car.x - minX) * mapScale;
      const y = oy + 10 + (car.y - minY) * mapScale;
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(x, y, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function drawTitle(race, bestMs) {
    ctx.fillStyle = 'rgba(10,12,18,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffc531';
    ctx.font = '800 84px system-ui, sans-serif';
    ctx.fillText('EMBER CIRCUIT', VIEW_W / 2, 210);
    ctx.fillStyle = '#f2efe4';
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillText('A top-down grand prix · 3 laps · 4 cars · first past the line wins', VIEW_W / 2, 258);
    ctx.fillStyle = '#b9bec9';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText('↑ / W accelerate · ↓ / S brake & reverse · ← → / A D steer · SHIFT drift · P pause · M mute', VIEW_W / 2, 330);
    ctx.fillText('Mouse: hold the button to drive, steer by moving the pointer', VIEW_W / 2, 362);
    if (bestMs) {
      ctx.fillStyle = '#ffc531';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText(`Best lap: ${formatTime(bestMs / 1000)}`, VIEW_W / 2, 410);
    }
    ctx.fillStyle = '#f2efe4';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('Press SPACE or click to start', VIEW_W / 2, 480);
    void race;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10,12,18,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2efe4';
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('Press P or SPACE to keep racing · R to restart', VIEW_W / 2, VIEW_H / 2 + 34);
  }

  function drawResults(race, bestMs) {
    ctx.fillStyle = 'rgba(10,12,18,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    const pos = race.results.find((r) => r.isPlayer)?.position ?? 4;
    ctx.fillStyle = pos === 1 ? '#ffc531' : '#f2efe4';
    ctx.font = '800 58px system-ui, sans-serif';
    ctx.fillText(pos === 1 ? 'YOU WIN!' : `FINISHED ${POSITION_WORDS[pos - 1]}`, VIEW_W / 2, 130);
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillStyle = '#b9bec9';
    ctx.fillText('Ember Circuit · 3 laps', VIEW_W / 2, 168);
    const x0 = VIEW_W / 2 - 260;
    ctx.textAlign = 'left';
    race.results.forEach((r, i) => {
      const y = 224 + i * 52;
      if (r.isPlayer) {
        ctx.fillStyle = 'rgba(255,197,49,0.16)';
        roundRect(x0 - 16, y - 34, 552, 46, 8);
        ctx.fill();
      }
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(x0 + 8, y - 14, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2efe4';
      ctx.font = '700 24px system-ui, sans-serif';
      ctx.fillText(`${r.position}.  ${r.name}  #${r.number}`, x0 + 28, y - 6);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#b9bec9';
      ctx.font = '600 20px system-ui, sans-serif';
      ctx.fillText(`best ${formatTime(r.bestLap)}`, x0 + 536, y - 6);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    if (bestMs) {
      ctx.fillStyle = '#ffc531';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText(`Your best lap: ${formatTime(bestMs / 1000)}`, VIEW_W / 2, 470);
    }
    ctx.fillStyle = '#f2efe4';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText('Press SPACE to race again', VIEW_W / 2, 530);
  }

  return {
    /** Paint everything for the current screen. `cam` centres the view on the player. */
    draw(race, screen, ui) {
      const p = race.player;
      const camX = Math.max(0, Math.min(WORLD_W - VIEW_W, p.x + p.vx * 0.22 - VIEW_W / 2));
      const camY = Math.max(0, Math.min(WORLD_H - VIEW_H, p.y + p.vy * 0.22 - VIEW_H / 2));
      ctx.save();
      ctx.translate(-camX, -camY);
      drawGrass(camX, camY);
      drawTrack();
      drawStartLine();
      drawDecor();
      drawSkids(race.skids);
      drawParticles(race.particles);
      for (const car of race.cars) drawCar(car);
      ctx.restore();
      if (screen === SCREEN_TITLE) {
        drawHud(race, 4, null, null);
        drawTitle(race, ui.bestMs);
        return;
      }
      if (screen === SCREEN_RESULTS) {
        drawResults(race, ui.bestMs);
        return;
      }
      if (screen === SCREEN_COUNTDOWN) {
        drawHud(race, ui.position, ui.countdown, null);
        return;
      }
      drawHud(race, ui.position, null, ui.message);
      if (screen === SCREEN_PAUSED) drawPaused();
    },
  };
}
