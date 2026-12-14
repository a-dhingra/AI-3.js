// DOM overlay: meters, gas slots, comic shouts, speech bubbles, locator arrow.
import * as THREE from 'three';
import { GAS, GAS_IDS, MAX_TOOTS } from './foods.js';

const $ = (id) => document.getElementById(id), V = new THREE.Vector3();
export function createHud(camera) {
  const bubbles = [], slots = {};
  GAS_IDS.forEach((id, i) => {
    const el = document.createElement('div'); el.className = 'slot'; el.style.setProperty('--g', GAS[id].color);
    el.innerHTML = `<kbd>${i + 1}</kbd><b>0</b><span>${id === 'farti' ? 'FARTICHOKE' : GAS[id].name}</span>`; $('slots').append(el); slots[id] = el;
  });
  let toastT = 0, shoutT = 0, last = '';
  const text = (id, v) => { const e = $(id); if (e.textContent !== String(v)) e.textContent = v; };

  const hud = {
    show(v) { $('hud').classList.toggle('hidden', !v); },
    cinema(v) { document.body.classList.toggle('cinema', v); },
    toast(title, sub = '', color = '#fff', dur = 2.8) { const e = $('toast'); e.innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = title; s.textContent = sub; b.style.color = color; e.append(b, s); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); toastT = dur; },
    shout(t, color = '#fff', size = 1, dur = 1.1, side = false) { const e = $('shout'); e.classList.toggle('side', side); e.textContent = t; e.style.color = color; e.style.setProperty('--s', size); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); shoutT = dur; },
    bubble(t, where, dur = 1.8) {
      if (bubbles.length > 7) bubbles.shift().el.remove();
      const el = document.createElement('div'); el.className = 'bubble'; el.textContent = t; $('bubbles').append(el); bubbles.push({ el, where, t: dur, p: new THREE.Vector3() });
    },
    points(n, where) { const el = document.createElement('div'); el.className = 'pts'; el.textContent = '+' + n; $('bubbles').append(el); const p = where.clone(); el.style.marginLeft = '110px'; bubbles.push({ el, t: 1.1, p, where: (o) => { p.y += 0.012; o.copy(p); } }); },
    hush() { toastT = 0; },
    flash(cls) { const e = $('flash'); e.className = ''; void e.offsetWidth; e.className = cls; },
    prompt(t, hot = false) { const k = t + hot; if (k === last) return; last = k; const e = $('prompt'); e.textContent = t; e.className = t ? (hot ? 'on hot' : 'on') : ''; },
    reticle(on, color) { const e = $('reticle'); e.classList.toggle('hot', on); e.style.setProperty('--g', color); },
    clearBubbles() { for (const b of bubbles) b.el.remove(); bubbles.length = 0; },
    state(g) {
      text('score', g.score.toLocaleString('en-US')); text('day', 'DAY ' + g.day); text('left', g.left > 0 ? `${g.left} zombie${g.left > 1 ? 's' : ''} to gas` : 'All clear! New day coming...');
      const h = '♥'.repeat(Math.max(0, g.hearts)) + '♡'.repeat(Math.max(0, 5 - g.hearts)); text('hearts', h);
      $('hunger').style.width = g.hunger + '%'; $('hungerbox').classList.toggle('low', g.hunger < 25);
      const total = GAS_IDS.reduce((n, id) => n + g.toots[id], 0); $('tummy').style.setProperty('--fill', total / MAX_TOOTS);
      text('tummytxt', total === 0 ? 'EMPTY' : total >= MAX_TOOTS ? 'FULL!' : `${total}/${MAX_TOOTS}`); $('tummy').classList.toggle('full', total >= MAX_TOOTS); $('tummy').style.setProperty('--g', total ? GAS[g.sel].color : '#888');
      for (const id of GAS_IDS) { slots[id].querySelector('b').textContent = g.toots[id]; slots[id].classList.toggle('sel', g.sel === id); slots[id].classList.toggle('none', !g.toots[id]); }
    },
    // points at the golden beam when it is off screen
    locate(pos, me) {
      const e = $('arrow'); if (!pos) { e.style.display = 'none'; return; }
      V.copy(pos).setY(1.5); const d = V.distanceTo(me); V.applyMatrix4(camera.matrixWorldInverse); const a = Math.atan2(V.x, -V.z);
      e.style.display = 'block'; e.style.left = 50 + Math.max(-1, Math.min(1, a / 1.1)) * 40 + '%'; e.textContent = (a < -0.55 ? '◀ ' : '') + `FARTICHOKE ${Math.round(d)}m` + (a > 0.55 ? ' ▶' : '');
    },
    update(dt) {
      if ((toastT -= dt) < 0) $('toast').classList.remove('on'); if ((shoutT -= dt) < 0) $('shout').classList.remove('on');
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i]; b.t -= dt; if (b.t <= 0) { b.el.remove(); bubbles.splice(i, 1); continue; }
        b.where(b.p); const d = b.p.distanceTo(camera.position); V.copy(b.p).project(camera); const vis = V.z < 1 && d < 40;
        b.el.style.opacity = vis ? Math.min(1, b.t * 4) : 0; b.el.style.transform = `translate(-50%,-100%) translate(${((V.x + 1) / 2) * innerWidth}px,${((1 - V.y) / 2) * innerHeight}px) scale(${Math.max(0.6, Math.min(1.15, 7 / d))})`;
      }
    },
  };
  return hud;
}
