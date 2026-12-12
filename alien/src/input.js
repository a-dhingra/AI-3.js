// ─────────────────────────────────────────────────────────────────────────────
// Input: keyboard, mouse (pupil tracking + click-to-blast) and a touch joystick.
// Exposes a tiny polling API so the game loop never deals with DOM events.
//
//   input.axis()            → { x, y } in [-1, 1]   (x = strafe right, y = forward)
//   input.held('ShiftLeft') → is a key currently down?
//   input.pressed('Space')  → was it pressed since the last endFrame()?
//   input.pointer           → { x, y } normalised device coords of the mouse
// ─────────────────────────────────────────────────────────────────────────────

const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const pointer = { x: 0, y: 0 };
  const joy = { x: 0, y: 0, active: false };

  // ── Keyboard ──────────────────────────────────────────────────────────────
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return; // typing into lil-gui
    if (PREVENT.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    pressed.add(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());

  // ── Mouse: pupils follow the pointer, a click (not a drag) fires a blast ──
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / innerHeight) * 2 + 1;
  });
  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0) down = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerup', (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) pressed.add('Click');
    down = null;
  });

  // ── Touch joystick ────────────────────────────────────────────────────────
  const pad = document.getElementById('joy');
  const knob = document.getElementById('knob');
  let joyId = null;
  const moveJoy = (e) => {
    const r = pad.getBoundingClientRect();
    const R = r.width / 2;
    let dx = (e.clientX - (r.left + R)) / R;
    let dy = (e.clientY - (r.top + R)) / R;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    joy.x = dx; joy.y = -dy;
    knob.style.transform = `translate(${dx * R * 0.6}px, ${dy * R * 0.6}px)`;
  };
  const endJoy = () => {
    joyId = null; joy.x = joy.y = 0; joy.active = false;
    knob.style.transform = '';
  };
  pad.addEventListener('pointerdown', (e) => {
    joyId = e.pointerId; joy.active = true;
    pad.setPointerCapture(e.pointerId);
    moveJoy(e);
  });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) moveJoy(e); });
  pad.addEventListener('pointerup', endJoy);
  pad.addEventListener('pointercancel', endJoy);

  // On-screen buttons simply pretend to be keys.
  for (const btn of document.querySelectorAll('#buttons [data-key]')) {
    const code = btn.dataset.key;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); held.add(code); pressed.add(code); });
    const up = () => held.delete(code);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
  }

  const any = (set, codes) => codes.some((c) => set.has(c));

  return {
    pointer,
    held: (...codes) => any(held, codes),
    pressed: (...codes) => any(pressed, codes),
    axis() {
      let x = (any(held, ['KeyD', 'ArrowRight']) ? 1 : 0) - (any(held, ['KeyA', 'ArrowLeft']) ? 1 : 0);
      let y = (any(held, ['KeyW', 'ArrowUp']) ? 1 : 0) - (any(held, ['KeyS', 'ArrowDown']) ? 1 : 0);
      if (joy.active) { x += joy.x; y += joy.y; }
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      return { x, y };
    },
    /** Joystick pushed nearly to the rim counts as running. */
    joyRun: () => joy.active && Math.hypot(joy.x, joy.y) > 0.9,
    endFrame: () => pressed.clear(),
  };
}
