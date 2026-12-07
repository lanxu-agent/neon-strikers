// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between title, countdown, play, goal
// and full time; P pauses, M mutes, R restarts, Enter kicks off.
//
// ?seed=N fixes the match. ?shot=start|play|goal (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BOUNCE, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_STEAL, EVENT_WHISTLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const TOUCH = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(text) {
  try {
    window.localStorage.setItem(BEST_KEY, text);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

world.state.best = readBest();

function resultText() {
  const s = world.state.score;
  const outcome = s.home > s.away ? 'W' : s.home < s.away ? 'L' : 'D';
  return `YOU ${s.home}-${s.away} CPU (${outcome})`;
}

function announce(text) {
  status.textContent = text;
}

function screenFor() {
  const phase = world.state.phase;
  if (phase === 'title') return SCREEN_TITLE;
  if (phase === 'countdown') return SCREEN_COUNTDOWN;
  if (phase === 'goal') return SCREEN_GOAL;
  if (phase === 'fulltime') return SCREEN_FULLTIME;
  return SCREEN_PLAY;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let paused = false;
  let accumulator = 0;
  let last = performance.now();
  let wasShooting = false;
  let wasFulltime = false;

  // Touch controls: the stick bottom-left, PASS and SHOOT bottom-right, in the
  // same spots the renderer draws them (logical 1280x720 coordinates).
  function toLogical(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 720,
    };
  }
  const stick = { id: null, cx: 110, cy: 610 };
  const shootBtn = { id: null, cx: 1190, cy: 610 };
  const passBtn = { id: null, cx: 1090, cy: 610 };
  function onPointerDown(e) {
    audio.unlock();
    const p = toLogical(e);
    if (Math.hypot(p.x - stick.cx, p.y - stick.cy) < 70) {
      stick.id = e.pointerId;
      input.touch.mx = 0; input.touch.my = 0;
    } else if (Math.hypot(p.x - shootBtn.cx, p.y - shootBtn.cy) < 48) {
      shootBtn.id = e.pointerId;
      input.touch.shoot = true;
    } else if (Math.hypot(p.x - passBtn.cx, p.y - passBtn.cy) < 48) {
      passBtn.id = e.pointerId;
      input.touch.pass = true;
    }
  }
  function onPointerMove(e) {
    if (e.pointerId !== stick.id) return;
    const p = toLogical(e);
    let mx = (p.x - stick.cx) / 62; let my = (p.y - stick.cy) / 62;
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    input.touch.mx = mx; input.touch.my = my;
  }
  function onPointerUp(e) {
    if (e.pointerId === stick.id) { stick.id = null; input.touch.mx = 0; input.touch.my = 0; }
    if (e.pointerId === shootBtn.id) { shootBtn.id = null; input.touch.shoot = false; }
    if (e.pointerId === passBtn.id) { passBtn.id = null; }
  }
  if (TOUCH) {
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
  }

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const phase = world.state.phase;

    if (input.action(ACTION_MUTE)) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off' : 'Sound on');
    }
    if (phase === 'title' && input.action(ACTION_CONFIRM)) {
      audio.unlock();
      audio.whistle();
      world.startMatch();
      announce('Kick off! You are cyan, attacking right.');
    } else if (phase === 'fulltime' && input.action(ACTION_RESTART)) {
      audio.unlock();
      world.startMatch();
      wasFulltime = false;
      announce('Kick off! You are cyan, attacking right.');
    } else if ((phase === 'play' || phase === 'countdown') && input.action(ACTION_PAUSE)) {
      paused = !paused;
      announce(paused ? 'Paused' : 'Back to the match');
    }
    if (phase === 'play' && input.action(ACTION_CONFIRM)) audio.unlock();

    if (!paused) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const inpt = input.read();
        const shooting = input.shooting();
        const events = world.step(STEP, { ...inpt, shootReleased: wasShooting && !shooting });
        wasShooting = shooting;
        if (events & EVENT_KICK) audio.kick(world.state.charge);
        if (events & EVENT_BOUNCE) audio.bounce();
        if (events & EVENT_STEAL) audio.steal();
        if (events & EVENT_WHISTLE) audio.whistle();
        if (events & EVENT_GOAL) {
          audio.goal();
          audio.whistle();
          announce(world.state.scorer === 'home' ? 'Goal! You score!' : 'Goal for the CPU.');
        }
        if (events & EVENT_FULLTIME) {
          audio.whistle(true);
          saveBest(resultText());
          world.state.best = readBest();
          announce(`Full time: ${resultText()}`);
        }
      }
    } else {
      accumulator = 0;
    }

    const screen = paused && (phase === 'play' || phase === 'countdown') ? SCREEN_PAUSED : screenFor();
    renderer.draw(world.state, screen, TOUCH);
    if (world.state.phase === 'fulltime' && !wasFulltime) {
      wasFulltime = true;
      saveBest(resultText());
      world.state.best = readBest();
    }
    requestAnimationFrame(frame);
  }

  announce('Neon Strikers. Press Enter to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
