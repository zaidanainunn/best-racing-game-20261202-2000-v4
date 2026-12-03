// race.js — one job: the race simulation. Pure logic, no DOM, no canvas.
// A race is stepped at a fixed dt; the same seed + inputs always give the
// same result. The renderer only reads this state, never mutates it.
import { RACE, ROAD, TRACKS } from './config.js';
import { makeRng } from './random.js';
import { buildTrack, buildSkyline, segmentAt } from './track.js';
import { makeField, gridSlot } from './cars.js';

export const SECTOR_NAMES = {
  HARBOR: ['HARBOR STRAIGHT', 'NEON CHICANE', 'SUNSET BEND'],
  STORM: ['QUAY STRAIGHT', 'CRANE CORNER', 'RAIN TUNNEL'],
};

export function makeRace(trackIndex, playerCarIndex, seed, raceIndex, pointsSoFar) {
  const def = TRACKS[trackIndex];
  const track = buildTrack(def, seed + trackIndex * 101);
  const field = makeField(playerCarIndex);
  // Grid: front row sits ON the track (distance +120), so the countdown
  // camera looks down the road instead of at grass behind the start line.
  const order = [1, 0, 3, 2, 5, 4, 7, 6]; // field indices in grid order
  for (let place = 0; place < field.length; place += 1) {
    const car = field[order[place]];
    const slot = gridSlot(place);
    car.distance = ROAD.playerZ * 2 - slot.back;
    car.offset = slot.offset;
    car.lastPlace = place + 1;
  }
  return {
    def,
    track,
    skyline: buildSkyline(seed + trackIndex * 13 + 5),
    field,
    seed,
    raceIndex,
    pointsSoFar: pointsSoFar || 0,
    time: 0,
    phase: 'countdown',
    countdown: 3.2,
    countdownShown: 3,
    finished: false,
    finishInfo: null,
    rainGrip: RACE.rainGrip[def.id],
    lapLength: track.length,
    rng: makeRng(seed + 999),
  };
}

function gripMultiplier(car, race) {
  const tyre = Math.max(0.05, car.tyre / 100);
  return (RACE.wornGripFloor + (1 - RACE.wornGripFloor) * tyre) * race.rainGrip;
}

function cornerLimit(car, curve, race) {
  const grip = car.def.grip;
  // Grip cars carry clearly more speed through a bend: at a full bend
  // the grip car keeps 50% of top speed, the speed car under 43%.
  const curveFactor = 1 - Math.abs(curve) * (1.5 - grip * 1.0);
  return car.def.topSpeed * Math.max(0.35, curveFactor) * gripMultiplier(car, race);
}

function sectorOf(race, distance) {
  const lapDist = ((distance % race.lapLength) + race.lapLength) % race.lapLength;
  const third = race.lapLength / 3;
  return Math.min(2, Math.floor(lapDist / third));
}

export function sectorName(race, car) {
  return SECTOR_NAMES[race.def.id][sectorOf(race, car.distance)];
}

// The autopilot: steers, brakes for corners, spends nitro and ERS on
// straights. `skill` scales its top speed; 1.0 is a perfect driver.
// `style` 'showboat' steers hard and drifts through corners — the driving
// style the race screenshot uses, so the drift reads on screen.
export function autopilotInput(race, car, skill, style) {
  const seg = segmentAt(race.track, car.distance + 160);
  const ahead = segmentAt(race.track, car.distance + 320);
  const curveNow = Math.abs(segmentAt(race.track, car.distance).curve);
  const curveAhead = Math.max(Math.abs(seg.curve), Math.abs(ahead.curve));
  const limit = cornerLimit(car, curveAhead, race) * skill;
  const showboat = style === 'showboat';
  // Steer INTO the bend: the road ahead shifts toward the curve's sign,
  // so the car follows it (target +curve). Steering the other way fights
  // the road and scrubs speed at the edge.
  // Showboat cuts late and brakes late, so the car slides through bends
  // (that slide is the drift the race screenshot shows).
  const target = seg.curve * (showboat ? 0.8 : 0.35);
  let steer = (target - car.offset) * (showboat ? 4.0 : 2.2);
  steer = Math.max(-1, Math.min(1, steer));
  const brakeLimit = showboat ? 1.25 : 1.03;
  const brake = car.speed > limit * brakeLimit || (curveAhead > 0.55 && car.speed > limit);
  const straight = curveNow < 0.12 && curveAhead < 0.2;
  return {
    steer,
    accel: !brake,
    brake,
    nitro: straight && car.speed > 240 && car.nitro > 0,
    ers: straight && car.ers > 80,
  };
}

function stepCar(race, car, input, dt) {
  const seg = segmentAt(race.track, car.distance);
  const limit = cornerLimit(car, seg.curve, race);
  let top = car.def.topSpeed * car.skill;
  // Draft: tucked behind a car ahead, a little extra top speed.
  for (const other of race.field) {
    if (other === car || other.finished) continue;
    const gap = other.distance - car.distance;
    if (gap > 0 && gap < RACE.draftRange && Math.abs(other.offset - car.offset) < 0.5) {
      top *= 1 + RACE.draftBonus;
      break;
    }
  }
  if (input.nitro && car.nitro > 0 && car.nitroTimer <= 0) {
    car.nitro -= 1;
    car.nitroTimer = RACE.nitroBurnSeconds;
  }
  car.ersBoosting = false;
  if (input.ers && car.ers > 0) {
    car.ersBoosting = true;
    car.ers = Math.max(0, car.ers - RACE.ersDrainPerSecond * dt);
  } else if (input.brake) {
    car.ers = Math.min(RACE.ersMax, car.ers + RACE.ersRegenPerSecond * dt);
  }
  if (car.nitroTimer > 0) car.nitroTimer -= dt;
  if (input.accel && !input.brake) {
    car.speed += car.def.accel * dt;
  } else if (input.brake) {
    car.speed -= 340 * dt;
    if (car.speed < 0) car.speed = 0;
  } else {
    car.speed -= 55 * dt;
    if (car.speed < 0) car.speed = 0;
  }
  // Corners cap speed: grip cars carry more speed through a bend.
  const cap = limit * (car.nitroTimer > 0 ? 1.08 : 1);
  if (car.speed > cap && Math.abs(seg.curve) > 0.05) {
    car.speed += (cap - car.speed) * Math.min(1, 2.4 * dt);
  }
  let boost = 0;
  if (car.nitroTimer > 0) boost += RACE.nitroBoost;
  if (car.ersBoosting) boost += RACE.ersBoost;
  car.speed = Math.min(top + boost, car.speed + boost * dt * 4);
  if (car.speed > top + boost) car.speed = top + boost;
  // Steering.
  const steerPower = 1.15 + (car.speed / car.def.topSpeed) * 0.85;
  car.offset += input.steer * steerPower * dt;
  const hardCorner = Math.abs(seg.curve) > 0.3 && car.speed > 180;
  // Drifting is sliding through a bend at speed. The autopilot tracks
  // smoothly, so a steering-input threshold never fires; the bend itself
  // plus speed is the honest signal. Points accrue while sliding.
  car.drifting = Math.abs(seg.curve) > 0.25 && car.speed > 0.6 * car.def.topSpeed;
  if (car.drifting) {
    car.driftPoints += 60 * dt;
    car.speed -= 70 * dt; // sliding scrubs speed: drift looks good, costs pace
    if (car.speed < 0) car.speed = 0;
  }
  // Tyre wear: always a little, much more while drifting or cornering hard.
  const wear = RACE.tyreWearBase + (car.drifting || hardCorner ? RACE.tyreWearDrift : 0);
  car.tyre = Math.max(5, car.tyre - wear * dt);
  // Scraping the edge scrubs speed and adds scrape time.
  if (Math.abs(car.offset) > 1) {
    car.offset = Math.max(-1.05, Math.min(1.05, car.offset));
    car.scrapeSeconds += dt;
    car.speed -= 90 * dt;
    if (car.speed < 0) car.speed = 0; // never reverse off the edge
  }
  car.distance += car.speed * dt;
  // Lap bookkeeping.
  const lapDist = car.distance;
  const lap = Math.floor(lapDist / race.lapLength) + 1;
  if (lap > car.lap && !car.finished) {
    const lapTime = race.time - car.lapStart;
    car.lapTimes.push(lapTime);
    if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap = lap;
    car.lapStart = race.time;
    if (lap > RACE.laps) {
      car.finished = true;
      car.finishTime = race.time;
    }
  }
}

export function places(race) {
  const sorted = [...race.field].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    if (b.distance !== a.distance) return b.distance - a.distance;
    // Equal distance (the grid, before the lights): the better grid slot
    // is ahead, so the countdown shows the true P1/P2.
    return a.lastPlace - b.lastPlace;
  });
  const placeOf = new Map();
  sorted.forEach((car, i) => placeOf.set(car, i + 1));
  return { sorted, placeOf };
}

export function gapToAhead(race, car) {
  const { sorted, placeOf } = places(race);
  const place = placeOf.get(car);
  if (place === 1) return 0;
  const ahead = sorted[place - 2];
  const gap = (ahead.distance - car.distance) / Math.max(60, car.speed);
  return Math.max(0, gap);
}

export function stepRace(race, playerInput, dt) {
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    race.countdownShown = Math.max(0, Math.ceil(race.countdown - 0.2));
    if (race.countdown <= 0) {
      race.phase = 'race';
      race.time = 0;
      for (const car of race.field) car.lapStart = 0;
    }
    return;
  }
  if (race.phase !== 'race') return;
  race.time += dt;
  for (const car of race.field) {
    const input = car.isPlayer ? playerInput : autopilotInput(race, car, car.skill);
    stepCar(race, car, input, dt);
  }
  // Overtakes + finish.
  const { placeOf } = places(race);
  for (const car of race.field) {
    const place = placeOf.get(car);
    if (place < car.lastPlace) car.overtakes += car.lastPlace - place;
    car.lastPlace = place;
  }
  const player = race.field[0];
  if (player.finished && !race.finished) {
    race.finished = true;
    race.phase = 'finish';
    const { sorted, placeOf } = places(race);
    const place = placeOf.get(player);
    const other = place === 1 ? sorted[1] : sorted[0];
    // Photo finish: the gap at the line. If the other car has not finished
    // yet, it is the time it still needs to cover its remaining distance.
    let photo;
    if (other.finished) {
      photo = Math.abs(player.finishTime - other.finishTime);
    } else {
      const remaining = RACE.laps * race.lapLength - other.distance;
      photo = Math.max(0, remaining / Math.max(60, other.speed));
    }
    const pts = RACE.points[place - 1] || 0;
    const total = race.pointsSoFar + pts;
    race.finishInfo = {
      place,
      totalTime: player.finishTime,
      bestLap: player.bestLap,
      driftPoints: Math.round(player.driftPoints),
      tyreLeft: Math.round(player.tyre),
      ersUsed: Math.round(100 - player.ers),
      photoGap: photo,
      points: pts,
      totalPoints: total,
      grade: place === 1 ? 'S' : place <= 3 ? 'A' : place <= 5 ? 'B' : 'C',
      podium: sorted.slice(0, 3).map((c) => c.name),
    };
  }
}

export function formatTime(seconds) {
  if (seconds == null || !isFinite(seconds)) return '--:--.---';
  if (seconds <= 0) return '0:00.000';
  // Round total milliseconds first: s.toFixed(3) alone can round 59.9996
  // up to "60.000" and print "0:60.000" (OpenCode audit P2).
  const ms = Math.round(seconds * 1000);
  const m = Math.floor(ms / 60000);
  const s = (ms % 60000) / 1000;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
export function formatGap(seconds) {
  return `+${seconds.toFixed(3)}s`;
}
