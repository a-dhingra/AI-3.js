// ─────────────────────────────────────────────────────────────────────────────
// 2D instrument drawing on canvases: primary flight display (attitude, speed
// and altitude tapes, heading, vertical speed), engine / systems page,
// navigation page (compass rose, bearing to the selected runway, ILS-style
// localizer and glide-slope deviation) and a head-up display symbology set.
// Used by the 3D cockpit screens and the fighter's HUD glass.
// `tel` is the flight model telemetry plus { nav, spec, fm } added in main.js.
// ─────────────────────────────────────────────────────────────────────────────
const R2D = 180 / Math.PI;
export const KT = 1.94384, FT = 3.28084, FPM = 196.85;

function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

export function drawPFD(g, x, y, w, h, tel) {
  g.save();
  rr(g, x, y, w, h, 8); g.clip();
  const cx = x + w / 2, cy = y + h * 0.46, ppd = h / 55;
  const pitch = tel.pitch * R2D, bank = tel.bank * R2D;
  g.save();
  g.translate(cx, cy);
  g.rotate(-tel.bank);
  const hy = pitch * ppd;
  g.fillStyle = '#2d6db8'; g.fillRect(-w * 2, -h * 3 + hy, w * 4, h * 3);
  g.fillStyle = '#7b4f25'; g.fillRect(-w * 2, hy, w * 4, h * 3);
  g.strokeStyle = '#fff'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-w * 2, hy); g.lineTo(w * 2, hy); g.stroke();
  g.font = `${Math.round(h * 0.035)}px sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (let p = -40; p <= 40; p += 5) {
    if (!p) continue;
    const ly = hy - p * ppd, half = p % 10 ? w * 0.06 : w * 0.12;
    if (Math.abs(ly) > h * 0.4) continue;
    g.beginPath(); g.moveTo(-half, ly); g.lineTo(half, ly); g.stroke();
    if (!(p % 10)) { g.fillText(Math.abs(p), -half - 4, ly); }
  }
  g.restore();
  // Bank scale + pointer
  g.strokeStyle = '#fff'; g.lineWidth = 2;
  const br = h * 0.36;
  g.beginPath(); g.arc(cx, cy, br, -Math.PI / 2 - 1.05, -Math.PI / 2 + 1.05); g.stroke();
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const t = (a - 90) / R2D, l = a % 30 ? 6 : 12;
    g.beginPath(); g.moveTo(cx + Math.cos(t) * br, cy + Math.sin(t) * br); g.lineTo(cx + Math.cos(t) * (br + l), cy + Math.sin(t) * (br + l)); g.stroke();
  }
  g.save(); g.translate(cx, cy); g.rotate(-tel.bank);
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -br + 1); g.lineTo(-7, -br + 13); g.lineTo(7, -br + 13); g.fill();
  g.restore();
  // Aircraft symbol
  g.strokeStyle = '#ffd400'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(cx - w * 0.22, cy); g.lineTo(cx - w * 0.08, cy); g.lineTo(cx - w * 0.08, cy + 10); g.stroke();
  g.beginPath(); g.moveTo(cx + w * 0.22, cy); g.lineTo(cx + w * 0.08, cy); g.lineTo(cx + w * 0.08, cy + 10); g.stroke();
  g.fillStyle = '#ffd400'; g.fillRect(cx - 4, cy - 4, 8, 8);

  // Tapes
  const tape = (tx, value, step, label, unit) => {
    const tw = w * 0.17, th = h * 0.7, ty = cy - th / 2;
    g.fillStyle = 'rgba(30,34,40,.8)'; g.fillRect(tx, ty, tw, th);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 1.5;
    g.font = `${Math.round(h * 0.035)}px monospace`; g.textAlign = 'center';
    const px = th / 8 / step;
    const base = Math.floor(value / step) * step;
    for (let v = base - step * 5; v <= base + step * 5; v += step) {
      const yy = cy - (v - value) * px;
      if (yy < ty + 8 || yy > ty + th - 8 || v < 0) continue;
      g.beginPath(); g.moveTo(tx + (label === 'spd' ? tw - 10 : 0), yy); g.lineTo(tx + (label === 'spd' ? tw : 10), yy); g.stroke();
      g.fillText(v, tx + tw / 2, yy);
    }
    g.fillStyle = '#000'; g.fillRect(tx - 2, cy - h * 0.035, tw + 4, h * 0.07);
    g.strokeStyle = '#fff'; g.strokeRect(tx - 2, cy - h * 0.035, tw + 4, h * 0.07);
    g.fillStyle = '#3df06a'; g.font = `bold ${Math.round(h * 0.05)}px monospace`;
    g.fillText(Math.round(value), tx + tw / 2, cy + 1);
    g.fillStyle = '#cfd6e0'; g.font = `${Math.round(h * 0.03)}px sans-serif`;
    g.fillText(unit, tx + tw / 2, ty - 10);
  };
  g.textBaseline = 'middle';
  tape(x + 6, tel.ias * KT, 10, 'spd', 'KT');
  tape(x + w - w * 0.17 - 6, tel.alt * FT, 100, 'alt', 'FT');
  // Heading + vertical speed
  g.fillStyle = 'rgba(20,24,30,.9)'; g.fillRect(cx - w * 0.14, y + h - h * 0.1, w * 0.28, h * 0.08);
  g.fillStyle = '#fff'; g.font = `bold ${Math.round(h * 0.05)}px monospace`; g.textAlign = 'center';
  g.fillText(String(Math.round(tel.heading * R2D) % 360).padStart(3, '0') + '°', cx, y + h - h * 0.06);
  g.font = `${Math.round(h * 0.035)}px monospace`; g.textAlign = 'right';
  g.fillStyle = Math.abs(tel.vs * FPM) > 2000 ? '#ffb020' : '#fff';
  g.fillText(`${tel.vs >= 0 ? '+' : ''}${Math.round(tel.vs * FPM / 10) * 10} FPM`, x + w - 8, y + h - h * 0.06);
  g.textAlign = 'left'; g.fillStyle = tel.stall ? '#ff4040' : '#fff';
  g.fillText(tel.stall ? 'STALL' : `G ${tel.g.toFixed(1)}`, x + 8, y + h - h * 0.06);
  g.restore();
}

export function drawSystems(g, x, y, w, h, tel) {
  const fm = tel.fm, s = fm.spec;
  g.save();
  g.fillStyle = '#0b0e13'; rr(g, x, y, w, h, 8); g.fill();
  g.fillStyle = '#9fb0c6'; g.font = `${Math.round(h * 0.04)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = s.engine.count;
  const gw = w / Math.max(2, n);
  const label = s.engine.type === 'jet' ? 'N1 %' : 'RPM';
  g.fillText(label, x + w / 2, y + h * 0.06);
  for (let i = 0; i < n; i++) {
    const gx = x + gw * (i + 0.5) + (n === 1 ? w / 4 : 0), gy = y + h * 0.2, r = Math.min(gw * 0.38, h * 0.11);
    const val = s.engine.type === 'jet' ? 20 + fm.spool * 80 + fm.ab * 4 : 700 + fm.spool * 1900;
    const frac = s.engine.type === 'jet' ? val / 105 : val / 2700;
    g.strokeStyle = '#38414e'; g.lineWidth = 6;
    g.beginPath(); g.arc(gx, gy, r, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
    g.strokeStyle = fm.ab > 0.05 ? '#ff9a3a' : '#3df06a';
    g.beginPath(); g.arc(gx, gy, r, Math.PI * 0.8, Math.PI * 0.8 + Math.PI * 1.4 * Math.min(1, frac)); g.stroke();
    g.fillStyle = '#fff'; g.font = `bold ${Math.round(h * 0.04)}px monospace`;
    g.fillText(s.engine.type === 'jet' ? val.toFixed(0) : Math.round(val / 10) * 10, gx, gy + 4);
  }
  const row = (i, k, v, color = '#fff') => {
    const yy = y + h * (0.42 + i * 0.075);
    g.textAlign = 'left'; g.fillStyle = '#9fb0c6'; g.font = `${Math.round(h * 0.038)}px sans-serif`; g.fillText(k, x + 12, yy);
    g.textAlign = 'right'; g.fillStyle = color; g.font = `bold ${Math.round(h * 0.042)}px monospace`; g.fillText(v, x + w - 12, yy);
  };
  row(0, 'THROTTLE', `${Math.round(fm.throttle * 100)}%${fm.ab > 0.05 ? ' AB' : ''}`, fm.ab > 0.05 ? '#ff9a3a' : '#fff');
  row(1, 'FLAPS', `${fm.flapDeg}°`);
  row(2, 'SPOILERS', fm.spoilerTarget ? 'EXTENDED' : 'RET', fm.spoilerTarget ? '#ffb020' : '#fff');
  row(3, 'BRAKES', fm.parking ? 'PARK' : tel.braking ? 'ON' : 'OFF', fm.parking ? '#ff5050' : '#fff');
  row(4, 'TRIM', `${(fm.trim * R2D).toFixed(1)}°`);
  row(5, 'ASSIST', fm.assist ? 'ON' : 'OFF', fm.assist ? '#3df06a' : '#ffb020');
  // Gear lights
  const gy = y + h * 0.9;
  g.textAlign = 'center';
  s.gear.slice(0, 3).forEach((gear, i) => {
    const gx = x + w * (0.25 + i * 0.25);
    const col = fm.gearPos < 0.01 ? '#3df06a' : fm.gearPos > 0.99 ? '#2a2f36' : '#ff4040';
    g.fillStyle = col; rr(g, gx - 18, gy - 14, 36, 28, 5); g.fill();
    g.fillStyle = fm.gearPos > 0.99 ? '#667' : '#000'; g.font = `bold ${Math.round(h * 0.03)}px sans-serif`;
    g.fillText(['NOSE', 'LEFT', 'RIGHT'][i], gx, gy + 1);
  });
  g.restore();
}

export function drawNav(g, x, y, w, h, tel) {
  g.save();
  g.fillStyle = '#05080c'; rr(g, x, y, w, h, 8); g.fill(); g.clip();
  const cx = x + w / 2, cy = y + h * 0.52, r = Math.min(w, h) * 0.36;
  g.strokeStyle = '#d8dee8'; g.fillStyle = '#d8dee8'; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  g.font = `bold ${Math.round(h * 0.045)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 10) {
    const a = (d / R2D) - tel.heading - Math.PI / 2;
    const l = d % 30 ? 8 : 14;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * (r - l), cy + Math.sin(a) * (r - l)); g.stroke();
    if (!(d % 30)) g.fillText(d === 0 ? 'N' : d === 90 ? 'E' : d === 180 ? 'S' : d === 270 ? 'W' : d / 10, cx + Math.cos(a) * (r - 28), cy + Math.sin(a) * (r - 28));
  }
  g.fillStyle = '#ffd400';
  g.beginPath(); g.moveTo(cx, cy - 12); g.lineTo(cx - 9, cy + 10); g.lineTo(cx + 9, cy + 10); g.fill();
  const nav = tel.nav;
  if (nav) {
    const a = nav.bearing - tel.heading - Math.PI / 2;
    g.strokeStyle = '#34d8ff'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - 40), cy + Math.sin(a) * (r - 40)); g.lineTo(cx + Math.cos(a) * (r + 6), cy + Math.sin(a) * (r + 6)); g.stroke();
    g.fillStyle = '#34d8ff'; g.font = `${Math.round(h * 0.04)}px sans-serif`; g.textAlign = 'left';
    g.fillText(`RWY ${nav.short}`, x + 10, y + h * 0.06);
    g.textAlign = 'right';
    g.fillText(`${(nav.dist / 1852).toFixed(1)} NM`, x + w - 10, y + h * 0.06);
    if (nav.ils) {
      g.strokeStyle = '#ff4ad8'; g.fillStyle = '#ff4ad8'; g.lineWidth = 2;
      const loc = Math.max(-1, Math.min(1, nav.locDev / 2.5)), gs = Math.max(-1, Math.min(1, -nav.gsDev / 0.7)); // needle shows where the slope is
      g.beginPath(); g.arc(cx + loc * r * 0.6, y + h - 22, 7, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + w - 18, cy - gs * r * 0.6, 7, 0, Math.PI * 2); g.fill();
      for (const k of [-1, -0.5, 0.5, 1]) {
        g.beginPath(); g.arc(cx + k * r * 0.6, y + h - 22, 3, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(x + w - 18, cy + k * r * 0.6, 3, 0, Math.PI * 2); g.stroke();
      }
    }
  }
  g.restore();
}

/**
 * Head-up display symbology (green) centred in a w×h area. ppd = pixels per
 * degree so the pitch ladder and flight path marker line up with the world
 * when drawn on the screen overlay.
 */
export function drawHUD(g, w, h, tel, ppd, color = '#5dff8a', opts = {}) {
  const cx = w / 2, cy = h / 2 + (opts.yOffset ?? 0);
  g.save();
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = opts.line ?? 2;
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = opts.shadow ?? 3;
  const font = (px, bold = false) => { g.font = `${bold ? 'bold ' : ''}${Math.round(px)}px ui-monospace, Menlo, monospace`; };
  const S = opts.scale ?? 1;
  // Pitch ladder (rotates with bank)
  g.save();
  g.translate(cx, cy);
  g.rotate(-tel.bank);
  const pitchDeg = tel.pitch * R2D;
  font(13 * S); g.textBaseline = 'middle';
  for (let p = -90; p <= 90; p += 5) {
    const yy = (pitchDeg - p) * ppd;
    if (Math.abs(yy) > h * 0.27) continue;
    const half = p === 0 ? w * 0.28 : w * 0.07;
    g.setLineDash(p < 0 ? [8, 6] : []);
    g.beginPath();
    if (p === 0) { g.moveTo(-half, yy); g.lineTo(-w * 0.05, yy); g.moveTo(w * 0.05, yy); g.lineTo(half, yy); }
    else {
      g.moveTo(-half, yy + (p > 0 ? 8 : -8)); g.lineTo(-half, yy); g.lineTo(-w * 0.025, yy);
      g.moveTo(w * 0.025, yy); g.lineTo(half, yy); g.lineTo(half, yy + (p > 0 ? 8 : -8));
    }
    g.stroke();
    if (p) { g.textAlign = 'right'; g.fillText(Math.abs(p), -half - 5, yy); g.textAlign = 'left'; g.fillText(Math.abs(p), half + 5, yy); }
  }
  g.setLineDash([]);
  g.restore();
  // Boresight (waterline) and flight path marker (where you're actually going)
  g.beginPath(); g.moveTo(cx - 22 * S, cy); g.lineTo(cx - 8 * S, cy); g.lineTo(cx - 4 * S, cy + 6 * S); g.lineTo(cx, cy); g.lineTo(cx + 4 * S, cy + 6 * S); g.lineTo(cx + 8 * S, cy); g.lineTo(cx + 22 * S, cy); g.stroke();
  if (tel.V > 15) {
    // The screen is fixed to the airframe, so the velocity vector sits α below and β right of the nose.
    const fx = cx + Math.max(-w * 0.3, Math.min(w * 0.3, tel.beta * R2D * ppd));
    const fy = cy + Math.max(-h * 0.3, Math.min(h * 0.3, tel.alpha * R2D * ppd));
    g.beginPath(); g.arc(fx, fy, 7 * S, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(fx - 18 * S, fy); g.lineTo(fx - 7 * S, fy); g.moveTo(fx + 7 * S, fy); g.lineTo(fx + 18 * S, fy); g.moveTo(fx, fy - 7 * S); g.lineTo(fx, fy - 14 * S); g.stroke();
  }
  // Speed and altitude boxes
  font(20 * S, true); g.textBaseline = 'middle';
  const bx = w * 0.2, by = h * 0.16;
  g.textAlign = 'right';
  g.strokeRect(cx - w * 0.26 - bx * 0.55, cy - 14 * S, bx * 0.55, 28 * S);
  g.fillText(Math.round(tel.ias * KT), cx - w * 0.26 - 6, cy);
  g.textAlign = 'left';
  g.strokeRect(cx + w * 0.26, cy - 14 * S, bx * 0.65, 28 * S);
  g.fillText(Math.round(tel.alt * FT), cx + w * 0.26 + 6, cy);
  font(13 * S);
  g.textAlign = 'right';
  g.fillText(`M ${tel.mach.toFixed(2)}`, cx - w * 0.26 - 6, cy + 30 * S);
  g.fillText(`G ${tel.g.toFixed(1)}`, cx - w * 0.26 - 6, cy + 48 * S);
  g.fillText(`α ${(tel.alpha * R2D).toFixed(1)}`, cx - w * 0.26 - 6, cy + 66 * S);
  g.textAlign = 'left';
  g.fillText(`VS ${Math.round(tel.vs * FPM / 10) * 10}`, cx + w * 0.26 + 6, cy + 30 * S);
  if (tel.agl < 760) g.fillText(`R ${Math.round(tel.agl * FT)}`, cx + w * 0.26 + 6, cy + 48 * S);
  // Heading tape
  const hd = tel.heading * R2D;
  font(13 * S); g.textAlign = 'center';
  const ty = cy - by - h * 0.14;
  for (let d = Math.floor(hd / 5) * 5 - 25; d <= hd + 25; d += 5) {
    const xx = cx + (d - hd) * ppd * 0.9;
    const len = d % 10 ? 5 : 10;
    g.beginPath(); g.moveTo(xx, ty); g.lineTo(xx, ty + len); g.stroke();
    if (!(d % 10)) g.fillText(String(((d % 360) + 360) % 360).padStart(3, '0'), xx, ty - 10 * S);
  }
  g.beginPath(); g.moveTo(cx, ty + 14); g.lineTo(cx - 6, ty + 22); g.lineTo(cx + 6, ty + 22); g.closePath(); g.stroke();
  g.restore();
}
