// Loads the CC0 KayKit models (Kay Lousberg, kaylousberg.com) and turns them into cheap instanced scenery.
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
const loader = new GLTFLoader(), mats = new Map();
export const props = {};
export async function loadProps() {
  for (const g of await Promise.all(['props', 'food'].map(n => loader.loadAsync(`./models/${n}.glb`)))) { g.scene.updateMatrixWorld(true);
  for (const n of g.scene.children) {
    const geos = []; let mat;
    n.traverse(o => { if (!o.isMesh) return; const q = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv']) q.setAttribute(a, o.geometry.attributes[a]); q.setIndex(o.geometry.index); geos.push(q.clone().applyMatrix4(o.matrixWorld));
      const k = o.material.map?.source.uuid || o.material.uuid; if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ map: o.material.map, side: o.material.side })); mat = mats.get(k); });
    if (!geos.length) continue; const geo = mergeGeometries(geos); geo.computeBoundingBox();
    props[(n.userData.name || n.name).replace('@', '')] = { geo, mat, box: geo.boundingBox, size: geo.boundingBox.getSize(new THREE.Vector3()) };
  } }
}
export const loadCharacter = n => loader.loadAsync(`./models/${n}.glb`);
export function propMesh(name, size = 0, own = false) { // size: scale so the longest side matches
  const p = props[name], m = new THREE.Mesh(p.geo, own ? p.mat.clone() : p.mat); if (size) m.scale.setScalar(size / Math.max(p.size.x, p.size.y, p.size.z)); m.castShadow = true; return m;
}
export class Instances { // grouped by model, height band and side of the tower so most of it can be culled
  constructor() { this.m = new Map(); }
  add(name, matrix, color, solid = true) { const p = new THREE.Vector3().setFromMatrixPosition(matrix), band = Math.floor(p.y / 12), sec = Math.floor((Math.atan2(p.x, p.z) / Math.PI + 1) * 7) % 14, k = [name, band, sec, +solid].join(); let l = this.m.get(k); if (!l) this.m.set(k, l = { name, band, solid, a: [] }); l.a.push([matrix, color]); }
  flush(parent) { const out = [], c = new THREE.Color();
    for (const { name, band, solid, a } of this.m.values()) { const p = props[name], m = new THREE.InstancedMesh(p.geo, p.mat, a.length); a.forEach(([x, col], i) => { m.setMatrixAt(i, x); m.setColorAt(i, c.set(col ?? 0xffffff)); }); m.castShadow = solid; m.receiveShadow = true; m.computeBoundingSphere(); m.userData.y = band * 12 + 6; m.userData.shared = true; m.userData.name = name; parent.add(m); out.push(m); }
    return out; }
}
