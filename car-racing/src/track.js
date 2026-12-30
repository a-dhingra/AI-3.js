// ─────────────────────────────────────────────────────────────────────────────
// Tracks. A track is a closed Catmull-Rom spline through a few control points,
// resampled into N evenly spaced points (~1.5 m apart). Everything else derives
// from those samples:
//   • road / curb meshes are ribbons extruded sideways from the samples
//   • cars find their nearest sample each frame → lap progress + lateral offset
//   • AI reads tangents and precomputed curvature to steer and plan braking
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { mergeByMaterial } from './merge.js';

export const TRACKS = {
  coastal: {
    name: 'Coastal Circuit',
    desc: 'Fast sweepers along the shoreline, one tight chicane.',
    scale: 1.45,
    width: 16,
    points: [[0, -90], [80, -95], [140, -70], [160, -10], [130, 40], [70, 50], [40, 90], [60, 140], [0, 165],
             [-80, 150], [-130, 100], [-150, 20], [-120, -50], [-70, -85]],
    sky: [0x2f6fd0, 0xd6ecff], fog: 0xcfe6fb, ground: '#4c8a3b', groundDark: '#3d7330',
    sun: { color: 0xfff1dc, intensity: 2.6, dir: [60, 100, 40] }, hemi: [0xbfe3ff, 0x4c6b3a, 1.0], clouds: 0.55,
    scenery: 'coastal',
  },
  canyon: {
    name: 'Canyon Ring',
    desc: 'Twisty desert loop at sunset with a hairpin and esses.',
    scale: 1.4,
    width: 15,
    points: [[0, -110], [90, -100], [150, -40], [115, 15], [160, 80], [110, 140], [20, 115], [-40, 160],
             [-120, 130], [-105, 55], [-160, -10], [-110, -85]],
    sky: [0x2a1f5e, 0xffa86b], fog: 0xf0a878, ground: '#c99158', groundDark: '#b27c47',
    sun: { color: 0xffc58a, intensity: 2.4, dir: [-80, 45, -60] }, hemi: [0xffc7a1, 0x6b4a2f, 1.0], clouds: 0.3,
    scenery: 'canyon',
  },
};

// Seeded RNG so scenery is identical every time a track is loaded.
export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Track {
  constructor(def) {
    this.def = def;
    this.halfWidth = def.width / 2;
    const pts = def.points.map(([x, z]) => new THREE.Vector3(x * def.scale, 0, z * def.scale));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    this.length = curve.getLength();
    const N = (this.N = Math.round(this.length / 1.5));
    this.spacing = this.length / N;
    this.points = curve.getSpacedPoints(N).slice(0, N);

    // Tangent (direction of travel) and side (unit vector pointing to the driver's LEFT).
    this.tangents = [];
    this.sides = [];
    for (let i = 0; i < N; i++) {
      const t = this.points[this.wrap(i + 1)].clone().sub(this.points[this.wrap(i - 1)]).normalize();
      this.tangents.push(t);
      this.sides.push(new THREE.Vector3(t.z, 0, -t.x));
    }
    // Curvature (radians of heading change per metre) over a ±6-sample window.
    const K = 6;
    this.curv = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = this.tangents[this.wrap(i - K)], b = this.tangents[this.wrap(i + K)];
      this.curv[i] = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1)) / (2 * K * this.spacing);
    }
    // Signed turn direction (+1 = left) for AI racing-line bias.
    this.turn = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = this.tangents[this.wrap(i - K)], b = this.tangents[this.wrap(i + K)];
      this.turn[i] = Math.sign(a.x * b.z - a.z * b.x) * -1;
    }
    this.bounds = new THREE.Box3().setFromPoints(this.points);
  }

  wrap(i) { return ((i % this.N) + this.N) % this.N; }
  heading(i) { const t = this.tangents[this.wrap(i)]; return Math.atan2(t.x, t.z); }

  /** Nearest sample index. With a hint, only searches a local window (fast + no jumping across the map). */
  nearest(pos, hint = -1) {
    let best = 0, bd = Infinity;
    const scan = (i) => {
      const p = this.points[i];
      const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
      if (d < bd) { bd = d; best = i; }
    };
    if (hint < 0) for (let i = 0; i < this.N; i++) scan(i);
    else for (let k = -40; k <= 40; k++) scan(this.wrap(hint + k));
    return best;
  }

  /** Signed distance from the centreline at sample i (+ = left of travel direction). */
  lateral(pos, i) {
    const p = this.points[i], s = this.sides[i];
    return (pos.x - p.x) * s.x + (pos.z - p.z) * s.z;
  }

  /** Unsigned distance from (x, z) to the centreline (coarse, used for scenery placement). */
  distance(x, z) {
    let bd = Infinity;
    for (let i = 0; i < this.N; i += 3) {
      const p = this.points[i];
      bd = Math.min(bd, (p.x - x) ** 2 + (p.z - z) ** 2);
    }
    return Math.sqrt(bd);
  }
}

// ── Canvas textures ──────────────────────────────────────────────────────────
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function noise(g, w, h, base, amount, rand) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h * 0.25; i++) {
    const v = Math.floor(rand() * 255);
    g.fillStyle = `rgba(${v},${v},${v},${amount * rand()})`;
    g.fillRect(rand() * w, rand() * h, 1.5, 1.5);
  }
}

// ── Scene construction ───────────────────────────────────────────────────────
/** Build all meshes for a track. Returns { group, lamps, setLights(n, green) }. */
export function buildTrackScene(track, def) {
  const rand = rng(def.name.length * 97 + 13);
  const group = new THREE.Group();
  const hw = track.halfWidth;
  const N = track.N;

  // Ribbon between lateral offsets a and b (relative to centreline), v along the track.
  function ribbon(a, b, y, vScale, mat) {
    const pos = new Float32Array((N + 1) * 2 * 3);
    const uv = new Float32Array((N + 1) * 2 * 2);
    const nor = new Float32Array((N + 1) * 2 * 3);
    for (let i = 0; i <= N; i++) {
      const p = track.points[i % N], s = track.sides[i % N];
      pos.set([p.x + s.x * a, y, p.z + s.z * a, p.x + s.x * b, y, p.z + s.z * b], i * 6);
      const v = (i * track.spacing) / vScale;
      uv.set([0, v, 1, v], i * 4);
      nor.set([0, 1, 0, 0, 1, 0], i * 6);
    }
    const idx = [];
    for (let i = 0; i < N; i++) {
      const a0 = i * 2, b0 = a0 + 1, a1 = a0 + 2, b1 = a0 + 3;
      idx.push(a0, a1, b0, b0, a1, b1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    group.add(m);
    return m;
  }

  // Asphalt with edge lines and a dashed centre line.
  const asphalt = canvasTex(256, 256, (g, w, h) => {
    noise(g, w, h, '#3b3e44', 0.12, rand);
    g.fillStyle = '#f2f2f2';
    g.fillRect(8, 0, 7, h); g.fillRect(w - 15, 0, 7, h);
    g.fillRect(w / 2 - 3, 0, 6, h / 2);
  });
  ribbon(-hw, hw, 0.02, 14, new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.85 }));

  // Red/white curbs on both edges.
  const curbTex = canvasTex(32, 64, (g, w, h) => {
    g.fillStyle = '#d62828'; g.fillRect(0, 0, w, h / 2);
    g.fillStyle = '#f5f5f5'; g.fillRect(0, h / 2, w, h / 2);
  });
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.7 });
  ribbon(hw, hw + 1.4, 0.03, 4, curbMat);
  ribbon(-hw - 1.4, -hw, 0.03, 4, curbMat);

  // Ground
  const groundTex = canvasTex(128, 128, (g, w, h) => noise(g, w, h, def.ground, 0.18, rand));
  groundTex.repeat.set(160, 160);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // Start/finish line + gantry with countdown lights
  const startHeading = track.heading(0);
  const start = new THREE.Group();
  start.position.copy(track.points[0]);
  start.rotation.y = startHeading;
  group.add(start);
  const checker = canvasTex(256, 32, (g, w, h) => {
    for (let x = 0; x < w / 16; x++) for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
      g.fillRect(x * 16, y * 16, 16, 16);
    }
  }, false);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(def.width, 2), new THREE.MeshStandardMaterial({ map: checker, roughness: 0.8 }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.035;
  line.receiveShadow = true;
  start.add(line);

  const steel = new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.6, roughness: 0.4 });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8, 0.6), steel);
    post.position.set(s * (hw + 2), 4, 0);
    post.castShadow = true;
    start.add(post);
  }
  const banner = canvasTex(1024, 96, (g, w, h) => {
    g.fillStyle = '#101218'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd23f'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
    g.fillStyle = '#ffffff'; g.font = 'bold 54px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${def.name.toUpperCase()}  ·  START / FINISH`, w / 2, h / 2 + 2);
  }, false);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(def.width + 4.6, 1.6, 0.5),
    [steel, steel, steel, steel, new THREE.MeshStandardMaterial({ map: banner }), new THREE.MeshStandardMaterial({ map: banner })]);
  beam.position.set(0, 7.6, 0);
  beam.castShadow = true;
  start.add(beam);

  const lights = [], lamps = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2020, emissiveIntensity: 0 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), mat);
    bulb.position.set((i - 1) * 1.3, 6.3, -0.3);
    start.add(bulb);
    lights.push(mat);
    lamps.push({ mat, pos: bulb.position.clone().setZ(-0.75).applyEuler(start.rotation).add(start.position) });
  }
  const lightBox = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.2, 0.4), steel);
  lightBox.position.set(0, 6.3, 0);
  start.add(lightBox);

  /** n red lights on; green = all lights green. */
  function setLights(n, green = false) {
    lights.forEach((m, i) => {
      m.emissive.set(green ? 0x22ff44 : 0xff2020);
      m.emissiveIntensity = green || i < n ? 2.5 : 0;
    });
  }

  // Grandstand beside the start straight (whichever side has room).
  const crowd = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#20242c'; g.fillRect(0, 0, w, h);
    const cols = ['#e63946', '#f1faee', '#a8dadc', '#ffd23f', '#2a9df4', '#8ac926', '#ff7ab6'];
    for (let i = 0; i < 900; i++) { g.fillStyle = cols[Math.floor(rand() * cols.length)]; g.fillRect(rand() * w, rand() * h, 2, 3); }
  });
  crowd.repeat.set(4, 1);
  for (const s of [1, -1]) {
    const p = track.points[track.wrap(-12)], sd = track.sides[track.wrap(-12)];
    const cx = p.x + sd.x * s * (hw + 13), cz = p.z + sd.z * s * (hw + 13);
    let clear = true;
    for (let i = 0; i < N; i += 3) {
      const d = Math.min(Math.abs(i - track.wrap(-12)), N - Math.abs(i - track.wrap(-12)));
      if (d > 30 && Math.hypot(track.points[i].x - cx, track.points[i].z - cz) < hw + 22) { clear = false; break; }
    }
    if (!clear) continue;
    const stand = new THREE.Group();
    stand.position.set(cx, 0, cz);
    stand.rotation.y = track.heading(-12) + (s > 0 ? -Math.PI / 2 : Math.PI / 2);
    const crowdMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.9 });
    for (let k = 0; k < 4; k++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(40, 1.4, 2.2), [steel, steel, steel, steel, crowdMat, steel]);
      tier.position.set(0, 0.7 + k * 1.4, -k * 2.2);
      tier.castShadow = tier.receiveShadow = true;
      stand.add(tier);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(42, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0xe8e8e8 }));
    roof.position.set(0, 8.5, -3.5);
    roof.castShadow = true;
    stand.add(roof);
    group.add(stand);
    break;
  }

  // Track-specific scenery
  if (def.scenery === 'coastal') coastalScenery(group, track, rand);
  else canyonScenery(group, track, rand);

  mergeByMaterial(group);
  return { group, lamps, setLights };
}

/** Random positions at least `gap` metres from the road. */
function scatter(track, rand, count, gap, margin, extraTest = () => true) {
  const b = track.bounds, out = [];
  for (let tries = 0; out.length < count && tries < count * 8; tries++) {
    const x = THREE.MathUtils.lerp(b.min.x - margin, b.max.x + margin, rand());
    const z = THREE.MathUtils.lerp(b.min.z - margin, b.max.z + margin, rand());
    if (extraTest(x, z) && track.distance(x, z) > track.halfWidth + gap) out.push([x, z]);
  }
  return out;
}

function instanced(geo, mat, transforms, group) {
  const mesh = new THREE.InstancedMesh(geo, mat, transforms.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  transforms.forEach(({ p, s, r = 0 }, i) => {
    q.setFromEuler(e.set(0, r, 0));
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function coastalScenery(group, track, rand) {
  const seaX = track.bounds.max.x + 60;
  // Sea + beach
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 2400),
    new THREE.MeshStandardMaterial({ color: 0x1f7fbf, roughness: 0.15, metalness: 0.3 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(seaX + 700, 0.06, 0);
  group.add(sea);
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(40, 2400), new THREE.MeshStandardMaterial({ color: 0xe8d39a, roughness: 1 }));
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(seaX - 18, 0.04, 0);
  beach.receiveShadow = true;
  group.add(beach);

  // Trees (two instanced meshes: trunk + foliage)
  const spots = scatter(track, rand, 420, 9, 160, (x) => x < seaX - 40);
  const trunks = [], tops = [];
  for (const [x, z] of spots) {
    const s = 0.8 + rand() * 0.9;
    trunks.push({ p: new THREE.Vector3(x, 1.5 * s, z), s: new THREE.Vector3(s, s, s) });
    tops.push({ p: new THREE.Vector3(x, 4.6 * s, z), s: new THREE.Vector3(s, s * (0.9 + rand() * 0.5), s), r: rand() * 6 });
  }
  instanced(new THREE.CylinderGeometry(0.25, 0.35, 3, 6), new THREE.MeshStandardMaterial({ color: 0x6b4a2b }), trunks, group);
  instanced(new THREE.ConeGeometry(1.9, 5, 7), new THREE.MeshStandardMaterial({ color: 0x2f7a3a, flatShading: true }), tops, group);

  // Distant hills inland
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x5a8f4a, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * 0.55 + (i / 13) * Math.PI * 0.9;
    const r = 520 + rand() * 120;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(80 + rand() * 60, 12, 8), hillMat);
    hill.scale.y = 0.35 + rand() * 0.3;
    hill.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    group.add(hill);
  }
}

function canyonScenery(group, track, rand) {
  // Cacti: trunk + two arms
  const spots = scatter(track, rand, 160, 8, 140);
  const trunks = [], arms = [];
  for (const [x, z] of spots) {
    const s = 0.8 + rand() * 0.8, r = rand() * 6;
    trunks.push({ p: new THREE.Vector3(x, 2.2 * s, z), s: new THREE.Vector3(s, s, s), r });
    const ax = Math.cos(r), az = -Math.sin(r);
    arms.push({ p: new THREE.Vector3(x + ax * 0.7 * s, 2.6 * s, z + az * 0.7 * s), s: new THREE.Vector3(s * 0.7, s * 0.6, s * 0.7), r });
    arms.push({ p: new THREE.Vector3(x - ax * 0.7 * s, 2.0 * s, z - az * 0.7 * s), s: new THREE.Vector3(s * 0.7, s * 0.5, s * 0.7), r });
  }
  const cactusMat = new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.8 });
  instanced(new THREE.CapsuleGeometry(0.4, 3.6, 4, 8), cactusMat, trunks, group);
  instanced(new THREE.CapsuleGeometry(0.28, 1.6, 4, 8), cactusMat, arms, group);

  // Boulders
  const rocks = scatter(track, rand, 140, 7, 140).map(([x, z]) => {
    const s = 0.8 + rand() * 2.6;
    return { p: new THREE.Vector3(x, s * 0.35, z), s: new THREE.Vector3(s, s * (0.5 + rand() * 0.5), s), r: rand() * 6 };
  });
  instanced(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x9a5a35, flatShading: true, roughness: 0.95 }), rocks, group);

  // Mesas on the horizon
  const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb0603a, flatShading: true, roughness: 1 });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rand() * 0.2;
    const r = 480 + rand() * 200;
    const h = 40 + rand() * 70;
    const mesa = new THREE.Mesh(new THREE.CylinderGeometry(40 + rand() * 40, 70 + rand() * 50, h, 7), mesaMat);
    mesa.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    group.add(mesa);
  }
}
