// ─────────────────────────────────────────────────────────────────────────────
// Input: keyboard, mouse, Gamepad API and touch, merged into smooth analog
// axes: pitch / roll / yaw in −1..1 (+ = nose up / roll right / nose right),
// brake 0..1 and a throttle rate.
//
// Smoothness: keyboard axes ramp in (≈0.4 s to full) and spring back to
// centre, and a response curve makes small deflections gentle, so a tap gives
// a small correction and a hold gives a full roll. Gamepad sticks get a dead
// zone and the same expo curve.
// ─────────────────────────────────────────────────────────────────────────────
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace', 'BracketLeft', 'BracketRight']);
// Gamepad buttons → keyboard codes for one-shot actions (standard mapping).
const PAD_ACTIONS = { 2: 'KeyG', 3: 'KeyC', 9: 'Escape', 8: 'KeyH', 12: 'KeyB', 13: 'KeyV', 10: 'KeyK', 11: 'KeyO', 14: 'KeyL' };

const expo = (v, e = 1.6) => Math.sign(v) * Math.abs(v) ** e;
const dead = (v, d = 0.1) => (Math.abs(v) < d ? 0 : Math.sign(v) * (Math.abs(v) - d) / (1 - d));

export function createInput(canvas, settings) {
  const held = new Set();
  const pressed = new Set();
  const axis = { pitch: 0, roll: 0, yaw: 0 };
  const look = { dx: 0, dy: 0, wheel: 0, dragging: false, reset: false };
  const touch = { x: 0, y: 0, active: false, throttle: null };
  let padPrev = {};

  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (PREVENT.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    pressed.add(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());

  // Mouse or finger: drag to look around / orbit, wheel or pinch to zoom, double-click to recentre.
  let last = null, pinch = 0;
  const fingers = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pinch = 0;
    last = { x: e.clientX, y: e.clientY };
    look.dragging = true;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!last || !fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size > 1) { // pinch to zoom
      const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) look.wheel += (pinch - d) / 25;
      pinch = d;
      return;
    }
    look.dx += e.clientX - last.x; look.dy += e.clientY - last.y;
    last = { x: e.clientX, y: e.clientY };
  });
  const up = (e) => {
    fingers.delete(e.pointerId);
    pinch = 0;
    last = fingers.size ? [...fingers.values()][0] : null; // carry on with the finger that is still down
    look.dragging = !!last;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); look.wheel += Math.sign(e.deltaY); }, { passive: false });
  canvas.addEventListener('dblclick', () => { look.reset = true; });

  // Touch: virtual stick, throttle slider, buttons.
  const zone = document.getElementById('stickZone'), knob = document.getElementById('stickKnob');
  if (zone) {
    let id = null;
    const move = (e) => {
      const r = zone.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
      const l = Math.hypot(x, y), k = l > 1 ? 1 / l : 1;
      touch.x = x * k; touch.y = y * k;
      knob.style.transform = `translate(${touch.x * 40}px, ${touch.y * 40}px)`;
    };
    zone.addEventListener('pointerdown', (e) => { id = e.pointerId; zone.setPointerCapture(id); touch.active = true; move(e); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    const end = () => { id = null; touch.active = false; touch.x = touch.y = 0; knob.style.transform = ''; };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }
  const slider = document.getElementById('thrSlider');
  let sliding = false;
  if (slider) {
    slider.addEventListener('input', () => { touch.throttle = slider.value / 100; });
    slider.addEventListener('pointerdown', () => { sliding = true; });
    for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { sliding = false; });
  }
  for (const btn of document.querySelectorAll('#touch [data-key]')) {
    const code = btn.dataset.key;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture(e.pointerId); held.add(code); pressed.add(code); });
    const rel = () => held.delete(code);
    btn.addEventListener('pointerup', rel);
    btn.addEventListener('pointercancel', rel);
  }

  const any = (...codes) => codes.some((c) => held.has(c));
  const ramp = (cur, target, dt) => {
    const returning = target === 0 || Math.sign(target) !== Math.sign(cur);
    const rate = returning ? 3.5 : 2.4;
    return cur + Math.max(-rate * dt, Math.min(rate * dt, target - cur));
  };

  function readPad() {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
    const gp = pads.find((p) => p && p.connected);
    if (!gp) return null;
    const btn = (i) => gp.buttons[i] ?? { value: 0, pressed: false };
    for (const [i, code] of Object.entries(PAD_ACTIONS)) {
      const now = btn(+i).pressed;
      if (now && !padPrev[i]) pressed.add(code);
      padPrev[i] = now;
    }
    const ax = (i) => dead(gp.axes[i] ?? 0);
    return {
      roll: expo(ax(0)), pitch: expo(ax(1)),
      lookX: ax(2), lookY: ax(3),
      yaw: (btn(5).value || 0) - (btn(4).value || 0),
      throttleUp: btn(7).value, throttleDown: btn(6).value,
      brake: btn(0).value,
    };
  }

  return {
    held: (code) => held.has(code),
    pressed: (...codes) => codes.some((c) => pressed.has(c)),
    look,
    touch,
    /** Keep the on-screen throttle in step with the real one (restarts, approach starts, keys). */
    showThrottle(v) { if (slider && !sliding) slider.value = Math.round(v * 100); },

    /** Called once per frame. Returns smoothed control axes. */
    axes(dt) {
      const inv = settings.invertPitch ? -1 : 1;
      const kPitch = ((any('KeyS', 'ArrowDown') ? 1 : 0) - (any('KeyW', 'ArrowUp') ? 1 : 0)) * inv;
      const kRoll = (any('KeyD', 'ArrowRight') ? 1 : 0) - (any('KeyA', 'ArrowLeft') ? 1 : 0);
      const kYaw = (any('KeyE') ? 1 : 0) - (any('KeyQ') ? 1 : 0);
      axis.pitch = ramp(axis.pitch, kPitch, dt);
      axis.roll = ramp(axis.roll, kRoll, dt);
      axis.yaw = ramp(axis.yaw, kYaw, dt);
      const out = {
        pitch: expo(axis.pitch, 1.4), roll: expo(axis.roll, 1.4), yaw: expo(axis.yaw, 1.3),
        brake: any('Space') ? 1 : 0,
        throttleRate: (any('KeyR', 'Equal', 'PageUp') ? 1 : 0) - (any('KeyF', 'Minus', 'PageDown') ? 1 : 0),
        throttleSet: null,
      };
      const pad = readPad();
      if (pad) {
        if (Math.abs(pad.pitch) > Math.abs(out.pitch)) out.pitch = pad.pitch * inv;
        if (Math.abs(pad.roll) > Math.abs(out.roll)) out.roll = pad.roll;
        if (Math.abs(pad.yaw) > Math.abs(out.yaw)) out.yaw = pad.yaw;
        out.throttleRate += pad.throttleUp - pad.throttleDown;
        out.brake = Math.max(out.brake, pad.brake);
        look.dx += pad.lookX * dt * 600; look.dy += pad.lookY * dt * 400;
      }
      if (touch.active) {
        out.roll = expo(touch.x, 1.4);
        out.pitch = expo(touch.y, 1.4) * inv;
      }
      if (touch.throttle != null) { out.throttleSet = touch.throttle; touch.throttle = null; }
      return out;
    },

    endFrame() {
      pressed.clear();
      look.dx = look.dy = look.wheel = 0;
      look.reset = false;
    },
  };
}
