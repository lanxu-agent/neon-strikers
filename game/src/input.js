// Keyboard (and the on-screen buttons) into one control state. The human moves
// with WASD or the arrow keys, holds Space to charge a shot and releases to
// shoot, taps X or K to pass, Shift to sprint, P to pause, M to mute, Enter to
// start, R to play again.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';
export const ACTION_RESTART = 'restart';

const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  shoot: ['Space'],
  pass: ['KeyX', 'KeyK'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  confirm: ['Enter', 'NumpadEnter'],
  pause: ['KeyP', 'Escape'],
  mute: ['KeyM'],
  restart: ['KeyR'],
};

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set(); // edge-triggered: consumed by read()
  const touch = { mx: 0, my: 0, shoot: false, pass: false, sprint: false };
  const listeners = [];

  function onKey(e, isDown) {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    if (isDown) { down.add(e.code); pressed.add(e.code); }
    else down.delete(e.code);
  }
  const keyDown = (e) => onKey(e, true);
  const keyUp = (e) => onKey(e, false);
  const blur = () => { down.clear(); };
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', blur);
  listeners.push(() => window.removeEventListener('keydown', keyDown));
  listeners.push(() => window.removeEventListener('keyup', keyUp));
  listeners.push(() => window.removeEventListener('blur', blur));

  const held = (names) => names.some((c) => down.has(c));
  const hit = (names) => {
    for (const c of names) if (pressed.has(c)) { pressed.delete(c); return true; }
    return false;
  };

  /** The frame's movement + actions; call once per frame. */
  function read() {
    let mx = (held(KEYS.right) ? 1 : 0) - (held(KEYS.left) ? 1 : 0) + touch.mx;
    let my = (held(KEYS.down) ? 1 : 0) - (held(KEYS.up) ? 1 : 0) + touch.my;
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    const shootWasDown = down.has('Space') || touch.shoot;
    const out = {
      mx, my,
      sprint: held(KEYS.sprint) || touch.sprint,
      shootHeld: shootWasDown,
      shootPressed: hit(KEYS.shoot) || touch.shoot,
      shootReleased: false, // set by the caller via wasShooting()
      passPressed: hit(KEYS.pass) || touch.pass,
    };
    touch.pass = false;
    return out;
  }

  /** True while Space (or the touch shoot button) is down right now. */
  function shooting() {
    return down.has('Space') || touch.shoot;
  }

  function action(name) {
    return hit(KEYS[name]);
  }

  function destroy() {
    for (const fn of listeners) fn();
  }

  return { read, shooting, action, touch, destroy };
}
