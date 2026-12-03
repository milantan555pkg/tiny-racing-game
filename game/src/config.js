// Ember Circuit — a top-down grand prix. Shared constants: one job, no imports.
// Original game: an autumn dusk circuit, four cars, three laps, first past the line wins.
export const STEP = 1 / 60;
export const LAPS = 3;
export const BEST_KEY = 'ember-circuit-best-lap-ms';
export const VIEW_W = 1280;
export const VIEW_H = 720;

// World: the circuit lives in this rectangle; the camera follows the player's car.
export const WORLD_W = 2600;
export const WORLD_H = 1900;

// Track geometry.
export const TRACK_HALF_WIDTH = 46;
export const WALL_PAD = 16;

// Car shape and speed. Speeds are px/s; the HUD shows km/h (1 px = 0.35 m, roughly).
export const CAR_LENGTH = 36;
export const CAR_WIDTH = 19;
export const MAX_SPEED = 545;
export const GRASS_MAX_SPEED = 250;
export const REVERSE_MAX_SPEED = 130;
export const ENGINE_ACCEL = 400;
export const GRASS_ACCEL = 175;
export const BRAKE_ACCEL = 720;
export const TURN_RATE = 2.9;
export const KMH_PER_PX_S = 0.63;

// The field: the player starts last on the grid and fights through it.
export const FIELD = [
  { name: 'YOU', number: 7, color: '#ffc531', dark: '#b98a00', skill: 1.0, isPlayer: true },
  { name: 'ROOK', number: 3, color: '#e33e3e', dark: '#8f1d1d', skill: 0.965, isPlayer: false },
  { name: 'VEX', number: 12, color: '#3f8cff', dark: '#1d4f9e', skill: 0.945, isPlayer: false },
  { name: 'MOSS', number: 21, color: '#37c978', dark: '#177a43', skill: 0.925, isPlayer: false },
];

// Colours of the autumn circuit.
export const PALETTE = {
  grassA: '#5d9b3f',
  grassB: '#548c39',
  verge: '#c8a25e',
  asphalt: '#3b4048',
  asphaltEdge: '#e8e4d8',
  centreLine: '#ffd94d',
  kerbRed: '#d8382c',
  kerbWhite: '#f2efe4',
  tree: '#2f6b2a',
  treeAutumn: '#c96a1e',
  treeAutumn2: '#b8432a',
  tyre: '#1c1e22',
  grandstand: '#8a8f98',
};
