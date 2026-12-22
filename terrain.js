// The mountain: a sampled distance field. The same grid drives the mesh and the physics,
// so cliffs, shelves, overhangs and caves can all be walked on or climbed.
import * as THREE from 'three';
export const H = 240, CELL = 1.45, EXT = 94, Y0 = -9;
const N = Math.ceil(EXT * 2 / CELL) + 1, NY = Math.ceil((H + 16 - Y0) / CELL) + 1, F = new Float32Array(N * N * NY), TA = 360, CAP = 3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, lerp = (a, b, t) => a + (b - a) * t;
let perm = new Uint8Array(512);
function noise(x, y, z) { // value noise, -1..1
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
  const h = (a, b, c) => perm[perm[perm[(X + a) & 255] + ((Y + b) & 255)] + ((Z + c) & 255)];
  return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), x), lerp(h(0, 1, 0), h(1, 1, 0), x), y), lerp(lerp(h(0, 0, 1), h(1, 0, 1), x), lerp(h(0, 1, 1), h(1, 1, 1), x), y), z) / 127.5 - 1; }
export let caves = [];
export function shape(seed, rnd) {
  const p = [...Array(256).keys()]; for (let i = 255; i; i--) { const j = rnd() * (i + 1) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  // silhouette: 18 rock shelves of uneven width and height; broad shoulders every 60 m for camps
  const prof = new Float32Array(TA * NY), lv = 18;
  for (let a = 0; a < TA; a++) { const t = a / TA * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), st = [];
    for (let l = 1; l <= lv; l++) { const camp = l % 5 == 0 && l < 16, y = camp ? l * 12 : l * 12 + (l % 5 == 0 ? 0 : 3.4 * noise(c * 2.2 + 9, s * 2.2 + l * 7.3, l)); st.push([y, camp ? 7.5 : Math.max(.2, 2.2 + 3.2 * noise(c * 2.6 + l * 5.1, s * 2.6, l * 3.7))]); }
    const peak = [180, 192, 204, 216, 228].map((h, i) => [h + (i ? 2.5 * noise(c * 2 + i * 4.3, s * 2, i * 2.1) : 0), i ? 2.7 + 1.3 * noise(c * 2.4, s * 2.4 + i * 6.1, i) : 6]);
    for (let j = 0; j < NY; j++) { const y = Y0 + j * CELL; let r = 75 + 7 * noise(c * 1.7, s * 1.7 + 20, 4) * sm(-2, 12, y); for (const [h, w] of st) r -= w * sm(h - .5, h + .5, y); r -= Math.max(0, y) * .035; let L = 12; for (const [h, w] of peak) L += w * (1 - sm(h - .5, h + .5, y)); r = y < 180 ? Math.max(r, L) : L + Math.max(0, r - L) * (1 - sm(180, 230, y)); if (y > H) r = 13 - (y - H) * 60; if (y < .4) r = lerp(90, r, sm(-.4, .4, y)); prof[a * NY + j] = r; } }
  caves = []; for (let i = 0; i < 7; i++) { const y = 14 + i * 21 + rnd() * 6, a = rnd() * 6.28, d = .55 + rnd() * .3, R = radius(prof, a, y), R2 = radius(prof, a + d, y + 9); caves.push({ a: [Math.sin(a) * (R + 1), y, Math.cos(a) * (R + 1)], m: [Math.sin(a + d / 2) * Math.max(R - 9, R * .6), y + 4, Math.cos(a + d / 2) * Math.max(R - 9, R * .6)], b: [Math.sin(a + d) * (R2 + 1), y + 9, Math.cos(a + d) * (R2 + 1)] }); }
  const raw = new Float32Array(F.length);
  for (let j = 0, q = 0; j < NY; j++) { const y = Y0 + j * CELL, near = caves.filter(c => y > c.a[1] - 5 && y < c.b[1] + 5);
    for (let k = 0; k < N; k++) { const z = -EXT + k * CELL; for (let i = 0; i < N; i++, q++) { const x = -EXT + i * CELL, r = Math.hypot(x, z); let f = r - radius(prof, Math.atan2(x, z), y, j);
      if (f < 9 && f > -14) { const rough = y < 2 || y > H - 5 ? .12 : 1; f += rough * (2.1 * noise(x * .085, y * .11, z * .085) + .9 * noise(x * .24, y * .2, z * .24));
        for (const c of near) { const d = Math.min(seg(x, y, z, c.a, c.m), seg(x, y, z, c.m, c.b)); f = Math.max(f, 2.3 - d); } }
      raw[q] = clamp(f, -12, 12); } } }
  // turn it into an approximate distance
  const sx = 1, sz = N, sy = N * N, e2 = 2 * CELL; for (let j = 0, q = 0; j < NY; j++) for (let k = 0; k < N; k++) for (let i = 0; i < N; i++, q++) { const v = raw[q]; if (Math.abs(v) > 11.9 || !i || !j || !k || i == N - 1 || k == N - 1 || j == NY - 1) { F[q] = clamp(v, -CAP, CAP); if (j && Math.abs(v) < 12) continue; continue; }
    const g = Math.hypot(raw[q + sx] - raw[q - sx], raw[q + sz] - raw[q - sz], raw[q + sy] - raw[q - sy]) / e2; F[q] = clamp(v / Math.max(1, g), -CAP, CAP); }
}
function radius(prof, a, y, j) { a = ((a / (Math.PI * 2) * TA) % TA + TA) % TA; const i = Math.floor(a), f = a - i; if (j === undefined) j = clamp(Math.round((y - Y0) / CELL), 0, NY - 1); return lerp(prof[i % TA * NY + j], prof[(i + 1) % TA * NY + j], f); }
function seg(x, y, z, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t); }
export function rock(x, y, z) { // trilinear distance to the rock
  x = (x + EXT) / CELL; y = (y - Y0) / CELL; z = (z + EXT) / CELL; if (y < 0) return CAP; if (x < 0 || z < 0 || x >= N - 1 || z >= N - 1 || y >= NY - 1) return CAP; const i = x | 0, j = y | 0, k = z | 0; x -= i; y -= j; z -= k; const q = j * N * N + k * N + i, A = N * N;
  const a = F[q] + (F[q + 1] - F[q]) * x, b = F[q + N] + (F[q + N + 1] - F[q + N]) * x, c = F[q + A] + (F[q + A + 1] - F[q + A]) * x, d = F[q + A + N] + (F[q + A + N + 1] - F[q + A + N]) * x, u = a + (b - a) * z, v = c + (d - c) * z; return u + (v - u) * y; }
export function meshes(color, material) { // naive surface nets, split into chunks for culling
  const A = N * N, id = new Int32Array(F.length).fill(-1), vx = [], chunks = new Map(), out = new THREE.Group();
  for (let j = 0; j < NY - 1; j++) for (let k = 0; k < N - 1; k++) for (let i = 0; i < N - 1; i++) { const q = j * A + k * N + i; let m = 0; for (let c = 0; c < 8; c++) if (F[q + (c & 1) + (c >> 1 & 1) * N + (c >> 2) * A] < 0) m |= 1 << c; if (!m || m == 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (let c = 0; c < 8; c++) for (let b = 1; b < 8; b <<= 1) { const d = c | b; if (d == c || ((m >> c & 1) == (m >> d & 1))) continue; const fa = F[q + (c & 1) + (c >> 1 & 1) * N + (c >> 2) * A], fb = F[q + (d & 1) + (d >> 1 & 1) * N + (d >> 2) * A], t = fa / (fa - fb); x += (c & 1) + (b == 1 ? t : 0); z += (c >> 1 & 1) + (b == 2 ? t : 0); y += (c >> 2) + (b == 4 ? t : 0); n++; }
    id[q] = vx.length / 3; vx.push(-EXT + (i + x / n) * CELL, Y0 + (j + y / n) * CELL, -EXT + (k + z / n) * CELL); }
  const tri = (a, b, c) => { a *= 3; b *= 3; c *= 3; const y = vx[a + 1], key = Math.floor(y / 40) * 16 + Math.floor((Math.atan2(vx[a], vx[a + 2]) / Math.PI + 1) * 4) % 8; let o = chunks.get(key); if (!o) chunks.set(key, o = { p: [], c: [] });
    const ux = vx[b] - vx[a], uy = vx[b + 1] - y, uz = vx[b + 2] - vx[a + 2], wx = vx[c] - vx[a], wy = vx[c + 1] - y, wz = vx[c + 2] - vx[a + 2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; o.p.push(vx[a], y, vx[a + 2], vx[b], vx[b + 1], vx[b + 2], vx[c], vx[c + 1], vx[c + 2]); const k = color(vx[a], y, vx[a + 2], ny / l); for (let i = 0; i < 3; i++) o.c.push(k.r, k.g, k.b); };
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) { tri(a, c, b); tri(a, d, c); } else { tri(a, b, c); tri(a, c, d); } };
  for (let j = 1; j < NY - 1; j++) for (let k = 1; k < N - 1; k++) for (let i = 1; i < N - 1; i++) { const q = j * A + k * N + i, s = F[q] < 0; if (s != F[q + 1] < 0) quad(id[q - A - N], id[q - N], id[q], id[q - A], !s); if (s != F[q + N] < 0) quad(id[q - A - 1], id[q - A], id[q], id[q - 1], !s); if (s != F[q + A] < 0) quad(id[q - N - 1], id[q - 1], id[q], id[q - N], !s); }
  for (const o of chunks.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; m.userData.rock = true; out.add(m); }
  return out;
}
export const noise3 = noise;
