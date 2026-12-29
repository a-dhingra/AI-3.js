// River chart: the next 100 metres seen from above, turned so downstream is up.
import { clamp } from './util.js';
const COL = { ganga: ['#8f927c', '#1f6f66'], colorado: ['#9c6a48', '#3f6152'], congo: ['#33512f', '#5b4a31'] };
export class Chart {
  constructor(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); }
  draw(river, raft, guide) {
    const cv = this.cv, R = 180, D = R * 2; if (cv.width !== D) cv.width = cv.height = D; const g = this.g, [land, water] = COL[river.cfg.id], k = river.cfg.id === 'congo' ? 2.15 : 2.7, th = river.at(river.th, raft.s), c = Math.cos(th), s = Math.sin(th), cx = R, cy = R * 1.42, o = {};
    const at = (S, n) => { river.toWorld(clamp(S, -150, river.s1 - 5), n, o); const x = o.x - raft.p.x, z = o.z - raft.p.z; return [cx + (-x * s + z * c) * k, cy - (x * c + z * s) * k]; }, a = raft.s - 62, b = raft.s + 104;
    g.clearRect(0, 0, D, D); g.save(); g.beginPath(); g.arc(R, R, R - 5, 0, 7); g.clip(); g.fillStyle = land; g.fillRect(0, 0, D, D);
    g.beginPath(); for (let S = a; S <= b; S += 4) g.lineTo(...at(S, -river.bank(-1, S))); for (let S = b; S >= a; S -= 4) g.lineTo(...at(S, river.bank(1, S))); g.closePath(); g.fillStyle = water; g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.stroke(); g.clip();
    for (let S = a; S < b; S += 4) { const w = river.at(river.E, S); if (w < .12) continue; const L = at(S, -river.bank(-1, S) * .8), Q = at(S, river.bank(1, S) * .8); g.strokeStyle = `rgba(255,255,255,${Math.min(.62, w * .3)})`; g.lineWidth = 2.2 + w; g.beginPath(); g.moveTo(...L); g.quadraticCurveTo(...at(S + 4.5, river.at(river.line, S)), ...Q); g.stroke(); }
    if (guide) { g.strokeStyle = '#f5b417'; g.lineWidth = 4; g.setLineDash([11, 9]); g.beginPath(); for (let S = raft.s + 5; S <= b; S += 5) g.lineTo(...at(S, river.at(river.line, S))); g.stroke(); g.setLineDash([]); }
    for (const q of river.rocks) if (!q.sub && q.s > a && q.s < b) { g.fillStyle = '#15191a'; g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 1.5; g.beginPath(); g.arc(...at(q.s, q.n), Math.max(4, q.r * k * .9), 0, 7); g.fill(); g.stroke(); }
    for (const h of river.holes) if (h.s > a && h.s < b) { g.strokeStyle = '#ff6a3d'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(...at(h.s, h.n - h.w * .8)); g.quadraticCurveTo(...at(h.s + 5, h.n), ...at(h.s, h.n + h.w * .8)); g.stroke(); g.lineCap = 'butt'; }
    g.restore(); g.save(); g.translate(cx, cy); const f = raft.fwd; g.rotate(Math.atan2(-f.x * s + f.z * c, f.x * c + f.z * s)); g.fillStyle = raft.mode === 'raft' ? '#fff' : '#f5b417'; g.strokeStyle = '#0b1512'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -17); g.lineTo(11, 13); g.lineTo(0, 7); g.lineTo(-11, 13); g.closePath(); g.stroke(); g.fill(); g.restore();
    g.strokeStyle = 'rgba(244,246,242,.75)'; g.lineWidth = 4; g.beginPath(); g.arc(R, R, R - 4, 0, 7); g.stroke();
  }
}
// Touch: a stick under the left thumb paddles and turns; dragging anywhere else looks around; buttons lean and climb.
export function touchControls(root, ctl) {
  const st = root.querySelector('#stick'), nub = st.firstElementChild; let id = null;
  const move = e => { const r = st.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } nub.style.transform = `translate(${x * R * .6}px,${y * R * .6}px)`; ctl.f = y < -.32 ? 1 : y > .4 ? -1 : 0; ctl.turn = x > .38 ? 1 : x < -.38 ? -1 : 0; };
  const end = e => { if (e.pointerId !== id) return; id = null; ctl.f = ctl.turn = 0; nub.style.transform = ''; };
  st.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; st.setPointerCapture(id); move(e); e.preventDefault(); }); st.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); }); st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
  for (const b of root.querySelectorAll('[data-hold]')) { const [k, v] = b.dataset.hold.split(':'), on = e => { ctl[k] = +v; b.setPointerCapture(e.pointerId); e.preventDefault(); }, off = () => { ctl[k] = 0; }; b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); }
  ctl.clear = () => { id = null; ctl.f = ctl.turn = ctl.lean = ctl.act = 0; nub.style.transform = ''; };
}
