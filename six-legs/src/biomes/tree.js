// ─────────────────────────────────────────────────────────────────────────────
// THE TREE — a backyard tree at golden hour. Roots, shrooms, worms at the base;
// aphids, a caterpillar, a spider web and a bird's nest up in the branches.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { canvasTex, speckle, rng, skyDome } from '../textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function barkTex() {
  const r = rng(5);
  return canvasTex(512, 1024, (g, w, h) => {
    g.fillStyle = '#5a3e2b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { // vertical ridges
      const x = r() * w, wd = 6 + r() * 22;
      const gr = g.createLinearGradient(x - wd, 0, x + wd, 0);
      gr.addColorStop(0, 'rgba(30,18,10,0)'); gr.addColorStop(0.5, `rgba(${110 + r() * 40},${80 + r() * 30},${55 + r() * 20},0.55)`); gr.addColorStop(1, 'rgba(30,18,10,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(x - wd, 0);
      for (let y = 0; y <= h; y += 32) g.lineTo(x - wd + Math.sin(y * 0.02 + i) * 6, y);
      for (let y = h; y >= 0; y -= 32) g.lineTo(x + wd + Math.sin(y * 0.02 + i) * 6, y);
      g.fill();
    }
    for (let i = 0; i < 120; i++) { // cracks
      g.strokeStyle = 'rgba(20,10,5,0.6)'; g.lineWidth = 1 + r() * 3;
      const x = r() * w, y = r() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + 30 + r() * 80); g.stroke();
    }
    speckle(g, w, h, r, 2000, ['#8fb06a', '#a7c47a'], [2, 6], [0.05, 0.25]); // lichen
  }, { repeat: [2, 1] });
}

function soilTex() {
  const r = rng(9);
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#5c4a2e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) { // grains of soil: small soft dots, not blocks
      g.globalAlpha = 0.25 + r() * 0.5;
      g.fillStyle = ['#3d2f1c', '#7a6440', '#4f6b2a', '#6b8a35', '#2e2414'][(r() * 5) | 0];
      g.beginPath(); g.arc(r() * w, r() * h, 0.8 + r() * 2.6, 0, 7); g.fill();
    }
    for (let i = 0; i < 160; i++) { // fallen leaf bits
      g.fillStyle = ['#c9822f', '#9c5a1e', '#b8a040', '#6b7a2a'][(r() * 4) | 0];
      g.globalAlpha = 0.6;
      g.save(); g.translate(r() * w, r() * h); g.rotate(r() * 6);
      g.beginPath(); g.ellipse(0, 0, 8 + r() * 14, 4 + r() * 5, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
    g.globalAlpha = 1;
  }, { repeat: [10, 10] });
}

function spotsTex(base, spot, n = 9, seed = 3) {
  const r = rng(seed);
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.fillStyle = spot;
    for (let i = 0; i < n; i++) { g.beginPath(); g.arc(r() * w, 10 + r() * (h * 0.55), 6 + r() * 9, 0, Math.PI * 2); g.fill(); }
  }, { wrap: true });
}

function leafGeometry(len = 16, wid = 7) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(wid * 0.7, len * 0.15, wid * 0.6, len * 0.75, 0, len);
  s.bezierCurveTo(-wid * 0.6, len * 0.75, -wid * 0.7, len * 0.15, 0, 0);
  const g = new THREE.ShapeGeometry(s, 6);
  g.rotateX(-Math.PI / 2); // lie in XZ, pointing +Z
  return g;
}

export function buildTree(ctx) {
  const { scene, world, b } = ctx;
  const R = rng(77);

  // ── Sky + light (golden hour) ───────────────────────────────────────────
  const sunDir = V(0.55, 0.32, -0.75).normalize();
  scene.add(skyDome('#4d79d8', '#ffc48a', '#6b5236', 2400, sunDir, '#fff0c0'));
  scene.fog = new THREE.Fog('#f0c49a', 180, 1300);
  scene.background = new THREE.Color('#f0c49a');
  scene.add(new THREE.HemisphereLight('#bcd4ff', '#5a4426', 1.1));
  const sun = new THREE.DirectionalLight('#ffcc85', 3.6);
  scene.add(sun, sun.target);

  // ── Ground ──────────────────────────────────────────────────────────────
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: soilTex(), roughness: 1 }));
  ground.material.map.repeat.set(40, 40);
  ground.receiveShadow = true; scene.add(ground);

  // ── Trunk, roots, branches ──────────────────────────────────────────────
  const bark = new THREE.MeshStandardMaterial({ map: barkTex(), roughness: 1, color: '#c9b8a6' });
  const barkSm = new THREE.MeshStandardMaterial({ map: bark.map, roughness: 1, color: '#c9b8a6' });
  const trunk = [
    [V(0, -10, 0), V(2, 120, 3), 22, 18],
    [V(2, 120, 3), V(-4, 230, 6), 18, 12],
    [V(-4, 230, 6), V(0, 305, 2), 12, 6],
  ];
  for (const [a, c, ra, rb] of trunk) b.capsule({ a, b: c, ra, rb, mat: bark, uv: [3, 2], seg: 28 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + R() * 0.4, L = 50 + R() * 30;
    b.capsule({ a: V(Math.cos(a) * 10, 6, Math.sin(a) * 10), b: V(Math.cos(a) * L, -5, Math.sin(a) * L), ra: 10, rb: 3, mat: bark, uv: [2, 1] });
  }

  // branch(start, dir, len, r0, r1) → { a, b, dir, r0, r1 }
  const branches = [];
  const branch = (a, dir, len, r0, r1) => {
    const d = dir.clone().normalize();
    const e = a.clone().addScaledVector(d, len);
    b.capsule({ a, b: e, ra: r0, rb: r1, mat: barkSm, uv: [1, 2], seg: 16 });
    const br = { a, b: e, dir: d, r0, r1, len };
    branches.push(br);
    return br;
  };
  const along = (br, t) => br.a.clone().lerp(br.b, t);
  const radiusAt = (br, t) => br.r0 + (br.r1 - br.r0) * t;
  const topOf = (br, t, extra = 0) => {
    // point on the upper surface of a branch at parameter t
    const p = along(br, t);
    const up = V(0, 1, 0).addScaledVector(br.dir, -br.dir.y).normalize();
    return p.addScaledVector(up, radiusAt(br, t) + extra);
  };

  const b1 = branch(V(1, 70, 1), V(1, 0.45, 0.25), 120, 9, 3);
  const b2 = branch(V(2, 110, 3), V(-1, 0.55, 0.45), 110, 8, 3);
  const b3 = branch(V(0, 152, 4), V(0.25, 0.5, -1), 95, 6.5, 2.5);
  const b4 = branch(V(-2, 190, 5), V(0.8, 0.75, 0.8), 85, 5.5, 2.2);
  const b5 = branch(V(-3, 232, 6), V(-0.7, 0.8, -0.6), 70, 4.5, 2);
  const b6 = branch(V(-2, 262, 5), V(0.5, 0.9, -0.3), 55, 3.5, 1.6);
  const subs = [
    branch(along(b1, 0.55), V(0.6, 0.9, -0.6), 55, 4, 1.8),
    branch(along(b1, 0.75), V(0.7, 0.4, 0.9), 45, 3.2, 1.6),
    branch(along(b2, 0.6), V(-0.5, 0.9, -0.5), 50, 3.8, 1.6),
    branch(along(b2, 0.4), V(-0.6, 0.3, 1), 45, 3.5, 1.6),
    branch(along(b3, 0.6), V(-0.7, 0.7, -0.3), 40, 3, 1.4),
    branch(along(b4, 0.5), V(-0.2, 0.9, 1), 40, 3, 1.4),
  ];

  // ── Leaves: instanced clusters + a few walkable leaf platforms ──────────
  const leafTips = [...branches.map((br) => br.b), ...branches.map((br) => along(br, 0.6))];
  const leafGeo = leafGeometry(16, 7);
  const perCluster = 70;
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), leafTips.length * perCluster);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  let li = 0;
  for (const tip of leafTips) {
    for (let i = 0; i < perCluster; i++) {
      const off = V(R() - 0.5, (R() - 0.3) * 0.8, R() - 0.5).normalize().multiplyScalar(6 + R() * 26);
      e.set((R() - 0.5) * 1.6, R() * Math.PI * 2, (R() - 0.5) * 1.2);
      q.setFromEuler(e);
      const s = 0.7 + R() * 0.7;
      m4.compose(tip.clone().add(off), q, V(s, s, s));
      leaves.setMatrixAt(li, m4);
      const autumn = R();
      col.setHSL(autumn < 0.18 ? 0.07 + R() * 0.05 : 0.22 + R() * 0.1, 0.7, 0.3 + R() * 0.15);
      leaves.setColorAt(li, col);
      li++;
    }
  }
  leaves.castShadow = true; leaves.receiveShadow = true;
  scene.add(leaves);

  const padMat = b.mat('#4caf3a', { roughness: 0.6, side: THREE.DoubleSide });
  const pads = [];
  const pad = (p, yaw, s = 1) => {
    const r = b.ellipsoid({ p: [p.x, p.y, p.z], s: [8 * s, 0.7, 15 * s], rot: [0.08, yaw, 0.05], mat: padMat });
    pads.push(p.clone());
    return r;
  };
  pad(topOf(b1, 0.98, 1), 0.4, 1.2);
  pad(topOf(b2, 0.98, 1), -0.8, 1.1);
  pad(topOf(subs[0], 1.0, 1), 1.2, 1);
  pad(topOf(b4, 1.0, 1), 0.2, 1);
  pad(V(0, 307.5, 2), 0.7, 1.3);         // summit pad
  pad(topOf(subs[3], 1.0, 1), 2.0, 1);

  // ── Woodpecker hole ─────────────────────────────────────────────────────
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: '#0d0704' }));
  hole.scale.set(6, 8, 1); hole.position.set(21.2, 100, 2.6); hole.rotation.y = Math.PI / 2; scene.add(hole);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1, 0.18, 8, 32), new THREE.MeshStandardMaterial({ color: '#3b2516', roughness: 1 }));
  lip.scale.set(6.4, 8.4, 6); lip.position.copy(hole.position); lip.rotation.y = Math.PI / 2; scene.add(lip);

  // ── Aphid ranch on b1 ───────────────────────────────────────────────────
  const aphidMat = b.mat('#a8f060', { roughness: 0.4, emissive: '#305a10', emissiveIntensity: 0.3 });
  const aphids = [];
  for (let i = 0; i < 11; i++) {
    const t = 0.32 + R() * 0.2;
    const p = topOf(b1, t, 0.4);
    p.x += (R() - 0.5) * 3; p.z += (R() - 0.5) * 3;
    const a = b.ellipsoid({ p: [p.x, p.y, p.z], s: [0.8, 0.6, 1.1], rot: [0, R() * 6, 0], mat: aphidMat, collide: false });
    aphids.push({ mesh: a.mesh, base: p.y, ph: R() * 6 });
  }

  // ── Caterpillar on b2 (moves) ───────────────────────────────────────────
  const cat = new THREE.Group(); scene.add(cat);
  const catSeg = [];
  const catBody = new THREE.MeshStandardMaterial({ map: spotsTex('#7bdc2a', '#ffe14a', 6, 8), roughness: 0.5 });
  for (let i = 0; i < 11; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(i === 0 ? 2.6 : 2.3, 16, 12), i === 0 ? new THREE.MeshStandardMaterial({ color: '#1e1e1e', roughness: 0.4 }) : catBody);
    m.castShadow = true; cat.add(m); catSeg.push(m);
  }
  for (const s of [-1, 1]) { const ey = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 8), new THREE.MeshBasicMaterial({ color: '#fff' })); ey.position.set(s * 1.3, 1.2, 2); catSeg[0].add(ey); }

  // ── Spider web + spider ─────────────────────────────────────────────────
  const webC = V(14, 170, -26), webN = V(1, 0, 0.35).normalize();
  const webPts = [];
  const wu = V(0, 1, 0), wv = new THREE.Vector3().crossVectors(webN, wu).normalize();
  const wp = (rad, a) => webC.clone().addScaledVector(wu, Math.sin(a) * rad).addScaledVector(wv, Math.cos(a) * rad);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; webPts.push(webC.clone(), wp(22, a)); }
  for (let k = 0; k < 120; k++) { const a0 = (k / 16) * Math.PI * 2, a1 = ((k + 1) / 16) * Math.PI * 2; const r0 = 2 + k * 0.17, r1 = 2 + (k + 1) * 0.17; webPts.push(wp(r0, a0), wp(r1, a1)); }
  const web = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(webPts), new THREE.LineBasicMaterial({ color: '#fff6e0', transparent: true, opacity: 0.75 }));
  scene.add(web);
  const spider = new THREE.Group();
  const spm = new THREE.MeshStandardMaterial({ color: '#1b1420', roughness: 0.4 });
  const sb = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 12), spm); sb.scale.set(1, 1, 1.3); spider.add(sb);
  const sh = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 10), spm); sh.position.set(0, 0, 3.2); spider.add(sh);
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? -1 : 1, k = i % 4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.15, 7, 5), spm);
    leg.position.set(s * 3.5, 1.2, 1.6 - k * 1.4); leg.rotation.set(0.2 * (k - 1.5), 0, s * 1.0); spider.add(leg);
  }
  for (const s of [-1, 1]) { const ey = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff3b3b' })); ey.position.set(s * 0.6, 0.6, 4.4); spider.add(ey); }
  spider.position.copy(webC).addScaledVector(webN, 0.5); spider.lookAt(spider.position.clone().add(webN)); spider.rotateX(-Math.PI / 2);
  scene.add(spider);

  // ── Nest on b4 ──────────────────────────────────────────────────────────
  const nestP = topOf(b4, 0.62, 3);
  const twig = new THREE.MeshStandardMaterial({ map: barkTex(), color: '#b08a5a', roughness: 1 });
  b.bowl({ p: [nestP.x, nestP.y + 11, nestP.z], R: 13, t: 1.6, cut: -3, mat: twig });
  b.torus({ p: [nestP.x, nestP.y + 8, nestP.z], R: 13, r: 3, mat: twig });
  const egg = b.mat('#9fe3e8', { roughness: 0.35 });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    b.ellipsoid({ p: [nestP.x + Math.cos(a) * 4.5, nestP.y + 2.4, nestP.z + Math.sin(a) * 4.5], s: [3, 3.8, 3], rot: [1.3, a, 0], mat: egg });
  }

  // ── Base of the tree: shrooms, acorn, worm, snail, pebbles ──────────────
  const capTex = spotsTex('#e23a2a', '#fff5e6', 12, 4);
  const capMat = new THREE.MeshStandardMaterial({ map: capTex, roughness: 0.5 });
  const glowCap = new THREE.MeshStandardMaterial({ color: '#2ee6ff', emissive: '#16c2ff', emissiveIntensity: 1.4, roughness: 0.4 });
  const stem = b.mat('#f4ead8', { roughness: 0.8 });
  const shrooms = [[62, 38, 22, 13, capMat], [76, 26, 14, 9, capMat], [52, 54, 12, 8, glowCap], [80, 48, 18, 10, capMat], [44, 30, 9, 6, glowCap], [68, 62, 8, 5, glowCap]];
  for (const [x, z, h, cr, m] of shrooms) {
    b.cyl({ p: [x, h / 2, z], r: cr * 0.28, rt: cr * 0.22, h, mat: stem });
    b.ellipsoid({ p: [x, h + cr * 0.15, z], s: [cr, cr * 0.5, cr], mat: m });
  }
  const glowL = new THREE.PointLight('#2ee6ff', 2, 90, 0); glowL.position.set(58, 25, 50); scene.add(glowL);

  b.ellipsoid({ p: [-48, 8, -46], s: [8, 9, 8], rot: [0.4, 0, 1.4], mat: b.mat('#a8742e', { roughness: 0.4 }) }); // acorn
  b.ellipsoid({ p: [-40, 8.5, -46], s: [5, 9.4, 9.4], rot: [0, 0, 0], mat: b.mat('#6b4a24', { roughness: 1 }) });
  const rockM = b.mat('#8a857a', { roughness: 0.9 });
  for (let i = 0; i < 22; i++) {
    const a = R() * Math.PI * 2, d = 70 + R() * 160;
    const r = 2 + R() * 6;
    b.sphere({ p: [Math.cos(a) * d, r * 0.3, Math.sin(a) * d], r, mat: rockM, seg: 14 });
  }

  // worm (animated chain that pokes out of the soil)
  const wormC = V(-72, 0, 62);
  const worm = [];
  const wormMat = new THREE.MeshStandardMaterial({ color: '#e88a8a', roughness: 0.35 });
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(2.8 - i * 0.06, 14, 10), wormMat); m.castShadow = true; scene.add(m); worm.push(m); }
  const mound = new THREE.Mesh(new THREE.SphereGeometry(9, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4a3a24', roughness: 1 }));
  mound.scale.y = 0.35; mound.position.copy(wormC); scene.add(mound);

  // snail (slowly orbits)
  const snail = new THREE.Group(); scene.add(snail);
  const spiral = [];
  for (let i = 0; i <= 80; i++) { const a = i * 0.18, rr = 7 * Math.exp(-a * 0.11); spiral.push(V(Math.cos(a) * rr, Math.sin(a) * rr, -a * 0.25)); }
  const shell = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiral), 120, 2.8, 10), new THREE.MeshStandardMaterial({ color: '#c07a3a', roughness: 0.4 }));
  shell.position.set(0, 9, -2); shell.rotation.y = Math.PI / 2; snail.add(shell);
  const foot = new THREE.Mesh(new THREE.CapsuleGeometry(3.5, 16, 6, 12), new THREE.MeshStandardMaterial({ color: '#c9b9a0', roughness: 0.3 }));
  foot.rotation.x = Math.PI / 2; foot.position.y = 3; snail.add(foot);
  for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 7, 6), foot.material); st.position.set(s * 1.5, 7, 11); st.rotation.x = 0.4; snail.add(st); const ey = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), new THREE.MeshStandardMaterial({ color: '#222' })); ey.position.set(s * 1.5, 10.3, 12.4); snail.add(ey); }
  snail.traverse((m) => { if (m.isMesh) m.castShadow = true; });

  // ladybug on a pad
  const lb = new THREE.Group();
  const lbShell = new THREE.Mesh(new THREE.SphereGeometry(3.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ map: spotsTex('#ff2a1f', '#111', 7, 21), roughness: 0.15, metalness: 0.1 }));
  lb.add(lbShell);
  const lbh = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 10), new THREE.MeshStandardMaterial({ color: '#111' })); lbh.position.set(0, 0.5, 3.4); lb.add(lbh);
  lb.position.copy(pads[2]).add(V(0, 0.6, 0)); scene.add(lb);
  lb.traverse((m) => { if (m.isMesh) m.castShadow = true; });

  // butterfly (ambience)
  const bfly = new THREE.Group();
  const wingTex = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w * 0.2, h / 2, 4, w * 0.4, h / 2, w * 0.8); gr.addColorStop(0, '#2ee6ff'); gr.addColorStop(0.5, '#7b2cff'); gr.addColorStop(1, '#ff3ea5');
    g.fillStyle = gr; g.beginPath(); g.ellipse(w * 0.5, h * 0.5, w * 0.48, h * 0.42, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(w * 0.7, h * 0.35, 8, 0, 7); g.fill();
  }, { wrap: false });
  const wm = new THREE.MeshStandardMaterial({ map: wingTex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.1, emissive: '#7b2cff', emissiveIntensity: 0.4 });
  const wings = [];
  for (const s of [-1, 1]) { const piv = new THREE.Group(); const w = new THREE.Mesh(new THREE.PlaneGeometry(22, 18), wm); w.position.x = s * 11; w.rotation.x = -Math.PI / 2; piv.add(w); bfly.add(piv); wings.push({ piv, s }); }
  scene.add(bfly);

  // ── Fence (with a gap) + house back step ────────────────────────────────
  const fenceM = b.mat('#c7a27a', { roughness: 0.9 });
  for (let x = -260; x <= 260; x += 23) {
    if (Math.abs(x - 60) < 24) continue;
    b.box({ p: [x, 150, 238], s: [21, 300, 4], r: 0.8, mat: fenceM, noCover: true });
  }
  b.box({ p: [0, 90, 242], s: [540, 12, 4], r: 0.8, mat: fenceM, collide: false });
  const fglow = new THREE.Mesh(new THREE.PlaneGeometry(24, 300), new THREE.MeshBasicMaterial({ color: '#ff7ad0' }));
  fglow.position.set(60, 150, 241); fglow.rotation.y = Math.PI; scene.add(fglow);

  b.box({ p: [-262, 300, 0], s: [40, 600, 600], r: 0, mat: '#d9cbb8', noCover: true, shadow: false }).mesh.castShadow = false;
  b.box({ p: [-222, 15, -20], s: [44, 30, 140], r: 1.5, mat: '#a9a49a' });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(110, 230), new THREE.MeshBasicMaterial({ color: '#ffd9a0' }));
  door.position.set(-241.5, 146, -20); door.rotation.y = Math.PI / 2; scene.add(door);

  // ── Grass jungle (instanced, swaying) ───────────────────────────────────
  const bladeGeo = new THREE.PlaneGeometry(2.4, 1, 1, 4).translate(0, 0.5, 0);
  { const p = bladeGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y * 0.92)); } }
  const grassMat = new THREE.MeshStandardMaterial({ color: '#6fae3a', side: THREE.DoubleSide, roughness: 0.8 });
  const uTime = { value: 0 };
  grassMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float sway = sin(uTime * 1.6 + instanceMatrix[3].x * 0.05 + instanceMatrix[3].z * 0.07) * 0.18;
      transformed.x += sway * position.y * position.y;
      transformed.z += sway * 0.5 * position.y * position.y;`);
  };
  const N = 4200;
  const grass = new THREE.InstancedMesh(bladeGeo, grassMat, N);
  let gi = 0;
  for (let i = 0; i < N * 3 && gi < N; i++) {
    const x = (R() - 0.5) * 520, z = (R() - 0.5) * 520;
    const d = Math.hypot(x, z);
    if (d < 95 || x < -195 || Math.hypot(x - 60, z - 200) < 30) continue;
    if (Math.hypot(x - 60, z - 120) < 22) continue; // spawn clearing
    const h = 22 + R() * 40;
    e.set((R() - 0.5) * 0.4, R() * Math.PI * 2, (R() - 0.5) * 0.4);
    q.setFromEuler(e);
    m4.compose(V(x, 0, z), q, V(1 + R() * 0.8, h, 1));
    grass.setMatrixAt(gi, m4);
    col.setHSL(0.2 + R() * 0.08, 0.6, 0.28 + R() * 0.18);
    grass.setColorAt(gi, col);
    gi++;
  }
  grass.count = gi;
  grass.receiveShadow = true;
  scene.add(grass);

  // ── Discoveries ─────────────────────────────────────────────────────────
  const catState = { t: 0.35, dir: 1 };
  const catPos = new THREE.Vector3();
  const snailState = { a: 0 };
  const discoveries = [
    { id: 'roots', emoji: '🌳', title: 'ROOT MAZE', text: 'The tree\'s basement. Smells like dirt and ambition. Big "final boss arena" energy.', p: V(-30, 4, 30), r: 22 },
    { id: 'shrooms', emoji: '🍄', title: 'SHROOM CITY', text: 'Some of them glow. Do not lick. Seriously. Not even a little.', p: V(62, 2, 42), r: 26 },
    { id: 'worm', emoji: '🪱', title: 'THE WORM', text: 'No legs, no eyes, no problem. Living its absolute best life underground.', p: V(-72, 1, 62), r: 16 },
    { id: 'hole', emoji: '🕳️', title: 'THE HOLE', text: 'Something drilled this into solid wood. Something with a face hammer. Respect.', p: V(22, 100, 2.6), r: 14 },
    { id: 'aphids', emoji: '🐛', title: 'APHID RANCH', text: 'Ants farm these for sugary honeydew. Yes, really. You\'re a farmer now. Yeehaw.', p: topOf(b1, 0.42, 1), r: 14 },
    { id: 'chonk', emoji: '🐛', title: 'THE CHONK', text: 'Eats leaves 24/7. Will become a butterfly. Biggest main-character arc in the yard.', p: V(), r: 13, getPos: (o) => o.copy(catPos) },
    { id: 'ladybug', emoji: '🐞', title: 'LADYBUG', text: 'Polka dots. Zero thoughts. Vibes: immaculate.', p: pads[2].clone(), r: 13 },
    { id: 'web', emoji: '🕸️', title: 'THE WEB', text: 'Sticky. Shiny. Owned by someone with eight legs and no chill. Keep moving!', p: webC.clone(), r: 26 },
    { id: 'nest', emoji: '🪺', title: 'THE PENTHOUSE', text: 'Top-floor bird nest with three eggs. Leave before mom gets back. NOW.', p: nestP.clone().add(V(0, 4, 0)), r: 16 },
    { id: 'snail', emoji: '🐌', title: 'SNAIL', text: 'Speedrunning the yard at 0.001 km/h. Brought its whole house.', p: V(), r: 16, getPos: (o) => o.copy(snail.position) },
    { id: 'summit', emoji: '🏔️', title: 'CANOPY SUMMIT', text: 'You climbed a TREE. For you that\'s like a human climbing a 600-storey tower.', p: V(0, 309, 2), r: 16 },
  ];
  const gateways = [
    { to: 'street', label: 'THE STREET', p: V(60, 0.3, 226), r: 10 },
    { to: 'house', label: 'THE FLOOR', p: V(-212, 30.3, -20), r: 10 },
  ];

  function update(dt, t, fx) {
    uTime.value = t;
    // caterpillar inches along b2's top
    catState.t += catState.dir * dt * 0.025;
    if (catState.t > 0.88) catState.dir = -1;
    if (catState.t < 0.3) catState.dir = 1;
    const head = topOf(b2, catState.t, 2.2);
    catPos.copy(head);
    for (let i = 0; i < catSeg.length; i++) {
      const tt = catState.t - catState.dir * i * 0.038;
      const p = topOf(b2, tt, 2.2 + Math.max(0, Math.sin(t * 5 - i * 0.7)) * 1.4);
      catSeg[i].position.copy(p);
    }
    // aphids wiggle
    for (const a of aphids) a.mesh.position.y = a.base + Math.abs(Math.sin(t * 3 + a.ph)) * 0.15;
    // worm pokes out
    const out = (Math.sin(t * 0.6) * 0.5 + 0.5);
    for (let i = 0; i < worm.length; i++) {
      const s = i / worm.length;
      const h = out * 30 * (1 - s) - 4;
      worm[i].position.set(wormC.x + Math.sin(t * 2 + i * 0.5) * 3 * (1 - s), Math.max(-3, h), wormC.z + Math.cos(t * 1.3 + i * 0.4) * 2 * (1 - s));
    }
    // snail orbit
    snailState.a += dt * 0.03;
    const sa = snailState.a;
    snail.position.set(40 + Math.cos(sa) * 30, 0, -95 + Math.sin(sa) * 30);
    snail.rotation.y = -sa;
    // ladybug idles
    lb.rotation.y = Math.sin(t * 0.4) * 1.5;
    // butterfly
    const bp = V(Math.cos(t * 0.21) * 140, 140 + Math.sin(t * 0.5) * 60, Math.sin(t * 0.17) * 140);
    bfly.lookAt(bp); bfly.position.copy(bp);
    for (const w of wings) w.piv.rotation.z = Math.sin(t * 14) * 0.9 * w.s;
    // spider bobs
    spider.position.copy(webC).addScaledVector(webN, 0.5 + Math.sin(t * 0.8) * 0.3);
    // pollen bursts near the glowing shrooms
    if (Math.random() < dt * 3) fx.burst(V(52 + Math.random() * 30, 12, 30 + Math.random() * 30), 1, { color: '#7ff6ff', speed: 0.6, life: 2.5, size: 0.8, gravity: 0.8, spread: 0.6 });
  }

  // honeydew drops along every branch top
  const extra = [];
  for (const br of [...branches]) for (const t of [0.3, 0.7]) extra.push(topOf(br, t, 0.6));

  return {
    name: 'THE TREE', accent: '#8dff2e', crumbLabel: 'honeydew', crumbColor: '#b8ff6a',
    bounds: { minX: -236, maxX: 236, minZ: -236, maxZ: 239 },
    spawns: { default: { p: V(60, 1, 120), f: V(-0.4, 0, -1) }, house: { p: V(-180, 1, -20), f: V(1, 0, 0) }, street: { p: V(60, 1, 200), f: V(0, 0, -1) } },
    discoveries, gateways,
    crumbs: { count: 26, top: 330, extra },
    hazard: { type: 'bird', tele: 2.3, radius: 10, every: 26, coverHeight: 260, warn: '🐦 BIRD SPOTTED YOU!', death: 'SNATCHED' },
    sun, sunDir, exposure: 1.05, envIntensity: 0.5,
    bloom: { strength: 0.45, radius: 0.55, threshold: 0.8 },
    motes: { count: 450, box: 60, color: '#fff4b0', size: 0.2, drift: 0.8, opacity: 0.6 },
    zones: [{ p: webC.clone(), r: 18, tag: 'sticky', label: 'STUCK IN WEB' }],
    update,
  };
}
