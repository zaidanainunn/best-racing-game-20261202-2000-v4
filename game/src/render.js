// render.js — one job: draw everything on the canvas.
// Readability is the point of v4, so the rules live here as code:
//  R1 decor is clamped inside the screen (never half-clipped at an edge)
//  R2 labelled decor never overlaps (track.js spaces it; render skips a
//     label whose box would collide with the previous one drawn)
//  R3 bottom-centre text always sits on a dark backing panel
//  R4 the countdown number and GET READY are separated vertically
//  R5 rival cars are clamped on-screen so their name labels never clip
//  R6 smoke is small and thin, never a big grey blob
import { VIEW, ROAD, PALETTE } from './config.js';
import { buildSkyline } from './track.js';
import { places, gapToAhead, formatTime, formatGap, sectorName } from './race.js';

const W = VIEW.width;
const H = VIEW.height;
const HORIZON = 300; // horizon line in pixels

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// --- sky ---------------------------------------------------------------
export function drawSky(ctx, race, timeMs) {
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON + 40);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.55, PALETTE.skyMid);
  g.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, HORIZON + 42);
  // Sun + glow, low over the harbour.
  const sunX = W * 0.68;
  const sunY = 168;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
  glow.addColorStop(0, PALETTE.sunGlow);
  glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();
  // Clouds: a few flat ellipses, drifting slowly.
  ctx.fillStyle = 'rgba(43, 16, 85, 0.55)';
  for (let i = 0; i < 6; i += 1) {
    const cx = ((i * 263 + timeMs * 0.004) % (W + 320)) - 160;
    const cy = 52 + (i % 3) * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 150, 22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Skyline: buildings with lit windows, one crane, one searchlight.
  const skyline = race.skyline;
  for (const b of skyline) {
    ctx.fillStyle = '#160d26';
    ctx.fillRect(b.x, HORIZON - b.h, b.w, b.h);
    for (const [wx, wy, col] of b.windows) {
      ctx.fillStyle = col;
      ctx.fillRect(b.x + wx, HORIZON - b.h + wy, 7, 9);
    }
  }
  // Crane silhouette.
  ctx.strokeStyle = '#160d26';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(560, HORIZON);
  ctx.lineTo(560, HORIZON - 190);
  ctx.lineTo(700, HORIZON - 190);
  ctx.moveTo(560, HORIZON - 190);
  ctx.lineTo(500, HORIZON - 150);
  ctx.stroke();
  ctx.fillStyle = '#ff4757';
  ctx.fillRect(696, HORIZON - 196, 8, 8);
  // Searchlight beam sweeping the sky.
  const ang = Math.sin(timeMs * 0.0004) * 0.5;
  ctx.save();
  ctx.translate(980, HORIZON);
  ctx.rotate(ang - 0.5);
  const beam = ctx.createLinearGradient(0, 0, 0, -260);
  beam.addColorStop(0, 'rgba(245, 240, 246, 0.30)');
  beam.addColorStop(1, 'rgba(245, 240, 246, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-16, -260);
  ctx.lineTo(16, -260);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Sea strip below the skyline, then dark ground.
  ctx.fillStyle = PALETTE.water;
  ctx.fillRect(0, HORIZON + 40, W, 26);
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, HORIZON + 66, W, H - HORIZON - 66);
}

// --- road projection ----------------------------------------------------
function project(worldX, worldY, worldZ, camX, camY, camZ) {
  const z = worldZ - camZ;
  const scale = ROAD.cameraDepth / Math.max(z, 0.5);
  return {
    x: Math.round(W / 2 + scale * (worldX - camX) * (W / 2)),
    y: Math.round(H / 2 - scale * (worldY - camY) * (H / 2)),
    w: Math.round(scale * ROAD.halfWidth * (W / 2)),
    scale,
  };
}

export function drawRoad(ctx, race, player, timeMs) {
  const track = race.track;
  const n = track.segments.length;
  const segLen = ROAD.segmentLength;
  const baseIndex = ((Math.floor(player.distance / segLen) % n) + n) % n;
  const basePercent = (player.distance % segLen) / segLen;
  const playerZ = baseIndex * segLen + basePercent * segLen;
  const camY = ROAD.cameraHeight;
  // Walk the visible segments, accumulating the road's curve.
  let curveX = 0;
  let curveDx = -(track.segments[baseIndex].curve * basePercent);
  const drawn = [];
  for (let i = 0; i < ROAD.drawDistance; i += 1) {
    const seg = track.segments[(baseIndex + i) % n];
    const z1 = i * segLen - basePercent * segLen;
    const z2 = (i + 1) * segLen - basePercent * segLen;
    const p1 = project(curveX, 0, playerZ + z1, player.offset * ROAD.halfWidth, camY, playerZ - ROAD.playerZ);
    const p2 = project(curveX + curveDx, 0, playerZ + z2, player.offset * ROAD.halfWidth, camY, playerZ - ROAD.playerZ);
    drawn.push({ seg, p1, p2, i });
    curveX += curveDx;
    curveDx += seg.curve;
  }
  // Draw far to near so near segments overlap far ones.
  for (let k = drawn.length - 1; k >= 0; k -= 1) {
    const { seg, p1, p2, i } = drawn[k];
    const band = Math.floor(seg.index / 3) % 2 === 0;
    // Grass on both sides of the road.
    ctx.fillStyle = band ? '#12291c' : '#0e2117';
    ctx.fillRect(0, p2.y, W, Math.max(1, p1.y - p2.y + 1));
    // Road surface.
    ctx.fillStyle = PALETTE.road;
    ctx.beginPath();
    ctx.moveTo(p1.x - p1.w, p1.y);
    ctx.lineTo(p1.x + p1.w, p1.y);
    ctx.lineTo(p2.x + p2.w, p2.y);
    ctx.lineTo(p2.x - p2.w, p2.y);
    ctx.closePath();
    ctx.fill();
    // Neon edge lines.
    ctx.strokeStyle = PALETTE.roadEdge;
    ctx.lineWidth = Math.max(1, p1.scale * 14);
    ctx.beginPath();
    ctx.moveTo(p1.x - p1.w, p1.y);
    ctx.lineTo(p2.x - p2.w, p2.y);
    ctx.moveTo(p1.x + p1.w, p1.y);
    ctx.lineTo(p2.x + p2.w, p2.y);
    ctx.stroke();
    // Rumble strips: alternating pink / white blocks on the edges.
    if (band) {
      ctx.fillStyle = PALETTE.rumbleLight;
      const rw = Math.max(2, p1.w * 0.09);
      ctx.fillRect(p1.x - p1.w - rw, p2.y, rw, Math.max(1, p1.y - p2.y));
      ctx.fillRect(p1.x + p1.w, p2.y, rw, Math.max(1, p1.y - p2.y));
    }
    // Centre dashes.
    if (band && p1.w > 4) {
      ctx.strokeStyle = PALETTE.lane;
      ctx.lineWidth = Math.max(1, p1.scale * 8);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    // Remember where this segment sits on screen for cars + decor.
    seg.screen = { x: p1.x, y: p1.y, w: p1.w, scale: p1.scale };
    void i;
  }
  return { drawn, playerZ, baseIndex };
}

function drawDecor(ctx, race, road) {
  const track = race.track;
  const player = race.field[0];
  const n = track.segments.length;
  const segLen = ROAD.segmentLength;
  let lastLabelX = -9999;
  let lastLabelY = -9999;
  for (const d of track.decor) {
    // Decor repeats every lap: distance ahead, wrapped into one lap.
    const lapLen = track.length;
    const rel = (((d.segment * segLen - player.distance) % lapLen) + lapLen) % lapLen;
    if (rel < 0 || rel > ROAD.drawDistance * segLen) continue;
    const seg = track.segments[d.segment % n];
    const s = seg.screen;
    if (!s || s.scale <= 0.0012) continue;
    const lat = d.side * (ROAD.halfWidth + 300);
    let sx = s.x + s.scale * lat * (W / 2);
    const sy = s.y;
    // Screen size: the road half-width on screen is scale*halfWidth*(W/2),
    // so a decor piece scales the same way (the old 260 factor made
    // everything collapse to its 14px minimum and vanish).
    const size = s.scale * 26000;
    if (d.kind === 'container') {
      const cw = Math.max(14, size * 0.85);
      const ch = Math.max(8, size * 0.42);
      // R1: clamp the whole box inside the screen, never half-clipped.
      sx = clamp(sx - cw / 2, 10, W - cw - 10) + cw / 2;
      ctx.fillStyle = d.color;
      ctx.fillRect(sx - cw / 2, sy - ch, cw, ch);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(sx - cw / 2, sy - ch, cw, 5);
      if (d.label) {
        const fs = Math.max(10, Math.min(26, ch * 0.42));
        const labelY = sy - ch / 2 + fs * 0.35;
        // R2: skip a label that would land on the previous label.
        if (Math.abs(sx - lastLabelX) < 90 && Math.abs(labelY - lastLabelY) < 30) continue;
        text(ctx, d.label, sx, labelY, fs, '#ffffff', 'center');
        lastLabelX = sx;
        lastLabelY = labelY;
      }
    } else if (d.kind === 'lamp') {
      const lw = Math.max(4, size * 0.12);
      const lh = Math.max(26, size * 0.9);
      sx = clamp(sx, 14, W - 14);
      ctx.strokeStyle = '#3a2b4d';
      ctx.lineWidth = Math.max(2, lw * 0.3);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - lh);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(sx, sy - lh, Math.max(3, lw * 0.7), 0, Math.PI * 2);
      ctx.fill();
      const glow = ctx.createRadialGradient(sx, sy - lh, 2, sx, sy - lh, Math.max(10, lw * 3));
      glow.addColorStop(0, 'rgba(255, 209, 102, 0.4)');
      glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sx - lw * 3, sy - lh - lw * 3, lw * 6, lw * 6);
    } else if (d.kind === 'tyres') {
      const tr = Math.max(4, size * 0.14);
      sx = clamp(sx, tr + 8, W - tr - 8);
      ctx.fillStyle = '#1a1a22';
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1]]) {
        ctx.beginPath();
        ctx.arc(sx + ox * tr, sy - tr + oy * tr, tr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f5f0f6';
      ctx.beginPath();
      ctx.arc(sx, sy - tr, tr * 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.kind === 'billboard') {
      const bw = Math.max(40, size * 1.5);
      const bh = Math.max(16, size * 0.5);
      // R1: clamp the whole board inside the screen.
      sx = clamp(sx - bw / 2, 10, W - bw - 10) + bw / 2;
      ctx.fillStyle = '#120a20';
      ctx.fillRect(sx - bw / 2, sy - bh - 26, bw, bh);
      ctx.strokeStyle = PALETTE.magenta;
      ctx.lineWidth = 2;
      ctx.strokeRect(sx - bw / 2, sy - bh - 26, bw, bh);
      const fs = Math.max(10, Math.min(24, bh * 0.5));
      const labelY = sy - 26 - bh / 2 + fs * 0.35;
      if (Math.abs(sx - lastLabelX) < 110 && Math.abs(labelY - lastLabelY) < 30) continue;
      text(ctx, d.label, sx, labelY, fs, PALETTE.cyan, 'center');
      lastLabelX = sx;
      lastLabelY = labelY;
    }
  }
  void road;
}

// --- cars -----------------------------------------------------------------
function drawCarShape(ctx, x, y, w, h, color, name, isPlayer) {
  const bodyH = h * 0.62;
  const cabH = h * 0.34;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, w * 0.52, h * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#0c0c12';
  const ww = w * 0.1;
  const wh = h * 0.22;
  ctx.fillRect(x - w * 0.52, y - bodyH * 0.28, ww, wh);
  ctx.fillRect(x + w * 0.52 - ww, y - bodyH * 0.28, ww, wh);
  ctx.fillRect(x - w * 0.52, y + bodyH * 0.3 - wh, ww, wh);
  ctx.fillRect(x + w * 0.52 - ww, y + bodyH * 0.3 - wh, ww, wh);
  // Body.
  ctx.fillStyle = color;
  rr(ctx, x - w / 2, y - bodyH / 2, w, bodyH, w * 0.08);
  ctx.fill();
  // Cabin + rear window.
  ctx.fillStyle = 'rgba(10, 10, 20, 0.85)';
  rr(ctx, x - w * 0.3, y - bodyH / 2 - cabH * 0.55, w * 0.6, cabH, w * 0.05);
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = color;
  ctx.fillRect(x - w * 0.42, y - bodyH / 2 - cabH * 0.75, w * 0.84, Math.max(3, h * 0.05));
  // Taillights.
  ctx.fillStyle = '#ff2e3e';
  ctx.fillRect(x - w * 0.42, y + bodyH / 2 - Math.max(3, h * 0.06), w * 0.2, Math.max(3, h * 0.06));
  ctx.fillRect(x + w * 0.22, y + bodyH / 2 - Math.max(3, h * 0.06), w * 0.2, Math.max(3, h * 0.06));
  // Name label above the roof, always readable.
  if (name) {
    const fs = Math.max(12, Math.min(22, w * 0.14));
    text(ctx, name, x, y - bodyH / 2 - cabH - 8, fs, isPlayer ? '#ffffff' : '#e8e8f0', 'center');
  }
}

export function drawCars(ctx, race, road) {
  const track = race.track;
  const player = race.field[0];
  const n = track.segments.length;
  const segLen = ROAD.segmentLength;
  // Rivals first (far to near), player last so it stays on top.
  const cars = [...race.field].sort((a, b) => (b.distance - player.distance) - (a.distance - player.distance));
  for (const car of cars) {
    // The player car sits at a fixed spot near the bottom centre, big and
    // readable; rivals are projected onto the road ahead.
    if (car.isPlayer) {
      const w = 300;
      const h = w * 0.62;
      const cx = W / 2 + car.offset * 40;
      const cy = H - 168;
      // No name label on the player car: it is obviously the player's car,
      // and the label landed on top of the rival ahead of it.
      drawCarShape(ctx, cx, cy, w, h, car.def.color, null, true);
      if (car.drifting) {
        for (let i = 0; i < 3; i += 1) {
          ctx.fillStyle = 'rgba(245, 240, 246, 0.20)';
          ctx.beginPath();
          ctx.arc(cx + (i - 1) * w * 0.3, cy + h * 0.45 + i * 4, Math.max(4, w * 0.05), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      continue;
    }
    const rel = car.distance - player.distance;
    // Only cars ahead of the player are drawn (the camera looks forward).
    if (rel < 0 || rel > ROAD.drawDistance * segLen) continue;
    const segIndex = Math.floor(car.distance / segLen) % n;
    const seg = track.segments[(segIndex + n) % n];
    const s = seg.screen;
    // The projection puts cars closer than ~100 units below the screen;
    // the threshold must reach the full draw distance, not cut at 0.004.
    if (!s || s.scale <= 0.0012) continue;
    const w = Math.max(14, Math.min(210, s.scale * 150 * (W / 2) * 0.5));
    const h = w * 0.62;
    // R5: clamp the car's screen x so its label never clips off-screen.
    let cx = s.x + s.scale * (car.offset * ROAD.halfWidth) * (W / 2);
    cx = clamp(cx, w * 0.6 + 8, W - w * 0.6 - 8);
    // Pin cars that project below the screen into the visible band just
    // above the player car (its roof is at ~H-260), never above the horizon.
    // The cap drops with distance, so a farther car sits visibly higher
    // than a nearer one instead of hiding exactly behind it.
    let cy = s.y - h * 0.42;
    cy = Math.max(HORIZON + 30, Math.min(H - 300 - Math.min(80, rel * 0.6), cy));
    drawCarShape(ctx, cx, cy, w, h, car.def.color, car.name, car.isPlayer);
    // Drift smoke: small, thin puffs only (R6).
    if (car.drifting && car.isPlayer) {
      for (let i = 0; i < 3; i += 1) {
        const px = cx + (i - 1) * w * 0.3;
        const py = cy + h * 0.45 + i * 4;
        ctx.fillStyle = 'rgba(245, 240, 246, 0.20)';
        ctx.beginPath();
        ctx.arc(px, py, Math.max(4, w * 0.05), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  void road;
}

// --- rain -----------------------------------------------------------------
export function drawRain(ctx, race, timeMs) {
  const count = Math.round(race.def.rain * 1.1);
  ctx.strokeStyle = 'rgba(200, 220, 255, 0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < count; i += 1) {
    // Deterministic streaks: position from index, fall with time.
    const x = (i * 97.3) % W;
    const y = ((i * 173.7 + timeMs * 0.9) % (H + 40)) - 20;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 16);
    ctx.stroke();
  }
}

// --- HUD ------------------------------------------------------------------
function bar(ctx, x, y, w, h, frac, color, label, valueText) {
  text(ctx, label, x, y - 6, 15, PALETTE.cyan, 'left');
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  rr(ctx, x, y, Math.max(4, w * clamp(frac, 0, 1)), h, 4);
  ctx.fill();
  text(ctx, valueText, x + w + 8, y + h - 2, 15, PALETTE.ink, 'left');
}

export function drawHud(ctx, race) {
  const player = race.field[0];
  const { sorted, placeOf } = places(race);
  const place = placeOf.get(player);
  const speedKmh = Math.round(player.speed * 0.98);
  // Top-left: lap, position, big speed, drift.
  panel(ctx, 18, 16, 400, 118);
  text(ctx, `LAP ${Math.min(RACE_LAPS, player.lap)}/${RACE_LAPS}`, 36, 52, 30, PALETTE.ink, 'left');
  text(ctx, `POS P${place} / 8`, 190, 52, 30, PALETTE.cyan, 'left');
  text(ctx, String(speedKmh), 36, 112, 62, '#ffffff', 'left');
  text(ctx, 'km/h', 150, 112, 22, PALETTE.dim, 'left');
  const driftLabel = player.drifting ? `DRIFT +${Math.round(player.driftPoints)}` : 'DRIFT';
  text(ctx, driftLabel, 250, 112, 22, player.drifting ? PALETTE.magenta : PALETTE.dim, 'left');
  // Top-right: lap time, best lap, sector, rain — sector and rain on
  // separate lines (they overlapped when sharing one row).
  panel(ctx, W - 318, 16, 300, 140);
  text(ctx, `LAP ${formatTime(race.time - player.lapStart)}`, W - 300, 52, 24, PALETTE.ink, 'left');
  text(ctx, `BEST ${formatTime(player.bestLap || null)}`, W - 300, 82, 24, PALETTE.cyan, 'left');
  text(ctx, sectorName(race, player), W - 300, 110, 22, PALETTE.amber, 'left');
  text(ctx, `RAIN ${race.def.rain}%`, W - 300, 136, 22, PALETTE.dim, 'left');
  // Left-mid: ERS + tyre bars, nitro count.
  panel(ctx, 18, 158, 250, 140);
  bar(ctx, 36, 196, 150, 14, player.ers / 100, PALETTE.cyan, 'ERS', `${Math.round(player.ers)}%`);
  if (player.ersBoosting) text(ctx, 'BOOST!', 36, 232, 20, PALETTE.cyan, 'left');
  bar(ctx, 36, 252, 150, 14, player.tyre / 100, player.tyre < 30 ? PALETTE.red : PALETTE.green, 'TYRE', `${Math.round(player.tyre)}%`);
  if (player.tyre < 30) text(ctx, 'WORN!', 200, 254, 20, PALETTE.red, 'left');
  text(ctx, `NITRO ×${player.nitro}`, 36, 290, 20, PALETTE.magenta, 'left');
  // Right: standings with gaps.
  panel(ctx, W - 268, 170, 250, 240);
  text(ctx, 'STANDINGS', W - 250, 196, 20, PALETTE.ink, 'left');
  sorted.forEach((car, i) => {
    const y = 222 + i * 26;
    const gap = i === 0 ? '—' : formatGap(gapToAhead(race, car));
    const col = car.isPlayer ? PALETTE.magenta : PALETTE.ink;
    text(ctx, `P${i + 1}`, W - 250, y, 20, col, 'left');
    text(ctx, car.name, W - 208, y, 20, col, 'left');
    text(ctx, gap, W - 36, y, 20, col, 'right');
  });
  // Bottom-centre status strip, always on a backing panel (R3).
  const status = player.drifting
    ? `DRIFT +${Math.round(player.driftPoints)} PTS`
    : player.scrapeSeconds > 0.2
      ? `SCRAPE ${player.scrapeSeconds.toFixed(1)}s`
      : player.ersBoosting
        ? 'ERS BOOST!'
        : `${race.def.name} · LAP ${Math.min(RACE_LAPS, player.lap)}/${RACE_LAPS}`;
  const sw = 26 + status.length * 11;
  panel(ctx, W / 2 - sw / 2, H - 56, sw, 38);
  text(ctx, status, W / 2, H - 30, 20, PALETTE.magenta, 'center');
}

const RACE_LAPS = 3;

// --- menu -----------------------------------------------------------------
export function drawMenu(ctx, race, selectedTrack, selectedCar) {
  drawSky(ctx, race, 0);
  // Title + one-line systems sell (the neighbourhood pattern).
  text(ctx, 'SENJA HARBOR GP', W / 2, 118, 84, '#ffffff', 'center');
  text(ctx, 'CLEAR LINE · CHAMPIONSHIP', W / 2, 158, 30, PALETTE.magenta, 'center');
  text(ctx, '2 TRACKS · 3 CARS · 8 RIVALS · TYRE WEAR · ERS BOOST · PHOTO FINISH · DRIFT + SCRAPE', W / 2, 192, 21, PALETTE.cyan, 'center');
  // Track cards.
  const tracks = race.tracks;
  tracks.forEach((t, i) => {
    const x = 150 + i * 500;
    const selected = i === selectedTrack;
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, x, 220, 480, 140, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? PALETTE.magenta : 'rgba(255,46,136,0.35)';
    ctx.lineWidth = selected ? 3 : 2;
    ctx.stroke();
    text(ctx, t.name, x + 24, 260, 34, '#ffffff', 'left');
    text(ctx, t.tag, x + 24, 290, 22, PALETTE.ink, 'left');
    text(ctx, `RAIN ${t.rain}% · 3 LAPS · 8 CARS`, x + 24, 316, 22, PALETTE.cyan, 'left');
    if (selected) text(ctx, '▶ SELECTED', x + 24, 344, 22, PALETTE.magenta, 'left');
  });
  // Car cards.
  const cars = race.cars;
  cars.forEach((c, i) => {
    const x = 150 + i * 340;
    const selected = i === selectedCar;
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, x, 380, 320, 170, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? PALETTE.magenta : 'rgba(255,46,136,0.35)';
    ctx.lineWidth = selected ? 3 : 2;
    ctx.stroke();
    ctx.fillStyle = c.color;
    rr(ctx, x + 24, 404, 52, 26, 6);
    ctx.fill();
    text(ctx, c.name, x + 92, 426, 28, '#ffffff', 'left');
    const bars = [['SPD', c.topSpeed / 380], ['ACC', c.accel / 200], ['GRP', c.grip]];
    bars.forEach(([label, frac], j) => {
      const y = 452 + j * 24;
      text(ctx, label, x + 24, y, 16, PALETTE.ink, 'left');
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      rr(ctx, x + 76, y - 12, 180, 10, 4);
      ctx.fill();
      ctx.fillStyle = c.color;
      rr(ctx, x + 76, y - 12, Math.max(4, 180 * frac), 10, 4);
      ctx.fill();
    });
    text(ctx, c.blurb, x + 24, 536, 18, PALETTE.green, 'left');
  });
  // Championship panel.
  panel(ctx, W / 2 - 330, 560, 660, 78);
  text(ctx, 'CHAMPIONSHIP · 2 RACES · POINTS 10-8-6-5-4-3-2-1', W / 2, 592, 22, PALETTE.ink, 'center');
  text(ctx, 'RACE 1 OF 2 · HARBOR DUSK · WIN PAYS 10 PTS', W / 2, 620, 22, PALETTE.cyan, 'center');
  // Footer on a backing panel (R3: never bare text over the road line).
  panel(ctx, W / 2 - 360, 648, 720, 40);
  text(ctx, 'ENTER / CLICK TO RACE · ← → STEER · ↑ ACCEL · SPACE NITRO · SHIFT ERS BOOST', W / 2, 674, 19, PALETTE.ink, 'center');
}

// --- countdown ------------------------------------------------------------
export function drawCountdown(ctx, race, timeMs) {
  drawSky(ctx, race, timeMs);
  const road = drawRoad(ctx, race, race.field[0], timeMs);
  drawDecor(ctx, race, road);
  drawCars(ctx, race, road);
  drawRain(ctx, race, timeMs);
  drawHud(ctx, race);
  // Lights row.
  const lit = race.countdownShown >= 3 ? 0 : race.countdownShown >= 2 ? 1 : race.countdownShown >= 1 ? 2 : 3;
  for (let i = 0; i < 3; i += 1) {
    const lx = W / 2 - 130 + i * 130;
    ctx.fillStyle = i < lit ? '#ff4757' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(lx, 250, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  // R4: GET READY high above the big number, clear space between them.
  text(ctx, 'GET READY', W / 2, 178, 44, '#ffffff', 'center');
  const num = race.countdownShown > 0 ? String(race.countdownShown) : 'GO!';
  text(ctx, num, W / 2, 470, 190, PALETTE.magenta, 'center');
}

// --- finish ---------------------------------------------------------------
export function drawFinish(ctx, race, timeMs) {
  drawSky(ctx, race, timeMs);
  const road = drawRoad(ctx, race, race.field[0], timeMs);
  drawDecor(ctx, race, road);
  drawCars(ctx, race, road);
  drawRain(ctx, race, timeMs);
  const f = race.finishInfo;
  // Fireworks: a few starbursts, kept away from the receipt text.
  for (let i = 0; i < 3; i += 1) {
    const fx = 180 + i * 460;
    const fy = 110 + (i % 2) * 60;
    ctx.strokeStyle = ['#ffd166', '#22d3ee', '#ff2e88'][i];
    ctx.lineWidth = 3;
    for (let a = 0; a < 8; a += 1) {
      const ang = (a / 8) * Math.PI * 2 + timeMs * 0.0002;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(ang) * 42, fy + Math.sin(ang) * 42);
      ctx.stroke();
    }
  }
  // Receipt.
  panel(ctx, W / 2 - 290, 96, 580, 380);
  text(ctx, 'RACE COMPLETE', W / 2, 150, 40, '#ffffff', 'center');
  text(ctx, `FINISH P${f.place} OF 8 · ${race.def.name}`, W / 2, 184, 24, PALETTE.cyan, 'center');
  const rows = [
    ['BEST LAP', formatTime(f.bestLap)],
    ['TOTAL TIME', formatTime(f.totalTime)],
    ['DRIFT POINTS', `+${f.driftPoints}`],
    ['TYRE LEFT', `${f.tyreLeft}%`],
    ['ERS USED', `${f.ersUsed}%`],
  ];
  rows.forEach(([label, value], i) => {
    const y = 228 + i * 34;
    text(ctx, label, W / 2 - 240, y, 22, PALETTE.ink, 'left');
    text(ctx, value, W / 2 + 240, y, 22, '#ffffff', 'right');
  }
  );
  text(ctx, `PHOTO FINISH  +${f.photoGap.toFixed(3)}s`, W / 2, 424, 30, PALETTE.magenta, 'center');
  text(ctx, `CHAMPIONSHIP +${f.points} PTS · TOTAL ${f.totalPoints} PTS · P${f.place} OF 8`, W / 2, 456, 20, PALETTE.ink, 'center');
  // Podium.
  const podium = f.podium;
  const pw = 140;
  const ph = [80, 110, 66];
  podium.forEach((name, i) => {
    const order = [1, 0, 2]; // middle box is P1, tallest
    const slot = order[i];
    const x = W / 2 - 225 + slot * 155;
    const h = ph[i];
    ctx.fillStyle = ['#c0c4d0', PALETTE.magenta, '#f5a623'][i];
    rr(ctx, x, 560 - h, pw, h, 8);
    ctx.fill();
    text(ctx, `P${i + 1}`, x + pw / 2, 560 - h + 30, 26, '#ffffff', 'center');
    text(ctx, name, x + pw / 2, 560 - h + 54, 19, '#ffffff', 'center');
  });
  // Footer on a backing panel (R3).
  panel(ctx, W / 2 - 180, 640, 360, 40);
  text(ctx, 'PRESS R TO RACE AGAIN', W / 2, 666, 19, PALETTE.ink, 'center');
}

// --- dispatch -------------------------------------------------------------
export function drawGame(ctx, screen, race, opts) {
  const timeMs = opts.timeMs ?? 0;
  if (screen === 'menu') {
    drawMenu(ctx, race, opts.selectedTrack ?? 0, opts.selectedCar ?? 0);
    return;
  }
  if (screen === 'countdown') {
    drawCountdown(ctx, race, timeMs);
    return;
  }
  if (screen === 'finish') {
    drawFinish(ctx, race, timeMs);
    return;
  }
  // race
  drawSky(ctx, race, timeMs);
  const road = drawRoad(ctx, race, race.field[0], timeMs);
  drawDecor(ctx, race, road);
  drawCars(ctx, race, road);
  drawRain(ctx, race, timeMs);
  drawHud(ctx, race);
}
