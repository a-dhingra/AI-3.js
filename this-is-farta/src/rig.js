// ─────────────────────────────────────────────────────────────────────────────
// One skeleton, many costumes. Faces +z. Each body is a single skinned mesh made
// with sculpt.js, so elbows, knees and bellies stretch instead of coming apart.
// Poses are plain {joint: angle} objects that get eased in, so any pose blends
// into any other.
//
//   tilt (pivot at the heels) ─ hips ─┬─ legL/legR ─ kneeL/kneeR
//                                     └─ torso ─┬─ belly · cape
//                                               ├─ head ─ jaw · maw · eyes · lids · brows
//                                               └─ armL/armR ─ elbL/elbR ─ handL/handR
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { Sculpt, sculptHand } from './sculpt.js';

const VARIANTS = { shambler: 4, jogger: 2, peg: 2, chonk: 2, hero: 1 };
const cache = new Map();
const g2 = (x, y, r) => Math.exp(-(x * x + y * y) / (r * r));          // soft round bump, for sculpting
function rng(s) { return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

function sculptBody(kind, v) {
  const S = new Sculpt(), R = rng(97 + v * 1313 + kind.length * 71), hero = kind === 'hero', fat = kind === 'chonk', run = kind === 'jogger', peg = kind === 'peg', office = kind === 'shambler';
  const skin = hero ? 0.58 : 0.34 + R() * 0.1, dark = 0.02, white = 0.85;
  const top = hero ? 0.2 : fat ? 0.72 : run ? 0.62 : peg ? 0.17 : [0.075, 0.24, 0.5, 0.12][v], pants = hero ? 0.1 : fat ? 0.2 : run ? 0.08 : [0.055, 0.12, 0.05, 0.16][v % 4];
  const ax = fat ? 0.4 : 0.29, hz = hero ? 0.02 : 0.075;                                    // zombies carry the head forward

  // ── Skeleton ───────────────────────────────────────────────────────────────
  S.joint('tilt', null, 0, 0, 0); S.joint('hips', 'tilt', 0, 0.88, 0); S.joint('torso', 'hips', 0, 0.06, 0); S.joint('belly', 'torso', 0, 0.2, 0);
  for (const [s, q] of [['L', 1], ['R', -1]]) { S.joint('arm' + s, 'torso', q * ax, 0.48, 0); S.joint('elb' + s, 'arm' + s, 0, -0.3, 0); S.joint('hand' + s, 'elb' + s, 0, -0.29, 0); S.joint('leg' + s, 'hips', q * (fat ? 0.15 : 0.12), -0.04, 0); S.joint('knee' + s, 'leg' + s, 0, -0.42, 0); }
  const H = S.joint('head', 'torso', 0, 0.62, hz); S.joint('jaw', 'head', 0, 0.15, 0.0); S.joint('maw', 'head', 0, 0.125, 0.13); S.joint('tongue', 'jaw', 0.015, -0.03, 0.19); S.joint('x', 'head', 0, 0.27, 0);
  const eye = [['L', 0.092, hero ? 0.058 : 0.06], ['R', -0.092, hero ? 0.058 : 0.079]];       // one goofy big eye
  for (const [s, x, r] of eye) { S.joint('eye' + s, 'head', x, 0.275, 0.175); S.joint('lid' + s, 'eye' + s, 0, 0, 0); S.joint('brow' + s, 'head', x, 0.29 + r, 0.215); }

  // ── Torso ──────────────────────────────────────────────────────────────────
  const f = fat ? 1.5 : 1, hunch = hero ? 0 : 1, jacket = office || fat;
  const body = (g) => [
    [jacket ? 0.77 : 0.84, 0.228 * f + g, 0.18 * f + g], [0.88, 0.222 * f + g, 0.18 * f + g, 0, fat ? 0.04 : 0], [0.99, (fat ? 0.245 : 0.185) * f + g, (fat ? 0.24 : 0.145) * f + g, 0, fat ? 0.09 : 0.01],
    [1.12, (fat ? 0.245 : 0.195) * f + g, (fat ? 0.235 : 0.15) * f + g, 0, fat ? 0.085 : 0.008], [1.25, 0.22 * f + g, 0.16 * f + g, 0, -0.012 * hunch], [1.37, 0.245 * (fat ? 1.3 : 1) + g, 0.16 * (fat ? 1.2 : 1) + g, 0, -0.035 * hunch],
    [1.46, 0.215 * (fat ? 1.25 : 1) + g, 0.135 + g, 0, -0.035 * hunch], [1.525, 0.115 + g, 0.1 + g, 0, 0.0], [1.555, 0.085, 0.08, 0, hz * 0.5]].reverse();
  const wTorso = (p) => { const h = Math.max(0, Math.min(1, (0.99 - p.y) / 0.12)), b = 0.95 * Math.exp(-(((p.y - 1.13) / 0.2) ** 4)) * (1 - h * 0.5); return [['hips', h * (1 - b)], ['torso', (1 - h) * (1 - b)], ['belly', b]]; };
  const grime = (c, p) => c * (0.82 + 0.18 * Math.sin(p.x * 31 + p.y * 17) * Math.sin(p.y * 23 - p.z * 29)) * (p.y < 0.86 ? 0.8 : 1);
  S.loft(body(0), wTorso, (p, n) => {
    const a = Math.abs(p.x);
    if (office && n.z > 0.2 && a < 0.035 + Math.max(0, p.y - 1.05) * 0.2 && p.y > 0.97) return v === 2 ? 0.13 : 0.8;                      // shirt in the open jacket
    if (run) return a > 0.115 && p.y > 1.2 ? 0.12 : grime(top, p); if (peg) return grime(top * (Math.sin(p.y * 62) > 0.2 ? 2.6 : 1), p);          // stripy jumper
    return grime(top, p);
  }, { segs: office ? 84 : 46, rows: office ? 50 : 34, ragged: hero ? 0 : 0.03, seed: v + 2, folds: 0.012, foldAt: [1.0, 1.2], line: 0.011 });
  const front = (y) => { const B = body(0); let i = 0; while (i < B.length - 2 && B[i + 1][0] > y) i++; const t = (B[i][0] - y) / (B[i][0] - B[i + 1][0]), m = (k) => (B[i][k] || 0) + ((B[i + 1][k] || 0) - (B[i][k] || 0)) * t; return { z: m(4) + m(2), r: m(1) }; };

  // ── Limbs ──────────────────────────────────────────────────────────────────
  const lostShoe = office && v === 1 ? 'R' : peg && v === 1 ? 'L' : '';
  for (const [s, q] of [['L', 1], ['R', -1]]) {
    const x = q * ax, A = S.P['arm' + s], th = fat ? 1.3 : 1, wArm = (p) => { const u = Math.max(0, Math.min(1, (p.y - 1.4) / 0.1)) * 0.45, t = S.chain('arm' + s, 'elb' + s, 1.12, 0.055)(p); return [['torso', u], [t[0][0], t[0][1] * (1 - u)], [t[1][0], t[1][1]]]; };
    S.loft([[1.44, 0.04, 0.04, x], [1.38, 0.055 * th, 0.055 * th, x], [1.25, 0.05 * th, 0.05 * th, x], [1.12, 0.044 * th, 0.046 * th, x], [1.04, 0.05 * th, 0.048 * th, x], [0.93, 0.04 * th, 0.038 * th, x], [0.84, 0.031, 0.03, x], [0.8, 0.028, 0.026, x]], wArm, (p) => skin * (hero ? 1 : 0.9 + 0.1 * Math.sin(p.y * 70)), { segs: 14, rows: 26 });
    const torn = hero || run ? 1.24 : office && ((v + (q > 0 ? 1 : 0)) % 2 === 0) ? 1.06 : 0.85;                // one sleeve has seen some things
    if (!run) {
      const sl = [[1.5, 0.045, 0.05, x - q * 0.06], [1.455, 0.082 * th, 0.088 * th, x - q * 0.015], [1.36, 0.078 * th, 0.082 * th, x], [1.24, 0.068 * th, 0.07 * th, x], [1.12, 0.063 * th, 0.066 * th, x], [1.0, 0.06 * th, 0.062 * th, x], [0.85, 0.062 * th, 0.064 * th, x]].filter((r) => r[0] > torn + 0.04); sl.push([torn, sl[sl.length - 1][1] * 1.04, sl[sl.length - 1][2] * 1.04, x]);
      S.loft(sl, wArm, (p) => (peg ? grime(top * (Math.sin(p.y * 62) > 0.2 ? 2.6 : 1), p) : grime(top, p)), { segs: 18, rows: 26, ragged: torn > 0.9 && !hero ? 0.06 : 0.008, seed: v + q + 4, folds: 0.05, foldAt: [1.12, 0.93], line: 0.01 });
      if (office && torn < 0.9) S.loft([[0.87, 0.056, 0.057, x], [0.835, 0.05, 0.051, x], [0.825, 0.045, 0.046, x]], 'elb' + s, 0.8, { segs: 14, rows: 4 });                                  // shirt cuff
    }
    if (run) { S.loft([[0.88, 0.044, 0.043, x], [0.87, 0.049, 0.048, x], [0.835, 0.047, 0.046, x], [0.825, 0.04, 0.04, x]], 'elb' + s, white, { segs: 14, rows: 6 }); S.ball(x - q * 0.03, 1.42, -0.005, 0.085, 0.08, 0.08, (p) => [['arm' + s, 0.6], ['torso', 0.4]], skin); }
    sculptHand(S, 'hand' + s, { palm: -1, thumb: -q, size: hero ? 1.35 : fat ? 1.65 : 1.5, skin, nails: hero ? 0.6 : 0.06, glove: hero ? 0.75 : null, trim: 0.35, line: 0.007, claw: hero ? 0.5 : 0.75 });

    // legs
    const L = S.P['leg' + s], lx = L.x, fw = fat ? 1.35 : 1, wLeg = (p) => { const u = Math.max(0, Math.min(1, (p.y - 0.8) / 0.1)) * 0.6, t = S.chain('leg' + s, 'knee' + s, 0.42, 0.06)(p); return [['hips', u], [t[0][0], t[0][1] * (1 - u)], [t[1][0], t[1][1]]]; };
    const bare = run || hero, hem = bare ? 0.52 : office && q > 0 && v % 2 ? 0.2 : 0.085;
    if (bare || hem > 0.1 || lostShoe === s) S.loft([[0.8, 0.07, 0.075, lx], [0.6, 0.068, 0.072, lx], [0.45, 0.052, 0.056, lx, 0.004], [0.41, 0.054, 0.06, lx, 0.008], [0.31, 0.056, 0.064, lx, -0.012], [0.17, 0.037, 0.041, lx, -0.006], [0.07, 0.036, 0.04, lx]], wLeg, skin, { segs: 14, rows: 24 });
    S.loft([[0.93, 0.1 * fw, 0.12 * fw, lx * 0.8], [0.84, 0.108 * fw, 0.125 * fw, lx], [0.62, 0.092 * fw, 0.098 * fw, lx], [0.46, 0.078 * fw, 0.085 * fw, lx], [0.4, 0.077 * fw, 0.086 * fw, lx, 0.004], [0.26, 0.072 * fw, 0.078 * fw, lx, -0.008], [0.1, 0.08 * fw, 0.086 * fw, lx]].filter((r) => r[0] > hem + 0.05).concat([[hem, bare ? 0.1 : 0.082 * fw, bare ? 0.108 : 0.088 * fw, lx]]), wLeg, (p) => grime(pants, p), { segs: 18, rows: 30, ragged: hero ? 0.01 : 0.045, seed: v * 2 + q + 5, folds: 0.045, foldAt: bare ? [] : [0.43, 0.14], line: 0.01 });
    if (!bare && q < 0) { S.block(lx, 0.43, 0.086 * fw, 0.09, 0.1, 0.016, wLeg, pants * 3 + 0.12, { line: 0.005 }); for (let i = 0; i < 4; i++) S.block(lx - 0.045 + (i % 2) * 0.09, 0.4 + Math.floor(i / 2) * 0.06, 0.094 * fw, 0.026, 0.008, 0.01, wLeg, white, { line: 0.002 }); }        // knee patch
    if (s === lostShoe) { S.ball(lx, 0.045, 0.05, 0.05, 0.042, 0.11, 'knee' + s, skin); for (let i = 0; i < 4; i++) S.ball(lx + q * (i * 0.021 - 0.03), 0.032, 0.155 - i * 0.008, 0.014 + (i === 0 ? 0.008 : 0), 0.015, 0.022, 'knee' + s, skin, { w: 8, h: 6 }); }
    else if (hero) { S.loft([[0.33, 0.075, 0.08, lx], [0.31, 0.083, 0.088, lx], [0.27, 0.078, 0.083, lx], [0.12, 0.066, 0.076, lx], [0.03, 0.068, 0.09, lx, 0.01]], 'knee' + s, 0.07, { segs: 16, rows: 16 }); S.ball(lx, 0.055, 0.075, 0.07, 0.055, 0.12, 'knee' + s, 0.07); S.block(lx, 0.015, 0.05, 0.15, 0.03, 0.29, 'knee' + s, 0.5); S.loft([[0.34, 0.07, 0.075, lx], [0.335, 0.086, 0.091, lx], [0.3, 0.086, 0.091, lx], [0.295, 0.07, 0.075, lx]], 'knee' + s, 0.6, { segs: 16, rows: 5 }); }
    else { const sh = run ? 0.75 : 0.045, so = run ? 0.1 : 0.16; S.ball(lx, 0.062, 0.045, 0.066, 0.056, 0.125, 'knee' + s, sh, { form: (d) => { if (d.y < -0.5) d.y = -0.5; if (d.z < -0.3) d.y *= 1.25; } }); S.block(lx, 0.02, 0.045, 0.135, 0.035, 0.27, 'knee' + s, so); for (let i = 0; i < 3; i++) S.block(lx, 0.112 - i * 0.011, 0.055 + i * 0.03, 0.05, 0.009, 0.012, 'knee' + s, run ? 0.05 : 0.5, { line: 0.002 });
      if (run) S.loft([[0.21, 0.043, 0.047, lx, -0.005], [0.2, 0.048, 0.052, lx, -0.005], [0.12, 0.046, 0.05, lx], [0.09, 0.045, 0.05, lx]], 'knee' + s, (p) => (p.y > 0.17 && p.y < 0.185 ? 0.1 : white), { segs: 14, rows: 12 }); }
  }
  S.ball(0, 0.86, -0.1 * f, 0.185 * f, 0.13, 0.115 * f, 'hips', jacket ? grime(top, { x: 0, y: 0.9, z: 0 }) : pants, { line: 0.01 });                       // the business end

  // ── Head ───────────────────────────────────────────────────────────────────
  const cy = H.y + 0.25, cz = hz + 0.005, wide = fat ? 1.18 : peg ? 0.95 : 1;
  S.loft([[H.y + 0.16, 0.085, 0.085, 0, hz], [H.y + 0.03, 0.074, 0.078, 0, hz * 0.85], [H.y - 0.09, 0.095, 0.09, 0, hz * 0.3]], S.chain('head', 'torso', H.y + 0.01, 0.07), skin * 0.85, { segs: 14, rows: 10 });
  S.ball(0, cy, cz, 0.235 * wide, 0.275, 0.235, 'head', (p, n) => {
    const a = Math.abs(p.x), y = p.y - H.y, z = p.z - hz; let c = skin * (z > 0 ? 1 : 0.95);
    if (!hero) c *= 1 - 0.5 * g2(a - 0.095, y - 0.235, 0.055) * (z > 0 ? 1 : 0) - 0.3 * g2(a - 0.16, y - 0.12, 0.05);                                     // eye bags, hollow cheeks
    return c;
  }, { w: 40, h: 30, form: (d) => {
    const a = Math.abs(d.x), y = d.y, F = d.z > 0 ? d.z : 0; let r = 1 + 0.05 * Math.max(0, y);
    r -= 0.13 * g2(a - 0.4, y - 0.08, 0.24) * F; r += (hero ? 0.04 : 0.1) * g2(a - 0.35, (y - 0.36) * 1.8, 0.3) * F;                    // sockets, brow ridge
    r += 0.07 * g2(a - 0.72, y + 0.12, 0.25) * (F > 0 ? 1 : 0); r -= (hero || fat ? 0 : 0.11) * g2(a - 0.62, y + 0.5, 0.28); if (y < -0.4) r -= 0.35 * F * Math.min(1, (-0.4 - y) * 3);          // cheekbones, cheeks, room for the jaw
    d.multiplyScalar(r); d.x *= 1 + 0.22 * Math.min(0, y); } });
  S.ball(0, H.y + 0.125, hz + 0.115, 0.105, 0.032, 0.098, 'maw', 0.008, { tint: 0, line: 0 });
  const chin = fat ? 1.25 : 1, jy = H.y + 0.075, jz = hz + 0.075;                          // hinged jaw with its own bottom teeth
  S.ball(0, jy, jz, 0.135 * wide, 0.085 * chin, 0.142, 'jaw', (p, n) => (n.y > 0.75 && Math.abs(p.x) < 0.1 ? 0.01 : skin * 0.95), { w: 26, h: 18, form: (d) => { if (d.y > 0.42) d.y = 0.42 + (d.y - 0.42) * 0.08; d.x *= 1 - 0.18 * Math.max(0, d.z); if (d.y < -0.3 && d.z > 0.3) d.z *= 1.08; } });
  if (fat) S.ball(0, H.y + 0.0, hz + 0.07, 0.15, 0.065, 0.11, 'head', skin * 0.9);
  const tooth = (x, y, z, w, h, b) => S.block(x, y, z, w, h, 0.018, b, hero ? 0.9 : 0.78, { line: 0.004, tint: 0.2 });
  if (hero) { tooth(0, H.y + 0.135, hz + 0.2, 0.11, 0.022, 'head'); }
  else { for (const [x, h] of [[-0.062, 0.03], [-0.02, 0.048], [0.048, 0.034]]) if (R() < 0.92) tooth(x, H.y + 0.14 - h / 2, hz + 0.207 - x * x * 6, 0.028 + R() * 0.01, h, 'head'); for (const [x, h] of [[-0.045, 0.036], [0.015, 0.026], [0.06, 0.042]]) tooth(x, jy + 0.036 + h / 2, jz + 0.118 - x * x * 7, 0.027, h, 'jaw'); }
  S.ball(0.015, H.y + 0.085, hz + 0.2, 0.034, 0.014, 0.07, 'tongue', 0.2, { line: 0.005, rot: [0.75, 0, 0] });

  for (const [s, x, r] of eye) {
    const E = S.P['eye' + s], q = Math.sign(x);
    S.ball(E.x, E.y, E.z, r, r, r * 0.82, 'eye' + s, 0.95, { tint: 0.12, line: 0.007 });
    const px = hero ? 0 : s === 'R' ? 0.012 : 0.02, py = hero ? -0.004 : s === 'R' ? 0.012 : -0.01;                                      // not quite looking at you
    S.ball(E.x + px, E.y + py, E.z + r * 0.76, r * 0.33, r * 0.33, r * 0.14, 'eye' + s, 0.004, { tint: 0, line: 0, w: 12, h: 8 }); S.ball(E.x + px + r * 0.12, E.y + py + r * 0.13, E.z + r * 0.89, r * 0.1, r * 0.1, r * 0.04, 'eye' + s, 1, { tint: 0, line: 0, w: 8, h: 6 });
    S.ball(E.x, E.y, E.z, r * 1.13, r * 1.13, r * 1.0, 'lid' + s, skin * 0.8, { line: 0.005, w: 18, h: 12, form: (d) => { if (d.y < 0.22) { d.y = 0.22; } } });
    S.ball(x, S.P['brow' + s].y, S.P['brow' + s].z + (hero ? 0.015 : 0.02), 0.062, 0.017, 0.02, 'brow' + s, hero ? 0.03 : 0.06, { line: 0.003, rot: [0, 0, hero ? q * 0.18 : -q * 0.2] });
    for (const k of [0.785, -0.785]) S.block(x, H.y + 0.275, hz + 0.215, 0.16, 0.034, 0.03, 'x', 0.008, { tint: 0, line: 0.004, rot: [0, 0, k] });
    const bitten = !hero && q > 0 && v % 2 === 0;
    S.ball(q * 0.238 * wide, H.y + 0.235, hz - 0.005, 0.035, 0.062, 0.045, 'head', skin * 0.92, { form: (d) => { if (bitten && d.y > 0.35 && d.z > -0.2) d.y = 0.35 - d.z * 0.5; } }); S.ball(q * 0.262 * wide, H.y + 0.235, hz + 0.008, 0.016, 0.035, 0.024, 'head', skin * 0.5, { line: 0, w: 8, h: 6 });
  }
  if (!peg) { const n = fat ? 1.5 : hero ? 1.05 : 1.2; S.ball(0, H.y + 0.205, hz + 0.245, 0.036 * n, 0.036 * n, 0.045 * n, 'head', skin * 1.06, { form: (d) => { if (d.y > 0) d.x *= 1 - 0.4 * d.y; } }); for (const x of [-1, 1]) S.ball(x * 0.017 * n, H.y + 0.18, hz + 0.265, 0.009 * n, 0.007, 0.009, 'head', dark, { line: 0, w: 8, h: 6 }); }
  const scar = (x, y, z, a, n) => { S.block(x, y, z, n * 0.026, 0.008, 0.01, 'head', 0.04, { rot: [0, 0, a], line: 0, tint: 0 }); for (let i = 0; i < n; i++) { const t = (i - (n - 1) / 2) * 0.026; S.block(x + Math.cos(a) * t, y + Math.sin(a) * t, z, 0.008, 0.034, 0.012, 'head', 0.04, { rot: [0, 0, a], line: 0, tint: 0 }); } };

  // ── Costumes ───────────────────────────────────────────────────────────────
  const hairCap = (c, sz, y0, form) => S.ball(0, cy + 0.012, cz - 0.012, 0.25 * wide, 0.285, 0.25, 'head', c, { w: 30, h: 20, form: (d) => { const lim = y0 - d.z * -0.35; if (d.y < lim) { const k = 0.86; d.x *= k; d.z *= k; d.y = lim - 0.02; } else if (form) form(d); }, ...sz });
  const button = (y, x = 0, c = dark) => { const F = front(y); S.ball(x, y, F.z - x * x * 1.4 + 0.004, 0.013, 0.013, 0.008, wTorso, c, { w: 8, h: 6, line: 0.003 }); };
  if (office) {
    for (const q of [-1, 1]) { S.ball(q * 0.078, 1.35, front(1.35).z - 0.008, 0.034, 0.13, 0.014, wTorso, top * 1.9 + 0.03, { rot: [-0.06, q * 0.25, -q * 0.22], line: 0.005 }); S.ball(q * 0.05, 1.505, 0.085, 0.052, 0.026, 0.022, 'torso', v === 2 ? 0.13 : 0.85, { rot: [0, q * 0.3, q * 0.5], line: 0.005 }); }       // lapels, collar
    if (v !== 2) { const tie = [0.04, 0.5, 0, 0.06][v]; S.ball(0, 1.465, 0.135, 0.026, 0.024, 0.016, 'torso', tie, { line: 0.004 }); S.loft([[1.455, 0.014, 0.008, 0, 0.135], [1.3, 0.026, 0.008, 0.008, front(1.3).z + 0.008], [1.1, 0.036, 0.009, 0.022, front(1.1).z + 0.012], [1.05, 0.034, 0.009, 0.026, front(1.05).z + 0.014], [1.015, 0.004, 0.006, 0.026, front(1.02).z + 0.014]], wTorso, (p) => (Math.sin((p.y + p.x * 0.8) * 110) > 0.3 ? tie * 0.4 + 0.3 : tie), { segs: 20, rows: 44, line: 0.004 }); }      // loosened tie
    else for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 2.5; S.ball(Math.sin(a) * 0.105, 1.5 - Math.cos(a) * 0.06, 0.05 + Math.cos(a) * 0.085, 0.015, 0.015, 0.015, 'torso', 0.9, { w: 8, h: 6, line: 0.004 }); }                                     // pearls
    button(1.0, 0.03, 0.5); button(0.93, 0.03, 0.5); S.block(-0.135, 1.32, front(1.32).z - 0.03, 0.09, 0.055, 0.014, wTorso, 0.92, { rot: [0, -0.35, 0.06], line: 0.004 }); S.block(-0.135, 1.315, front(1.32).z - 0.022, 0.06, 0.012, 0.012, wTorso, 0.05, { rot: [0, -0.35, 0.06], line: 0 });                  // HELLO my name is
    if (v === 0) { for (let i = 0; i < 9; i++) { const t = (i - 4) * 0.035; S.loft([[0.0, 0.009, 0.009], [0.09, 0.007, 0.007, 0.015], [0.15 + R() * 0.07, 0.002, 0.002, 0.03 - R() * 0.06]].reverse(), 'head', 0.03, { segs: 6, rows: 6, at: new THREE.Vector3(t, cy + 0.268 - t * t * 2.6, cz + 0.02), rot: [0, 0, -t * 5], line: 0.003 }); } for (const q of [-1, 1]) S.ball(q * 0.218, cy + 0.02, cz - 0.06, 0.035, 0.09, 0.11, 'head', 0.04); scar(0.07, cy + 0.19, cz + 0.172, 0.35, 4); }      // last few hairs
    if (v === 1) { hairCap(0.1, {}, 0.5, (d) => { d.x *= 1.03 + 0.04 * Math.sin(d.z * 20); d.z *= 1.04; }); for (const q of [-1, 1]) { const E = S.P[q > 0 ? 'eyeL' : 'eyeR']; let t = new THREE.TorusGeometry(0.083, 0.009, 6, 22); t.deleteAttribute('uv'); t = t.toNonIndexed(); t.setIndex([...Array(t.attributes.position.count).keys()]); t.translate(E.x, E.y - 0.005, E.z + 0.06); S.add(t, 'head', 0.02, { line: 0, tint: 0 }); } S.block(0, H.y + 0.275, hz + 0.247, 0.03, 0.012, 0.012, 'head', 0.9, { line: 0.003 }); }        // taped glasses
    if (v === 2) { hairCap(0.42, {}, 0.4, (d) => d.multiplyScalar(1.04 + 0.025 * Math.sin(d.x * 22))); S.ball(0, cy + 0.3, cz - 0.07, 0.11, 0.1, 0.1, 'head', 0.42); S.block(0.02, cy + 0.31, cz - 0.05, 0.34, 0.012, 0.012, 'head', 0.9, { rot: [0, 0.3, 0.5], line: 0.004 }); S.ball(0.24, H.y + 0.15, hz, 0.018, 0.018, 0.018, 'head', 0.95, { w: 8, h: 6 }); }      // bun with a pencil
    if (v === 3) { hairCap(0.03, {}, 0.46, (d) => { d.x *= 1.02; if (d.z > 0.3) d.multiplyScalar(1.1); }); S.ball(0, H.y + 0.15, hz + 0.228, 0.07, 0.016, 0.02, 'head', 0.03, { line: 0.003 }); scar(-0.13, H.y + 0.15, hz + 0.19, -0.6, 3); }           // moustache
  } else if (run) {
    S.loft([[cy + 0.165, 0.226, 0.226, 0, cz], [cy + 0.155, 0.24, 0.24, 0, cz], [cy + 0.105, 0.248, 0.25, 0, cz], [cy + 0.095, 0.235, 0.238, 0, cz]], 'head', (p) => (Math.abs(p.y - cy - 0.13) < 0.012 ? 0.1 : white), { segs: 30, rows: 10 });
    for (let i = 0; i < 26; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * 0.2; S.ball(Math.cos(a) * d, cy + 0.2 + Math.sqrt(Math.max(0, 0.045 - d * d)) * 0.5, cz + Math.sin(a) * d - 0.01, 0.055, 0.052, 0.055, 'head', v ? 0.34 : 0.04, { w: 9, h: 7, line: 0.006 }); }        // sweaty curls
    const F = front(1.22); S.block(0, 1.22, F.z - 0.002, 0.2, 0.15, 0.02, wTorso, 0.93, { line: 0.005 }); for (const x of [-0.04, 0.04]) { S.block(x, 1.21, F.z + 0.01, 0.052, 0.085, 0.014, wTorso, 0.02, { line: 0 }); S.block(x, v ? 1.228 : 1.21, F.z + 0.014, 0.02, v ? 0.022 : 0.05, 0.014, wTorso, 0.93, { line: 0 }); }                  // race number
    for (const q of [-1, 1]) S.ball(q * 0.1, 1.46, 0.0, 0.034, 0.03, 0.13, 'torso', top, { line: 0.006 });
  } else if (fat) {
    const ap = (p) => wTorso(p); for (const q of [-1, 1]) for (let i = 0; i < 3; i++) button(1.4 - i * 0.07, q * 0.07, 0.03);
    S.loft([[1.2, 0.17, 0.012, 0, 0], [1.17, 0.2, 0.014, 0, 0], [0.95, 0.24, 0.014, 0, 0], [0.74, 0.25, 0.014, 0, 0]], ap, (p) => (p.y < 0.79 || g2(p.x - 0.08, p.y - 1.0, 0.06) > 0.4 || g2(p.x + 0.1, p.y - 0.9, 0.04) > 0.4 ? 0.3 : 0.93), { segs: 40, rows: 24, at: new THREE.Vector3(0, 0, 0.36), ragged: 0.02, line: 0.007 });
    { const n = S.fx.length / 2, st = n - (40 * 25 + 2); for (let i = st; i < n; i++) { const x = S.pos[i * 3], y = S.pos[i * 3 + 1], z0 = S.pos[i * 3 + 2] - 0.36, F = front(Math.max(0.8, y)); S.pos[i * 3 + 2] = F.z - (F.r * 0.9) * (1 - Math.sqrt(Math.max(0, 1 - (x / (F.r * 1.02)) ** 2))) + 0.034 + z0 * 0.6; } }          // wrap the apron round the belly
    S.loft([[1.5, 0.13, 0.12, 0, 0.02], [1.49, 0.155, 0.145, 0, 0.03], [1.45, 0.16, 0.15, 0, 0.03], [1.44, 0.14, 0.13, 0, 0.02]], 'torso', 0.15, { segs: 20, rows: 8 }); S.ball(0.02, 1.43, 0.19, 0.04, 0.055, 0.02, 'torso', 0.15, { rot: [0, 0, 0.3] });       // neckerchief
    S.loft([[cy + 0.39, 0.15, 0.15, 0, cz - 0.02], [cy + 0.36, 0.205, 0.205, 0, cz - 0.02], [cy + 0.2, 0.19, 0.19, 0, cz - 0.01], [cy + 0.185, 0.215, 0.215, 0, cz], [cy + 0.11, 0.222, 0.222, 0, cz]], 'head', (p) => (p.y > cy + 0.2 && Math.sin(Math.atan2(p.x, p.z) * 14) > 0.6 ? 0.6 : 0.93), { segs: 42, rows: 20 });
    for (let i = 0; i < 8; i++) { const a = i * 0.785; S.ball(Math.cos(a) * 0.12, cy + 0.42, cz - 0.02 + Math.sin(a) * 0.12, 0.105, 0.085, 0.105, 'head', 0.93, { w: 12, h: 8 }); }
    for (const q of [-1, 1]) S.ball(q * 0.06, H.y + 0.155, hz + 0.245, 0.068, 0.026, 0.03, 'head', v ? 0.4 : 0.03, { rot: [0, q * 0.35, q * 0.28], line: 0.005, form: (d) => { if (d.x * q > 0.5) d.y += 0.5 * (d.x * q - 0.5) * 2; } });
  } else if (peg) {
    S.ball(0, cy + 0.05, cz - 0.012, 0.257, 0.285, 0.258, 'head', (p) => (p.y < cy + 0.14 ? 0.62 : Math.sin(Math.atan2(p.x, p.z) * 16) > 0 ? 0.4 : 0.28), { w: 36, h: 22, form: (d) => { if (d.y < 0.18) { d.y = 0.14; d.x *= 0.9; d.z *= 0.9; } else if (d.y < 0.36) { d.x *= 1.06; d.z *= 1.06; } } }); S.ball(0, cy + 0.36, cz - 0.02, 0.07, 0.065, 0.07, 'head', 0.85, { form: (d) => d.multiplyScalar(1 + 0.12 * Math.sin(d.x * 14) * Math.sin(d.y * 14)) });         // bobble hat
    S.ball(0, H.y + 0.21, hz + 0.25, 0.022, 0.05, 0.05, 'head', skin * 1.1);
    for (const q of [-1, 1]) { S.block(q * 0.032, H.y + 0.2, hz + 0.34, 0.026, 0.05, 0.24, 'head', 0.9, { rot: [0, q * 0.12, 0], line: 0.006 }); S.block(q * 0.033, H.y + 0.2, hz + 0.31, 0.034, 0.056, 0.012, 'head', 0.5, { line: 0.002 }); } S.loft([[0.036, 0.014, 0.014], [0.03, 0.02, 0.02], [-0.03, 0.02, 0.02], [-0.036, 0.014, 0.014]], 'head', 0.05, { at: new THREE.Vector3(0, H.y + 0.2, hz + 0.34), segs: 10, rows: 6, line: 0.004 });       // the all-important clothes peg
    S.loft([[1.57, 0.12, 0.115, 0, 0.035], [1.55, 0.15, 0.145, 0, 0.035], [1.49, 0.16, 0.15, 0, 0.03], [1.47, 0.13, 0.12, 0, 0.02]], 'torso', (p) => (Math.sin(Math.atan2(p.x, p.z) * 9) > 0 ? 0.75 : 0.3), { segs: 30, rows: 8 }); S.loft([[1.5, 0.045, 0.02, 0.07, 0.15], [1.35, 0.05, 0.02, 0.085, 0.17], [1.12, 0.055, 0.018, 0.09, 0.175]], wTorso, (p) => (Math.sin(p.y * 60) > 0 ? 0.75 : 0.3), { segs: 12, rows: 20, ragged: 0.03 });     // scarf
  } else {
    // Spartan-ish: colander helmet, toilet-brush crest, bath-towel cape, duct-tape belt, pot-lid shield
    S.ball(0, cy + 0.02, cz - 0.012, 0.288, 0.305, 0.288, 'head', (p, n) => { const a = Math.atan2(p.x, p.z), y = p.y - cy; return y > 0.02 && y < 0.27 && Math.sin(a * 15) > 0.35 && Math.sin(y * 78) > 0.35 ? 0.05 : 0.82; }, { w: 96, h: 60, form: (d) => { if (d.y < 0.22) { d.y = 0.2; d.x *= 0.9; d.z *= 0.9; } }, line: 0.01 });
    S.loft([[cy + 0.115, 0.28, 0.28, 0, cz - 0.01], [cy + 0.1, 0.308, 0.308, 0, cz - 0.01], [cy + 0.075, 0.308, 0.308, 0, cz - 0.01], [cy + 0.06, 0.275, 0.275, 0, cz - 0.01]], 'head', 0.6, { segs: 36, rows: 8 });
    S.block(0, cy - 0.0, cz + 0.268, 0.032, 0.21, 0.03, 'head', 0.82); for (const q of [-1, 1]) S.ball(q * 0.205, cy - 0.07, cz + 0.1, 0.035, 0.17, 0.1, 'head', 0.82, { form: (d) => { if (d.y < -0.6) d.z += 0.4; } });
    S.loft([[0, 0.028, 0.028], [-0.1, 0.028, 0.028]], 'head', 0.6, { at: new THREE.Vector3(0, cy + 0.38, cz), segs: 10, rows: 2 });
    for (let i = 0; i < 25; i++) { const a = -1.0 + i * 0.095, h = 0.15 + 0.03 * Math.sin(i * 2.1); for (const q of [-1, 0, 1]) S.loft([[h, 0.006, 0.006, q * 0.03], [h * 0.5, 0.013, 0.012, q * 0.018], [0, 0.011, 0.011, q * 0.008]], 'head', i % 2 ? 0.035 : 0.09, { segs: 6, rows: 3, at: new THREE.Vector3(0, cy + 0.02 + Math.cos(a) * 0.315, cz - 0.02 - Math.sin(a) * 0.3), rot: [-a, 0, 0], line: 0.004 }); }
    S.joint('cape', 'torso', 0, 0.54, -0.13); S.loft([[1.49, 0.2, 0.022, 0, -0.15], [1.35, 0.27, 0.026, 0, -0.2], [1.0, 0.31, 0.024, 0, -0.23], [0.62, 0.34, 0.022, 0, -0.26]], 'cape', (p) => (Math.abs(p.y - 0.72) < 0.022 || Math.abs(p.y - 0.8) < 0.012 ? 0.85 : 0.045), { segs: 40, rows: 40, ragged: 0.025, folds: 0, line: 0.009 }); for (const q of [-1, 1]) S.ball(q * 0.15, 1.475, -0.02, 0.05, 0.035, 0.12, 'torso', 0.05); S.ball(0, 1.47, 0.14, 0.035, 0.035, 0.02, 'torso', 0.85);
    S.loft([[1.0, 0.19, 0.155, 0, 0.005], [0.99, 0.21, 0.175, 0, 0.005], [0.92, 0.22, 0.185, 0, 0.003], [0.91, 0.2, 0.165, 0, 0]], S.chain('torso', 'hips', 0.95, 0.04), 0.7, { segs: 30, rows: 8 }); S.block(0, 0.955, 0.19, 0.1, 0.085, 0.025, 'hips', 0.92);
    S.ball(0.385, 1.02, 0, 0.022, 0.21, 0.21, 'elbL', (p) => 0.64 + 0.16 * Math.sin(Math.hypot(p.y - 1.02, p.z) * 80), { w: 56, h: 48 }); S.ball(0.42, 1.02, 0, 0.026, 0.034, 0.034, 'elbL', 0.05);
  }
  return S.bake();
}
const bodyFor = (kind, v) => { const k = kind + v; if (!cache.has(k)) cache.set(k, sculptBody(kind, v)); return cache.get(k); };
export function warmUp() { for (const k in VARIANTS) for (let i = 0; i < VARIANTS[k]; i++) bodyFor(k, i); }

export function makeHuman(kind = 'shambler', variant = Math.floor(Math.random() * VARIANTS[kind])) {
  const hero = kind === 'hero', { root, J, mat, skeleton } = bodyFor(kind, variant).make(), ax = J.armL.position.x;
  const scale = kind === 'chonk' ? 1.16 : hero ? 1 : 0.95 + Math.random() * 0.12; root.scale.setScalar(scale);
  const hide = (b, off) => b.scale.setScalar(off ? 0.0001 : 1), lids = hero ? 0 : 0.25; let open = 0, gape = 0, bulge = 0, blink = 1 + Math.random() * 4, ko = false;
  hide(J.x, true); hide(J.tongue, true);
  const ANG = { torso: 'x', torsoZ: ['torso', 'z'], torsoY: ['torso', 'y'], head: 'x', headZ: ['head', 'z'], headY: ['head', 'y'], armL: 'x', armR: 'x', armLz: ['armL', 'z'], armRz: ['armR', 'z'], elbL: 'x', elbR: 'x', elbLz: ['elbL', 'z'], elbRz: ['elbR', 'z'], handL: 'x', handR: 'x', handLy: ['handL', 'y'], handRy: ['handR', 'y'], legL: 'x', legR: 'x', legLz: ['legL', 'z'], legRz: ['legR', 'z'], kneeL: 'x', kneeR: 'x', cape: 'x' };
  return {
    root, J, scale, kind, variant,
    pose(p, dt, rate = 12) {
      const k = 1 - Math.exp(-rate * dt);
      for (const n in ANG) { const a = ANG[n], o = typeof a === 'string' ? J[n] : J[a[0]], ax = typeof a === 'string' ? a : a[1]; if (o) o.rotation[ax] += ((p[n] || 0) - o.rotation[ax]) * k; }
      J.hips.position.y += (0.88 + (p.hipY || 0) - J.hips.position.y) * k;
      // face: jaw eases open, lids blink and fly up in a panic, brows follow
      gape += (open - gape) * (1 - Math.exp(-18 * dt)); J.jaw.rotation.x = 0.02 + gape * 0.42; J.maw.scale.y = 1 + gape * 1.7; J.maw.position.y = 0.125 - gape * 0.035;
      if ((blink -= dt) < -0.14) blink = 1.5 + Math.random() * 4;
      for (const [s, q] of [['L', 1], ['R', -1]]) { J['lid' + s].rotation.x = blink < 0 && !bulge ? 1.15 : lids * (s === 'L' ? 1.5 : 0.6) - Math.min(1, bulge) * 1.0; if (!ko) J['eye' + s].scale.setScalar(1 + bulge * 0.17); J['brow' + s].position.y = 0.275 + (s === 'L' ? 0.07 : hero ? 0.07 : 0.088) + bulge * 0.026; J['brow' + s].rotation.z = -q * bulge * 0.3; }
    },
    mouth(v) { open = Math.max(0, Math.min(1.1, (v - 1) / 2.2)); },
    tongue(on) { hide(J.tongue, !on); },
    inflate(u) { J.belly.scale.set(1 + u * (kind === 'chonk' ? 0.8 : 1.5), 1 + u * 0.55, 1 + u * (kind === 'chonk' ? 0.8 : 1.9)); J.armL.position.x = ax + u * 0.17; J.armR.position.x = -J.armL.position.x; },
    xEyes(on) { ko = on; hide(J.x, !on); for (const s of 'LR') hide(J['eye' + s], on); },
    bulge(k) { bulge = k; },
    tint(color, k) { mat.userData.u.uT.value.copy(color); mat.userData.u.uK.value = Math.min(1, k * 1.3); },
    dispose() { mat.dispose(); skeleton.dispose(); root.removeFromParent(); },
  };
}

// Poses shared by the hero in cinematics and the rear-view gag.
export const POSE = {
  stand: { armL: 0.1, armR: 0.1, armLz: 0.25, armRz: -0.25, elbL: -0.3, elbR: -0.3 },
  fart: { torso: 0.95, head: -0.5, hipY: -0.14, legL: -0.75, legR: -0.75, kneeL: 0.85, kneeR: 0.85, legLz: 0.18, legRz: -0.18, armL: -0.9, armR: -0.9, elbL: -0.3, elbR: -0.3, cape: 1.5 },
  wind: { torso: -0.12, legR: -1.7, kneeR: 2.0, legL: 0, armL: -0.9, armR: 0.7, armLz: 0.8, armRz: -0.8, elbL: -1.2, elbR: -1, cape: 0.5 },
  kick: { torso: -0.62, head: 0.45, legR: -1.75, kneeR: 0.05, legL: 0.12, armL: -0.6, armR: 0.9, armLz: 1.1, armRz: -1.1, elbL: -0.6, elbR: -0.5, cape: 1.1 },
  hero: { torso: -0.08, armL: 0, armR: 0, armLz: 0.75, armRz: -0.75, elbL: -1.1, elbR: -1.1, elbLz: -0.9, elbRz: 0.9, legLz: 0.2, legRz: -0.2, cape: 0.35 },
};
