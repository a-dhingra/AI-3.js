// ─────────────────────────────────────────────────────────────────────────────
// DOM side: main menu, screen HUD (green symbology in the cockpit view),
// flight data panel, control-position panel (stick, rudder, throttle, flaps,
// gear lights, brakes, spoilers, trim), warnings, map, toasts and overlays.
// ─────────────────────────────────────────────────────────────────────────────
import { AIRCRAFT, aircraftStats } from './specs.js';
import { TIMES, WEATHER } from './sky.js';
import { AIRPORTS, heightAt, TERRAIN_INFO } from './terrain.js';
import { drawHUD, KT, FT, FPM } from './instruments.js';

const $ = (id) => document.getElementById(id);
const R2D = 180 / Math.PI;

export const STARTS = {
  runway: { label: 'Runway', desc: 'Lined up, engines idling, parking brake set' },
  approach: { label: 'Final approach', desc: '8 km out on the glide slope, gear and flaps down' },
  cruise: { label: 'In flight', desc: 'Cruising at 1,500 m near the airport' },
};

export function buildMenu(settings, onChange, onStart) {
  const list = $('aircraft');
  list.innerHTML = '';
  for (const a of AIRCRAFT) {
    const st = aircraftStats(a);
    const card = document.createElement('button');
    card.className = 'card';
    card.dataset.id = a.id;
    card.innerHTML = `
      <div class="cat ${a.category}">${a.category}</div>
      <div class="name">${a.name}</div>
      <div class="tag">${a.role}</div>
      ${[['Speed', st.speed], ['Climb', st.climb], ['Agility', st.agility], ['Size', st.size]]
        .map(([k, x]) => `<div class="stat">${k}<div class="bar"><i style="width:${Math.round(Math.max(0.05, x) * 100)}%"></i></div></div>`).join('')}
      <div class="desc">${a.desc}</div>`;
    card.onclick = () => { onChange('aircraft', a.id); refresh(); };
    list.append(card);
  }
  const seg = (id, key, options) => {
    const el = $(id);
    el.innerHTML = '';
    for (const [value, label, desc] of options) {
      const b = document.createElement('button');
      b.dataset.value = value;
      b.innerHTML = label + (desc ? `<span class="d">${desc}</span>` : '');
      b.onclick = () => { onChange(key, value); refresh(); };
      el.append(b);
    }
  };
  seg('start', 'start', Object.entries(STARTS).map(([k, s]) => [k, s.label, s.desc]));
  seg('airport', 'airport', AIRPORTS.map((a) => [a.id, a.name, `${a.length} m runway · ${Math.round(a.elev * FT)} ft`]));
  seg('time', 'time', Object.entries(TIMES).map(([k, t]) => [k, t.label]));
  seg('weather', 'weather', Object.entries(WEATHER).map(([k, w]) => [k, w.label]));
  seg('assist', 'assist', [['on', 'Flight assist', 'Holds attitude when you let go, stall protection'], ['off', 'Manual', 'Classic stability, use trim']]);
  seg('invert', 'invert', matchMedia('(pointer: coarse)').matches
    ? [['sim', 'Sim style', 'Stick down pulls the nose up'], ['arcade', 'Arcade style', 'Stick up pulls the nose up']]
    : [['sim', 'Sim style', 'S / ↓ pulls the nose up'], ['arcade', 'Arcade style', 'W / ↑ pulls the nose up']]);
  function refresh() {
    for (const c of list.children) c.classList.toggle('selected', c.dataset.id === settings.aircraft);
    for (const [id, key] of [['start', 'start'], ['airport', 'airport'], ['time', 'time'], ['weather', 'weather'], ['assist', 'assist'], ['invert', 'invert']]) {
      for (const b of $(id).children) b.classList.toggle('selected', b.dataset.value === settings[key]);
    }
  }
  refresh();
  $('flyBtn').onclick = onStart;
}

export function showScreen(name) {
  for (const id of ['menu', 'pause', 'crash']) $(id).classList.toggle('hidden', id !== name);
  $('hud').classList.toggle('hidden', name === 'menu');
  $('touch').classList.toggle('hidden', name !== null || !matchMedia('(pointer: coarse)').matches);
}

let toastTimer = 0;
export function toast(text, ms = 2200, kind = '') {
  const el = $('toast');
  el.textContent = text;
  el.className = `show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, ms);
}
let camTimer = 0;
export function cameraLabel(text) {
  const el = $('camLabel');
  el.textContent = `VIEW · ${text}`;
  el.classList.add('show');
  clearTimeout(camTimer);
  camTimer = setTimeout(() => el.classList.remove('show'), 1400);
}
export function toggleHelp(force) { $('help').classList.toggle('hidden', force === undefined ? undefined : !force); }

// ── Map ──────────────────────────────────────────────────────────────────────
const map = { bg: null, toPx: null };
function buildMapBackground() {
  const S = 180, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const { SIZE, X0, Z0 } = TERRAIN_INFO;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const h = heightAt(X0 + (i / S) * SIZE, Z0 + (j / S) * SIZE);
    const o = (j * S + i) * 4;
    if (h < 0) { img.data[o] = 22; img.data[o + 1] = 58; img.data[o + 2] = 88; }
    else if (h > 1300) { img.data[o] = img.data[o + 1] = img.data[o + 2] = 225; }
    else { const k = Math.min(1, h / 1300); img.data[o] = 70 + k * 90; img.data[o + 1] = 110 + k * 40; img.data[o + 2] = 60 + k * 60; }
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  map.toPx = (x, z) => [((x - X0) / SIZE) * S, ((z - Z0) / SIZE) * S];
  g.strokeStyle = '#fff'; g.lineWidth = 2.5;
  for (const ap of AIRPORTS) {
    const s = Math.sin(ap.heading), co = Math.cos(ap.heading);
    const [x1, y1] = map.toPx(ap.x - s * ap.length / 2, ap.z + co * ap.length / 2);
    const [x2, y2] = map.toPx(ap.x + s * ap.length / 2, ap.z - co * ap.length / 2);
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  map.bg = c;
}

function drawMap(tel, pos, nav) {
  if (!map.bg) buildMapBackground();
  const g = $('map').getContext('2d');
  g.drawImage(map.bg, 0, 0);
  const [x, y] = map.toPx(pos.x, pos.z);
  if (nav) {
    const [tx, ty] = map.toPx(nav.threshold.x, nav.threshold.z);
    g.strokeStyle = 'rgba(52,216,255,.8)'; g.setLineDash([4, 4]); g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
  }
  g.save();
  g.translate(x, y); g.rotate(tel.heading);
  g.fillStyle = '#ffd400'; g.strokeStyle = '#000'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, -8); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath(); g.fill(); g.stroke();
  g.restore();
}

// ── Control positions panel ──────────────────────────────────────────────────
function drawControls(fm, braking) {
  const c = $('ctl'), g = c.getContext('2d');
  const W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  const label = (t, x, y, col = '#9aa6b8') => { g.fillStyle = col; g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(t, x, y); };
  // Stick box
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1;
  g.strokeRect(10, 10, 80, 80);
  g.beginPath(); g.moveTo(50, 10); g.lineTo(50, 90); g.moveTo(10, 50); g.lineTo(90, 50); g.stroke();
  g.fillStyle = '#ffd23f';
  g.beginPath(); g.arc(50 + fm.surf.ail * 36, 50 + fm.surf.elev * 36, 6, 0, Math.PI * 2); g.fill();
  label('STICK', 50, 106);
  // Rudder
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.strokeRect(104, 74, 90, 14);
  g.fillStyle = '#ffd23f'; g.fillRect(149 + fm.surf.rud * 42 - 3, 72, 6, 18);
  label('RUDDER', 149, 106);
  // Throttle
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.strokeRect(208, 10, 22, 80);
  const thr = fm.throttle;
  g.fillStyle = fm.ab > 0.05 ? '#ff8a3a' : '#46e07a';
  g.fillRect(209, 89 - thr * 78, 20, thr * 78);
  if (fm.spec.engine.afterburner) { g.fillStyle = 'rgba(255,138,58,.35)'; g.fillRect(209, 11, 20, 4); }
  label(`${Math.round(thr * 100)}%`, 219, 106, '#fff');
  // Flaps
  const n = fm.spec.flapNotches.length - 1;
  for (let i = 0; i <= n; i++) {
    g.fillStyle = i <= fm.flapIdx && i > 0 ? '#5aa9ff' : 'rgba(255,255,255,.15)';
    g.fillRect(250, 14 + i * (60 / Math.max(1, n)), 26, 7);
  }
  label(`FLAP ${fm.flapDeg}°`, 263, 106, '#fff');
  // Gear lights
  const gp = fm.gearPos;
  const col = gp < 0.01 ? '#46e07a' : gp > 0.99 ? 'rgba(255,255,255,.12)' : '#ff4d4d';
  for (const [x, y] of [[315, 22], [302, 46], [328, 46]]) { g.fillStyle = col; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); }
  label(!fm.spec.gearRetract ? 'FIXED' : gp < 0.01 ? 'GEAR DN' : gp > 0.99 ? 'GEAR UP' : 'TRANSIT', 315, 106, '#fff');
  // Status chips
  const chips = [
    ['BRAKE', fm.parking ? 'PARK' : braking ? 'ON' : '', fm.parking ? '#ff4d4d' : '#ffd23f'],
    ['SPLR', fm.spec.spoilers && fm.spoilerTarget ? 'EXT' : '', '#ffd23f'],
    ['TRIM', fm.assist ? '' : `${(fm.trim * R2D).toFixed(1)}°`, '#9aa6b8'],
    ['LIGHTS', fm.lights ? 'ON' : '', '#ffd23f'],
    ['ASSIST', fm.assist ? 'ON' : 'OFF', fm.assist ? '#46e07a' : '#ff9a3a'],
  ];
  g.textAlign = 'left';
  chips.forEach(([k, v, c2], i) => {
    const y = 18 + i * 18;
    g.fillStyle = '#9aa6b8'; g.font = '600 11px system-ui, sans-serif'; g.fillText(k, 352, y);
    g.fillStyle = v ? c2 : 'rgba(255,255,255,.25)'; g.font = '700 11px ui-monospace, monospace'; g.fillText(v || '—', 404, y);
  });
}

// ── Per-frame ────────────────────────────────────────────────────────────────
let slow = 0;
export function updateHud(dt, d) {
  const { tel, fm } = d;
  const hc = $('hudCanvas');
  if (hc.width !== innerWidth || hc.height !== innerHeight) { hc.width = innerWidth; hc.height = innerHeight; }
  const g = hc.getContext('2d');
  g.clearRect(0, 0, hc.width, hc.height);
  if (d.showScreenHud) {
    const ppd = hc.height / d.fov;
    drawHUD(g, hc.width, hc.height, tel, ppd, 'rgba(93,255,138,.9)', { scale: Math.min(1.2, hc.height / 800), yOffset: d.hudYOffset });
  }
  drawControls(fm, d.braking);

  // Warnings
  const w = [];
  if (tel.stall) w.push(['STALL', 'red']);
  if (d.pullUp) w.push(['PULL UP', 'red']);
  if (tel.ias > fm.spec.vNe) w.push(['OVERSPEED', 'red']);
  if (fm.flap > 0.05 && tel.ias > fm.spec.vNe * 0.62) w.push(['FLAP SPEED', 'amber']);
  if (fm.spec.gearRetract && fm.gearPos > 0.5 && tel.agl < 250 && tel.vs < -2 && !fm.onGround) w.push(['GEAR', 'red']);
  if (tel.g > fm.spec.gLimit) w.push(['OVER-G', 'red']);
  if (Math.abs(tel.bank) > 50 / R2D && fm.spec.category === 'commercial' && !fm.onGround) w.push(['BANK ANGLE', 'amber']);
  if (fm.parking && fm.throttle > 0.4) w.push(['PARKING BRAKE', 'amber']);
  const key = w.map((x) => x[0]).join();
  const wEl = $('warnings');
  if (wEl.dataset.key !== key) { wEl.dataset.key = key; wEl.innerHTML = w.map(([t, c]) => `<span class="warn ${c}">${t}</span>`).join(''); }

  slow -= dt;
  if (slow > 0) return;
  slow = 0.1;
  const set = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };
  set('fIas', Math.round(tel.ias * KT));
  set('fGs', Math.round(tel.groundSpeed * KT));
  set('fAlt', Math.round(tel.alt * FT).toLocaleString());
  set('fAgl', tel.agl < 760 ? Math.round(tel.agl * FT) : '—');
  set('fVs', `${tel.vs >= 0 ? '+' : ''}${Math.round((tel.vs * FPM) / 10) * 10}`);
  set('fHdg', `${String(Math.round(tel.heading * R2D) % 360).padStart(3, '0')}°`);
  set('fMach', tel.mach.toFixed(2));
  set('fG', tel.g.toFixed(1));
  set('fAoa', `${(tel.alpha * R2D).toFixed(1)}°`);
  const nav = d.nav;
  set('navName', nav ? nav.name : '—');
  set('navInfo', nav ? `${(nav.dist / 1852).toFixed(1)} NM · BRG ${String(Math.round(nav.bearing * R2D + 360) % 360).padStart(3, '0')}°${nav.ils ? ` · ${nav.gsDev > 0.25 ? 'HIGH' : nav.gsDev < -0.25 ? 'LOW' : 'ON SLOPE'}` : ''}` : '');
  drawMap(tel, fm.pos, nav);
}
