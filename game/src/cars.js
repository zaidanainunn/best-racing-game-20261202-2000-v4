// cars.js — one job: the cars and their per-car state.
// A car is a definition (top speed, accel, grip) plus live race state.
// No rendering, no DOM.
import { CARS, RIVALS, RACE } from './config.js';

export function carDef(index) {
  return CARS[index % CARS.length];
}

export function makeCarState(def, name, isPlayer, skill) {
  return {
    def,
    name,
    isPlayer,
    skill: skill ?? 1,
    // distance along the track, in world units
    distance: 0,
    // lateral offset: -1 (left edge) .. 1 (right edge), 0 is the centre line
    offset: 0,
    speed: 0,
    lap: 1,
    finished: false,
    finishTime: 0,
    bestLap: 0,
    lapStart: 0,
    lapTimes: [],
    tyre: 100,
    ers: 100, // full ERS at the green light: the boost is ready from lap 1
    nitro: RACE.nitroCharges,
    nitroTimer: 0,
    ersBoosting: false,
    drifting: false,
    driftPoints: 0,
    scrapeSeconds: 0,
    overtakes: 0,
    lastPlace: 0,
    smoke: [], // {x, y, r, life} screen-space puffs, filled by render
  };
}

export function makeField(playerCarIndex) {
  const field = [];
  const playerDef = carDef(playerCarIndex);
  field.push(makeCarState(playerDef, 'YOU', true, 1));
  for (let i = 0; i < RIVALS.length; i += 1) {
    const rival = RIVALS[i];
    // Rivals cycle the three car models on a FIXED rotation, so the field
    // is identical whichever car the player picks (fair car comparison).
    const def = carDef(i % CARS.length);
    field.push(makeCarState(def, rival.name, false, rival.skill));
  }
  return field;
}

// Where each car starts on the grid: two columns, staggered rows.
export function gridSlot(place) {
  const row = Math.floor(place / 2);
  const col = place % 2;
  return { offset: col === 0 ? -0.42 : 0.42, back: row * 55 };
}
