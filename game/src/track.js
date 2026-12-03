// track.js — one job: turn a track definition into segments and decor.
// Segments carry curve + world position; decor is placed on segments with
// a minimum gap between labelled pieces (readability rule R2: labels
// never stack on each other).
import { ROAD } from './config.js';
import { makeRng } from './random.js';

// Decor kinds. `label` is the text painted on the piece, or '' for none.
const DECOR_POOL = [
  { kind: 'container', label: 'SENJA', colors: ['#ff2e88', '#f5a623', '#22d3ee'] },
  { kind: 'container', label: 'TIDE', colors: ['#22d3ee', '#ff2e88', '#7ee081'] },
  { kind: 'container', label: 'BADAK', colors: ['#f5a623', '#ff2e88', '#e8e8f0'] },
  { kind: 'container', label: 'NEON', colors: ['#ff2e88', '#b388ff', '#22d3ee'] },
  { kind: 'lamp', label: '' },
  { kind: 'tyres', label: '' },
  { kind: 'billboard', label: 'NEON TIDE GP' },
  { kind: 'billboard', label: 'SENJA HARBOR GP' },
];

export function buildTrack(def, seed) {
  const rng = makeRng(seed);
  const segments = [];
  let curve = 0;
  let total = 0;
  for (const [count, target] of def.sections) {
    for (let i = 0; i < count; i += 1) {
      curve += (target - curve) * 0.22; // ease into each bend, fast enough to bite
      segments.push({ index: total, curve, length: ROAD.segmentLength });
      total += 1;
    }
  }
  const length = total * ROAD.segmentLength;
  // Decor: one piece at most every 14 segments, alternating sides, and a
  // labelled piece at most every 26 segments so two labels never collide.
  const decor = [];
  let lastLabelled = -100;
  for (let i = 12; i < total - 6; i += 1) {
    if (i % 14 !== 0) continue;
    const side = (Math.floor(i / 14) % 2 === 0) ? -1 : 1;
    const pick = DECOR_POOL[Math.floor(rng() * DECOR_POOL.length)];
    const labelled = pick.label !== '';
    if (labelled && i - lastLabelled < 26) continue;
    if (labelled) lastLabelled = i;
    decor.push({
      segment: i,
      side,
      kind: pick.kind,
      label: labelled ? `${pick.label} ${20 + Math.floor(rng() * 79)}` : '',
      color: pick.colors ? pick.colors[Math.floor(rng() * pick.colors.length)] : '#ffd166',
    });
  }
  return { def, segments, length, decor };
}

// Skyline buildings for the dusk backdrop, generated once per track.
export function buildSkyline(seed) {
  const rng = makeRng(seed * 7 + 11);
  const buildings = [];
  let x = -40;
  while (x < 1340) {
    const w = 46 + Math.floor(rng() * 62);
    const h = 90 + Math.floor(rng() * 150);
    const windows = [];
    for (let wy = 12; wy < h - 14; wy += 18) {
      for (let wx = 8; wx < w - 10; wx += 16) {
        if (rng() < 0.42) windows.push([wx, wy, rng() < 0.75 ? '#ffd166' : '#22d3ee']);
      }
    }
    buildings.push({ x, w, h, windows });
    x += w + 8 + Math.floor(rng() * 26);
  }
  return buildings;
}

export function trackLength(track) {
  return track.length;
}
export function segmentAt(track, distance) {
  const n = track.segments.length;
  const i = Math.floor(distance / ROAD.segmentLength) % n;
  return track.segments[(i + n) % n];
}
