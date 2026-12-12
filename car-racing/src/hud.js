// ─────────────────────────────────────────────────────────────────────────────
// DOM side of the game: main-menu builder, in-race HUD, minimap, banners,
// pause and results screens. No three.js in here.
// ─────────────────────────────────────────────────────────────────────────────
import { VEHICLES, vehicleStats } from './vehicles.js';
import { TRACKS } from './track.js';

const $ = (id) => document.getElementById(id);

export function formatTime(t) {
  if (t == null || !isFinite(t)) return '--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

// ── Menu ─────────────────────────────────────────────────────────────────────
export const DIFFICULTY = {
  easy: { label: 'Easy', skill: 0.8 },
  normal: { label: 'Normal', skill: 0.9 },
  hard: { label: 'Hard', skill: 0.98 },
};

/** Build the menu controls. onChange(key, value) fires on each selection. */
export function buildMenu(settings, onChange, onStart) {
  const vehicles = $('vehicles');
  vehicles.innerHTML = '';
  for (const v of VEHICLES) {
    const st = vehicleStats(v);
    const card = document.createElement('button');
    card.className = 'card';
    card.dataset.id = v.id;
    card.innerHTML = `
      <div class="name"><span class="swatch" style="background:${v.color}"></span>${v.name}</div>
      <div class="tag">${v.tag}</div>
      ${[['Speed', st.speed], ['Accel', st.accel], ['Handling', st.handling], ['Off-road', st.offroad]]
        .map(([k, x]) => `<div class="stat">${k}<div class="bar"><i style="width:${Math.round(Math.min(1, x) * 100)}%"></i></div></div>`).join('')}
      <div class="desc">${v.desc}</div>`;
    card.onclick = () => { onChange('vehicle', v.id); refresh(); };
    vehicles.append(card);
  }

  const seg = (el, key, options) => {
    el.innerHTML = '';
    for (const [value, label, desc] of options) {
      const b = document.createElement('button');
      b.dataset.value = value;
      b.innerHTML = label + (desc ? `<span class="d">${desc}</span>` : '');
      b.onclick = () => { onChange(key, typeof settings[key] === 'number' ? +value : value); refresh(); };
      el.append(b);
    }
  };
  seg($('tracks'), 'track', Object.entries(TRACKS).map(([id, t]) => [id, t.name, t.desc]));
  seg($('laps'), 'laps', [1, 2, 3, 5].map((n) => [n, String(n)]));
  seg($('opponents'), 'opponents', [0, 1, 3, 5, 7].map((n) => [n, String(n)]));
  seg($('difficulty'), 'difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]));
  seg($('field'), 'field', [['mixed', 'Mixed field', 'Every vehicle type on the grid'], ['same', 'Same as mine', 'A fair fight: identical machines']]);

  function refresh() {
    for (const c of vehicles.children) c.classList.toggle('selected', c.dataset.id === settings.vehicle);
    for (const [id, key] of [['tracks', 'track'], ['laps', 'laps'], ['opponents', 'opponents'], ['difficulty', 'difficulty'], ['field', 'field']]) {
      for (const b of $(id).children) b.classList.toggle('selected', b.dataset.value === String(settings[key]));
    }
  }
  refresh();
  $('startBtn').onclick = onStart;
}

export function showScreen(name) {
  for (const id of ['menu', 'pause', 'results']) $(id).classList.toggle('hidden', id !== name);
  $('hud').classList.toggle('hidden', name === 'menu');
  $('touch').classList.toggle('hidden', name !== null || !matchMedia('(pointer: coarse)').matches);
}

// ── Banner (countdown, lap messages) ─────────────────────────────────────────
let bannerTimer = 0;
export function banner(text, ms = 1500, small = false) {
  const el = $('banner');
  el.textContent = text;
  el.classList.toggle('small', small);
  el.classList.add('show');
  clearTimeout(bannerTimer);
  if (ms > 0) bannerTimer = setTimeout(() => el.classList.remove('show'), ms);
}
export function hideBanner() { $('banner').classList.remove('show'); }

let camTimer = 0;
export function cameraLabel(text) {
  const el = $('camLabel');
  el.textContent = `CAMERA · ${text}`;
  el.classList.add('show');
  clearTimeout(camTimer);
  camTimer = setTimeout(() => el.classList.remove('show'), 1200);
}

// ── Minimap ──────────────────────────────────────────────────────────────────
const mini = { ctx: null, bg: null, map: null };
export function setMinimapTrack(track) {
  const canvas = $('minimap');
  const W = canvas.width, pad = 14;
  const b = track.bounds;
  const sx = b.max.x - b.min.x, sz = b.max.z - b.min.z;
  const scale = (W - pad * 2) / Math.max(sx, sz);
  const ox = pad + ((W - pad * 2) - sx * scale) / 2, oz = pad + ((W - pad * 2) - sz * scale) / 2;
  // True top-down view (looking down -Y): +x to the right, +z toward the bottom.
  mini.map = (x, z) => [ox + (x - b.min.x) * scale, oz + (z - b.min.z) * scale];

  const bg = document.createElement('canvas');
  bg.width = bg.height = W;
  const g = bg.getContext('2d');
  g.lineJoin = 'round';
  const path = () => {
    g.beginPath();
    track.points.forEach((p, i) => { const [x, y] = mini.map(p.x, p.z); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.closePath();
  };
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 9; path(); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; path(); g.stroke();
  const [sx0, sy0] = mini.map(track.points[0].x, track.points[0].z);
  g.fillStyle = '#ffd23f'; g.fillRect(sx0 - 3, sy0 - 3, 6, 6);
  mini.bg = bg;
  mini.ctx = canvas.getContext('2d');
}

function drawMinimap(cars) {
  if (!mini.ctx) return;
  const g = mini.ctx;
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.drawImage(mini.bg, 0, 0);
  for (const c of [...cars].sort((a, b) => a.isPlayer - b.isPlayer)) {
    const [x, y] = mini.map(c.pos.x, c.pos.z);
    g.beginPath();
    g.arc(x, y, c.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    g.fillStyle = c.color;
    g.fill();
    if (c.isPlayer) { g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }
  }
}

// ── Per-frame HUD ────────────────────────────────────────────────────────────
let slow = 0;
export function updateHud(dt, d) {
  $('speed').textContent = Math.round(Math.abs(d.player.vf) * 3.6);
  $('gear').textContent = d.gear;
  $('rpmFill').style.width = `${Math.round(d.rpm * 100)}%`;
  $('wrongway').style.display = d.wrongWay ? 'block' : 'none';
  drawMinimap(d.order);

  // Nitro gauge + what is currently feeding / burning it
  const p = d.player;
  $('nitroFill').style.width = `${Math.round(p.nitro * 100)}%`;
  $('speedo').classList.toggle('full', p.nitro > 0.99);
  const tag = p.boosting ? 'NITRO' : p.drifting ? 'DRIFT · +NOS' : p.drafting > 0.15 ? 'SLIPSTREAM · +NOS' : '';
  const el = $('boostTag');
  if (el.textContent !== tag) { el.textContent = tag; el.className = tag ? (p.boosting ? 'on burn' : 'on') : ''; }
  updateSpeedLines(d.boostVis);

  slow -= dt;
  if (slow > 0) return;
  slow = 0.1; // the text bits only need ~10 updates per second
  $('pos').textContent = d.order.indexOf(d.player) + 1;
  $('posOf').textContent = d.order.length;
  $('lap').textContent = Math.min(d.laps, d.player.lapsDone + 1);
  $('lapOf').textContent = d.laps;
  $('time').textContent = formatTime(d.raceTime);
  $('last').textContent = formatTime(d.player.lapTimes.at(-1));
  $('best').textContent = formatTime(d.player.lapTimes.length ? Math.min(...d.player.lapTimes) : null);
  $('record').textContent = formatTime(d.record);
  $('standings').innerHTML = d.order.map((c) =>
    `<li class="${c.isPlayer ? 'me' : ''}"><span class="sw" style="background:${c.color}"></span>${c.name}</li>`).join('');
}

/** Radial speed-line overlay, 0 = hidden, 1 = full nitro rush. */
export function updateSpeedLines(k) {
  $('speedlines').style.opacity = (k * 0.85).toFixed(3);
}

// ── Results ──────────────────────────────────────────────────────────────────
export function showResults(order, player, laps, leaderTime) {
  const place = order.indexOf(player) + 1;
  const suffix = ['th', 'st', 'nd', 'rd'][place % 100 > 10 && place % 100 < 14 ? 0 : place % 10] ?? 'th';
  $('resultTitle').textContent = place === 1 ? '🏆 VICTORY!' : `FINISHED ${place}${suffix}`;
  $('resultTable').innerHTML = order.map((c, i) => {
    let t;
    if (c.finished) t = i === 0 ? formatTime(c.finishTime) : `+${(c.finishTime - leaderTime).toFixed(3)}`;
    else t = `racing · lap ${Math.min(laps, c.lapsDone + 1)}`;
    const best = c.lapTimes.length ? formatTime(Math.min(...c.lapTimes)) : '--';
    return `<tr class="${c.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td><span class="sw" style="background:${c.color}"></span>${c.name}<br><small style="color:var(--muted)">${c.spec.name} · best ${best}</small></td><td>${t}</td></tr>`;
  }).join('');
}
