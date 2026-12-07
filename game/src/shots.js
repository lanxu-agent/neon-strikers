// The screenshot scenes behind ?shot=start|play|goal. Each one plays the real
// rules forward from a fresh kickoff for a fixed number of steps, steered by a
// simple autopilot (chase the ball, dribble at the goal, shoot in range, pass
// when crowded), so the frame is what a short game really looks like and the
// same seed always gives the same frame.

import { GOAL, GOAL_CELEBRATION, MATCH_SECONDS, PITCH, STEP } from './config.js';
import { SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 34;
const GOAL_LIMIT_SECONDS = 150;
const SHOOT_RANGE = 340;

/** Where the autopilot wants the active player to go, and what it wants to do. */
function autopilot(world) {
  const s = world.state;
  const me = s.active;
  const b = s.ball;
  if (!me) return { mx: 0, my: 0, sprint: false, shootHeld: false, passPressed: false };
  const goalX = PITCH.x + PITCH.width;
  const goalY = PITCH.y + PITCH.height / 2;
  const dx = b.x - me.x; const dy = b.y - me.y;
  const d = Math.hypot(dx, dy) || 1;
  if (b.carrier === me) {
    const dGoal = Math.hypot(goalX - me.x, goalY - me.y);
    const crowded = s.players.filter((q) => q.team === 'away' && Math.hypot(q.x - me.x, q.y - me.y) < 110).length >= 2;
    if (crowded) return { mx: dx / d, my: dy / d, sprint: false, shootHeld: false, passPressed: true };
    if (dGoal < SHOOT_RANGE) return { mx: dx / d, my: dy / d, sprint: false, shootHeld: true, passPressed: false };
    const gx = goalX - me.x; const gy = goalY - me.y;
    const gd = Math.hypot(gx, gy) || 1;
    return { mx: gx / gd, my: gy / gd, sprint: dGoal > 420, shootHeld: false, passPressed: false };
  }
  return { mx: dx / d, my: dy / d, sprint: d > 260, shootHeld: false, passPressed: false };
}

/** Step the world with the autopilot, tracking the shoot button's edge. */
function simSeconds(world, seconds) {
  let held = false;
  let holdSteps = 0;
  let events = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const inpt = autopilot(world);
    // Charge about 0.4 s, then let go: holding forever never shoots.
    let shootHeld = inpt.shootHeld;
    if (shootHeld) {
      holdSteps += 1;
      if (holdSteps > 25) { shootHeld = false; holdSteps = 0; }
    } else holdSteps = 0;
    const released = held && !shootHeld;
    events |= world.step(STEP, { ...inpt, shootHeld, shootReleased: released });
    held = shootHeld;
    if (world.state.phase === 'fulltime') break;
  }
  return events;
}

/**
 * Set the world to the named scene (start, play or goal; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.startMatch();
  if (name !== 'play' && name !== 'goal') {
    simSeconds(world, START_SECONDS);
    // A fresh title over a lived-in pitch: the clock and score read as new.
    world.state.phase = 'title';
    world.state.score = { home: 0, away: 0 };
    world.state.clock = MATCH_SECONDS;
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    simSeconds(world, PLAY_SECONDS);
    if (world.state.phase === 'goal') world.state.phaseT = GOAL_CELEBRATION - 0.4;
    return { screen: world.state.phase === 'goal' ? SCREEN_GOAL : SCREEN_PLAY };
  }
  // Goal: play until someone scores, checking each second so the celebration
  // is caught mid-banner; a goal in golden-goal ends the match at once, so a
  // full-time finish with a fresh goal is restaged as the celebration.
  const before = { ...world.state.score };
  for (let s = 0; s < GOAL_LIMIT_SECONDS; s += 1) {
    simSeconds(world, 1);
    if (world.state.phase === 'goal') break;
    if (world.state.phase === 'fulltime') break;
  }
  if (world.state.phase !== 'goal' && world.state.phase !== 'fulltime') {
    const b = world.state.ball;
    b.carrier = null;
    b.x = PITCH.x + PITCH.width - 12;
    b.y = PITCH.y + PITCH.height / 2;
    b.vx = 320; b.vy = 0;
    for (let i = 0; i < 120 && world.state.phase !== 'goal'; i += 1) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, shootHeld: false, shootReleased: false, passPressed: false });
    }
  }
  const scored = world.state.score.home + world.state.score.away > before.home + before.away;
  if (world.state.phase === 'fulltime' && scored) world.state.phase = 'goal';
  if (world.state.phase === 'goal') world.state.phaseT = GOAL_CELEBRATION - 0.4;
  return { screen: world.state.phase === 'goal' ? SCREEN_GOAL : SCREEN_PLAY };
}

export { GOAL };
