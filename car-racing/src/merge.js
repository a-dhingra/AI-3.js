// ─────────────────────────────────────────────────────────────────────────────
// Draw-call reduction: bake every plain mesh under `root` into one mesh per
// material. Use it on things whose parts never move relative to each other.
// ─────────────────────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function slice(geo, start, count) {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a = geo.attributes[name];
    const end = Math.min(a.count, start + count);
    out.setAttribute(name, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, end * a.itemSize), a.itemSize));
  }
  return out;
}

export function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    // A mesh with several materials is split along its geometry groups.
    const multi = Array.isArray(o.material);
    const parts = multi
      ? o.geometry.groups.map((g) => ({ mat: o.material[g.materialIndex], start: g.start, count: g.count }))
      : [{ mat: o.material, start: 0, count: Infinity }];
    for (const p of parts) {
      const key = `${p.mat.uuid}|${o.castShadow}|${o.receiveShadow}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ ...p, o, multi });
    }
  });

  const replaced = new Set();
  for (const parts of buckets.values()) {
    if (parts.length === 1 && !parts[0].multi) continue; // already a single draw call
    const geos = parts.map(({ o, start, count }) => {
      const flat = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      return slice(flat, start, count).applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, o.matrixWorld));
    });
    const mesh = new THREE.Mesh(mergeGeometries(geos), parts[0].mat);
    mesh.castShadow = parts[0].o.castShadow;
    mesh.receiveShadow = parts[0].o.receiveShadow;
    root.add(mesh);
    for (const p of parts) replaced.add(p.o);
  }
  for (const o of replaced) { o.removeFromParent(); o.geometry.dispose(); }
}
