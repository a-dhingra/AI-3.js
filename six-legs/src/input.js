// ─────────────────────────────────────────────────────────────────────────────
// Input: keyboard, mouse look (pointer lock, or drag when unlocked), wheel zoom,
// gamepad, and touch (joystick + drag-to-look + buttons).
//
//   input.axis()          → { x, y } in [-1, 1]  (x = right, y = forward)
//   input.held(code)      → key/button currently down
//   input.pressed(code)   → pressed since last endFrame()
//   input.presses(code)   → how many times (mashing survives low frame rates)
//   input.look()          → { dx, dy } pixels of look since last call
//   input.zoom()          → wheel delta since last call
// ─────────────────────────────────────────────────────────────────────────────
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const counts = new Map();
  const press = (code) => { pressed.add(code); counts.set(code, (counts.get(code) || 0) + 1); };
  let lookX = 0, lookY = 0, wheel = 0;
  const joy = { x: 0, y: 0 };
  let locked = false;

  addEventListener('keydown', (e) => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code); press(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); document.getElementById('t-sprint').classList.remove('on'); });

  // ── Mouse ────────────────────────────────────────────────────────────────
  let dragging = false;
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (input.wantLock && !locked) canvas.requestPointerLock?.()?.catch?.(() => {});
    dragging = true;
  });
  addEventListener('mouseup', () => { dragging = false; });
  addEventListener('mousemove', (e) => {
    if (locked || dragging) { lookX += e.movementX; lookY += e.movementY; }
  });
  document.addEventListener('pointerlockchange', () => {
    const was = locked;
    locked = document.pointerLockElement === canvas;
    if (was && !locked) input.onUnlock?.();
  });
  canvas.addEventListener('wheel', (e) => { wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });

  // ── Touch ────────────────────────────────────────────────────────────────
  const isTouch = matchMedia('(pointer: coarse)').matches;
  const pad = document.getElementById('joy'), knob = document.getElementById('knob');
  let joyId = null, lookId = null, lastLX = 0, lastLY = 0, pinch = 0;
  const fingers = new Map(); // touches on the canvas
  const moveJoy = (e) => {
    const r = pad.getBoundingClientRect(), R = r.width / 2;
    let dx = (e.clientX - (r.left + R)) / R, dy = (e.clientY - (r.top + R)) / R;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    joy.x = dx; joy.y = -dy;
    knob.style.transform = `translate(${dx * R * 0.6}px, ${dy * R * 0.6}px)`;
  };
  pad.addEventListener('pointerdown', (e) => { joyId = e.pointerId; pad.setPointerCapture(e.pointerId); moveJoy(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) moveJoy(e); });
  const endJoy = (e) => { if (e.pointerId !== joyId) return; joyId = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  pad.addEventListener('pointerup', endJoy); pad.addEventListener('pointercancel', endJoy);

  let tap = null; // a short touch without dragging = tap (lock onto an enemy)
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch = 0;
    lookId = e.pointerId; lastLX = e.clientX; lastLY = e.clientY;
    tap = fingers.size > 1 ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) { // pinch to zoom
      const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) wheel += (pinch - d) / 25;
      pinch = d;
      lastLX = e.clientX; lastLY = e.clientY;
      return;
    }
    if (e.pointerId !== lookId) return;
    lookX += (e.clientX - lastLX) * 1.6; lookY += (e.clientY - lastLY) * 1.6;
    lastLX = e.clientX; lastLY = e.clientY;
  });
  const endLook = (e) => {
    fingers.delete(e.pointerId); pinch = 0;
    if (e.pointerId === lookId) lookId = null;
    if (tap && tap.id === e.pointerId) {
      if (e.type === 'pointerup' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12 && performance.now() - tap.t < 350) input.onTap?.(e.clientX, e.clientY);
      tap = null;
    }
  };
  canvas.addEventListener('pointerup', endLook); canvas.addEventListener('pointercancel', endLook);

  const btn = (id, code, toggle = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (toggle) { if (held.has(code)) { held.delete(code); el.classList.remove('on'); } else { held.add(code); el.classList.add('on'); } }
      else { held.add(code); }
      press(code);
    });
    if (!toggle) {
      const up = () => held.delete(code);
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
    }
  };
  btn('t-jump', 'Space'); btn('t-sniff', 'KeyQ'); btn('t-sprint', 'ShiftLeft', true);
  btn('t-bite', 'KeyE'); btn('t-power', 'KeyF'); btn('t-pause', 'Escape'); btn('t-photo', 'KeyP');
  // touch: tap the compass to sniff
  document.getElementById('compass')?.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { e.preventDefault(); press('KeyQ'); } });

  // ── Gamepad ──────────────────────────────────────────────────────────────
  const gpPrev = [];
  const gpHeld = new Set();
  function pollPad() {
    const gp = navigator.getGamepads?.()[0];
    gpHeld.clear();
    if (!gp) return null;
    // A jump · B bite · X sniff · Y photo · RB / LB power · LT lock on · Start pause
    const map = { 0: 'Space', 1: 'KeyE', 2: 'KeyQ', 3: 'KeyP', 4: 'KeyF', 5: 'KeyF', 6: 'KeyR', 9: 'Escape' };
    for (const [i, code] of Object.entries(map)) {
      const down = gp.buttons[i]?.pressed;
      if (down && !gpPrev[i]) press(code);
      if (down) gpHeld.add(code);
      gpPrev[i] = down;
    }
    const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
    lookX += dz(gp.axes[2] ?? 0) * 14; lookY += dz(gp.axes[3] ?? 0) * 10;
    return { x: dz(gp.axes[0]), y: -dz(gp.axes[1]), sprint: gp.buttons[10]?.pressed || gp.buttons[7]?.value > 0.4 };
  }

  const input = {
    isTouch,
    wantLock: !isTouch,
    get locked() { return locked; },
    unlock() { if (locked) document.exitPointerLock?.(); },
    onUnlock: null,
    onTap: null,
    pad: null,
    axis() {
      let x = 0, y = 0;
      if (held.has('KeyW') || held.has('ArrowUp')) y += 1;
      if (held.has('KeyS') || held.has('ArrowDown')) y -= 1;
      if (held.has('KeyA')) x -= 1;
      if (held.has('KeyD')) x += 1;
      x += joy.x; y += joy.y;
      if (this.pad) { x += this.pad.x; y += this.pad.y; }
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      return { x, y };
    },
    held: (c) => held.has(c) || gpHeld.has(c),
    pressed: (c) => pressed.has(c),
    presses: (c) => counts.get(c) || 0,
    sprint() { return held.has('ShiftLeft') || held.has('ShiftRight') || !!this.pad?.sprint; },
    look() {
      let dx = lookX, dy = lookY;
      lookX = lookY = 0;
      if (held.has('ArrowLeft')) dx -= 9;
      if (held.has('ArrowRight')) dx += 9;
      return { dx, dy };
    },
    zoom() { const w = wheel; wheel = 0; return w; },
    beginFrame() { this.pad = pollPad(); },
    endFrame() { pressed.clear(); counts.clear(); },
  };
  return input;
}
