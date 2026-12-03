// main.js — one job: the game loop and screen flow (menu -> countdown ->
// race -> finish -> next championship race). Shot mode (?shot=...) renders
// one staged frame and stops, for the screenshot rig.
import { VIEW, TRACKS, CARS } from './config.js';
import { makeRace, stepRace } from './race.js';
import { drawGame } from './render.js';
import { makeInput } from './input.js';
import { buildShot } from './shots.js';
import { ensureAudio, engineSound, countBeep, nitroSound, finishJingle, stopEngine } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

function fitCanvas() {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
}
fitCanvas();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1);

if (shotName) {
  // Screenshot mode: one deterministic frame, no audio, no loop.
  const scene = buildShot(shotName, seed);
  drawGame(ctx, scene.screen, scene.race, {
    timeMs: scene.timeMs,
    selectedTrack: scene.selectedTrack ?? 0,
    selectedCar: scene.selectedCar ?? 0,
  });
  document.title = `SENJA HARBOR GP — ${shotName}`;
  window.__SHOT_READY__ = true;
} else {
  startPlayMode();
}

function startPlayMode() {
  const input = makeInput();
  let screen = 'menu';
  let selectedTrack = 0;
  let selectedCar = 0;
  let raceIndex = 0;
  let pointsSoFar = 0;
  let race = makeRace(selectedTrack, selectedCar, 20261203, raceIndex, pointsSoFar);
  let lastTime = performance.now();
  let lastBeep = 3;
  let jinglePlayed = false;

  function startRace() {
    ensureAudio();
    race = makeRace(selectedTrack, selectedCar, 20261203 + raceIndex, raceIndex, pointsSoFar);
    screen = 'countdown';
    lastBeep = 3;
    jinglePlayed = false;
    setStatus(`Race ${raceIndex + 1} of 2, ${race.def.name}. Get ready.`);
  }

  function setStatus(msg) {
    if (statusLine) statusLine.textContent = msg;
  }

  window.addEventListener('keydown', (e) => {
    if (screen === 'menu') {
      if (e.code === 'ArrowLeft') selectedTrack = (selectedTrack + TRACKS.length - 1) % TRACKS.length;
      if (e.code === 'ArrowRight') selectedTrack = (selectedTrack + 1) % TRACKS.length;
      if (e.code === 'ArrowUp') selectedCar = (selectedCar + CARS.length - 1) % CARS.length;
      if (e.code === 'ArrowDown') selectedCar = (selectedCar + 1) % CARS.length;
      if (e.code === 'Enter' || e.code === 'Space') startRace();
    } else if (screen === 'finish') {
      if (e.code === 'KeyR') {
        if (raceIndex === 0) {
          pointsSoFar = race.finishInfo ? race.finishInfo.totalPoints : pointsSoFar;
          raceIndex = 1;
          selectedTrack = (selectedTrack + 1) % TRACKS.length;
          startRace();
        } else {
          raceIndex = 0;
          pointsSoFar = 0;
          screen = 'menu';
          setStatus('Championship over. Pick a track and a car.');
        }
      }
    }
  });
  canvas.addEventListener('pointerdown', () => {
    if (screen === 'menu') startRace();
  });

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const st = input.state;
    if (screen === 'countdown') {
      if (race.countdownShown !== lastBeep) {
        lastBeep = race.countdownShown;
        if (race.countdownShown > 0) countBeep(false);
        else countBeep(true);
      }
      stepRace(race, { steer: 0, accel: false, brake: false, nitro: false, ers: false }, dt);
      if (race.phase === 'race') {
        screen = 'race';
        setStatus('Go! Steer with arrow keys, nitro with Space, ERS boost with Shift.');
      }
    } else if (screen === 'race') {
      const playerInput = {
        steer: st.pointerX !== null && !st.accel ? (st.pointerX / window.innerWidth - 0.5) * 2 : st.steer,
        accel: st.accel,
        brake: st.brake,
        nitro: input.consumeNitro(),
        ers: st.ersHeld,
      };
      if (playerInput.nitro) nitroSound();
      stepRace(race, playerInput, dt);
      const player = race.field[0];
      engineSound(player.speed, player.def.topSpeed, player.ersBoosting);
      if (race.phase === 'finish') {
        screen = 'finish';
        stopEngine();
        if (!jinglePlayed) {
          finishJingle();
          jinglePlayed = true;
        }
        const f = race.finishInfo;
        setStatus(`Finished P${f.place} of 8 in ${f.totalTime.toFixed(3)} seconds. Press R for the next race.`);
      }
    }
    drawGame(ctx, screen, race, {
      timeMs: now,
      selectedTrack,
      selectedCar,
    });
    requestAnimationFrame(frame);
  }
  setStatus('SENJA HARBOR GP. Pick a track and a car, then press Enter.');
  requestAnimationFrame(frame);
}
