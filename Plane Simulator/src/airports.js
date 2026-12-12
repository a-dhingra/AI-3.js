// ─────────────────────────────────────────────────────────────────────────────
// Airports: painted runways (numbers, threshold bars, touchdown zone and
// aiming-point markings, centre line), taxiways, aprons, terminal, tower,
// hangars, wind sock, runway / approach / taxiway lights and working PAPI
// glide-slope lights (red/white by your angle above the touchdown point).
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { AIRPORTS, apToWorld } from './terrain.js';

const D = Math.PI / 180;

/** Each landing direction: threshold point, unit direction, name. */
export const RUNWAY_ENDS = AIRPORTS.flatMap((ap) => [0, 1].map((k) => {
  const sign = k === 0 ? 1 : -1;
  const threshold = apToWorld(ap, -sign * ap.length / 2, 0, ap.elev);
  const dir = apToWorld(ap, sign, 0).sub(apToWorld(ap, 0, 0)).normalize();
  return { ap, name: `${ap.name} · RWY ${ap.ends[k]}`, short: ap.ends[k], threshold, dir, sign, heading: (ap.heading + (k ? Math.PI : 0)) % (2 * Math.PI) };
}));

function runwayTexture(ap) {
  const W = ap.width, L = ap.length;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 4096;
  const g = c.getContext('2d');
  g.fillStyle = '#3b3d41';
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.07})`;
    g.fillRect(Math.random() * 256, Math.random() * 4096, 2 + Math.random() * 6, 2 + Math.random() * 10);
  }
  // Work in metres: x across (0..W), y along from the far end (0) to the near end (L).
  g.scale(c.width / W, c.height / L);
  const white = 'rgba(245,245,240,0.92)';
  // Rubber deposits in the touchdown zones
  for (const y0 of [150, L - 650]) {
    const grd = g.createLinearGradient(0, y0, 0, y0 + 500);
    grd.addColorStop(0, 'rgba(15,15,15,0)'); grd.addColorStop(0.5, 'rgba(15,15,15,0.45)'); grd.addColorStop(1, 'rgba(15,15,15,0)');
    g.fillStyle = grd;
    g.fillRect(W * 0.2, y0, W * 0.6, 500);
  }
  g.fillStyle = white;
  g.fillRect(1.5, 0, 0.9, L); g.fillRect(W - 2.4, 0, 0.9, L); // edge lines
  for (let y = 120; y < L - 120; y += 50) g.fillRect(W / 2 - 0.45, y, 0.9, 30); // centre line

  const end = (num, flip) => {
    g.save();
    if (flip) { g.translate(W, L); g.rotate(Math.PI); }
    // y measured from this end toward the runway middle: near end is at y = L.
    const bars = W > 40 ? 8 : 6;
    for (let i = 0; i < bars; i++) {
      const x = 3 + i * 1.8 * 1.6;
      g.fillRect(x, L - 36, 1.8, 30);
      g.fillRect(W - x - 1.8, L - 36, 1.8, 30);
    }
    // (The runway designator is a separate high-resolution decal: see numberDecal.)
    // aiming points + touchdown zone marks
    if (L > 1500) {
      g.fillRect(W * 0.18, L - 400 - 45, 8, 45); g.fillRect(W * 0.82 - 8, L - 400 - 45, 8, 45);
      for (const [d, n] of [[150, 3], [300, 3], [600, 2], [750, 2], [900, 1]]) {
        for (let k = 0; k < n; k++) { g.fillRect(W * 0.12 + k * 2.2, L - d - 22, 1.5, 22); g.fillRect(W * 0.88 - k * 2.2 - 1.5, L - d - 22, 1.5, 22); }
      }
    }
    g.restore();
  };
  end(ap.ends[0], false);
  end(ap.ends[1], true);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

/**
 * Runway designator ("36", "18" …) as its own crisp decal. The runway texture
 * covers ~1.3 px per metre along its length, far too coarse for 20 m glyphs.
 */
function numberDecal(ap, num, flip) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(232,232,226,0.88)';
  g.font = '900 420px "Helvetica Neue", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.save();
  g.translate(256, 270);
  g.scale(0.62, 1.12); // painted designators are tall and narrow
  g.fillText(num, 0, 0);
  g.restore();
  // Weathering: knock a little paint off so it sits in the asphalt.
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.35})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 5, 2 + Math.random() * 5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.7,
    polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  const size = Math.min(22, ap.width * 0.46);
  const m = slab(ap, flip ? ap.length / 2 - 58 : -ap.length / 2 + 58, 0, size, size, mat, 0.17);
  if (flip) m.rotation.y += Math.PI;
  return m;
}

/** Flat rectangle in runway-local coordinates. */
function slab(ap, along, across, len, wid, mat, y = 0.12) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wid, len).rotateX(-Math.PI / 2), mat);
  m.position.copy(apToWorld(ap, along, across, ap.elev + y));
  m.rotation.y = -ap.heading;
  m.receiveShadow = true;
  return m;
}

// Glowing point lights (one draw call per set) with a minimum on-screen size.
function lightPoints(positions, colors, size, minPx) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { size: { value: size }, minPx: { value: minPx }, intensity: { value: 1 }, scale: { value: 800 } },
    vertexShader: `
      attribute vec3 color; varying vec3 vColor; uniform float size, minPx, scale;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = max(minPx, size * scale / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vColor; uniform float intensity;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, d);
        a = a * a;
        gl_FragColor = vec4(vColor * intensity * (0.6 + 0.8 * a), a * intensity);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

export function buildAirports() {
  const group = new THREE.Group();
  const asphalt = new THREE.MeshStandardMaterial({ color: '#46484c', roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#8b8a85', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const yellow = new THREE.MeshBasicMaterial({ color: '#d8b43a', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const pos = [], col = [];
  const light = (ap, along, across, color, y = 0.5) => {
    const p = apToWorld(ap, along, across, ap.elev + y);
    pos.push(p.x, p.y, p.z);
    col.push(color.r, color.g, color.b);
  };
  const WHITE = new THREE.Color(1, 0.92, 0.75), GREEN = new THREE.Color(0.2, 1, 0.35), RED = new THREE.Color(1, 0.15, 0.1), BLUE = new THREE.Color(0.25, 0.45, 1);
  const papis = [];

  for (const ap of AIRPORTS) {
    const W = ap.width, L = ap.length;
    const rwMat = new THREE.MeshStandardMaterial({ map: runwayTexture(ap), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    group.add(slab(ap, 0, 0, L, W, rwMat, 0.15));
    group.add(numberDecal(ap, ap.ends[0], false), numberDecal(ap, ap.ends[1], true));
    for (const p of ap.paved) {
      const isApron = p.wid > 100 && p.len > 100;
      group.add(slab(ap, p.along, p.across, p.len, p.wid, isApron ? concrete : asphalt, 0.1));
      if (!isApron) group.add(slab(ap, p.along, p.across, p.len > p.wid ? p.len : 0.6, p.len > p.wid ? 0.6 : p.wid, yellow, 0.13));
    }
    // Runway lights
    for (let a = -L / 2; a <= L / 2; a += 60) { light(ap, a, -W / 2 - 1.5, WHITE); light(ap, a, W / 2 + 1.5, WHITE); }
    for (let a = -L / 2 + 15; a < L / 2; a += 30) light(ap, a, 0, WHITE, 0.2);
    for (let x = -W / 2; x <= W / 2; x += 3) {
      light(ap, -L / 2 - 1, x, GREEN); light(ap, L / 2 + 1, x, GREEN);
      light(ap, -L / 2 - 4, x, RED); light(ap, L / 2 + 4, x, RED);
    }
    // Approach lights (900 m) with a cross bar at 300 m
    for (const s of [-1, 1]) {
      for (let d = 60; d <= 900; d += 30) for (let x = -2; x <= 2; x += 1) light(ap, s * (L / 2 + d), x * 1.2, WHITE, 1.5);
      for (let x = -15; x <= 15; x += 1.5) light(ap, s * (L / 2 + 300), x, WHITE, 1.5);
    }
    for (const p of ap.paved) {
      if (p.wid > 100 && p.len > 100) continue;
      const along = p.len > p.wid;
      const n = Math.max(p.len, p.wid);
      for (let d = -n / 2; d <= n / 2; d += 50) {
        if (along) { light(ap, p.along + d, p.across - p.wid / 2, BLUE, 0.3); light(ap, p.along + d, p.across + p.wid / 2, BLUE, 0.3); }
        else { light(ap, p.along - p.len / 2, p.across + d, BLUE, 0.3); light(ap, p.along + p.len / 2, p.across + d, BLUE, 0.3); }
      }
    }
    // PAPI: four boxes left of each touchdown zone (outer light first: 3.5°, 3.17°, 2.83°, 2.5°)
    for (const s of [1, -1]) {
      const along = -s * (L / 2 - 300);
      const unit = { ap, along, sign: s, lights: [] };
      for (let i = 0; i < 4; i++) {
        const across = -s * (W / 2 + 15 + (3 - i) * 9);
        const box = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1.2), new THREE.MeshStandardMaterial({ color: '#d0d0d0' }));
        box.position.copy(apToWorld(ap, along, across, ap.elev + 0.6));
        box.rotation.y = -ap.heading;
        group.add(box);
        unit.lights.push({ angle: [3.5, 3.17, 2.83, 2.5][i] * D, pos: apToWorld(ap, along - s * 0.8, across, ap.elev + 0.9) });
      }
      papis.push(unit);
    }
    buildings(ap, group);
  }

  const lights = lightPoints(pos, col, 1.8, 3);
  group.add(lights);

  const papiPos = [], papiCol = [];
  for (const u of papis) for (const l of u.lights) { papiPos.push(l.pos.x, l.pos.y, l.pos.z); papiCol.push(1, 0, 0); }
  const papiPts = lightPoints(papiPos, papiCol, 3, 3.5);
  group.add(papiPts);

  return {
    group,
    /** night 0..1 brightens the lights; viewer = aircraft position for PAPI colours. */
    update(viewer, night, pxScale) {
      lights.material.uniforms.intensity.value = 0.25 + night * 0.9;
      papiPts.material.uniforms.intensity.value = 0.8 + night * 0.5;
      lights.material.uniforms.scale.value = papiPts.material.uniforms.scale.value = pxScale;
      const c = papiPts.geometry.attributes.color;
      let k = 0;
      for (const u of papis) {
        // Distance from the PAPI measured back along the approach.
        const ap = u.ap;
        const box = apToWorld(ap, u.along, 0, ap.elev);
        const dir = apToWorld(ap, u.sign, 0).sub(apToWorld(ap, 0, 0));
        const dist = -((viewer.x - box.x) * dir.x + (viewer.z - box.z) * dir.z);
        const ang = Math.atan2(viewer.y - ap.elev, Math.max(dist, 1));
        for (const l of u.lights) {
          const white = dist > 0 && ang > l.angle;
          c.setXYZ(k++, 1, white ? 1 : 0.1, white ? 0.95 : 0.08);
        }
      }
      c.needsUpdate = true;
    },
  };
}

function buildings(ap, group) {
  const add = (geo, mat, along, across, y = 0, rot = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(apToWorld(ap, along, across, ap.elev + y));
    m.rotation.y = -ap.heading + rot;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const wall = new THREE.MeshStandardMaterial({ color: '#d9dadc', roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: '#2e4a63', roughness: 0.1, metalness: 0.8, emissive: '#000000' });
  const roof = new THREE.MeshStandardMaterial({ color: '#7d8288', roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide });
  const big = ap.length > 2500;
  // Tower: shaft + glass cab
  const towerAlong = big ? 600 : 0, towerAcross = big ? 560 : 200;
  add(new THREE.CylinderGeometry(5, 7, big ? 42 : 18, 14).translate(0, big ? 21 : 9, 0), wall, towerAlong, towerAcross);
  add(new THREE.CylinderGeometry(9, 8, 6, 8).translate(0, (big ? 42 : 18) + 3, 0), glass, towerAlong, towerAcross);
  add(new THREE.CylinderGeometry(10, 10, 1.2, 8).translate(0, (big ? 48 : 24) + 0.6, 0), wall, towerAlong, towerAcross);
  ap.tower = apToWorld(ap, towerAlong, towerAcross, ap.elev + (big ? 45 : 21));
  if (big) {
    add(new THREE.BoxGeometry(70, 16, 900).translate(0, 8, 0), wall, 0, 600);
    add(new THREE.BoxGeometry(72, 9, 900).translate(0, 7, 0), glass, 0, 598);
    for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(30, 30, 90, 16, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), roof, -1000 + i * 75, 600, 0, 0);
  } else {
    add(new THREE.CylinderGeometry(18, 18, 50, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), roof, 0, 190);
  }
  // Wind sock
  const pole = add(new THREE.CylinderGeometry(0.15, 0.15, 8, 6).translate(0, 4, 0), wall, -ap.length / 2 + 200, -ap.width / 2 - 70);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(0.7, 4, 10, 1, true).rotateZ(Math.PI / 2).translate(2.2, 7.6, 0),
    new THREE.MeshStandardMaterial({ color: '#ff6a1a', side: THREE.DoubleSide }));
  pole.add(sock);
}
