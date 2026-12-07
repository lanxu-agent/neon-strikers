// Neon Strikers' world: a 3v3 arcade soccer match on a fixed-step simulation.
// You control the glowing player (auto-switches to whoever on your team is
// nearest the ball); the rest of your team, the CPU team and both keepers are
// driven by the small brains below. Everything random comes from the seeded
// generator, so the same seed replays the same match.

import { BALL, FIELD, FORMATION, GOAL, KICKOFF_COUNTDOWN, GOAL_CELEBRATION, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAM } from './config.js';
import { range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_KICK = 1 << 0;
export const EVENT_BOUNCE = 1 << 1;
export const EVENT_GOAL = 1 << 2;
export const EVENT_WHISTLE = 1 << 3;
export const EVENT_FULLTIME = 1 << 4;
export const EVENT_STEAL = 1 << 5;

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const goalY = () => PITCH.y + PITCH.height / 2;
const goalX = (team) => (TEAM[team].attack > 0 ? PITCH.x + PITCH.width : PITCH.x);
const ownGoalX = (team) => (TEAM[team].attack > 0 ? PITCH.x : PITCH.x + PITCH.width);

function makePlayer(team, index) {
  const role = index === 0 ? 'gk' : index === 1 ? 'mid' : 'fwd';
  return {
    team, role, num: index === 0 ? 1 : index === 1 ? 8 : 9,
    x: 0, y: 0, vx: 0, vy: 0, face: TEAM[team].attack,
    stamina: 100, stealAt: 0, diveAt: 0, diveX: 0, diveY: 0, clearAt: 0,
  };
}

export function createWorld(rand) {
  const players = [];
  for (const team of ['home', 'away']) for (let i = 0; i < 3; i += 1) players.push(makePlayer(team, i));

  const state = {
    players, rand,
    ball: { x: 0, y: 0, vx: 0, vy: 0, carrier: null, lastTouch: 'home' },
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    golden: false,
    phase: PHASE_TITLE,
    phaseT: 0,
    kickoffTeam: 'home',
    active: null, // the home player you drive
    charge: 0, // shot charge 0..1 while Space is held
    stats: { shots: { home: 0, away: 0 }, possession: { home: 0, away: 0 } },
    particles: [],
    shake: 0,
    scorer: null,
    best: null,
    time: 0,
    stealLockUntil: 0, // one tackle per window: no ping-pong between two tacklers
    noCollectUntil: 0, // a poked-loose ball must travel before anyone gathers it
  };

  function formationSpot(p, ballBias) {
    const f = FORMATION[p.team === 'home' ? (p.role === 'gk' ? 0 : p.role === 'mid' ? 1 : 2) : (p.role === 'gk' ? 0 : p.role === 'mid' ? 1 : 2)];
    const dir = TEAM[p.team].attack;
    const cx = PITCH.x + PITCH.width / 2;
    const cy = PITCH.y + PITCH.height / 2;
    // Spots mirror for the away team; the whole shape leans toward the ball.
    const sx = dir > 0 ? f.x : 1 - f.x;
    const bx = ballBias ? (state.ball.x - cx) * 0.3 : 0;
    const by = ballBias ? (state.ball.y - cy) * 0.3 : 0;
    return { x: clamp(PITCH.x + sx * PITCH.width + bx, PITCH.x + 24, PITCH.x + PITCH.width - 24), y: clamp(PITCH.y + f.y * PITCH.height + by, PITCH.y + 24, PITCH.y + PITCH.height - 24) };
  }

  function placeKickoff(kickoffTeam) {
    for (const p of players) {
      const spot = formationSpot(p, false);
      if (p.role === 'gk') {
        p.x = ownGoalX(p.team) + (TEAM[p.team].attack > 0 ? 34 : -34);
        p.y = goalY();
      } else if (p.role === 'fwd' && p.team === kickoffTeam) {
        p.x = PITCH.x + PITCH.width / 2 + (TEAM[kickoffTeam].attack > 0 ? -26 : 26);
        p.y = goalY();
      } else {
        p.x = spot.x;
        p.y = spot.y;
      }
      p.vx = 0; p.vy = 0; p.stamina = 100; p.stealAt = 0; p.diveAt = 0;
    }
    state.ball.x = PITCH.x + PITCH.width / 2;
    state.ball.y = goalY();
    state.ball.vx = 0; state.ball.vy = 0;
    const taker = players.find((p) => p.team === kickoffTeam && p.role === 'fwd');
    state.ball.carrier = taker;
    state.ball.lastTouch = kickoffTeam;
    state.active = taker.team === 'home' ? taker : nearestHomeToBall();
    state.charge = 0;
  }

  function nearestHomeToBall(excludeGk = true) {
    let bestP = null; let bestD = Infinity;
    for (const p of players) {
      if (p.team !== 'home') continue;
      if (excludeGk && p.role === 'gk') continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) { bestD = d; bestP = p; }
    }
    return bestP;
  }

  function movePlayer(p, tx, ty, dt, speed) {
    const dx = tx - p.x; const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) { p.vx *= Math.exp(-PLAYER.friction * dt); p.vy *= Math.exp(-PLAYER.friction * dt); }
    else {
      const want = Math.min(speed, d * 6);
      p.vx += (dx / d) * PLAYER.accel * dt;
      p.vy += (dy / d) * PLAYER.accel * dt;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > want) { p.vx = (p.vx / sp) * want; p.vy = (p.vy / sp) * want; }
      if (Math.abs(p.vx) > 4) p.face = p.vx > 0 ? 1 : -1;
    }
    p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
  }

  function drivePlayer(p, mx, my, sprint, dt) {
    const mag = Math.hypot(mx, my);
    const speed = sprint && p.stamina > 0 ? PLAYER.sprintSpeed : PLAYER.maxSpeed;
    if (sprint && mag > 0.1) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
    else p.stamina = Math.min(100, p.stamina + PLAYER.sprintRegen * dt);
    if (mag > 0.1) {
      const nx = mx / mag; const ny = my / mag;
      p.vx += nx * PLAYER.accel * dt;
      p.vy += ny * PLAYER.accel * dt;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > speed) { p.vx = (p.vx / sp) * speed; p.vy = (p.vy / sp) * speed; }
      if (Math.abs(p.vx) > 4) p.face = p.vx > 0 ? 1 : -1;
    } else {
      p.vx *= Math.exp(-PLAYER.friction * dt);
      p.vy *= Math.exp(-PLAYER.friction * dt);
    }
    p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
  }

  function shoot(p, aimY, power) {
    const gx = goalX(p.team); // the goal this team attacks
    const gy = clamp(aimY, goalY() - GOAL.mouth / 2 + 12, goalY() + GOAL.mouth / 2 - 12);
    const dx = gx - state.ball.x; const dy = gy - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / d) * power;
    state.ball.vy = (dy / d) * power;
    state.ball.carrier = null;
    state.ball.lastTouch = p.team;
    state.stats.shots[p.team] += 1;
  }

  function pass(p, mx, my) {
    let bestP = null; let bestScore = -Infinity;
    for (const q of players) {
      if (q.team !== p.team || q === p) continue;
      const dx = q.x - p.x; const dy = q.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      // Prefer a teammate ahead (toward the attack) and in the pushed direction.
      let score = (dx * TEAM[p.team].attack) / d;
      if (Math.hypot(mx, my) > 0.1) score += ((dx * mx + dy * my) / d) * 0.8;
      score -= d / 900;
      if (score > bestScore) { bestScore = score; bestP = q; }
    }
    if (!bestP) return;
    const lead = 0.25;
    const tx = bestP.x + bestP.vx * lead; const ty = bestP.y + bestP.vy * lead;
    const dx = tx - state.ball.x; const dy = ty - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / d) * BALL.passSpeed;
    state.ball.vy = (dy / d) * BALL.passSpeed;
    state.ball.carrier = null;
    state.ball.lastTouch = p.team;
  }

  function goalieBrain(p, dt) {
    const b = state.ball;
    // A keeper who ends up with the ball clears it upfield, not dribbles.
    if (b.carrier === p) {
      if (!p.clearAt) p.clearAt = state.time + 0.6;
      if (state.time >= p.clearAt) {
        p.clearAt = 0;
        const dir = TEAM[p.team].attack;
        b.vx = dir * 640;
        b.vy = (goalY() - b.y) * 1.2 + range(rand, -90, 90);
        b.carrier = null;
        b.lastTouch = p.team;
        return;
      }
      movePlayer(p, p.x + TEAM[p.team].attack * 40, goalY(), dt, PLAYER.gkSpeed);
      return;
    }
    p.clearAt = 0;
    const lineX = ownGoalX(p.team) + (TEAM[p.team].attack > 0 ? 30 : -30);
    const danger = b.vx * (TEAM[p.team].attack > 0 ? -1 : 1) > 200 &&
      Math.abs(b.x - ownGoalX(p.team)) < 400 &&
      Math.abs(b.y - goalY()) < GOAL.mouth;
    if (danger && state.time - p.diveAt > 0.9) {
      p.diveAt = state.time;
      p.diveX = clamp(b.x + b.vx * 0.25, PITCH.x, PITCH.x + PITCH.width);
      p.diveY = clamp(b.y + b.vy * 0.25, PITCH.y, PITCH.y + PITCH.height);
    }
    if (state.time - p.diveAt < 0.45) {
      movePlayer(p, p.diveX, p.diveY, dt, PLAYER.gkSpeed * 1.9);
      return;
    }
    // Shuffle along the goal mouth, tracking the ball, edging out when it is far.
    const edge = clamp((b.x - ownGoalX(p.team)) * TEAM[p.team].attack, 0, 420);
    const tx = lineX + (TEAM[p.team].attack > 0 ? edge * 0.12 : -edge * 0.12);
    const ty = clamp(goalY() + (b.y - goalY()) * 0.8, goalY() - GOAL.mouth / 2 - 10, goalY() + GOAL.mouth / 2 + 10);
    movePlayer(p, tx, ty, dt, PLAYER.gkSpeed);
  }

  /** A keeper parries a fast ball that reaches his gloves: it bounces out, dampened. */
  function goalieSave() {
    const b = state.ball;
    if (b.carrier) return EVENT_NONE;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed < 500) return EVENT_NONE;
    for (const p of players) {
      if (p.role !== 'gk') continue;
      if (dist(p.x, p.y, b.x, b.y) > PLAYER.radius + BALL.radius + 18) continue;
      const towardGoal = (ownGoalX(p.team) - b.x) * b.vx > 0;
      if (!towardGoal) continue;
      // Deflect: reverse the goal-ward component, keep some of the rest.
      const dir = TEAM[p.team].attack > 0 ? 1 : -1;
      b.vx = dir * Math.abs(b.vx) * 0.45 + range(rand, -60, 60);
      b.vy = (b.vy + (b.y - goalY()) * 2) * 0.5;
      b.lastTouch = p.team;
      state.noCollectUntil = state.time + 0.15;
      return EVENT_BOUNCE;
    }
    return EVENT_NONE;
  }

  function awayBrain(p, dt) {
    const b = state.ball;
    if (b.carrier === p) {
      // Dribble at the goal this team attacks; shoot once in range, pass if crowded.
      const gx = goalX('away'); const gy = goalY();
      const dGoal = dist(p.x, p.y, gx, gy);
      const near = players.filter((q) => q.team === 'home' && dist(q.x, q.y, p.x, p.y) < 120).length;
      if (dGoal < 360 && rand() < 0.02) {
        shoot(p, gy + range(rand, -70, 70), range(rand, 560, 760));
        return;
      }
      if (near >= 2 && rand() < 0.03) { pass(p, 0, 0); return; }
      // Burst into space when nobody is close; otherwise shield the ball.
      const speed = near === 0 ? PLAYER.aiSpeed * 1.12 : PLAYER.aiSpeed;
      movePlayer(p, gx, gy + range(rand, -40, 40), dt, speed);
      return;
    }
    if (b.carrier && b.carrier.team === 'away') {
      // Make an attacking run toward the far post instead of holding shape.
      const spot = formationSpot(p, true);
      movePlayer(p, spot.x + TEAM.away.attack * 60, spot.y, dt, PLAYER.aiSpeed * 0.9);
      return;
    }
    // Ball loose or ours to win: the closest chases, the other supports.
    const mates = players.filter((q) => q.team === 'away' && q.role !== 'gk');
    const closest = mates.reduce((a, q) => (dist(q.x, q.y, b.x, b.y) < dist(a.x, a.y, b.x, b.y) ? q : a), mates[0]);
    if (p === closest) {
      const lead = 0.12;
      movePlayer(p, b.x + b.vx * lead, b.y + b.vy * lead, dt, PLAYER.aiSpeed);
    } else {
      const spot = formationSpot(p, true);
      movePlayer(p, spot.x, spot.y, dt, PLAYER.aiSpeed * 0.85);
    }
  }

  function homeSupport(p, dt) {
    const b = state.ball;
    if (b.carrier === p) return; // driven by the human, never here
    if (b.carrier && b.carrier.team === 'home') {
      const spot = formationSpot(p, true);
      movePlayer(p, spot.x, spot.y, dt, PLAYER.aiSpeed * 0.85);
      return;
    }
    const spot = formationSpot(p, true);
    movePlayer(p, spot.x, spot.y, dt, PLAYER.aiSpeed * 0.8);
  }

  function trySteal(dt) {
    const b = state.ball;
    if (!b.carrier) return EVENT_NONE;
    if (state.time < state.stealLockUntil) return EVENT_NONE;
    const carrier = b.carrier;
    for (const p of players) {
      if (p.team === carrier.team) continue;
      if (state.time - p.stealAt < BALL.stealCooldown) continue;
      if (dist(p.x, p.y, b.x, b.y) < PLAYER.tackleRadius) {
        p.stealAt = state.time;
        state.stealLockUntil = state.time + 0.6;
        if (rand() < 0.62) {
          b.carrier = p;
          b.lastTouch = p.team;
          if (p.team === 'home') state.active = p.role === 'gk' ? state.active : p;
          return EVENT_STEAL;
        }
        // Poked loose: the ball squirts away from the tackler.
        const dx = b.x - p.x; const dy = b.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        b.vx = (dx / d) * 380 + range(rand, -80, 80);
        b.vy = (dy / d) * 380 + range(rand, -80, 80);
        b.carrier = null;
        state.noCollectUntil = state.time + 0.25;
        return EVENT_STEAL;
      }
    }
    return EVENT_NONE;
  }

  function collectLooseBall() {
    const b = state.ball;
    if (b.carrier) return;
    if (state.time < state.noCollectUntil) return;
    for (const p of players) {
      // A keeper catches shots; anyone else gathers only a tame ball.
      const limit = p.role === 'gk' ? 800 : 420;
      if (dist(p.x, p.y, b.x, b.y) < PLAYER.radius + BALL.radius + 4 && Math.hypot(b.vx, b.vy) < limit) {
        b.carrier = p;
        b.lastTouch = p.team;
        b.vx = 0; b.vy = 0;
        if (p.team === 'home' && p.role !== 'gk') state.active = p;
        return;
      }
    }
  }

  function stepBall(dt) {
    const b = state.ball;
    if (b.carrier) {
      const c = b.carrier;
      const fx = Math.abs(c.vx) > 20 || Math.abs(c.vy) > 20 ? c.vx / (Math.hypot(c.vx, c.vy) || 1) : c.face;
      const fy = Math.abs(c.vx) > 20 || Math.abs(c.vy) > 20 ? c.vy / (Math.hypot(c.vx, c.vy) || 1) : 0;
      b.x = clamp(c.x + fx * BALL.dribbleGap, PITCH.x + BALL.radius, PITCH.x + PITCH.width - BALL.radius);
      b.y = clamp(c.y + fy * BALL.dribbleGap, PITCH.y + BALL.radius, PITCH.y + PITCH.height - BALL.radius);
      b.vx = c.vx; b.vy = c.vy;
      return EVENT_NONE;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const damp = Math.exp(-BALL.friction * dt);
    b.vx *= damp; b.vy *= damp;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > BALL.maxSpeed) { b.vx = (b.vx / sp) * BALL.maxSpeed; b.vy = (b.vy / sp) * BALL.maxSpeed; }

    const cy = goalY();
    const inMouth = Math.abs(b.y - cy) < GOAL.mouth / 2;
    let ev = EVENT_NONE;
    if (b.y - BALL.radius < PITCH.y) { b.y = PITCH.y + BALL.radius; b.vy = Math.abs(b.vy) * BALL.bounce; ev = EVENT_BOUNCE; }
    if (b.y + BALL.radius > PITCH.y + PITCH.height) { b.y = PITCH.y + PITCH.height - BALL.radius; b.vy = -Math.abs(b.vy) * BALL.bounce; ev = EVENT_BOUNCE; }
    // Side walls, except the goal mouths, where the net catches it.
    if (b.x - BALL.radius < PITCH.x) {
      if (inMouth && b.x > PITCH.x - GOAL.depth) { /* inside the left goal: keep going */ }
      else { b.x = PITCH.x + BALL.radius; b.vx = Math.abs(b.vx) * BALL.bounce; ev = EVENT_BOUNCE; }
    }
    if (b.x + BALL.radius > PITCH.x + PITCH.width) {
      if (inMouth && b.x < PITCH.x + PITCH.width + GOAL.depth) { /* inside the right goal */ }
      else { b.x = PITCH.x + PITCH.width - BALL.radius; b.vx = -Math.abs(b.vx) * BALL.bounce; ev = EVENT_BOUNCE; }
    }
    // The back of the net stops the ball softly.
    if (b.x < PITCH.x - GOAL.depth + BALL.radius && inMouth) { b.x = PITCH.x - GOAL.depth + BALL.radius; b.vx = Math.abs(b.vx) * 0.25; }
    if (b.x > PITCH.x + PITCH.width + GOAL.depth - BALL.radius && inMouth) { b.x = PITCH.x + PITCH.width + GOAL.depth - BALL.radius; b.vx = -Math.abs(b.vx) * 0.25; }
    return ev;
  }

  function checkGoal() {
    const b = state.ball;
    const cy = goalY();
    if (Math.abs(b.y - cy) >= GOAL.mouth / 2) return null;
    if (b.x <= PITCH.x - 2) return 'away'; // ball in the left goal: away scores? no — left goal belongs to home
    if (b.x >= PITCH.x + PITCH.width + 2) return 'home';
    return null;
  }

  function spawnConfetti(team) {
    const gx = team === 'home' ? PITCH.x + PITCH.width - 60 : PITCH.x + 60;
    const colours = ['#facc15', '#22d3ee', '#fb7185', '#f8fafc', '#a78bfa'];
    for (let i = 0; i < 90; i += 1) {
      state.particles.push({
        x: gx + range(rand, -40, 40), y: goalY() + range(rand, -60, 60),
        vx: range(rand, -260, 260), vy: range(rand, -380, -40),
        life: range(rand, 0.8, 1.8), max: 1.8,
        colour: colours[Math.floor(rand() * colours.length)],
        size: range(rand, 3, 7), spin: range(rand, -9, 9), angle: range(rand, 0, Math.PI * 2),
      });
    }
  }

  function stepParticles(dt) {
    for (const pt of state.particles) {
      pt.life -= dt;
      pt.vy += 520 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.angle += pt.spin * dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0 && pt.y < FIELD.height + 20);
  }

  function startKickoff(team, phase, phaseT) {
    state.kickoffTeam = team;
    placeKickoff(team);
    state.phase = phase;
    state.phaseT = phaseT;
  }

  function endMatch() {
    state.phase = PHASE_FULLTIME;
    state.phaseT = 0;
    return EVENT_FULLTIME;
  }

  /** Advance the world one fixed step. `input` is the human's controls. */
  function step(dt, input) {
    state.time += dt;
    let ev = EVENT_NONE;
    stepParticles(dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 3);

    if (state.phase === PHASE_TITLE) return EVENT_NONE;
    if (state.phase === PHASE_COUNTDOWN) {
      state.phaseT -= dt;
      if (state.phaseT <= 0) { state.phase = PHASE_PLAY; state.phaseT = 0; ev |= EVENT_WHISTLE; }
      return ev;
    }
    if (state.phase === PHASE_GOAL) {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        const conceder = state.scorer === 'home' ? 'away' : 'home';
        startKickoff(conceder, PHASE_COUNTDOWN, KICKOFF_COUNTDOWN);
        ev |= EVENT_WHISTLE;
      }
      return ev;
    }
    if (state.phase === PHASE_FULLTIME) return EVENT_NONE;

    // PHASE_PLAY
    if (!state.golden) {
      state.clock -= dt;
      if (state.clock <= 0) {
        state.clock = 0;
        if (state.score.home !== state.score.away) return endMatch() | ev;
        state.golden = true; // tied: next goal wins, 30 seconds of it
        state.clock = 30;
      }
    } else {
      state.clock -= dt;
      if (state.clock <= 0) return endMatch() | ev;
    }

    // Possession clock.
    if (state.ball.carrier) state.stats.possession[state.ball.carrier.team] += dt;

    // Re-pick the player you drive: nearest outfield player to the ball.
    const carrier = state.ball.carrier;
    if (carrier && carrier.team === 'home' && carrier.role !== 'gk') state.active = carrier;
    else if (!carrier) state.active = nearestHomeToBall();
    else if (carrier.team === 'away') state.active = nearestHomeToBall();

    // Human input.
    const me = state.active;
    if (me) {
      drivePlayer(me, input.mx, input.my, input.sprint, dt);
      if (state.ball.carrier === me) {
        if (input.shootHeld) state.charge = Math.min(1, state.charge + dt / 0.8);
        if (input.shootReleased) {
          const power = BALL.shotMin + state.charge * (BALL.shotMax - BALL.shotMin);
          const aimY = goalY() + (input.my < -0.3 ? -58 : input.my > 0.3 ? 58 : 0);
          shoot(me, aimY, power);
          state.charge = 0;
          ev |= EVENT_KICK;
        }
        if (input.passPressed) { pass(me, input.mx, input.my); ev |= EVENT_KICK; }
      } else state.charge = 0;
    }

    // Everyone else's brain.
    for (const p of players) {
      if (p === me) continue;
      if (p.role === 'gk') goalieBrain(p, dt);
      else if (p.team === 'away') awayBrain(p, dt);
      else homeSupport(p, dt);
    }

    ev |= trySteal(dt);
    ev |= stepBall(dt);
    ev |= goalieSave();
    collectLooseBall();

    const scorer = checkGoal();
    if (scorer) {
      // The goal belongs to the team attacking that end: left goal is home's
      // own goal, so a ball in it is an away goal, and vice versa.
      const team = scorer === 'home' ? 'home' : 'away';
      state.score[team] += 1;
      state.scorer = team;
      state.phase = PHASE_GOAL;
      state.phaseT = GOAL_CELEBRATION;
      state.shake = 1;
      spawnConfetti(team);
      state.ball.vx = 0; state.ball.vy = 0;
      if (state.golden) return endMatch() | EVENT_GOAL | ev;
      return EVENT_GOAL | ev;
    }
    return ev;
  }

  function startMatch() {
    state.score = { home: 0, away: 0 };
    state.clock = MATCH_SECONDS;
    state.golden = false;
    state.stats = { shots: { home: 0, away: 0 }, possession: { home: 0, away: 0 } };
    state.particles = [];
    state.scorer = null;
    startKickoff('home', PHASE_COUNTDOWN, KICKOFF_COUNTDOWN);
  }

  placeKickoff('home');
  return { state, step, startMatch, PHASE_TITLE, PHASE_COUNTDOWN, PHASE_PLAY, PHASE_GOAL, PHASE_FULLTIME };
}
