// Neon Strikers: every tuning number and colour in one place. The pitch is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

// The pitch sits inside the stands: the playable rectangle and the goals.
export const PITCH = { x: 96, y: 84, width: 1088, height: 552 };
export const GOAL = { width: 26, mouth: 170, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts this long (plus stoppage for goals); golden goal decides a draw. */
export const MATCH_SECONDS = 90;
export const GOAL_CELEBRATION = 2.6;
export const KICKOFF_COUNTDOWN = 1.2;

export const BALL = {
  radius: 9,
  friction: 0.55, // per second: velocity *= exp(-friction * dt)
  bounce: 0.62,
  dribbleGap: 15, // how far ahead of its carrier the ball sits
  maxSpeed: 980,
  shotMin: 400,
  shotMax: 780,
  passSpeed: 560,
  stealCooldown: 0.45,
};

export const PLAYER = {
  radius: 17,
  accel: 1500,
  maxSpeed: 265,
  sprintSpeed: 340,
  sprintDrain: 34, // stamina points per second while sprinting
  sprintRegen: 22,
  friction: 6.5,
  tackleRadius: 30,
  aiSpeed: 268,
  gkSpeed: 320,
};

export const TEAM = {
  home: { name: 'YOU', colour: '#22d3ee', dark: '#0e7490', attack: 1 },
  away: { name: 'CPU', colour: '#fb7185', dark: '#9f1239', attack: -1 },
};

/** Formation spots, as fractions of the pitch, for the two outfield players. */
export const FORMATION = [
  { x: 0.18, y: 0.5 }, // goalkeeper (its x is pinned near its own goal)
  { x: 0.42, y: 0.3 }, // midfielder
  { x: 0.62, y: 0.62 }, // forward
];

export const PALETTE = {
  stands: '#101623',
  standDotA: '#f472b6',
  standDotB: '#facc15',
  standDotC: '#38bdf8',
  standDotD: '#e2e8f0',
  stripeA: '#22a355',
  stripeB: '#1f9450',
  line: 'rgba(255,255,255,0.85)',
  goalFrame: '#f8fafc',
  goalNet: 'rgba(255,255,255,0.35)',
  hud: '#0f172a',
  hudText: '#f1f5f9',
  muted: '#94a3b8',
  banner: '#facc15',
  shadow: 'rgba(0,0,0,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'neon-strikers.best';
