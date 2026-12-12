// ─────────────────────────────────────────────────────────────────────────────
// The alien planet: rolling terrain, glowing crystal clusters, rocks, a
// gradient sky with stars and a ringed planet, plus two small effect pools
// (dust puffs and eye-blast orbs).
//
// v2: crystals have health. Three blasts shatter one (the world calls
// onCrystalHit so the game can spawn shards, motes and sound); it regrows
// after a while, and its collision circle is switched off in between.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';

export const WORLD_RADIUS = 58;

/** Terrain height at any (x, z). Shared by the mesh and by the alien's feet. */
export function heightAt(x, z) {
  return Math.sin(x * 0.15) * Math.cos(z * 0.12) * 0.7
       + Math.sin(x * 0.05 + z * 0.07) * 1.1
       + Math.cos(z * 0.21 - x * 0.03) * 0.25;
}

// Small seeded RNG so the scenery is the same on every load.
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(scene) {
  const rand = rng(7);
  scene.fog = new THREE.FogExp2(0x2a1650, 0.018);

  // ── Sky dome with a vertical gradient ─────────────────────────────────────
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { top: { value: new THREE.Color(0x07031a) }, bottom: { value: new THREE.Color(0x3b1a63) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 1.6 + 0.1, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, h), 1.0); }',
    }),
  );
  scene.add(sky);

  // Stars
  const starPos = new Float32Array(1800 * 3);
  for (let i = 0; i < 1800; i++) {
    const u = rand() * 2 - 1, th = rand() * Math.PI * 2, r = 350;
    const s = Math.sqrt(1 - u * u);
    starPos.set([Math.cos(th) * s * r, Math.abs(u) * r * 0.9 + 10, Math.sin(th) * s * r], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })));

  // Ringed planet hanging in the sky
  const planet = new THREE.Group();
  planet.position.set(-140, 90, -220);
  planet.add(new THREE.Mesh(new THREE.SphereGeometry(28, 48, 32), new THREE.MeshBasicMaterial({ color: 0xff9a5c, fog: false })));
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(36, 52, 64),
    new THREE.MeshBasicMaterial({ color: 0xffd6a8, side: THREE.DoubleSide, transparent: true, opacity: 0.55, fog: false }),
  );
  ring.rotation.set(1.2, 0.3, 0);
  planet.add(ring);
  scene.add(planet);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(9, 32, 16), new THREE.MeshBasicMaterial({ color: 0x9ee7ff, fog: false }));
  moon.position.set(160, 60, -180);
  scene.add(moon);

  // ── Lights ────────────────────────────────────────────────────────────────
  scene.add(new THREE.HemisphereLight(0x9d7bff, 0x1c4a52, 1.1));
  const sun = new THREE.DirectionalLight(0xffe2c4, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 60 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // ── Terrain ───────────────────────────────────────────────────────────────
  const groundGeo = new THREE.PlaneGeometry(170, 170, 170, 170);
  groundGeo.rotateX(-Math.PI / 2);
  const pos = groundGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const low = new THREE.Color(0x2b6f74), high = new THREE.Color(0x6b4bb0), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    c.copy(low).lerp(high, THREE.MathUtils.clamp((h + 1.8) / 3.6, 0, 1));
    c.offsetHSL(0, 0, (rand() - 0.5) * 0.04);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  ground.receiveShadow = true;
  scene.add(ground);

  // ── Obstacles: crystal clusters + rocks ───────────────────────────────────
  const obstacles = []; // { x, z, r }
  const crystals = [];  // { group, mat, hue, o, x, z, r, base, hit, hp, alive, regrow, grow }
  const free = (x, z, r) => Math.hypot(x, z) > 6 && obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r + 1.5);
  const place = (r, maxR) => {
    for (let tries = 0; tries < 50; tries++) {
      const a = rand() * Math.PI * 2, d = 6 + rand() * (maxR - 6);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (free(x, z, r)) return { x, z };
    }
    return null;
  };

  const crystalHues = [0x37f2ff, 0xff4fd8, 0x9dff4f, 0xffc93c, 0x8a6bff];
  for (let i = 0; i < 24; i++) {
    const spot = place(1.2, WORLD_RADIUS - 4);
    if (!spot) continue;
    const hue = crystalHues[i % crystalHues.length];
    const mat = new THREE.MeshStandardMaterial({ color: hue, emissive: hue, emissiveIntensity: 0.5, roughness: 0.15, metalness: 0.1, flatShading: true });
    const group = new THREE.Group();
    group.position.set(spot.x, heightAt(spot.x, spot.z) - 0.1, spot.z);
    const n = 3 + Math.floor(rand() * 4);
    for (let k = 0; k < n; k++) {
      const h = 1.2 + rand() * 2.2;
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.22 + rand() * 0.2, h, 6), mat);
      m.position.set((rand() - 0.5) * 0.9, h / 2 - 0.1, (rand() - 0.5) * 0.9);
      m.rotation.set((rand() - 0.5) * 0.7, rand() * Math.PI, (rand() - 0.5) * 0.7);
      m.castShadow = true;
      group.add(m);
    }
    scene.add(group);
    const o = { x: spot.x, z: spot.z, r: 1.1, off: false };
    obstacles.push(o);
    crystals.push({ group, mat, hue, o, ...o, base: 0.5, hit: 0, phase: rand() * 6, hp: 3, alive: true, regrow: 0, grow: 1 });
  }

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x4a3d66, roughness: 0.9, flatShading: true });
  for (let i = 0; i < 40; i++) {
    const s = 0.4 + rand() * 1.3;
    const spot = place(s, WORLD_RADIUS);
    if (!spot) continue;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    rock.position.set(spot.x, heightAt(spot.x, spot.z) + s * 0.25, spot.z);
    rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rock.scale.y = 0.6 + rand() * 0.4;
    rock.castShadow = rock.receiveShadow = true;
    scene.add(rock);
    obstacles.push({ x: spot.x, z: spot.z, r: s * 0.9 });
  }

  // ── Dust puff pool ────────────────────────────────────────────────────────
  const dustGeo = new THREE.SphereGeometry(0.18, 8, 6);
  const dust = Array.from({ length: 40 }, () => {
    const m = new THREE.Mesh(dustGeo, new THREE.MeshBasicMaterial({ color: 0xcdb8ff, transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false;
    scene.add(m);
    return { m, life: 0, v: new THREE.Vector3() };
  });
  let dustIdx = 0;
  function spawnDust(at, count = 4, spread = 1, color = 0xcdb8ff) {
    for (let i = 0; i < count; i++) {
      const d = dust[dustIdx++ % dust.length];
      d.m.position.copy(at);
      d.m.material.color.set(color);
      d.v.set((Math.random() - 0.5) * 2 * spread, 0.6 + Math.random() * 0.8, (Math.random() - 0.5) * 2 * spread);
      d.life = 1;
      d.m.visible = true;
    }
  }

  // ── Eye-blast orbs ────────────────────────────────────────────────────────
  const orbGeo = new THREE.SphereGeometry(0.16, 16, 12);
  const haloGeo = new THREE.SphereGeometry(0.42, 16, 12);
  const orbs = [];
  function spawnOrb(from, dir, color) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })));
    g.add(new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })));
    g.position.copy(from);
    scene.add(g);
    orbs.push({ g, v: dir.clone().multiplyScalar(20), life: 1.6, color });
  }
  function killOrb(i) {
    const o = orbs[i];
    scene.remove(o.g);
    o.g.children.forEach((m) => m.material.dispose());
    orbs.splice(i, 1);
  }

  // ── Per-frame update ──────────────────────────────────────────────────────
  function update(t, dt, focus) {
    // Keep the shadow camera centred on the player so shadows stay crisp.
    sun.position.set(focus.x + 10, focus.y + 18, focus.z + 7);
    sun.target.position.copy(focus);

    for (const c of crystals) {
      if (!c.alive) {
        if ((c.regrow -= dt) <= 0) {
          c.alive = true; c.hp = 3; c.grow = 0; c.o.off = false; c.group.visible = true;
          spawnDust(c.group.position, 8, 1.2, c.hue);
        }
        continue;
      }
      c.grow = Math.min(1, c.grow + dt * 1.2);
      const ease = 1 - Math.pow(1 - c.grow, 3) + Math.sin(c.grow * Math.PI) * 0.15; // overshoot pop
      c.hit = Math.max(0, c.hit - dt * 1.5);
      c.mat.emissiveIntensity = c.base + Math.sin(t * 1.5 + c.phase) * 0.2 + c.hit * 3 + (3 - c.hp) * 0.35;
      c.group.scale.setScalar(ease * (1 + c.hit * 0.15));
      // damaged crystals tremble
      c.group.rotation.z = c.hp < 3 ? Math.sin(t * 40) * 0.015 * (3 - c.hp) : 0;
    }

    for (const d of dust) {
      if (d.life <= 0) continue;
      d.life -= dt * 1.6;
      d.m.position.addScaledVector(d.v, dt);
      d.v.multiplyScalar(1 - dt * 2);
      d.m.scale.setScalar(1 + (1 - d.life) * 2.5);
      d.m.material.opacity = Math.max(0, d.life) * 0.5;
      if (d.life <= 0) d.m.visible = false;
    }

    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.life -= dt;
      o.g.position.addScaledVector(o.v, dt);
      o.g.children[1].scale.setScalar(1 + Math.sin(t * 40) * 0.15);
      const p = o.g.position;
      const hit = crystals.find((c) => c.alive && Math.hypot(c.x - p.x, c.z - p.z) < c.r + 0.3 && p.y < c.group.position.y + 3.5);
      if (hit) {
        hit.hit = 1;
        hit.hp--;
        spawnDust(p, 10, 2.5, o.color);
        const shattered = hit.hp <= 0;
        if (shattered) { hit.alive = false; hit.o.off = true; hit.regrow = 25; }
        api.onCrystalHit?.(hit, p.clone(), shattered);
        if (shattered) hit.group.visible = false;
        killOrb(i);
      } else if (p.y < heightAt(p.x, p.z)) {
        spawnDust(p, 6, 1.5, o.color);
        killOrb(i);
      } else if (o.life <= 0) {
        killOrb(i);
      }
    }
  }

  const api = { obstacles, crystals, spawnDust, spawnOrb, update, onCrystalHit: null };
  return api;
}
