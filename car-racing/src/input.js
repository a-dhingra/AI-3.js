// ─────────────────────────────────────────────────────────────────────────────
// Input: keyboard, on-screen touch pedals and the Gamepad API, merged into one
// analog control set: { throttle 0..1, brake 0..1, steer -1..1 (+ = right), handbrake, boost }.
//
// Keyboard steering is ramped rather than instant so digital keys still give
// smooth, controllable steering. Edge-triggered actions (camera, reset, pause,
// mute) use pressed(code); gamepad buttons are mapped onto the same codes.
// ─────────────────────────────────────────────────────────────────────────────
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
// Standard gamepad mapping → keyboard codes for one-shot actions.
const PAD_ACTIONS = { 3: 'KeyC', 2: 'KeyR', 9: 'Escape', 8: 'KeyM' };

export function createInput() {
  const held = new Set();
  const pressed = new Set();
  let steer = 0;
  let padPrev = {};
  let usingPad = false;

  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (PREVENT.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    pressed.add(e.code);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());

  for (const btn of document.querySelectorAll('#touch [data-key]')) {
    const code = btn.dataset.key;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture(e.pointerId); held.add(code); pressed.add(code); });
    const up = () => held.delete(code);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
  }

  const any = (codes) => codes.some((c) => held.has(c));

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
    let ax = gp.axes[0] ?? 0;
    ax = Math.abs(ax) < 0.12 ? 0 : Math.sign(ax) * ((Math.abs(ax) - 0.12) / 0.88) ** 1.4;
    if (btn(14).pressed) ax = -1;
    if (btn(15).pressed) ax = 1;
    return {
      throttle: Math.max(btn(7).value, btn(12).pressed ? 1 : 0),
      brake: Math.max(btn(6).value, btn(13).pressed ? 1 : 0),
      steer: ax,
      handbrake: btn(0).pressed || btn(1).pressed,
      boost: btn(5).pressed || btn(4).pressed,
    };
  }

  return {
    pressed: (...codes) => codes.some((c) => pressed.has(c)),
    get usingPad() { return usingPad; },

    controls(dt) {
      const target = (any(['KeyD', 'ArrowRight']) ? 1 : 0) - (any(['KeyA', 'ArrowLeft']) ? 1 : 0);
      const returning = target === 0 || Math.sign(target) !== Math.sign(steer);
      const rate = returning ? 7 : 3.2;
      steer += Math.max(-rate * dt, Math.min(rate * dt, target - steer));

      const out = {
        throttle: any(['KeyW', 'ArrowUp']) ? 1 : 0,
        brake: any(['KeyS', 'ArrowDown']) ? 1 : 0,
        steer,
        handbrake: held.has('Space'),
        boost: any(['ShiftLeft', 'ShiftRight', 'KeyN']),
      };

      const pad = readPad();
      if (pad) {
        const active = pad.throttle > 0.05 || pad.brake > 0.05 || Math.abs(pad.steer) > 0 || pad.handbrake;
        if (active) usingPad = true;
        out.throttle = Math.max(out.throttle, pad.throttle);
        out.brake = Math.max(out.brake, pad.brake);
        if (Math.abs(pad.steer) > Math.abs(out.steer)) out.steer = pad.steer;
        out.handbrake ||= pad.handbrake;
        out.boost ||= pad.boost;
      }
      return out;
    },

    endFrame() { pressed.clear(); },
  };
}
