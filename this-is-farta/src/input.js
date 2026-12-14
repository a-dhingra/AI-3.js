// Keyboard, mouse look (pointer lock, or drag as a fallback), wheel, gamepad, touch.
//   axis() → {x: right, y: forward}   look() → pixels since last call
//   held(code) / pressed(code)        virtual codes: Fart, Use, Next
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);
const ALIAS = { Space: 'Fart', KeyF: 'Fart', KeyE: 'Use', Enter: 'Use', KeyQ: 'Next', Tab: 'Next' };

export function createInput(canvas) {
  const held = new Set(), pressed = new Set(), joy = { x: 0, y: 0 };
  let lx = 0, ly = 0, wheel = 0, locked = false, noLock = false, moved = 0, dragging = false, pad = null;
  const down = (c) => { held.add(c); pressed.add(c); if (ALIAS[c]) pressed.add(ALIAS[c]); };

  addEventListener('keydown', (e) => { if (PREVENT.has(e.code) && input.active) e.preventDefault(); if (!e.repeat) down(e.code); });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => held.clear());

  const isTouch = matchMedia('(pointer: coarse)').matches;
  canvas.addEventListener('mousedown', (e) => {
    if (isTouch || e.button !== 0 || !input.active) return;
    if (locked) down('Fart'); else { dragging = true; moved = 0; input.lock(); }
  });
  // no pointer lock available: drag looks, a plain click farts
  document.addEventListener('pointerlockerror', () => { noLock = true; });
  addEventListener('mouseup', () => { if (dragging && noLock && !locked && moved < 6) pressed.add('Fart'); dragging = false; held.delete('Fart'); });
  addEventListener('mousemove', (e) => { if (locked || dragging) { moved += Math.abs(e.movementX) + Math.abs(e.movementY); lx += e.movementX; ly += e.movementY; } });
  document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (locked) noLock = false; if (was && !locked) input.onUnlock?.(); });
  canvas.addEventListener('wheel', (e) => { wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });

  // Touch: stick on the left, drag anywhere else to look
  const base = document.getElementById('joy'), knob = document.getElementById('knob'); let jid = null, lid = null, px = 0, py = 0;
  const move = (e) => { const r = base.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = -y; knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; };
  base.addEventListener('pointerdown', (e) => { jid = e.pointerId; base.setPointerCapture(jid); move(e); });
  base.addEventListener('pointermove', (e) => { if (e.pointerId === jid) move(e); });
  for (const t of ['pointerup', 'pointercancel']) base.addEventListener(t, (e) => { if (e.pointerId === jid) { jid = null; joy.x = joy.y = 0; knob.style.transform = ''; } });
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { lid = e.pointerId; px = e.clientX; py = e.clientY; } });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerId === lid) { lx += (e.clientX - px) * 2; ly += (e.clientY - py) * 2; px = e.clientX; py = e.clientY; } });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => { if (e.pointerId === lid) lid = null; });
  for (const b of document.querySelectorAll('[data-code]')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); pressed.add(b.dataset.code); });

  const prev = [], dz = (v) => (Math.abs(v || 0) < 0.15 ? 0 : v);
  const input = {
    isTouch, active: false, onUnlock: null,
    get locked() { return locked; },
    lock() { if (!isTouch) { try { canvas.requestPointerLock?.()?.catch?.(() => { noLock = true; }); } catch { /* drag to look still works */ } } },
    unlock() { if (locked) document.exitPointerLock?.(); },
    begin() {
      const gp = navigator.getGamepads?.()[0]; pad = null; if (!gp) return;
      pad = { x: dz(gp.axes[0]), y: -dz(gp.axes[1]), run: gp.buttons[6]?.value > 0.4 || gp.buttons[10]?.pressed }; lx += dz(gp.axes[2]) * 16; ly += dz(gp.axes[3]) * 11;
      for (const [i, c] of [[0, 'Use'], [2, 'Fart'], [7, 'Fart'], [3, 'Next'], [5, 'Next'], [9, 'Escape']]) { const d = gp.buttons[i]?.pressed; if (d && !prev[i]) pressed.add(c); prev[i] = d; }
    },
    end() { pressed.clear(); },
    axis() {
      let x = joy.x + (pad?.x || 0), y = joy.y + (pad?.y || 0);
      if (held.has('KeyW') || held.has('ArrowUp')) y++; if (held.has('KeyS') || held.has('ArrowDown')) y--; if (held.has('KeyA')) x--; if (held.has('KeyD')) x++;
      const l = Math.hypot(x, y); return l > 1 ? { x: x / l, y: y / l } : { x, y };
    },
    run: () => held.has('ShiftLeft') || held.has('ShiftRight') || !!pad?.run || Math.hypot(joy.x, joy.y) > 0.97,
    look() { const r = { dx: lx, dy: ly }; lx = ly = 0; if (held.has('ArrowLeft')) r.dx -= 14; if (held.has('ArrowRight')) r.dx += 14; return r; },
    wheel() { const w = wheel; wheel = 0; return w; },
    held: (c) => held.has(c), pressed: (c) => pressed.has(c),
  };
  return input;
}
