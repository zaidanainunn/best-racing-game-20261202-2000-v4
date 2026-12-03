// config.js — every tunable number of SENJA HARBOR GP: CLEAR LINE.
// One job: constants. No logic, no DOM, no imports.
export const VIEW = { width: 1280, height: 720 };
export const ROAD = {
  segmentLength: 40, // world units per road segment
  halfWidth: 200, // half the road width in world units
  cameraHeight: 200, // camera height above the road
  cameraDepth: 0.84, // 1 / tan(field of view / 2), classic outrun value
  drawDistance: 42, // segments drawn ahead of the camera
  playerZ: 60, // camera sits this far behind the player car
  lanes: 3, // visual lane lines
};
export const RACE = {
  laps: 3,
  cars: 8,
  dt: 1 / 60,
  points: [10, 8, 6, 5, 4, 3, 2, 1], // championship points per finishing place
  nitroCharges: 3,
  nitroBoost: 70, // extra speed units/s while nitro burns
  nitroBurnSeconds: 1.2,
  ersMax: 100,
  ersRegenPerSecond: 6, // while braking
  ersDrainPerSecond: 22, // while boosting
  ersBoost: 45, // extra speed units/s while ERS discharges
  draftBonus: 0.04, // +4% top speed tucked behind a car ahead
  draftRange: 60, // world units
  tyreWearDrift: 0.55, // % per second while drifting / hard cornering
  tyreWearBase: 0.12, // % per second, always
  tyreWornAt: 30, // below this the WORN! warning shows
  wornGripFloor: 0.72, // grip multiplier at 0% tyre
  rainGrip: { HARBOR: 0.95, STORM: 0.8 }, // grip multiplier per track
};
export const TRACKS = [
  {
    id: 'HARBOR',
    name: 'HARBOR DUSK',
    tag: 'flowing · light rain',
    rain: 35,
    // sections: [segments, curve] — curve -1..1, negative bends left.
    sections: [
      [14, 0], [9, 0.45], [11, 0], [8, -0.55], [12, 0], [7, 0.7],
      [10, 0], [9, -0.45], [13, 0], [6, 0.55], [11, 0], [8, -0.65],
      [12, 0],
    ],
  },
  {
    id: 'STORM',
    name: 'STORM QUAY',
    tag: 'tight · heavy rain',
    rain: 100,
    sections: [
      [10, 0], [6, 1.0], [5, -1.0], [8, 0], [6, 0.85], [5, -1.0],
      [9, 0], [6, 1.0], [5, -0.9], [7, 0], [6, 0.95], [5, -1.0],
      [8, 0], [6, 0.8], [9, 0],
    ],
  },
];
export const CARS = [
  { id: 'KOMET', name: 'KOMET GT', color: '#ff2e88', topSpeed: 372, accel: 185, grip: 0.92, blurb: 'TOP 372 KM/H · GRIP 0.92' },
  { id: 'BADAK', name: 'BADAK X', color: '#22d3ee', topSpeed: 360, accel: 200, grip: 1.0, blurb: 'TOP 360 KM/H · GRIP 1.00' },
  { id: 'ELANG', name: 'ELANG S', color: '#f5a623', topSpeed: 366, accel: 192, grip: 0.95, blurb: 'TOP 366 KM/H · GRIP 0.95' },
];
export const RIVALS = [
  { name: 'NIX', color: '#e8e8f0', skill: 0.99 },
  { name: 'RUE', color: '#7ee081', skill: 0.98 },
  { name: 'VEX', color: '#b388ff', skill: 0.97 },
  { name: 'ORI', color: '#ff8a5c', skill: 0.96 },
  { name: 'MIRA', color: '#5cc8ff', skill: 0.95 },
  { name: 'TAL', color: '#ffd166', skill: 0.94 },
  { name: 'ZEN', color: '#9aa0b5', skill: 0.93 },
];
export const PALETTE = {
  skyTop: '#2b1055', skyMid: '#7b2d8b', skyLow: '#ff7e3d',
  sun: '#ffd166', sunGlow: 'rgba(255, 209, 102, 0.35)',
  road: '#241a2e', roadEdge: '#ff2e88', rumbleLight: '#f5f0f6', rumbleDark: '#241a2e',
  lane: '#f5f0f6', grass: '#12291c', water: '#0e2a3a',
  panel: 'rgba(12, 8, 24, 0.82)', panelEdge: '#ff2e88',
  ink: '#f5f0f6', dim: '#b9b3c9', cyan: '#22d3ee', magenta: '#ff2e88',
  amber: '#f5a623', green: '#7ee081', red: '#ff4757',
};
