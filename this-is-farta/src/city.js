// ─────────────────────────────────────────────────────────────────────────────
// The city: 5×5 blocks of ruined, strictly grey buildings around a plaza with a
// suspiciously deep well. Static geometry is merged into a handful of draws.
//
//   city.resolve(pos, r)      push a circle out of walls and props
//   city.flow(x, z)           rebuild the walk-to-player field (BFS on a grid)
//   city.steer(x, z)          direction to walk from here to reach the player
//   city.clear(ax, az, bx, bz) line of sight on the grid
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PITCH = 36, HALF = 12, EDGE = 93, PIT_R = 3.2;
const N = 2;

function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Collects geometry, bakes a grey shade into vertex colours, merges at the end.
class Bag {
  constructor(uv = false) { this.list = []; this.uv = uv; }
  add(geo, x, y, z, shade = 0.5, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz)));
    if (!this.uv) g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(shade), 3));
    this.list.push(g); return g;
  }
  mesh(mat) { const m = new THREE.Mesh(mergeGeometries(this.list), mat); m.castShadow = m.receiveShadow = true; this.list = []; return m; }
}
const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 10), ROCK = new THREE.DodecahedronGeometry(1, 0), PLANE = new THREE.PlaneGeometry(1, 1);

const SIGNS = [
  ['BEAN THERE', 'ate that'], ['LETTUCE EAT', 'salads (expired)'], ['TOOT & SONS', 'tuba repair'], ['HOLD IT IN', 'savings bank'],
  ['S.B.D. SECURITY', 'silent but deadly'], ['CABBAGE CABIN', 'all you can stomach'], ['WIND FARM', 'shop'], ['THE CHEESE IS FINE', 'stop asking'],
  ['PULL MY FINGER', 'hardware store'], ['BUM NOTE', 'music lessons'], ['NO. 2 PENCILS', 'and stationery'], ['RUMBLY TUMMY', 'diner'],
  ['WELL, WELL, WELL', 'please do not fall in'], ['KEEP CALM', 'and let it rip'], ['BRAINS 50% OFF', 'zombies welcome'], ['FRESH AIR', 'SOLD OUT'],
];

export function buildCity(scene) {
  const R = rng(300);
  const boxes = [], circles = [];       // colliders: {x0,x1,z0,z1} and {x,z,r}
  const walls = new Bag(true), props = new Bag(), walk = new Bag(true), signs = new Bag(true), lines = new Bag();
  const curb = [];                      // spots along pavements, good for containers
  const group = new THREE.Group(); scene.add(group);

  // ── Textures ───────────────────────────────────────────────────────────────
  const facade = canvasTex(768, 1024, (c, W, H) => {
    c.fillStyle = '#b5b5b5'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 9000; i++) { const v = 130 + R() * 80; c.fillStyle = `rgba(${v},${v},${v},.35)`; c.fillRect(R() * W, R() * H, 2 + R() * 14, 2 + R() * 5); }
    const cw = W / 3, ch = H / 4;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) {
      const x = i * cw + cw * 0.22, y = j * ch + ch * 0.18, w = cw * 0.56, h = ch * 0.6, k = R();
      c.fillStyle = '#8a8a8a'; c.fillRect(x - 12, y - 12, w + 24, h + 28);
      c.fillStyle = '#1b1b1b'; c.fillRect(x, y, w, h);
      if (k < 0.45) { c.fillStyle = '#5d5d5d'; for (let s = 0; s < 4; s++) { c.beginPath(); const px = x + R() * w; c.moveTo(px - 26, y + (s % 2) * h); c.lineTo(px + 26, y + (s % 2) * h); c.lineTo(px + (R() - 0.5) * 50, y + h * (0.3 + R() * 0.4)); c.fill(); } }
      else if (k < 0.7) { c.fillStyle = '#9b9b9b'; for (let s = 0; s < 3; s++) { c.save(); c.translate(x + w / 2, y + h * (0.2 + s * 0.3)); c.rotate((R() - 0.5) * 0.4); c.fillRect(-w * 0.6, -14, w * 1.2, 28); c.restore(); } }
      else { c.strokeStyle = '#777'; c.lineWidth = 8; c.strokeRect(x, y, w, h); c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.stroke(); }
      const gr = c.createLinearGradient(0, y + h, 0, y + h + 90); gr.addColorStop(0, 'rgba(40,40,40,.5)'); gr.addColorStop(1, 'rgba(40,40,40,0)'); c.fillStyle = gr; c.fillRect(x, y + h + 14, w, 80);
    }
  });
  const rough = (base, spread, cracks) => canvasTex(512, 512, (c, W, H) => {
    c.fillStyle = `rgb(${base},${base},${base})`; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 12000; i++) { const v = base + (R() - 0.5) * spread; c.fillStyle = `rgba(${v},${v},${v},.5)`; c.fillRect(R() * W, R() * H, 1 + R() * 4, 1 + R() * 4); }
    c.strokeStyle = 'rgba(20,20,20,.55)';
    for (let i = 0; i < cracks; i++) { let x = R() * W, y = R() * H; c.lineWidth = 1 + R() * 2.5; c.beginPath(); c.moveTo(x, y); for (let s = 0; s < 9; s++) { x += (R() - 0.5) * 70; y += (R() - 0.5) * 70; c.lineTo(x, y); } c.stroke(); }
  });
  const signTex = canvasTex(1024, 1024, (c) => {
    SIGNS.forEach(([a, b], i) => {
      const x = (i % 2) * 512, y = Math.floor(i / 2) * 128, dark = i % 3 === 0;
      c.fillStyle = dark ? '#2a2a2a' : '#dcdcdc'; c.fillRect(x + 3, y + 3, 506, 122);
      c.strokeStyle = dark ? '#bbb' : '#444'; c.lineWidth = 6; c.strokeRect(x + 10, y + 10, 492, 108);
      c.fillStyle = dark ? '#eee' : '#1c1c1c'; c.textAlign = 'center';
      let s = 62; c.font = `${s}px Bangers, Impact, sans-serif`; while (c.measureText(a).width > 450) c.font = `${--s}px Bangers, Impact, sans-serif`;
      c.fillText(a, x + 256, y + 70); c.font = '28px Bangers, Impact, sans-serif'; c.fillText(b, x + 256, y + 104);
      for (let k = 0; k < 60; k++) { c.fillStyle = `rgba(90,90,90,${R() * 0.4})`; c.fillRect(x + R() * 512, y + R() * 128, R() * 22, R() * 5); }
    });
  }, false);

  // ── Helpers ────────────────────────────────────────────────────────────────
  function wallBox(x, z, w, d, h, shade) {
    const g = walls.add(BOX, x, h / 2, z, shade, 0, 0, 0, w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.01, 0.01);
      else uv.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i)) / 10, p.getY(i) / 12.8 + 0.02);
    }
  }
  function sign(i, x, y, z, ry, w) {
    const g = signs.add(PLANE, x, y, z, 1, 0, ry, 0, w, w / 4, 1), uv = g.attributes.uv;
    const u0 = (i % 2) * 0.5, v0 = 1 - (Math.floor(i / 2) + 1) / 8;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * 0.5, v0 + uv.getY(k) / 8);
    props.add(BOX, x - Math.sin(ry) * 0.06, y, z - Math.cos(ry) * 0.06, 0.2, 0, ry, 0, w + 0.15, w / 4 + 0.15, 0.1);
  }
  function rubble(x, z, r, n, solid = true) {
    for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r, s = (0.15 + R() * 0.5) * (1.3 - d / r); props.add(ROCK, x + Math.cos(a) * d, s * 0.35, z + Math.sin(a) * d, 0.25 + R() * 0.35, R() * 3, R() * 3, 0, s, s * 0.8, s); }
    if (solid) circles.push({ x, z, r: r * 0.65 });
  }

  // ── Blocks ─────────────────────────────────────────────────────────────────
  let signNo = 0;
  for (let bx = -N; bx <= N; bx++) for (let bz = -N; bz <= N; bz++) {
    const cx = bx * PITCH, cz = bz * PITCH;
    { const g = walk.add(BOX, cx, 0, cz, 0.75, 0, 0, 0, HALF * 2, 0.3, HALF * 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 6, p.getZ(i) / 6); }
    for (let s = -8; s <= 8; s += 8) curb.push([cx + s, cz + 11, 0], [cx + s, cz - 11, Math.PI], [cx + 11, cz + s, Math.PI / 2], [cx - 11, cz + s, -Math.PI / 2]);
    if (bx === 0 && bz === 0) { plaza(); continue; }
    if ((bx === 1 && bz === -1) || (bx === -1 && bz === 1)) { park(cx, cz); continue; }
    for (const [lx, lz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
      const x = cx + lx, z = cz + lz, shade = 0.42 + R() * 0.5, h = 7 + R() * R() * 34, dead = R() < 0.16;
      const hx = R() < 0.5 ? -1 : 1, hz = R() < 0.5 ? -1 : 1;          // the corner the meteor / giant / whatever took out
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const bite = Math.max(0, i * hx + j * hz) * (2 + R() * 5) + R() * 1.6;
        const hh = dead ? 0.8 + R() * 3.2 : Math.max(3.8, h - bite);
        wallBox(x + i * 3.333, z + j * 3.333, 3.34, 3.34, hh, shade);
        if (R() < 0.35) props.add(BOX, x + i * 3.3 + R() - 0.5, hh + 0.5, z + j * 3.3 + R() - 0.5, 0.15, R() * 0.5, 0, R() * 0.5, 0.06, 1 + R() * 2, 0.06);
      }
      boxes.push({ x0: x - 5, x1: x + 5, z0: z - 5, z1: z + 5 });
      if (dead) continue;
      // shop fronts on the two street-facing sides
      for (const [dx, dz] of [[Math.sign(lx), 0], [0, Math.sign(lz)]]) {
        const ry = Math.atan2(dx, dz), ox = dx * 5, oz = dz * 5, cosr = Math.abs(dz), sinr = Math.abs(dx);
        props.add(BOX, x + ox, 1.5, z + oz, 0.1, 0, 0, 0, cosr * 7 + sinr * 0.16, 2.6, sinr * 7 + cosr * 0.16);
        props.add(BOX, x + ox, 1.45, z + oz, 0.5, 0, 0, 0, cosr * 0.2 + sinr * 0.24, 2.7, sinr * 0.2 + cosr * 0.24);
        props.add(BOX, x + dx * 5.6, 2.95, z + dz * 5.6, 0.3 + R() * 0.4, sinr ? 0 : 0.35 * dz, 0, sinr ? -0.35 * dx : 0, cosr * 7.4 + sinr * 1.4, 0.08, sinr * 7.4 + cosr * 1.4);
        if (R() < 0.75) sign(signNo++ % 12, x + dx * 5.2, 3.95, z + dz * 5.2, ry, 5.4);
        if (R() < 0.5) rubble(x + dx * 5.6 + dz * (R() - 0.5) * 8, z + dz * 5.6 + dx * (R() - 0.5) * 8, 1, 7);
      }
    }
  }

  function plaza() {
    const pitMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const hole = new THREE.Mesh(new THREE.CircleGeometry(PIT_R, 40).rotateX(-Math.PI / 2), pitMat); hole.position.y = 0.17; group.add(hole);
    for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283; props.add(BOX, Math.cos(a) * (PIT_R + 0.25), 0.3, Math.sin(a) * (PIT_R + 0.25), 0.5 + R() * 0.3, 0, -a, 0, 0.6, 0.35 + R() * 0.2, 0.92); }
    circles.push({ x: 0, z: 0, r: PIT_R + 0.5 });
    for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) deadTree(x, z);
    post(5.5, -5.5, 12, 4, 0.35); post(-7.5, 4, 13, 5, 0.7);
  }
  function post(x, z, i, w, ry) { props.add(CYL, x, 1.4, z, 0.25, 0, 0, 0, 0.08, 2.8, 0.08); sign(i, x + Math.sin(ry) * 0.2, 2.8, z + Math.cos(ry) * 0.2, ry, w); circles.push({ x, z, r: 0.25 }); }
  function deadTree(x, z) {
    props.add(CYL, x, 1.5, z, 0.2, 0, 0, 0.06, 0.16, 3, 0.16);
    for (let i = 0; i < 6; i++) { const a = i * 1.1 + R(); props.add(CYL, x + Math.cos(a) * 0.6, 2.5 + R() * 1.2, z + Math.sin(a) * 0.6, 0.18, 0, -a, -0.9, 0.05, 1.6, 0.05); }
    circles.push({ x, z, r: 0.4 });
  }
  function park(cx, cz) {
    for (let i = 0; i < 7; i++) deadTree(cx - 8 + R() * 16, cz - 8 + R() * 16);
    for (let i = 0; i < 3; i++) { const x = cx - 6 + i * 6, z = cz + (R() - 0.5) * 8; props.add(BOX, x, 0.6, z, 0.4, 0, 0, 0, 1.8, 0.08, 0.5); props.add(BOX, x, 0.9, z - 0.25, 0.4, -0.2, 0, 0, 1.8, 0.4, 0.06); props.add(BOX, x, 0.35, z, 0.2, 0, 0, 0, 1.5, 0.4, 0.3); circles.push({ x, z, r: 0.8 }); }
    post(cx + 9, cz + 9, cx > 0 ? 14 : 15, 4, 0.8); rubble(cx, cz, 2.2, 22);
  }

  // ── Street furniture ───────────────────────────────────────────────────────
  function car(x, z, ry, shade) {
    const roll = R() < 0.18 ? Math.PI : (R() - 0.5) * 0.1, M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, roll));
    const part = (geo, px, py, pz, sx, sy, sz, s, rz = 0) => { const v = new THREE.Vector3(px, py - 0.75, pz).applyMatrix4(M); props.add(geo, v.x + x, v.y + 0.75, v.z + z, s, 0, ry, roll + rz, sx, sy, sz); };
    part(BOX, 0, 0.62, 0, 1.8, 0.55, 4.1, shade); part(BOX, 0, 1.12, -0.2, 1.55, 0.55, 2, shade * 0.9); part(BOX, 0, 1.14, -0.2, 1.6, 0.4, 1.8, 0.08);
    part(BOX, 0, 0.5, 2.05, 1.7, 0.2, 0.15, 0.6); part(BOX, 0, 0.5, -2.05, 1.7, 0.2, 0.15, 0.6);
    for (const sx of [-0.85, 0.85]) for (const sz of [-1.3, 1.3]) if (R() < 0.8) part(CYL, sx, 0.34, sz, 0.34, 0.24, 0.34, 0.08, Math.PI / 2);
    const s = Math.sin(ry), c = Math.cos(ry); for (const k of [-1.1, 0, 1.1]) circles.push({ x: x + s * k, z: z + c * k, r: 1.02 });
  }
  for (let i = -N - 1; i <= N; i++) for (let j = -N; j <= N; j++) for (const flip of [0, 1]) {
    // one stretch of street: centre line at (i+.5)·PITCH, running past block j
    const s = (i + 0.5) * PITCH, along = j * PITCH, at = (a, b) => (flip ? [along + b, s + a] : [s + a, along + b]);
    for (let k = -11; k <= 11; k += 3.6) { const [x, z] = at(0, k); lines.add(BOX, x, 0.012, z, 0.62, 0, 0, 0, flip ? 1.8 : 0.18, 0.02, flip ? 0.18 : 1.8); }
    if (R() < 0.75) { const [x, z] = at(R() < 0.5 ? -4 : 4, (R() - 0.5) * 16); car(x, z, (flip ? Math.PI / 2 : 0) + (R() - 0.5) * 0.7, 0.3 + R() * 0.5); }
    if (R() < 0.35) { const [x, z] = at((R() - 0.5) * 5, (R() - 0.5) * 18); rubble(x, z, 1.5, 14); }
    { const [x, z] = at(6.6, (R() - 0.5) * 12); const lean = (R() - 0.5) * 0.5; props.add(CYL, x + Math.sin(-lean) * 2.6, 2.6, z, 0.2, 0, 0, lean, 0.07, 5.3, 0.07); props.add(BOX, x - Math.sin(lean) * 5.2, 5.2, z, 0.3, 0, 0, lean, 1.1, 0.12, 0.3); circles.push({ x, z, r: 0.25 }); }
    if (R() < 0.5) { const [x, z] = at(-6.8, (R() - 0.5) * 14); for (let t = 0; t < 3; t++) props.add(new THREE.TorusGeometry(0.34, 0.14, 6, 12), x, 0.3 + t * 0.26, z, 0.12, Math.PI / 2, 0, 0); circles.push({ x, z, r: 0.5 }); }
  }

  // ── Small stuff: the litter that makes a street look lived in, then left ───
  const cone = new THREE.ConeGeometry(1, 1, 4), can = new THREE.CylinderGeometry(1, 1, 1, 8);
  for (let i = 0; i < 520; i++) {
    const x = (R() - 0.5) * 172, z = (R() - 0.5) * 172; if (boxes.some((b) => x > b.x0 - 0.1 && x < b.x1 + 0.1 && z > b.z0 - 0.1 && z < b.z1 + 0.1) || Math.hypot(x, z) < 4.2) continue;
    const a = Math.abs(x - Math.round(x / PITCH) * PITCH), b = Math.abs(z - Math.round(z / PITCH) * PITCH), y = a < HALF && b < HALF ? 0.15 : 0, k = R();
    if (k < 0.34) props.add(BOX, x, y + 0.012, z, 0.55 + R() * 0.35, (R() - 0.5) * 0.12, R() * 6, (R() - 0.5) * 0.12, 0.3, 0.008, 0.4);                                  // old newspaper
    else if (k < 0.68) for (let j = 0; j < 6; j++) { const h = 0.16 + R() * 0.3; props.add(cone, x + (R() - 0.5) * 0.22, y + h * 0.45, z + (R() - 0.5) * 0.22, 0.16 + R() * 0.14, (R() - 0.5) * 0.9, R() * 6, (R() - 0.5) * 0.9, 0.022, h, 0.022); }       // weeds
    else if (k < 0.86) props.add(can, x, y + 0.05, z, 0.4 + R() * 0.4, Math.PI / 2, R() * 6, 0, 0.05, 0.15, 0.05);                                                        // cans
    else props.add(ROCK, x, y + 0.2, z, 0.07, R(), R() * 6, 0, 0.3, 0.26, 0.3);                                                                                           // bin bags
  }
  for (let i = -N - 1; i <= N; i++) for (let j = -N; j <= N; j++) {
    const s = (i + 0.5) * PITCH, t = j * PITCH; props.add(CYL, s + 2, 0.01, t + 5, 0.16, 0, 0, 0, 0.42, 0.03, 0.42); props.add(CYL, s + 2, 0.014, t + 5, 0.3, 0, 0, 0, 0.34, 0.03, 0.34);             // manholes
    if (R() < 0.6) { const z0 = t + (R() - 0.5) * 14, h = 6.5 + R() * 3, sag = 0.8 + R(); for (let k = 0; k < 10; k++) { const u = (k + 0.5) / 10 - 0.5, dy = sag * 8 * u / 16; props.add(BOX, s + u * 16, h - sag * (1 - 4 * u * u), z0, 0.04, 0, 0, Math.atan(dy), 1.65, 0.035, 0.035); } if (R() < 0.6) props.add(BOX, s + 1, h - sag - 0.35, z0, 0.6, 0, 0, 0.1, 0.5, 0.6, 0.03); }        // cables, and somebody's washing
  }
  for (const b of boxes) for (let k = 0; k < 5; k++) { const sd = R() < 0.5 ? 1 : -1, y = 5.2 + Math.floor(R() * 2) * 3.2, along = (Math.floor(R() * 3) - 1) * 3.33, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, onX = R() < 0.5; if (R() < 0.5) props.add(BOX, onX ? cx + sd * 5.2 : cx + along, y - 0.9, onX ? cz + along : cz + sd * 5.2, 0.5 + R() * 0.2, 0, 0, 0, onX ? 0.45 : 0.85, 0.5, onX ? 0.85 : 0.45); }                   // air conditioners

  // ── Edge of the world: a junk wall with a fog-faded skyline behind it ──────
  for (let k = -EDGE; k <= EDGE; k += 3) for (const [x, z] of [[k, EDGE + 2], [k, -EDGE - 2], [EDGE + 2, k], [-EDGE - 2, k]]) { const h = 2.5 + R() * 2.5; props.add(BOX, x, h / 2, z, 0.2 + R() * 0.35, (R() - 0.5) * 0.2, (R() - 0.5) * 0.5, (R() - 0.5) * 0.2, 3.4, h, 1.2); }
  for (let k = -120; k <= 120; k += 12) for (const [x, z] of [[k, 108], [k, -108], [108, k], [-108, k]]) { const h = 10 + R() * 42; wallBox(x, z, 10, 10, h, 0.5); wallBox(x + 2, z, 4, 8, h + R() * 7, 0.5); }

  // ── Meshes ─────────────────────────────────────────────────────────────────
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true, ...o });
  group.add(walls.mesh(std({ map: facade })));
  group.add(props.mesh(std({ flatShading: true })));
  group.add(walk.mesh(std({ map: rough(170, 60, 14) })));
  group.add(lines.mesh(std({})));
  group.add(signs.mesh(std({ map: signTex })));
  const road = rough(88, 60, 18); road.repeat.set(34, 34);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(270, 270).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: road, roughness: 1 })); ground.receiveShadow = true; group.add(ground);
  for (const m of group.children) { m.matrixAutoUpdate = false; m.updateMatrix(); }

  // ── Collision + navigation ─────────────────────────────────────────────────
  const CELL = 1.5, GN = 126, OFF = (GN * CELL) / 2, blocked = new Uint8Array(GN * GN), dist = new Int32Array(GN * GN), queue = new Int32Array(GN * GN);
  const ix = (v) => Math.max(0, Math.min(GN - 1, Math.floor((v + OFF) / CELL)));
  function rebuildGrid() {
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const x = (i + 0.5) * CELL - OFF, z = (j + 0.5) * CELL - OFF;
      let b = Math.abs(x) > EDGE || Math.abs(z) > EDGE;
      for (const q of boxes) if (x > q.x0 - 0.5 && x < q.x1 + 0.5 && z > q.z0 - 0.5 && z < q.z1 + 0.5) b = true;
      for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < c.r + 0.35) b = true;
      blocked[j * GN + i] = b ? 1 : 0;
    }
  }
  const isBlocked = (x, z) => blocked[ix(z) * GN + ix(x)] === 1;

  function bfs(x, z, D) {
    D.fill(-1); let h = 0, t = 0; const s = ix(z) * GN + ix(x); D[s] = 0; queue[t++] = s;
    while (h < t) { const c = queue[h++], i = c % GN, d = D[c] + 1; for (const n of [i > 0 ? c - 1 : -1, i < GN - 1 ? c + 1 : -1, c - GN, c + GN]) if (n >= 0 && n < D.length && D[n] < 0 && !blocked[n]) { D[n] = d; queue[t++] = n; } }
  }
  function down(D, x, z, out) {                                     // step to the neighbouring cell that is closest to the goal
    const i = ix(x), j = ix(z); let best = D[j * GN + i], bi = i, bj = j; if (best < 0) best = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const ii = i + a, jj = j + b; if ((!a && !b) || ii < 0 || jj < 0 || ii >= GN || jj >= GN) continue;
      if (a && b && (blocked[j * GN + ii] || blocked[jj * GN + i])) continue;
      const d = D[jj * GN + ii]; if (d >= 0 && d < best) { best = d; bi = ii; bj = jj; }
    }
    out.set((bi + 0.5) * CELL - OFF - x, 0, (bj + 0.5) * CELL - OFF - z); return out.lengthSq() > 0.001 ? out.normalize() : out;
  }

  const city = {
    curb, circles, rebuildGrid, isBlocked,
    ground: (x, z) => { const a = Math.abs(x - Math.round(x / PITCH) * PITCH), b = Math.abs(z - Math.round(z / PITCH) * PITCH); return a < HALF && b < HALF && Math.abs(x) < 85 && Math.abs(z) < 85 ? 0.15 : 0; },
    resolve(p, r) {
      for (let pass = 0; pass < 2; pass++) {
        for (const c of circles) { const dx = p.x - c.x, dz = p.z - c.z, m = c.r + r, d2 = dx * dx + dz * dz; if (d2 < m * m) { const d = Math.sqrt(d2) || 0.001; p.x = c.x + (dx / d) * m; p.z = c.z + (dz / d) * m; } }
        for (const b of boxes) {
          const nx = Math.max(b.x0, Math.min(b.x1, p.x)), nz = Math.max(b.z0, Math.min(b.z1, p.z)), dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
          if (d2 === 0) { const e = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], k = e.indexOf(Math.min(...e)); if (k === 0) p.x = b.x0 - r; else if (k === 1) p.x = b.x1 + r; else if (k === 2) p.z = b.z0 - r; else p.z = b.z1 + r; }
          else if (d2 < r * r) { const d = Math.sqrt(d2); p.x = nx + (dx / d) * r; p.z = nz + (dz / d) * r; }
        }
      }
      p.x = Math.max(-EDGE, Math.min(EDGE, p.x)); p.z = Math.max(-EDGE, Math.min(EDGE, p.z));
    },
    flow(x, z) { bfs(x, z, dist); },
    steer(x, z, out) { return down(dist, x, z, out); },
    // A private field that leads to (x, z) instead of to the player: used by the dog.
    fieldTo(x, z) { const D = new Int32Array(GN * GN); bfs(x, z, D); return { steer: (px, pz, out) => down(D, px, pz, out) }; },
    reachable: (x, z) => dist[ix(z) * GN + ix(x)] >= 0,
    clear(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.7); for (let i = 1; i < n; i++) if (isBlocked(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false; return true; },
    // a random open spot between min and max metres from (x, z)
    openSpot(x, z, min, max) {
      for (let i = 0; i < 80; i++) { const a = Math.random() * 6.283, d = min + Math.random() * (max - min), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (Math.abs(px) < EDGE - 2 && Math.abs(pz) < EDGE - 2 && !isBlocked(px, pz) && city.reachable(px, pz)) return new THREE.Vector3(px, 0, pz); }
      return null;
    },
  };
  return city;
}

// ── Things to rummage through ────────────────────────────────────────────────
const gm = (v) => new THREE.MeshStandardMaterial({ color: new THREE.Color(v, v, v), roughness: 0.8 });
const M = { light: gm(0.62), mid: gm(0.3), dark: gm(0.06) };
let qTex = null;
export function makeContainer(kind) {
  const g = new THREE.Group(), lid = new THREE.Group();
  const b = (w, h, d, m, x, y, z, to = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  let name, axis = 'x', open = -1.9;
  if (kind === 'fridge') {
    name = 'fridge'; b(0.9, 1.9, 0.6, M.light, 0, 0.95, 0); b(0.78, 1.75, 0.02, M.dark, 0, 0.95, 0.305);
    lid.position.set(-0.45, 0, 0.32); b(0.9, 1.9, 0.08, M.light, 0.45, 0.95, 0, lid); b(0.05, 0.5, 0.06, M.mid, 0.8, 1.2, 0.06, lid); axis = 'y';
  } else if (kind === 'bin') {
    name = 'trash can'; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 1, 12), M.mid); c.position.y = 0.5; c.castShadow = true; g.add(c);
    lid.position.set(0, 1, -0.42); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.46, 0.14, 12), M.light); l.position.set(0, 0.05, 0.42); l.castShadow = true; lid.add(l);
  } else {
    name = 'lunch crate'; b(1.1, 0.65, 0.75, M.mid, 0, 0.33, 0); for (const x of [-0.4, 0.4]) b(0.1, 0.67, 0.78, M.light, x, 0.33, 0);
    lid.position.set(0, 0.66, -0.37); b(1.14, 0.08, 0.8, M.light, 0, 0.03, 0.38, lid);
  }
  g.add(lid);
  if (!qTex) qTex = canvasTex(128, 128, (c) => { c.font = '110px Bangers, Impact, sans-serif'; c.textAlign = 'center'; c.lineWidth = 12; c.strokeStyle = '#111'; c.fillStyle = '#fff'; c.strokeText('?', 64, 104); c.fillText('?', 64, 104); }, false);
  const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: qTex, transparent: true, fog: false })); q.scale.setScalar(0.6); q.position.y = kind === 'fridge' ? 2.5 : 1.6; g.add(q);
  return { g, lid, q, name, axis, open, isOpen: false, k: 0, setOpen(v) { this.isOpen = v; q.visible = !v; } };
}
