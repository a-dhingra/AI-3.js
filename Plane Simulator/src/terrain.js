// ─────────────────────────────────────────────────────────────────────────────
// The island: procedural height field (hills, a mountain range to the
// north-east, a coastline west of the main airport), flattened pads for the
// airports, trees, a small town and the sea.
//
// The terrain mesh is a regular grid with a known triangle split, and
// ground(x, z) interpolates exactly the same triangles, so wheels touch
// exactly the surface you see.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

const D = Math.PI / 180;
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// ── Airports (shared with airports.js) ───────────────────────────────────────
// heading: runway direction in radians clockwise from north (−Z).
export const AIRPORTS = [
  {
    id: 'harbor', name: 'Harbor International', x: 0, z: 0, elev: 12, heading: 0, length: 3200, width: 45,
    ends: ['36', '18'],
    // Paved rectangles in runway-local coords: along (+ = runway heading), across (+ = right).
    paved: [
      { along: 0, across: 180, len: 3000, wid: 23 }, // parallel taxiway
      { along: 1500, across: 101, len: 23, wid: 160 }, { along: -1500, across: 101, len: 23, wid: 160 }, { along: 0, across: 101, len: 23, wid: 160 },
      { along: 0, across: 390, len: 1400, wid: 260 }, // apron
    ],
    flat: { along: [-2300, 2300], across: [-550, 950] },
    town: { along: -400, across: 2600 },
  },
  {
    id: 'ridge', name: 'Ridge Field', x: 9000, z: -11000, elev: 420, heading: 30 * D, length: 1800, width: 30,
    ends: ['03', '21'],
    paved: [{ along: 0, across: 105, len: 300, wid: 120 }, { along: 0, across: 45, len: 23, wid: 60 }],
    flat: { along: [-1300, 1300], across: [-400, 450] },
  },
];

/** World position from runway-local (along, across). */
export function apToWorld(ap, along, across, y = 0) {
  const s = Math.sin(ap.heading), c = Math.cos(ap.heading);
  return new THREE.Vector3(ap.x + along * s + across * c, y, ap.z - along * c + across * s);
}
export function worldToAp(ap, x, z) {
  const dx = x - ap.x, dz = z - ap.z;
  const s = Math.sin(ap.heading), c = Math.cos(ap.heading);
  return { along: dx * s - dz * c, across: dx * c + dz * s };
}
function onPavement(x, z) {
  for (const ap of AIRPORTS) {
    if (Math.abs(x - ap.x) > 4000 || Math.abs(z - ap.z) > 4000) continue;
    const { along, across } = worldToAp(ap, x, z);
    if (Math.abs(along) <= ap.length / 2 + 5 && Math.abs(across) <= ap.width / 2 + 3) return true;
    for (const p of ap.paved) if (Math.abs(along - p.along) <= p.len / 2 && Math.abs(across - p.across) <= p.wid / 2) return true;
  }
  return false;
}

// ── Noise ────────────────────────────────────────────────────────────────────
function hash(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, z, oct = 5) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); f *= 2.03; a *= 0.5; }
  return s;
}
function ridged(x, z) {
  let s = 0, a = 0.55, f = 1;
  for (let i = 0; i < 5; i++) { const n = 1 - Math.abs(vnoise(x * f + 31, z * f - 17)); s += a * n * n; f *= 2.1; a *= 0.48; }
  return s;
}

/** Analytic height (before grid sampling). */
export function heightAt(x, z) {
  const n = fbm(x / 2600, z / 2600);
  const r = ridged(x / 5200, z / 5200);
  const dA = Math.hypot(x - 2000, z + 2000);
  const ne = smooth((x - z - 2000) / 16000); // mountains rise toward the north-east
  let h = 70 + 150 * n + 1900 * r * r * smooth((dA - 4000) / 12000) * (0.35 + 0.65 * ne);
  let island = Math.hypot(x - 6000, z + 4000) / 24000 + 0.12 * fbm(x / 7000 + 5, z / 7000 - 3, 3);
  island += smooth((-x - 3000) / 2500) * (0.9 + 0.2 * fbm(z / 3000, 7, 2)); // western bay by the main airport
  const coast = smooth((1 - island) / 0.12);
  h = h * coast - 90 * (1 - coast);
  // Beaches: flatten slightly above sea level near the coast
  if (h > -5 && h < 14) h = h * 0.6 + 2;
  for (const ap of AIRPORTS) {
    const { along, across } = worldToAp(ap, x, z);
    const f = ap.flat;
    const da = Math.max(f.along[0] - along, along - f.along[1], 0);
    const dc = Math.max(f.across[0] - across, across - f.across[1], 0);
    const t = 1 - smooth(Math.hypot(da, dc) / 1100);
    if (t > 0) h = h + (ap.elev - h) * t;
  }
  return h;
}

// ── Grid ─────────────────────────────────────────────────────────────────────
const SIZE = 64000, SEG = 400, CELL = SIZE / SEG, X0 = -SIZE / 2 + 6000, Z0 = -SIZE / 2 - 4000;
const H = new Float32Array((SEG + 1) * (SEG + 1));
for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) H[j * (SEG + 1) + i] = heightAt(X0 + i * CELL, Z0 + j * CELL);

function gridHeight(x, z) {
  const gx = (x - X0) / CELL, gz = (z - Z0) / CELL;
  if (gx < 0 || gz < 0 || gx >= SEG || gz >= SEG) return -90;
  const i = Math.floor(gx), j = Math.floor(gz);
  const fx = gx - i, fz = gz - j;
  const k = j * (SEG + 1) + i;
  const h00 = H[k], h10 = H[k + 1], h01 = H[k + SEG + 1], h11 = H[k + SEG + 2];
  return fx >= fz ? h00 + fx * (h10 - h00) + fz * (h11 - h10) : h00 + fz * (h01 - h00) + fx * (h11 - h01);
}

/** What the wheels touch: { h (≥ sea level), water, runway }. */
export function ground(x, z) {
  const h = gridHeight(x, z);
  if (h < 0) return { h: 0, water: true, runway: false };
  return { h, water: false, runway: onPavement(x, z) };
}

// ── Meshes ───────────────────────────────────────────────────────────────────
function detailTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const n = 0.5 + 0.5 * (0.6 * vnoise(x / 8, y / 8) + 0.3 * vnoise(x / 3, y / 3) + 0.1 * vnoise(x, y));
    const v = 185 + n * 70;
    const o = (y * 256 + x) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(SIZE / 60, SIZE / 60);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildTerrain() {
  const group = new THREE.Group();
  const N = SEG + 1;
  const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2);
  const c = new THREE.Color();
  const sand = new THREE.Color('#c9b98a'), grass = new THREE.Color('#5d7f3a'), grass2 = new THREE.Color('#7d9446'),
    forest = new THREE.Color('#3d5a2a'), rock = new THREE.Color('#7a7166'), snow = new THREE.Color('#f2f4f7'), mown = new THREE.Color('#6f9a45'), seabed = new THREE.Color('#9a8f6a');
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = X0 + i * CELL, z = Z0 + j * CELL, h = H[k];
    pos.set([x, h, z], k * 3);
    uv.set([i / SEG, j / SEG], k * 2);
    const hx = H[Math.min(k + 1, H.length - 1)] - H[Math.max(k - 1, 0)], hz = H[Math.min(k + N, H.length - 1)] - H[Math.max(k - N, 0)];
    const slope = Math.hypot(hx, hz) / (2 * CELL);
    const n = fbm(x / 900, z / 900, 3);
    if (h < 0) c.copy(seabed);
    else if (h < 6) c.copy(sand);
    else {
      c.copy(grass).lerp(grass2, 0.5 + n * 0.8);
      if (n > 0.15) c.lerp(forest, Math.min(1, (n - 0.15) * 3));
      c.lerp(rock, smooth((slope - 0.35) / 0.3));
      c.lerp(rock, smooth((h - 900) / 400));
      c.lerp(snow, smooth((h - 1350) / 250) * (1 - smooth((slope - 0.7) / 0.4)));
      for (const ap of AIRPORTS) {
        const { along, across } = worldToAp(ap, x, z);
        if (along > ap.flat.along[0] && along < ap.flat.along[1] && across > ap.flat.across[0] && across < ap.flat.across[1]) c.copy(mown);
      }
    }
    col.set([c.r, c.g, c.b], k * 3);
  }
  const idx = new Uint32Array(SEG * SEG * 6);
  let p = 0;
  for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) {
    const a = j * N + i, b = a + 1, d = a + N, e = d + 1; // a=00 b=10 d=01 e=11
    idx.set([a, e, b, a, d, e], p);
    p += 6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: detailTexture(), roughness: 0.95, metalness: 0 }));
  mesh.receiveShadow = true;
  group.add(mesh);

  group.add(buildSea());
  group.add(buildTrees());
  group.add(buildTown());
  return group;
}

function buildSea() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const n = vnoise(x / 16, y / 16) * 0.6 + vnoise(x / 6, y / 6) * 0.4;
    const m = vnoise(x / 16 + 0.5, y / 16 + 0.3) * 0.6 + vnoise(x / 6 + 0.3, y / 6) * 0.4;
    const o = (y * 256 + x) * 4;
    img.data[o] = 128 + n * 60; img.data[o + 1] = 128 + m * 60; img.data[o + 2] = 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const normal = new THREE.CanvasTexture(c);
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  normal.repeat.set(1200, 1200);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(300000, 300000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#1d4a66', roughness: 0.12, metalness: 0.35, normalMap: normal, normalScale: new THREE.Vector2(0.35, 0.35) }));
  sea.position.y = 0.05;
  sea.receiveShadow = true;
  sea.name = 'sea';
  return sea;
}

function rand(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296); }

function buildTrees() {
  const r = rand(7);
  const COUNT = 14000;
  const crown = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.62, 0);
  const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true });
  const trees = new THREE.InstancedMesh(crown, crownMat, COUNT);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  let n = 0;
  for (let tries = 0; tries < COUNT * 8 && n < COUNT; tries++) {
    const x = X0 + r() * SIZE, z = Z0 + r() * SIZE;
    const g = ground(x, z);
    if (g.water || g.h < 8 || g.h > 1100) continue;
    if (fbm(x / 900, z / 900, 3) < 0.05 + r() * 0.15) continue; // forests in clusters
    const s = 1.5 * CELL;
    if (Math.abs(gridHeight(x + s, z) - gridHeight(x - s, z)) / (2 * s) > 0.45) continue;
    let nearAirport = false;
    for (const ap of AIRPORTS) {
      const { along, across } = worldToAp(ap, x, z);
      if (along > ap.flat.along[0] - 300 && along < ap.flat.along[1] + 300 && across > ap.flat.across[0] - 300 && across < ap.flat.across[1] + 300) nearAirport = true;
    }
    if (nearAirport) continue;
    const hgt = 9 + r() * 12;
    o.position.set(x, g.h - 1, z);
    o.scale.set(hgt * 0.32, hgt, hgt * 0.32);
    o.rotation.y = r() * 6;
    o.updateMatrix();
    trees.setMatrixAt(n, o.matrix);
    trees.setColorAt(n, c.setHSL(0.25 + r() * 0.08, 0.45, 0.2 + r() * 0.1));
    n++;
  }
  trees.count = n;
  trees.castShadow = false;
  trees.receiveShadow = true;
  return trees;
}

function buildTown() {
  const ap = AIRPORTS[0];
  const r = rand(11);
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const tex = windowTexture();
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#000000', roughness: 0.8 });
  const COUNT = 420;
  const town = new THREE.InstancedMesh(geo, mat, COUNT);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  let n = 0;
  for (let gx = -10; gx <= 10 && n < COUNT; gx++) for (let gz = -10; gz <= 10 && n < COUNT; gz++) {
    if (r() < 0.25) continue;
    const along = ap.town.along + gz * 85 + (r() - 0.5) * 20, across = ap.town.across + gx * 85 + (r() - 0.5) * 20;
    const p = apToWorld(ap, along, across);
    const g = ground(p.x, p.z);
    if (g.water || g.h < 3) continue;
    const centre = 1 - Math.hypot(gx, gz) / 14;
    const h = 8 + r() * 20 + centre * centre * r() * 110;
    o.position.set(p.x, g.h - 0.5, p.z);
    o.scale.set(30 + r() * 30, h, 30 + r() * 30);
    o.rotation.y = -ap.heading;
    o.updateMatrix();
    town.setMatrixAt(n, o.matrix);
    town.setColorAt(n, c.setHSL(0.08 + r() * 0.5, 0.08, 0.55 + r() * 0.3));
    n++;
  }
  town.count = n;
  town.castShadow = true;
  town.receiveShadow = true;
  town.name = 'town';
  return town;
}

function windowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#9a9a9a';
  g.fillRect(0, 0, 64, 64);
  for (let y = 4; y < 64; y += 8) for (let x = 3; x < 64; x += 8) {
    g.fillStyle = Math.random() < 0.35 ? '#ffd98a' : '#2a3340';
    g.fillRect(x, y, 4, 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const TERRAIN_INFO = { SIZE, X0, Z0 };
