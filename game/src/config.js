// Pocket Cup — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch itself (inside the crowd ring). Goals sit on its left/right edges. */
export const PITCH = { left: 70, top: 80, right: 1210, bottom: 640 };
export const GOAL = { mouthTop: 300, mouthBottom: 420, depth: 26, crossbar: 34 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of playing time (the clock pauses for goal celebrations). */
export const MATCH_SECONDS = 120;
/** How long the goal celebration holds the game before the next kick-off. */
export const CELEBRATION_SECONDS = 2.6;

export const PLAYER = {
  radius: 13,
  walkSpeed: 238,
  sprintSpeed: 322,
  accel: 2100,
  /** Stamina: sprint drains, everything else refills. */
  staminaMax: 100,
  sprintDrain: 26,
  regen: 13,
  /** Seconds a tackled carrier stumbles for. */
  stumble: 0.45,
  /** Seconds before the same defender can steal again. */
  tackleCooldown: 0.9,
};

export const BALL = {
  radius: 9,
  /** Ground friction: velocity kept per second. */
  friction: 0.42,
  gravity: 980,
  /** A trap only sticks when the ball is slower than this and low enough. */
  trapSpeed: 430,
  trapHeight: 18,
  passSpeed: 560,
  shootSpeed: 830,
  shootRise: 300,
  /** How far ahead of a carrier the ball sits while dribbling. */
  dribbleGap: 15,
};

export const AI = {
  /** AI players re-think this often; the pause keeps them human and beatable. */
  thinkEvery: 0.15,
  maxSpeed: 216,
  shootRange: 330,
  shootSpread: 34,
  passWhenPressed: 46,
  goalkeeperSpeed: 265,
};

/** Team colours, names and home shapes. Home attacks the right-hand goal. */
export const HOME = {
  name: 'AZURE FC',
  short: 'AZU',
  jersey: '#2f7fe0',
  trim: '#bfe0ff',
  shorts: '#123a6b',
  skin: ['#f2c89b', '#c98d5f', '#8a5a34', '#f0d0a8', '#6e4423'],
};
export const AWAY = {
  name: 'CRIMSON ROVERS',
  short: 'CRI',
  jersey: '#d93a3a',
  trim: '#ffd2d2',
  shorts: '#5c1010',
  skin: ['#f2c89b', '#c98d5f', '#8a5a34', '#f0d0a8', '#6e4423'],
};

/** Home shape, as fractions of the pitch (x across, y down). 5-a-side: keeper + 2 + 1 + 1. */
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.26 },
  { role: 'DF', x: 0.24, y: 0.74 },
  { role: 'MF', x: 0.46, y: 0.5 },
  { role: 'FW', x: 0.62, y: 0.5 },
];

export const PALETTE = {
  backdrop: '#0b1f14',
  grassA: '#2e8b47',
  grassB: '#2a7f41',
  line: 'rgba(255,255,255,0.85)',
  goalNet: 'rgba(255,255,255,0.55)',
  goalPost: '#f4f6f8',
  panel: '#101d16',
  panelEdge: '#2c4a37',
  text: '#f2f7f3',
  muted: '#9db8a6',
  gold: '#f2c94c',
  ball: '#f8faf8',
  shadow: 'rgba(0,0,0,0.28)',
  crowdA: '#e8b04b',
  crowdB: '#7fb3e8',
  crowdC: '#e87f7f',
  crowdD: '#c9c9c9',
  confetti: ['#f2c94c', '#e84b4b', '#4ba3e8', '#ffffff', '#7be07b'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best winning margin is kept between visits (this browser only). */
export const BEST_KEY = 'pocket-cup.best-diff';
