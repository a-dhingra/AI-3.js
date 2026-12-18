// ─────────────────────────────────────────────────────────────────────────────
// THE FLOOR — a living room at ant scale (1 unit ≈ 5 mm, ant ≈ 1.3 units).
// Room is 440 × 440 × 400 units (≈ 2.2 m × 2.2 m × 2 m). Climb everything.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { canvasTex, speckle, rng } from '../textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function woodFloor() {
  const r = rng(7);
  return canvasTex(1024, 1024, (g, w, h) => {
    const planks = 8, pw = w / planks;
    for (let i = 0; i < planks; i++) {
      const off = r() * h;
      for (let k = -1; k < 2; k++) {
        const y0 = off + k * h * 0.75;
        const hue = 26 + r() * 8, l = 42 + r() * 12;
        g.fillStyle = `hsl(${hue} 48% ${l}%)`;
        g.fillRect(i * pw, y0, pw, h * 0.75);
        // grain
        for (let j = 0; j < 40; j++) {
          g.strokeStyle = `hsla(${hue - 4} 50% ${l - 14 - r() * 10}% / ${0.15 + r() * 0.25})`;
          g.lineWidth = 0.6 + r() * 1.8;
          g.beginPath();
          const x = i * pw + r() * pw;
          g.moveTo(x, y0);
          g.bezierCurveTo(x + (r() - 0.5) * 18, y0 + h * 0.25, x + (r() - 0.5) * 18, y0 + h * 0.5, x + (r() - 0.5) * 8, y0 + h * 0.75);
          g.stroke();
        }
        g.fillStyle = '#2a170c';
        g.fillRect(i * pw, y0, pw, 3);
      }
      g.fillStyle = '#1e1008'; g.fillRect(i * pw, 0, 3, h);
    }
    speckle(g, w, h, r, 3000, ['#000', '#fff3d6'], [1, 2], [0.03, 0.12]);
  }, { repeat: [3.5, 3.5] });
}

function rugTex() {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#2b1b5e'; g.fillRect(0, 0, w, h);
    const cols = ['#ff7a2f', '#ff3ea5', '#2ee6ff', '#c6ff3d', '#ffd23f'];
    // wavy retro stripes
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = cols[i % cols.length]; g.lineWidth = 26;
      g.beginPath();
      for (let x = -20; x <= w + 20; x += 8) {
        const y = i * 76 + 30 + Math.sin(x / 70 + i) * 26;
        x === -20 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.stroke();
    }
    // border
    g.strokeStyle = '#ffd23f'; g.lineWidth = 30; g.strokeRect(30, 30, w - 60, h - 60);
    const r = rng(3);
    speckle(g, w, h, r, 9000, ['#000', '#fff'], [1, 3], [0.05, 0.15]); // fuzz
  });
}

function wallpaper() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e8d9c2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d9c6a8';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.beginPath(); g.arc(x * 64 + (y % 2) * 32 + 16, y * 64 + 32, 9, 0, Math.PI * 2); g.fill();
    }
  }, { repeat: [8, 8] });
}

function phoneScreen() {
  return canvasTex(256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#7b2cff'); gr.addColorStop(1, '#ff3ea5');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.font = 'bold 64px sans-serif'; g.textAlign = 'center';
    g.fillText('4:20', w / 2, 110);
    g.font = 'bold 18px sans-serif'; g.fillText('Thursday', w / 2, 140);
    const msgs = ['bestie 💀💀', 'r u coming??', 'LMAOOO', '47 new messages', 'mom: dinner'];
    msgs.forEach((m, i) => {
      g.fillStyle = '#ffffffd0'; g.beginPath(); g.roundRect(18, 190 + i * 58, w - 36, 46, 12); g.fill();
      g.fillStyle = '#222'; g.font = 'bold 17px sans-serif'; g.textAlign = 'left'; g.fillText(m, 32, 219 + i * 58);
    });
  }, { wrap: false });
}

function furTex(base, dark) {
  const r = rng(11);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      g.strokeStyle = r() < 0.5 ? dark : '#fff4dc';
      g.globalAlpha = 0.08 + r() * 0.15; g.lineWidth = 1 + r();
      const x = r() * w, y = r() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + 8 + r() * 10); g.stroke();
    }
    g.globalAlpha = 1;
  }, { repeat: [3, 3] });
}

function mugTex() {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#fff8ec'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff3ea5'; g.font = 'bold 54px Bungee, Arial Black, sans-serif'; g.textAlign = 'center';
    g.fillText('MONDAYS', w * 0.25, h / 2 + 10);
    g.fillStyle = '#120d1f'; g.font = 'bold 30px sans-serif'; g.fillText('ugh.', w * 0.25, h / 2 + 52);
  });
}

export function buildHouse(ctx) {
  const { scene, world, b } = ctx;
  const R = rng(42);

  // ── Lighting ────────────────────────────────────────────────────────────
  scene.background = new THREE.Color('#1c120d');
  scene.fog = new THREE.Fog('#a8876a', 160, 1100);
  scene.add(new THREE.HemisphereLight('#ffe7c4', '#5a3a26', 0.9));
  const sunDir = V(-1, 0.95, 0.35).normalize();
  const sun = new THREE.DirectionalLight('#ffd49a', 2.7);
  scene.add(sun, sun.target);
  const ceil = new THREE.PointLight('#ffe2b0', 1.4, 900, 0); ceil.position.set(0, 380, 0); scene.add(ceil);
  const lampL = new THREE.PointLight('#ffb36b', 2.2, 260, 0); lampL.position.set(-190, 250, -190); scene.add(lampL);

  // ── Room shell ──────────────────────────────────────────────────────────
  const floorMat = new THREE.MeshStandardMaterial({ map: woodFloor(), roughness: 0.55, metalness: 0 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(440, 440).rotateX(-Math.PI / 2), floorMat);
  floor.receiveShadow = true; scene.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallpaper(), roughness: 0.9 });
  const walls = [
    [V(-240, 200, 0), V(40, 400, 520)], [V(240, 200, 0), V(40, 400, 520)],
    [V(0, 200, -240), V(520, 400, 40)], [V(0, 200, 240), V(520, 400, 40)],
  ];
  for (const [p, s] of walls) {
    const m = b.box({ p: [p.x, p.y, p.z], s: [s.x, s.y, s.z], r: 0, mat: wallMat, shadow: false, noCover: true });
    m.mesh.castShadow = false;
  }
  b.box({ p: [0, 420, 0], s: [520, 40, 520], r: 0, mat: '#f1e6d6', shadow: false, noCover: true }).mesh.castShadow = false;
  // baseboards
  const bb = b.mat('#fbf6ee', { roughness: 0.4 });
  b.box({ p: [-219, 7, 0], s: [2.4, 14, 440], r: 0.6, mat: bb, noCover: true });
  b.box({ p: [219, 7, 0], s: [2.4, 14, 440], r: 0.6, mat: bb, noCover: true });
  b.box({ p: [0, 7, -219], s: [440, 14, 2.4], r: 0.6, mat: bb, noCover: true });
  b.box({ p: [0, 7, 219], s: [440, 14, 2.4], r: 0.6, mat: bb, noCover: true });

  // Window (left wall) + visible sunbeam
  const win = new THREE.Mesh(new THREE.PlaneGeometry(160, 170), new THREE.MeshBasicMaterial({ color: '#fff1d0' }));
  win.position.set(-219.4, 210, 60); win.rotation.y = Math.PI / 2; scene.add(win);
  const frameMat = b.mat('#fbf6ee');
  b.box({ p: [-218, 210, 60], s: [4, 6, 166], mat: frameMat, collide: false });
  b.box({ p: [-218, 210, 60], s: [4, 176, 6], mat: frameMat, collide: false });
  b.box({ p: [-216, 122, 60], s: [10, 5, 176], mat: frameMat, noCover: true }); // sill (climbable!)
  // visible sunbeam; fades out when the camera is inside it so it never floods the screen
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float vD; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying float vD; void main(){ gl_FragColor = vec4(1.0, 0.85, 0.62, 0.05 * smoothstep(20.0, 140.0, vD)); }',
  });
  const beamLen = 330;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(150, beamLen, 140), beamMat);
  const from = V(-219, 210, 60), dirIn = sunDir.clone().negate();
  beam.position.copy(from).addScaledVector(dirIn, beamLen / 2);
  beam.quaternion.setFromUnitVectors(V(0, 1, 0), dirIn);
  scene.add(beam);

  // ── Rug ─────────────────────────────────────────────────────────────────
  b.box({ p: [0, 0.75, 20], s: [260, 1.5, 180], r: 0.6, mat: new THREE.MeshStandardMaterial({ map: rugTex(), roughness: 1 }), shadow: false });

  // ── Sofa (with a whole underworld beneath it) ───────────────────────────
  const sofa = b.mat('#3a7d8c', { roughness: 0.95 });
  const sofaD = b.mat('#2f6672', { roughness: 0.95 });
  const legM = b.mat('#3a2414', { roughness: 0.5 });
  for (const [x, z] of [[-135, -215], [55, -215], [-135, -135], [55, -135]]) b.cyl({ p: [x, 8, z], r: 3, rt: 2.4, h: 16, mat: legM });
  b.box({ p: [-40, 30, -175], s: [200, 28, 90], r: 4, mat: sofaD });
  b.box({ p: [-90, 51, -166], s: [97, 14, 76], r: 6, mat: sofa });
  b.box({ p: [10, 51, -166], s: [97, 14, 76], r: 6, mat: sofa });
  b.box({ p: [-40, 82, -208], s: [200, 76, 22], r: 9, mat: sofa });
  b.box({ p: [-133, 64, -175], s: [16, 42, 90], r: 7, mat: sofaD });
  b.box({ p: [53, 64, -175], s: [16, 42, 90], r: 7, mat: sofaD });
  b.box({ p: [-20, 70, -190], s: [40, 34, 14], rot: [0.3, 0.2, 0.1], r: 6, mat: '#ff7a2f' }); // throw pillow
  // underworld
  b.cyl({ p: [-60, 0.35, -180], r: 6, h: 0.7, mat: b.mat('#d8a43a', { metalness: 1, roughness: 0.3 }) }); // coin
  b.torus({ p: [-15, 0.7, -158], R: 4, r: 0.7, mat: '#ff3ea5' }); // hair tie
  const dust = b.mat('#9c948c', { roughness: 1 });
  for (let i = 0; i < 7; i++) b.sphere({ p: [-130 + R() * 180, 2, -210 + R() * 70], r: 2 + R() * 3, mat: dust, collide: false });
  for (let i = 0; i < 6; i++) b.ellipsoid({ p: [-110 + R() * 150, 0.6, -205 + R() * 60], s: [1.2, 0.6, 0.8], rot: [0, R() * 3, 0], mat: '#f7e2a8' }); // popcorn kernels

  // ── Coffee table + its cursed contents ──────────────────────────────────
  const wood = new THREE.MeshStandardMaterial({ map: woodFloor(), color: '#b07a5a', roughness: 0.4 });
  wood.map.repeat.set(0.6, 0.6);
  b.box({ p: [10, 60, 20], s: [130, 4, 70], r: 1.2, mat: wood });
  for (const [x, z] of [[-48, -6], [68, -6], [-48, 46], [68, 46]]) b.capsule({ a: [x, 1, z], b: [x, 58, z], ra: 3.2, rb: 2.6, mat: wood });
  // mug
  const mug = b.cup({ p: [-30, 72, 32], r: 7, h: 20, t: 1, mat: new THREE.MeshStandardMaterial({ map: mugTex(), roughness: 0.25 }) });
  b.torus({ p: [-22, 72, 32], R: 4.2, r: 1.1, rot: [Math.PI / 2, 0, 0], mat: '#fff8ec' });
  b.cyl({ p: [-30, 76.5, 32], r: 5.95, h: 0.6, mat: b.mat('#3b1e0e', { roughness: 0.1 }), tag: 'hot' });
  // phone
  const phone = b.box({ p: [30, 62.75, 8], s: [16, 1.5, 32], rot: [0, 0.35, 0], r: 0.7, mat: '#141416' });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 30.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: phoneScreen() }));
  scr.position.set(30, 63.53, 8); scr.rotation.y = 0.35; scene.add(scr);
  const phoneGlow = new THREE.PointLight('#c27bff', 1.6, 40, 0); phoneGlow.position.set(30, 68, 8); scene.add(phoneGlow);
  // cereal bowl + rings
  const bowlMat = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.3 });
  b.bowl({ p: [50, 76.6, 38], R: 14, t: 0.8, cut: -1.5, mat: bowlMat });
  const ring = b.mat('#d9a441', { roughness: 0.8 });
  for (let i = 0; i < 14; i++) {
    const a = R() * Math.PI * 2, rr = R() * 7;
    b.torus({ p: [50 + Math.cos(a) * rr, 64.6 + rr * 0.35 + R() * 0.8, 38 + Math.sin(a) * rr], R: 1.7, r: 0.75, rot: [(R() - 0.5) * 0.7, R() * 3, (R() - 0.5) * 0.7], mat: ring, seg: 10, tseg: 20 });
  }
  for (const [x, z] of [[28, 44], [36, 50], [-5, 30], [70, 10]]) b.torus({ p: [x, 62.75, z], R: 1.7, r: 0.75, rot: [0, R() * 3, 0], mat: ring, seg: 10, tseg: 20 });

  // ── Game controller on the rug ──────────────────────────────────────────
  const ctl = b.mat('#f4f4f8', { roughness: 0.35 });
  b.box({ p: [-50, 4, -20], s: [30, 5, 15], r: 2.2, mat: ctl, rot: [0, -0.4, 0] });
  const cdir = V(Math.cos(-0.4), 0, -Math.sin(-0.4));
  for (const s of [-1, 1]) b.ellipsoid({ p: [-50 + cdir.x * s * 13, 3.6, -20 + cdir.z * s * 13 + 5], s: [5, 3.5, 8], mat: ctl });
  const btnCols = ['#ff3ea5', '#2ee6ff', '#c6ff3d', '#ffd23f'];
  btnCols.forEach((c, i) => {
    const a = (i / 4) * Math.PI * 2;
    b.cyl({ p: [-50 + cdir.x * 8 + Math.cos(a) * 2.2, 7, -20 + cdir.z * 8 + Math.sin(a) * 2.2], r: 1, h: 1.2, mat: b.mat(c, { emissive: c, emissiveIntensity: 0.6 }) });
  });
  for (const s of [-1, 0.2]) b.cyl({ p: [-50 + cdir.x * s * 8, 7.2, -20 + cdir.z * s * 8 + 2], r: 1.8, h: 1.6, mat: '#222' });

  // ── Plastic bricks ──────────────────────────────────────────────────────
  const brick = (x, y, z, col, rot = 0) => {
    const m = b.mat(col, { roughness: 0.25 });
    b.box({ p: [x, y + 1.9, z], s: [12.8, 3.8, 6.4], r: 0.3, mat: m, rot: [0, rot, 0] });
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const lx = -4.8 + i * 3.2, lz = -1.6 + j * 3.2;
      b.cyl({ p: [x + lx * c + lz * s, y + 4.15, z - lx * s + lz * c], r: 1.0, h: 0.7, mat: m, seg: 14 });
    }
  };
  brick(-85, 1.5, 70, '#ff2f3b', 0.3);
  brick(-85, 5.3, 70, '#ffd23f', 0.3);
  brick(-70, 1.5, 84, '#2e7bff', -0.6);

  // ── Lost earbud ─────────────────────────────────────────────────────────
  const bud = b.mat('#ffffff', { roughness: 0.15 });
  b.ellipsoid({ p: [75, 2.4, 95], s: [2.6, 2.4, 2.8], mat: bud });
  b.capsule({ a: [75, 1.3, 96], b: [83, 1.3, 100], r: 0.9, mat: bud });
  const budLed = new THREE.PointLight('#2ee6ff', 0.8, 18, 0); budLed.position.set(75, 4, 95); scene.add(budLed);

  // ── Striped sock (abandoned) ────────────────────────────────────────────
  const sockTex = canvasTex(64, 256, (g, w, h) => { for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#ffd23f' : '#7b2cff'; g.fillRect(0, (i * h) / 10, w, h / 10 + 1); } });
  b.capsule({ a: [-160, 4, -90], b: [-125, 4, -62], r: 4.2, mat: new THREE.MeshStandardMaterial({ map: sockTex, roughness: 1 }) });
  b.ellipsoid({ p: [-164, 4, -94], s: [5.5, 4, 7], rot: [0, 0.9, 0], mat: '#7b2cff' });

  // ── Sleeping dog (Mount Fluffy) ─────────────────────────────────────────
  const fur = new THREE.MeshStandardMaterial({ map: furTex('#c9863e', '#6b3d14'), roughness: 1 });
  const dogBody = b.ellipsoid({ p: [150, 18, -60], s: [26, 20, 48], mat: fur });
  b.sphere({ p: [158, 15, -6], r: 15, mat: fur });
  b.ellipsoid({ p: [160, 11, 10], s: [7, 6, 10], mat: fur });
  b.sphere({ p: [160, 12.5, 19.5], r: 2.2, mat: '#1a1210' }); // nose
  for (const s of [-1, 1]) b.ellipsoid({ p: [158 + s * 13, 12, -6], s: [3, 11, 8], rot: [0, 0, s * 0.35], mat: b.mat('#8a5424', { roughness: 1 }) });
  b.capsule({ a: [135, 6, -102], b: [118, 4, -78], ra: 5, rb: 3, mat: fur });
  b.ellipsoid({ p: [128, 7, -20], s: [8, 6, 14], rot: [0, 0.4, 0], mat: fur });
  b.ellipsoid({ p: [130, 7, -95], s: [8, 6, 14], rot: [0, -0.3, 0], mat: fur });
  // closed eyes (little arcs)
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.TorusGeometry(2, 0.35, 6, 12, Math.PI), new THREE.MeshBasicMaterial({ color: '#2a1608' }));
    eye.position.set(158 + s * 6, 19, 7.5); eye.rotation.set(0, 0, Math.PI); scene.add(eye);
  }

  // ── Dog bowl with kibble ────────────────────────────────────────────────
  b.cup({ p: [180, 5, 130], r: 18, h: 10, t: 1.5, mat: b.mat('#c8d0dc', { metalness: 1, roughness: 0.2 }) });
  const kib = b.mat('#7a4a22', { roughness: 0.9 });
  for (let i = 0; i < 26; i++) {
    const a = R() * Math.PI * 2, rr = R() * 13;
    b.sphere({ p: [180 + Math.cos(a) * rr, 3.6 + R() * 2.5, 130 + Math.sin(a) * rr], r: 2 + R() * 0.6, mat: kib, seg: 10 });
  }

  // ── Floor lamp + plant ──────────────────────────────────────────────────
  b.cyl({ p: [-190, 1.5, -190], r: 16, h: 3, mat: '#222' });
  b.capsule({ a: [-190, 2, -190], b: [-190, 240, -190], r: 1.6, mat: b.mat('#d6b46a', { metalness: 1, roughness: 0.3 }) });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(18, 28, 34, 32, 1, true), new THREE.MeshStandardMaterial({ color: '#fff0d0', emissive: '#ffb36b', emissiveIntensity: 1.3, side: THREE.DoubleSide }));
  shade.position.set(-190, 252, -190); scene.add(shade);
  b.cup({ p: [-185, 25, 180], r: 24, h: 50, t: 2, mat: b.mat('#ff7a2f', { roughness: 0.8 }) });
  b.cyl({ p: [-185, 45, 180], r: 22, h: 1, mat: '#3b2414' });
  const leaf = b.mat('#3fa34d', { roughness: 0.6 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + R() * 0.4, h = 70 + R() * 70;
    const tip = V(-185 + Math.cos(a) * 40, h, 180 + Math.sin(a) * 40);
    b.capsule({ a: [-185, 45, 180], b: [tip.x, tip.y - 10, tip.z], r: 1.2, mat: '#2d7a37' });
    b.ellipsoid({ p: [tip.x, tip.y, tip.z], s: [8, 1.4, 20], rot: [-0.5, -a + Math.PI / 2, 0], mat: leaf });
  }

  // ── Ceiling light ───────────────────────────────────────────────────────
  const lampDisc = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 4, 48), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff1d8', emissiveIntensity: 1.5 }));
  lampDisc.position.set(0, 398, 0); scene.add(lampDisc);

  // ── Doors (gateways) ────────────────────────────────────────────────────
  const doorMat = b.mat('#f4ede2', { roughness: 0.6 });
  b.box({ p: [60, 132, 218], s: [130, 260, 4], r: 0.6, mat: doorMat, collide: false });
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(126, 2.4), new THREE.MeshBasicMaterial({ color: '#b48cff' }));
  gap.position.set(60, 1.2, 217.8); gap.rotation.y = Math.PI; scene.add(gap);
  const knob = b.sphere({ p: [10, 120, 214], r: 4, mat: b.mat('#d6b46a', { metalness: 1, roughness: 0.3 }), collide: false });
  b.box({ p: [218, 132, -150], s: [4, 260, 120], r: 0.6, mat: b.mat('#cfe9ff', { roughness: 0.1, transparent: true, opacity: 0.45 }), collide: false });
  const garden = new THREE.Mesh(new THREE.PlaneGeometry(116, 256), new THREE.MeshBasicMaterial({ color: '#9fe07a' }));
  garden.position.set(219.4, 130, -150); garden.rotation.y = -Math.PI / 2; scene.add(garden);

  // ── Roomba (rideable dynamic platform) ──────────────────────────────────
  const roomba = new THREE.Group();
  const rb = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 9, 48), new THREE.MeshStandardMaterial({ color: '#2a2a30', roughness: 0.25, metalness: 0.4 }));
  rb.castShadow = rb.receiveShadow = true; roomba.add(rb);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 0.6, 48), new THREE.MeshStandardMaterial({ color: '#101014', roughness: 0.1 }));
  top.position.y = 4.6; roomba.add(top);
  const led = new THREE.Mesh(new THREE.TorusGeometry(26, 0.7, 8, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2ee6ff' }));
  led.position.y = 4.6; roomba.add(led);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 1, 24), new THREE.MeshStandardMaterial({ color: '#c6ff3d', emissive: '#c6ff3d', emissiveIntensity: 1.2 }));
  btn.position.set(0, 4.9, 14); roomba.add(btn);
  // the secret: a glowing yellow circle on top. Ride in it → THE DUST BIN.
  const secretR = 7;
  const yellow = (o) => new THREE.MeshBasicMaterial({ color: '#ffe23a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, ...o });
  const sDisc = new THREE.Mesh(new THREE.CircleGeometry(secretR, 40).rotateX(-Math.PI / 2), yellow({ opacity: 0.22 }));
  sDisc.position.y = 5.05; roomba.add(sDisc);
  const sRing = new THREE.Mesh(new THREE.RingGeometry(secretR - 0.7, secretR, 48).rotateX(-Math.PI / 2), yellow({ opacity: 0.9 }));
  sRing.position.y = 5.1; roomba.add(sRing);
  const sArc = new THREE.Mesh(new THREE.RingGeometry(secretR - 2.2, secretR - 1.3, 32, 1, 0, Math.PI * 0.7).rotateX(-Math.PI / 2), yellow({ opacity: 0.85 }));
  sArc.position.y = 5.15; roomba.add(sArc);
  const sArc2 = sArc.clone(); sArc2.rotation.y = Math.PI; roomba.add(sArc2);
  scene.add(roomba);
  const rprim = world.cyl(V(0, 4.8, 160), 34, 9, null, 2);
  rprim.dynamic = true;
  const rs = { x: -60, z: 165, yaw: 0, turn: 0, turnLeft: 0 };
  world.moveTo(rprim, rs.x, 4.8, rs.z, rs.yaw);

  // ── Discoveries ─────────────────────────────────────────────────────────
  const discoveries = [
    { id: 'cheerio', emoji: '🥣', title: 'CEREAL RINGS', text: 'Basically donut planets. A whole bowl of them. Gluten-based architecture.', p: V(50, 66, 38), r: 14 },
    { id: 'phone', emoji: '📱', title: 'THE GLOWING SLAB', text: '47 unread messages. The humans stare at this for hours. Honestly? Relatable.', p: V(30, 64, 8), r: 12 },
    { id: 'under', emoji: '🕳️', title: 'THE UNDERWORLD', text: 'Under the sofa: a coin, a hair tie, popcorn kernels, dust bunnies. Pure lore.', p: V(-50, 1, -178), r: 30 },
    { id: 'earbud', emoji: '🎧', title: 'LOST EARBUD', text: 'Still glowing. Still playing music, faintly. It\'s a banger, actually.', p: V(77, 3, 96), r: 10 },
    { id: 'dog', emoji: '🐕', title: 'MOUNT FLUFFY', text: 'A sleeping volcano of fur. It is breathing. Do NOT wake it up.', p: V(150, 38, -60), r: 16 },
    { id: 'roomba', emoji: '🤖', title: 'ROBO-VAC', text: 'Free rides around the room. The driver has no license and no plan. Also… why is there a glowing yellow circle on top? Stand in it. 👀', p: V(0, 0, 0), r: 22, getPos: (o) => o.set(rs.x, 10, rs.z) },
    { id: 'brick', emoji: '🧱', title: 'THE BRICK', text: 'Humans scream when they step on these. You\'re standing on it like it\'s nothing. Iconic.', p: V(-80, 9, 74), r: 12 },
    { id: 'mug', emoji: '☕', title: 'MUG OF DOOM', text: 'Hot bean water. The steam is a free sauna. Do not go in. (Seriously, don\'t.)', p: V(-30, 83, 32), r: 11 },
    { id: 'controller', emoji: '🎮', title: 'THE CONTROLLER', text: 'Someone rage-quit. Each button is the size of your whole house.', p: V(-50, 8, -20), r: 14 },
    { id: 'ceiling', emoji: '🙃', title: 'CEILING WALKER', text: 'Upside down, two metres up. Gravity is more of a suggestion for you.', p: V(0, 396, 0), r: 45, up: V(0, -1, 0) },
    { id: 'kibble', emoji: '🦴', title: 'KIBBLE MOUNTAIN', text: 'Crunchy boulders. Smells like chicken-flavoured something. A feast for a colony.', p: V(180, 8, 130), r: 16 },
    { id: 'window', emoji: '🪟', title: 'THE SILL', text: 'Warm sunlight, a view of the outside world. Main-character lighting.', p: V(-214, 125, 60), r: 30 },
  ];

  const gateways = [
    { to: 'street', label: 'THE STREET', p: V(60, 0.3, 208), r: 9 },
    { to: 'tree', label: 'THE TREE', p: V(208, 0.3, -150), r: 9 },
  ];

  // ── Animation ───────────────────────────────────────────────────────────
  const steamPos = V(-30, 79, 32);
  let steamT = 0;
  function update(dt, t, fx) {
    // roomba wanders the open floor in front of the sofa/table
    const box = { minX: -160, maxX: 110, minZ: 128, maxZ: 192 };
    if (rs.turnLeft > 0) {
      rs.yaw += rs.turn * dt; rs.turnLeft -= dt;
    } else {
      const sp = 16;
      const nx = rs.x + Math.sin(rs.yaw) * sp * dt, nz = rs.z + Math.cos(rs.yaw) * sp * dt;
      if (nx < box.minX || nx > box.maxX || nz < box.minZ || nz > box.maxZ || Math.random() < dt * 0.05) {
        rs.turn = (Math.random() < 0.5 ? -1 : 1) * 1.1; rs.turnLeft = 1 + Math.random() * 1.6;
      } else { rs.x = nx; rs.z = nz; }
    }
    world.moveTo(rprim, rs.x, 4.8, rs.z, rs.yaw);
    roomba.position.set(rs.x, 4.8, rs.z); roomba.rotation.y = rs.yaw;
    led.material.color.setHSL((t * 0.15) % 1, 1, 0.6);
    sArc.rotation.y = t * 2.4; sArc2.rotation.y = t * 2.4 + Math.PI;
    sDisc.material.opacity = 0.16 + Math.sin(t * 4) * 0.08;
    if (Math.random() < dt * 6) fx.burst(V(rs.x + (Math.random() - 0.5) * 8, 10, rs.z + (Math.random() - 0.5) * 8), 1, { color: '#ffe23a', speed: 0.8, life: 1.4, size: 0.5, gravity: 2.5, spread: 0.3 });
    // dog breathes
    dogBody.mesh.scale.set(26, 20 + Math.sin(t * 1.4) * 0.9, 48);
    // steam
    steamT += dt;
    if (steamT > 0.09) { steamT = 0; fx.burst(steamPos, 1, { color: '#8c7a6a', speed: 1.2, life: 2.2, size: 1.8, gravity: 1.5, up: V(0, 2, 0), spread: 0.4 }); }
  }

  return {
    name: 'THE FLOOR', accent: '#ffb02e', crumbLabel: 'crumbs', crumbColor: '#ffcf6b',
    bounds: { minX: -222, maxX: 222, minZ: -222, maxZ: 222 },
    spawns: { default: { p: V(0, 1, 160), f: V(0, 0, -1) }, street: { p: V(60, 1, 184), f: V(0, 0, -1) }, tree: { p: V(184, 1, -150), f: V(-1, 0, 0) }, dustbin: { p: V(10, 3, 84), f: V(0, 0, -1) } },
    // ride the roomba's yellow circle → the secret room
    secret: { to: 'dustbin', label: 'THE DUST BIN', prim: rprim, r: secretR - 0.5, getPos: (o) => o.set(rs.x, 9.3, rs.z) },
    rival: { type: 'gold', p: V(-172, 0, 20) },
    home: { p: V(172, 0, 58) },
    discoveries, gateways,
    crumbs: { count: 46, top: 380, extra: [V(-40, 90, -190), V(-214, 125, 40), V(150, 40, -40), V(0, 397, 40), V(-190, 245, -190), V(53, 86, -175)] },
    hazard: { type: 'stomp', tele: 2.1, radius: 13, every: 24, maxY: 3, coverHeight: 300, warn: '👣 STOMP INCOMING!', death: 'SQUISHED' },
    sun, sunDir, exposure: 0.92, envIntensity: 0.4,
    bloom: { strength: 0.25, radius: 0.45, threshold: 0.95 },
    motes: { count: 500, box: 50, color: '#fff2c8', size: 0.16, drift: 0.4, opacity: 0.55 },
    zones: [],
    update,
  };
}
