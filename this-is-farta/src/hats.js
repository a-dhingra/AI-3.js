// ─────────────────────────────────────────────────────────────────────────────
// Hats: some zombies wear one, it pops off when they're gassed, you collect it.
// Your favourite goes on the hero for the kick. Each hat is a tiny sculpt with
// its origin on the crown of the head, +y up, +z forward. Add one by adding an
// entry; the hat rack in the menu picks it up automatically.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { Sculpt } from './sculpt.js';

const at = (x, y, z) => new THREE.Vector3(x, y, z);
const around = (p) => Math.atan2(p.x, p.z);

export const HATS = {
  cone: { name: 'Traffic Cone', build(S) {
    S.loft([[0.46, 0.012, 0.012], [0.42, 0.03, 0.03], [0.03, 0.155, 0.155], [0.0, 0.16, 0.16]], 'h', (p) => ((p.y > 0.13 && p.y < 0.19) || (p.y > 0.27 && p.y < 0.32) ? 0.93 : 0.45), { segs: 20, rows: 18 });
    S.block(0, -0.01, 0, 0.36, 0.035, 0.36, 'h', 0.12);
  } },
  party: { name: 'Party Hat', build(S) {
    S.loft([[0.34, 0.008, 0.008], [0.0, 0.115, 0.115]], 'h', (p) => (Math.sin(around(p) * 3 + p.y * 34) > 0 ? 0.92 : 0.3), { segs: 22, rows: 16 });
    S.ball(0, 0.35, 0, 0.05, 0.05, 0.05, 'h', 0.95, { form: (d) => d.multiplyScalar(1 + 0.18 * Math.sin(d.x * 9) * Math.sin(d.y * 9 + d.z * 5)) });
  } },
  tophat: { name: 'Top Hat', build(S) {
    S.loft([[0.31, 0.13, 0.13], [0.3, 0.135, 0.135], [0.06, 0.12, 0.12], [0.03, 0.13, 0.13], [0.022, 0.25, 0.25], [0.0, 0.255, 0.255]], 'h', (p) => (p.y > 0.035 && p.y < 0.08 ? 0.55 : 0.07), { segs: 26, rows: 22 });
    S.block(0.12, 0.06, 0.03, 0.03, 0.06, 0.02, 'h', 0.9, { rot: [0, 1.2, 0] });            // a playing card tucked in the band
  } },
  bucket: { name: 'Bucket', build(S) {
    S.loft([[0.26, 0.15, 0.15], [0.25, 0.16, 0.16], [0.02, 0.2, 0.2], [0.0, 0.215, 0.215], [-0.03, 0.2, 0.2]], 'h', (p) => (Math.abs(p.y - 0.13) < 0.01 || Math.abs(p.y - 0.2) < 0.008 ? 0.45 : 0.72), { segs: 22, rows: 18 });
    const t = new THREE.TorusGeometry(0.212, 0.009, 5, 24, Math.PI); t.deleteAttribute('uv'); t.rotateZ(Math.PI); S.add(t, 'h', 0.3, { line: 0.004 });      // handle hangs down like a chin strap
  } },
  pan: { name: 'Saucepan', build(S) {
    S.loft([[0.13, 0.19, 0.19], [0.12, 0.2, 0.2], [0.0, 0.205, 0.205], [-0.01, 0.215, 0.215], [-0.025, 0.2, 0.2]], 'h', (p) => 0.45 + 0.12 * Math.sin(around(p) * 2), { segs: 24, rows: 14 });
    S.block(0, 0.035, -0.37, 0.05, 0.03, 0.34, 'h', 0.1, { rot: [-0.12, 0, 0] });
  } },
  cap: { name: 'Flat Cap', build(S) {
    S.ball(0, 0.03, -0.01, 0.23, 0.11, 0.245, 'h', (p) => (Math.sin(p.x * 90) * Math.sin(p.z * 90) > 0 ? 0.42 : 0.34), { w: 26, h: 14, form: (d) => { if (d.y < -0.25) d.y = -0.25; d.z += 0.12 * Math.max(0, d.y); } });
    S.ball(0, 0.0, 0.2, 0.18, 0.016, 0.12, 'h', 0.28, { rot: [0.15, 0, 0] }); S.ball(0, 0.135, 0.02, 0.02, 0.012, 0.02, 'h', 0.28);
  } },
  cowboy: { name: 'Cowboy Hat', build(S) {
    S.loft([[0.2, 0.1, 0.13], [0.19, 0.13, 0.155], [0.06, 0.15, 0.17], [0.0, 0.155, 0.175]], 'h', (p) => (p.y > 0.015 && p.y < 0.05 ? 0.15 : 0.6), { segs: 24, rows: 16 });
    S.ball(0, 0.0, 0, 0.4, 0.025, 0.42, 'h', 0.55, { w: 32, h: 8, form: (d) => { d.y += Math.max(0, Math.abs(d.x) - 0.55) * 9; } });
  } },
  crown: { name: 'Paper Crown', build(S) {
    S.loft([[0.1, 0.18, 0.18], [0.0, 0.19, 0.19]], 'h', 0.88, { segs: 28, rows: 4 });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; S.loft([[0.1, 0.004, 0.004], [0.0, 0.055, 0.012]], 'h', 0.88, { segs: 8, rows: 4, at: at(Math.sin(a) * 0.183, 0.1, Math.cos(a) * 0.183), rot: [0, a, 0] }); S.ball(Math.sin(a) * 0.19, 0.05, Math.cos(a) * 0.19, 0.016, 0.016, 0.01, 'h', i % 2 ? 0.2 : 0.6, { rot: [0, a, 0], line: 0.003 }); }
  } },
  propeller: { name: 'Propeller Beanie', spin: true, build(S) {
    S.joint('p', 'h', 0, 0.225, 0);
    S.ball(0, 0, 0, 0.225, 0.17, 0.235, 'h', (p) => (Math.floor((around(p) + Math.PI) / (Math.PI / 3)) % 2 ? 0.85 : 0.3), { w: 30, h: 16, form: (d) => { if (d.y < 0) d.y = 0; } });
    S.block(0, 0.19, 0, 0.022, 0.06, 0.022, 'h', 0.1); S.ball(0, 0.225, 0, 0.025, 0.02, 0.025, 'p', 0.1);
    for (const q of [-1, 1]) S.block(q * 0.13, 0.225, 0, 0.23, 0.012, 0.055, 'p', 0.92, { rot: [q * 0.35, 0, 0] });
  } },
  cosy: { name: 'Tea Cosy', build(S) {
    S.ball(0, -0.02, 0, 0.225, 0.25, 0.225, 'h', (p) => (Math.sin(p.y * 70) > 0 ? 0.8 : 0.58), { w: 28, h: 18, form: (d) => { if (d.y < 0) d.y = 0; d.multiplyScalar(1 + 0.03 * Math.sin(d.x * 30)); } });
    S.ball(0, 0.25, 0, 0.06, 0.06, 0.06, 'h', 0.9, { form: (d) => d.multiplyScalar(1 + 0.2 * Math.sin(d.x * 11) * Math.sin(d.z * 11)) });
    S.ball(0.2, 0.06, 0.07, 0.05, 0.04, 0.02, 'h', 0.1, { rot: [0, 1.2, 0], line: 0 });                   // the spout hole. It's still a tea cosy.
  } },
  duck: { name: 'Rubber Duck', build(S) {
    S.ball(0, 0.08, 0, 0.13, 0.1, 0.165, 'h', 0.9, { form: (d) => { if (d.y < -0.55) d.y = -0.55; if (d.z < -0.6) d.y += 0.3 * (-0.6 - d.z); } });
    S.ball(0, 0.235, 0.075, 0.085, 0.08, 0.08, 'h', 0.9); S.block(0, 0.22, 0.165, 0.075, 0.026, 0.075, 'h', 0.3, { line: 0.004 });
    for (const q of [-1, 1]) S.ball(q * 0.042, 0.26, 0.14, 0.014, 0.016, 0.01, 'h', 0.02, { line: 0, tint: 0 });
  } },
  lamp: { name: 'Lampshade', build(S) {
    S.loft([[0.3, 0.11, 0.11], [0.29, 0.115, 0.115], [0.01, 0.23, 0.23], [0.0, 0.235, 0.235]], 'h', (p) => (p.y < 0.03 || p.y > 0.28 ? 0.4 : 0.86), { segs: 26, rows: 14 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; S.ball(Math.sin(a) * 0.235, -0.035, Math.cos(a) * 0.235, 0.014, 0.03, 0.014, 'h', 0.4, { w: 8, h: 6, line: 0.003 }); }
  } },
};
export const HAT_IDS = Object.keys(HATS);

const baked = new Map();
// A fresh, independent hat. `spin` is the propeller (or null). dispose() when done with it.
export function makeHat(id) {
  if (!baked.has(id)) { const S = new Sculpt(); S.joint('h', null, 0, 0, 0); HATS[id].build(S); baked.set(id, S.bake()); }
  const { root, J, mat, skeleton } = baked.get(id).make(0.8);
  for (const m of root.children) if (m.boundingSphere) m.boundingSphere.center.set(0, 0.15, 0);
  return { id, root, spin: J.p || null, dispose() { mat.dispose(); skeleton.dispose(); root.removeFromParent(); } };
}
