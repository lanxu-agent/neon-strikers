// Neon Strikers' renderer: one canvas, one fixed 1280x720 logical pitch, scaled
// to the window by CSS. It paints the stands and crowd, the striped pitch with
// its chalk lines, the players, the ball, the particles, the HUD and every
// screen (title, countdown, goal, full time, pause).

import { BALL, FIELD, FONT, GOAL, GOAL_CELEBRATION, PALETTE, PITCH, PLAYER, TEAM } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';
export const SCREEN_PAUSED = 'paused';

const TAU = Math.PI * 2;
const goalY = () => PITCH.y + PITCH.height / 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** A fixed crowd: dots scattered in the stands band, same every visit. */
function makeCrowd() {
  let seed = 20261208;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const colours = [PALETTE.standDotA, PALETTE.standDotB, PALETTE.standDotC, PALETTE.standDotD];
  const dots = [];
  for (let i = 0; i < 900; i += 1) {
    const side = Math.floor(rnd() * 4);
    let x; let y;
    if (side === 0) { x = rnd() * FIELD.width; y = rnd() * (PITCH.y - 14); }
    else if (side === 1) { x = rnd() * FIELD.width; y = PITCH.y + PITCH.height + 14 + rnd() * (FIELD.height - PITCH.y - PITCH.height - 14); }
    else if (side === 2) { x = rnd() * (PITCH.x - 14); y = rnd() * FIELD.height; }
    else { x = PITCH.x + PITCH.width + 14 + rnd() * (FIELD.width - PITCH.x - PITCH.width - 14); y = rnd() * FIELD.height; }
    dots.push({ x, y, r: 2 + rnd() * 2.4, colour: colours[Math.floor(rnd() * colours.length)] });
  }
  return dots;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = makeCrowd();

  function drawStands() {
    ctx.fillStyle = PALETTE.stands;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const d of crowd) {
      ctx.fillStyle = d.colour;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Advertising boards around the pitch.
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(PITCH.x - 10, PITCH.y - 10, PITCH.width + 20, 10);
    ctx.fillRect(PITCH.x - 10, PITCH.y + PITCH.height, PITCH.width + 20, 10);
    ctx.fillStyle = '#38bdf8';
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N E O N   S T R I K E R S   ·   M A K E . F U N', PITCH.x + PITCH.width / 2, PITCH.y - 5);
    ctx.fillStyle = '#facc15';
    ctx.fillText('3 v 3   ·   90 SECONDS   ·   FIRST TO GLORY', PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height + 5);
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      ctx.fillRect(PITCH.x + (PITCH.width / stripes) * i, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    // Chalk.
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, goalY(), 82, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, goalY(), 4, 0, TAU);
    ctx.fill();
    // Penalty and goal boxes, both ends.
    for (const dir of [1, -1]) {
      const x0 = dir > 0 ? PITCH.x : PITCH.x + PITCH.width;
      ctx.strokeRect(Math.min(x0, x0 + dir * 150), goalY() - 150, 150, 300);
      ctx.strokeRect(Math.min(x0, x0 + dir * 62), goalY() - 95, 62, 190);
      ctx.beginPath();
      ctx.arc(x0 + dir * 108, goalY(), 4, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x0 + dir * 150, goalY() - 150, 12, dir > 0 ? 0 : Math.PI / 2, dir > 0 ? Math.PI / 2 : Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x0 + dir * 150, goalY() + 150, 12, dir > 0 ? -Math.PI / 2 : Math.PI, dir > 0 ? 0 : Math.PI * 1.5);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0, a1] of [
      [PITCH.x, PITCH.y, 0, Math.PI / 2], [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2, Math.PI],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI, Math.PI * 1.5], [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2, 0],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, a0, a1);
      ctx.stroke();
    }
  }

  function drawGoal(team) {
    const dir = TEAM[team].attack;
    const gx = dir > 0 ? PITCH.x : PITCH.x + PITCH.width;
    const x0 = dir > 0 ? gx - GOAL.depth : gx;
    const y0 = goalY() - GOAL.mouth / 2;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x0, y0, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = PALETTE.goalNet;
    ctx.lineWidth = 1;
    for (let x = x0 + 6; x < x0 + GOAL.depth; x += 7) {
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y0 + GOAL.mouth); ctx.stroke();
    }
    for (let y = y0 + 8; y < y0 + GOAL.mouth; y += 9) {
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + GOAL.depth, y); ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = PALETTE.goalFrame;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x0 + (dir > 0 ? GOAL.depth : 0), y0);
    ctx.lineTo(x0 + (dir > 0 ? GOAL.depth : 0), y0 + GOAL.mouth);
    ctx.lineTo(x0, y0 + GOAL.mouth);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gx, y0); ctx.lineTo(gx, y0 + GOAL.mouth);
    ctx.stroke();
  }

  function drawShadow(x, y, r) {
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.55, r * 0.95, r * 0.38, 0, 0, TAU);
    ctx.fill();
  }

  function drawPlayer(p, isActive, charge, time) {
    drawShadow(p.x, p.y, PLAYER.radius);
    const colour = p.role === 'gk' ? '#f59e0b' : TEAM[p.team].colour;
    const dark = p.role === 'gk' ? '#92400e' : TEAM[p.team].dark;
    if (isActive) {
      const pulse = 1 + Math.sin(time * 6) * 0.08;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (PLAYER.radius + 7) * pulse, 0, TAU);
      ctx.stroke();
      // A marker above the player you drive.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER.radius - 16);
      ctx.lineTo(p.x - 7, p.y - PLAYER.radius - 26);
      ctx.lineTo(p.x + 7, p.y - PLAYER.radius - 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius - 1.5, 0, TAU);
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.face * (PLAYER.radius - 4), p.y);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = `800 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 1);
    // Stamina under the active player.
    if (isActive) {
      ctx.fillStyle = 'rgba(15,23,42,0.7)';
      ctx.fillRect(p.x - 22, p.y + PLAYER.radius + 6, 44, 5);
      ctx.fillStyle = p.stamina > 30 ? '#4ade80' : '#f87171';
      ctx.fillRect(p.x - 22, p.y + PLAYER.radius + 6, 44 * (p.stamina / 100), 5);
    }
    // Shot-charge ring around the active player.
    if (isActive && charge > 0) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 13, -Math.PI / 2, -Math.PI / 2 + charge * TAU);
      ctx.stroke();
    }
  }

  function drawBall(b, time) {
    const bob = Math.min(10, Math.hypot(b.vx, b.vy) / 90);
    drawShadow(b.x, b.y + bob * 0.4, BALL.radius);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(b.x, b.y - bob, BALL.radius, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y - bob, BALL.radius - 0.75, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(b.x, b.y - bob, 3, 0, TAU);
    ctx.fill();
    void time;
  }

  function drawParticles(particles) {
    for (const pt of particles) {
      ctx.save();
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.fillStyle = pt.colour;
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function clockText(clock, golden) {
    if (golden) return 'GG';
    const s = Math.max(0, Math.ceil(clock));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function drawHud(state, screen) {
    const cx = FIELD.width / 2;
    ctx.fillStyle = 'rgba(15,23,42,0.88)';
    const w = 420; const h = 46;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, 10, w, h, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`YOU ${state.score.home}  —  ${state.score.away} CPU`, cx, 26);
    ctx.fillStyle = state.golden ? '#facc15' : '#e2e8f0';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(state.golden ? 'GOLDEN GOAL' : clockText(state.clock, false), cx, 45);
    if (screen === SCREEN_PLAY) {
      ctx.fillStyle = 'rgba(241,245,249,0.75)';
      ctx.font = `600 13px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText('WASD / arrows — move    SPACE (hold) — shoot    X — pass    SHIFT — sprint    P — pause', 16, FIELD.height - 14);
      ctx.textAlign = 'right';
      ctx.fillText(state.ball.carrier ? (state.ball.carrier.team === 'home' ? 'Your ball' : 'CPU ball') : 'Loose ball', FIELD.width - 16, FIELD.height - 14);
    }
  }

  function overlay(alpha) {
    ctx.fillStyle = `rgba(8,12,24,${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function centerText(text, y, size, colour, weight = 800) {
    ctx.fillStyle = colour;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, FIELD.width / 2, y);
  }

  function drawTitle(state) {
    overlay(0.72);
    centerText('NEON STRIKERS', 218, 84, '#facc15');
    centerText('3 v 3 arcade soccer', 292, 30, '#e2e8f0', 600);
    centerText('Ninety seconds. One ball. No mercy.', 330, 22, PALETTE.muted, 500);
    const lines = [
      ['Move', 'WASD or arrow keys'],
      ['Shoot', 'Hold SPACE to charge, release to shoot — aim with up / down'],
      ['Pass', 'X or K'],
      ['Sprint', 'SHIFT (drains stamina)'],
      ['Pause', 'P      ·      Mute — M'],
    ];
    let y = 396;
    for (const [k, v] of lines) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#facc15';
      ctx.font = `700 19px ${FONT}`;
      ctx.fillText(k, FIELD.width / 2 - 24, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `500 19px ${FONT}`;
      ctx.fillText(v, FIELD.width / 2 + 24, y);
      y += 34;
    }
    // Always on: the cover screenshot must show how to start.
    centerText('PRESS ENTER TO KICK OFF', 600, 30, '#ffffff');
    if (state.best) centerText(`Best result: ${state.best}`, 646, 17, PALETTE.muted, 500);
  }

  function drawCountdown(state) {
    overlay(0.25);
    const n = Math.ceil(state.phaseT / 0.6);
    centerText(n > 0 ? String(n) : 'KICK OFF!', 330, 110, '#ffffff');
  }

  function drawGoalBanner(state) {
    const t = GOAL_CELEBRATION - state.phaseT;
    const pop = t < 0.25 ? 0.6 + (t / 0.25) * 0.4 : 1;
    overlay(0.3);
    ctx.save();
    ctx.translate(FIELD.width / 2, 300);
    ctx.scale(pop, pop);
    ctx.fillStyle = '#facc15';
    ctx.font = `800 120px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', 0, 0);
    ctx.restore();
    centerText(state.scorer === 'home' ? 'You score!' : 'CPU scores.', 420, 30, '#ffffff', 700);
    centerText(`YOU ${state.score.home} — ${state.score.away} CPU`, 462, 24, '#e2e8f0', 600);
  }

  function drawFulltime(state) {
    overlay(0.78);
    const won = state.score.home > state.score.away;
    const drawn = state.score.home === state.score.away;
    centerText(drawn ? 'DRAW' : won ? 'YOU WIN!' : 'CPU WINS', 240, 72, drawn ? '#e2e8f0' : won ? '#4ade80' : '#fb7185');
    centerText(`YOU ${state.score.home} — ${state.score.away} CPU`, 320, 40, '#ffffff', 700);
    const totalPoss = state.stats.possession.home + state.stats.possession.away || 1;
    const poss = Math.round((state.stats.possession.home / totalPoss) * 100);
    const rows = [
      ['Shots', `${state.stats.shots.home} — ${state.stats.shots.away}`],
      ['Possession', `${poss}% — ${100 - poss}%`],
    ];
    let y = 400;
    for (const [k, v] of rows) {
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 20px ${FONT}`;
      ctx.fillText(k, FIELD.width / 2 - 30, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f1f5f9';
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(v, FIELD.width / 2 + 30, y);
      y += 36;
    }
    const blink = Math.floor(state.time * 2) % 2 === 0;
    if (blink) centerText('PRESS R TO PLAY AGAIN', 560, 26, '#ffffff');
  }

  function drawPaused() {
    overlay(0.6);
    centerText('PAUSED', 330, 64, '#ffffff');
    centerText('Press P to resume', 400, 22, PALETTE.muted, 500);
  }

  function drawTouchButtons() {
    // Bottom-left stick zone and bottom-right action buttons, for touch play.
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(110, FIELD.height - 110, 62, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(110, FIELD.height - 110, 24, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
    for (const [x, label] of [[FIELD.width - 190, 'PASS'], [FIELD.width - 90, 'SHOOT']]) {
      ctx.beginPath(); ctx.arc(x, FIELD.height - 110, 44, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = `700 15px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x, FIELD.height - 110);
    }
    ctx.globalAlpha = 1;
  }

  /** Paint one frame. `screen` is one of the SCREEN_* constants. */
  function draw(state, screen, isTouch) {
    ctx.save();
    if (state.shake > 0) {
      const s = state.shake * 7;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    drawStands();
    drawPitch();
    drawGoal('home');
    drawGoal('away');
    for (const p of state.players) drawPlayer(p, screen === SCREEN_PLAY && state.active === p, state.charge, state.time);
    drawBall(state.ball, state.time);
    drawParticles(state.particles);
    ctx.restore();
    drawHud(state, screen);
    if (screen === SCREEN_TITLE) drawTitle(state);
    else if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
    else if (screen === SCREEN_GOAL) drawGoalBanner(state);
    else if (screen === SCREEN_FULLTIME) drawFulltime(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    if (isTouch && screen === SCREEN_PLAY) drawTouchButtons();
  }

  return { draw, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_GOAL, SCREEN_FULLTIME, SCREEN_PAUSED };
}
