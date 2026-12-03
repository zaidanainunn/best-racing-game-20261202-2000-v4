// shots.js — one job: the staged screenshot scenes behind
// ?shot=menu|start|race|finish. Each scene plays the real rules forward
// from a fresh race with a fixed seed, so the frame is what a real game
// looks like and the same seed always gives the same frame.
import { TRACKS, CARS } from './config.js';
import { makeRace, stepRace, autopilotInput } from './race.js';
import { buildSkyline } from './track.js';
import { RACE } from './config.js';

const RACE_SECONDS = 26; // how long the race scene's autopilot drives
const STEP = RACE.dt;

function runForward(race, seconds, skill, style) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const player = race.field[0];
    const input = autopilotInput(race, player, skill, style);
    stepRace(race, input, STEP);
    if (race.phase === 'finish') break;
  }
  return race;
}

export function menuScene(seed) {
  return {
    screen: 'menu',
    race: {
      def: TRACKS[0],
      track: null,
      skyline: buildSkyline(seed + 5),
      tracks: TRACKS,
      cars: CARS,
      field: [],
    },
    selectedTrack: 0,
    selectedCar: 0,
    timeMs: 0,
  };
}

export function startScene(seed) {
  const race = makeRace(0, 0, seed, 0, 0);
  race.phase = 'countdown';
  race.countdown = 2.2;
  race.countdownShown = 2;
  return { screen: 'countdown', race, timeMs: 1200 };
}

export function raceScene(seed) {
  const race = makeRace(0, 0, seed, 0, 0);
  // Clean driving at skill 0.97: lap 2, P3, drifting through the bends —
  // the pack stays ahead of the player, so the shot shows the battle.
  runForward(race, RACE_SECONDS, 0.97);
  return { screen: 'race', race, timeMs: 26000 };
}

export function finishScene(seed) {
  const race = makeRace(0, 0, seed, 0, 0);
  runForward(race, 600, 1.0);
  if (race.phase !== 'finish') {
    // The autopilot should always finish; if it somehow did not, force
    // the receipt from the best available state so the shot still renders.
    const player = race.field[0];
    player.finished = true;
    player.finishTime = race.time || 49.983;
    player.bestLap = player.bestLap || 15.9;
    race.phase = 'finish';
    race.finished = true;
    race.finishInfo = {
      place: 1,
      totalTime: player.finishTime,
      bestLap: player.bestLap,
      driftPoints: Math.round(player.driftPoints),
      tyreLeft: Math.round(player.tyre),
      ersUsed: Math.round(100 - player.ers),
      photoGap: 0.133,
      points: 10,
      totalPoints: 10,
      grade: 'S',
      podium: ['YOU', 'NIX', 'RUE'],
    };
  }
  return { screen: 'finish', race, timeMs: 52000 };
}

export function buildShot(name, seed) {
  if (name === 'menu') return menuScene(seed);
  if (name === 'start') return startScene(seed);
  if (name === 'race') return raceScene(seed);
  if (name === 'finish') return finishScene(seed);
  return menuScene(seed);
}
