// The mountain: a sampled distance field. The same grid drives the mesh and the physics,
// so cliffs, shelves, overhangs and caves can all be walked on or climbed.
import * as THREE from 'three';
import { grit, WEB } from './look.js';
export const ZH = 180, H = ZH * 4, BASE = 152, CELL = 1.45, EXT = 178, Y0 = -9; // zone height, summit, foot radius
const N = Math.ceil(EXT * 2 / CELL) + 1, NY = Math.ceil((H + 16 - Y0) / CELL) + 1, F = new Int16Array(N * N * NY), K = 1e-4, TA = 540, CAP = 3; // distances are stored in tenths of a millimetre to stay light on phones
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, lerp = (a, b, t) => a + (b - a) * t;
let perm = new Uint8Array(512); const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
function noise(x, y, z) { // value noise, -1..1
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
  const P = perm, a = X & 255, b = (X + 1) & 255, c = Y & 255, d = (Y + 1) & 255, e = Z & 255, f = (Z + 1) & 255, A = P[a], B = P[b], q = P[A + c], r = P[B + c], s = P[A + d], t = P[B + d];
  const u = P[q + e], v = P[s + e], w = P[q + f], g = P[s + f], m = u + (P[r + e] - u) * x, n = v + (P[t + e] - v) * x, k = w + (P[r + f] - w) * x, l = g + (P[t + f] - g) * x, M = m + (n - m) * y; return (M + (k + (l - k) * y - M) * z) / 127.5 - 1; }
export let caves = [], spires = [];
const turn = d => Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
export function* shape(seed, rnd, path) { // hands the screen a turn now and then: yields how far along it is, 0..1
  // path(y): bearing of the lantern trail, which is kept free of roofs
  const p = [...Array(256).keys()]; for (let i = 255; i; i--) { const j = rnd() * (i + 1) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  // silhouette: rock shelves every 12 m of uneven width and height; broad shoulders every 60 m for camps
  const prof = new Float32Array(TA * NY), lv = H / 12 - 2;
  for (let a = 0; a < TA; a++) { const t = a / TA * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), st = [];
    for (let l = 1; l <= lv; l++) { const camp = l % 5 == 0 && l * 12 < H - 30, y = camp ? l * 12 : l * 12 + (l % 5 == 0 ? 0 : 5 * noise(c * 2.2 + 9, s * 2.2 + l * 7.3, l)); st.push([y, camp ? 6.4 : Math.max(.15, 1.15 + 3 * noise(c * 2.6 + l * 5.1, s * 2.6, l * 3.7))]); }
    const peak = [60, 48, 36, 24, 12].map(d => H - d).map((h, i) => [h + (i ? 2.5 * noise(c * 2 + i * 4.3, s * 2, i * 2.1) : 0), i ? 2.7 + 1.3 * noise(c * 2.4, s * 2.4 + i * 6.1, i) : 6]);
    for (let j = 0; j < NY; j++) { const y = Y0 + j * CELL; let r = BASE + 11 * noise(c * 1.7, s * 1.7 + 20, 4) * sm(-2, 12, y) + 6.5 * (.5 - Math.abs(noise(c * 3.1 + 40, s * 3.1, y * .012))) * sm(4, 20, y) * (1 - sm(H - 90, H - 40, y)); for (const [h, w] of st) r -= w * sm(h - .5, h + .5, y); r -= Math.max(0, y) * .012; let L = 12; for (const [h, w] of peak) L += w * (1 - sm(h - .5, h + .5, y)); r = y < H - 60 ? Math.max(r, L) : L + Math.max(0, r - L) * (1 - sm(H - 60, H - 10, y)); if (y > H) r = 13 - (y - H) * 60; if (y < .4) r = lerp(BASE + 20, r, sm(-.4, .4, y)); prof[a * NY + j] = r; } }
  caves = []; for (let i = 0; i < 28; i++) { const y = 14 + i * 24 + rnd() * 6, d = .55 + rnd() * .3; let a = rnd() * 6.28; if (turn(a + d / 2 - path(y)) < 1) a += 1.9; const R = radius(prof, a, y), R2 = radius(prof, a + d, y + 9); caves.push({ a: [Math.sin(a) * (R + 1), y, Math.cos(a) * (R + 1)], m: [Math.sin(a + d / 2) * Math.max(R - 9, R * .6), y + 4, Math.cos(a + d / 2) * Math.max(R - 9, R * .6)], b: [Math.sin(a + d) * (R2 + 1), y + 9, Math.cos(a + d) * (R2 + 1)] }); }
  spires = []; for (let i = 0; i < 31; i++) { const y = 2 + i * 21 + rnd() * 8, a = path(y) + (rnd() < .5 ? -1 : 1) * (.8 + rnd() * 2.2), h = 13 + rnd() * 12, R = radius(prof, a, y + h * .5) + 2.5 + rnd() * 2; spires.push({ a: [Math.sin(a) * R, y - 5, Math.cos(a) * R], b: [Math.sin(a + .03) * (R - 1), y + h, Math.cos(a + .03) * (R - 1)], r0: 4, r1: 1.7, y0: y - 9, y1: y + h + 3, tower: true }); }
  for (let i = 0; i < 24; i++) { const y = 26 + i * 27 + rnd() * 8, a = path(y) + (rnd() < .5 ? -1 : 1) * (1 + rnd() * 2), d = 9 / radius(prof, a, y), at = (q, up, o) => { const R = radius(prof, q, y) + o; return [Math.sin(q) * R, y + up, Math.cos(q) * R]; }, A = at(a - d, -1, -1), B = at(a - d * .45, 4, 5.5), C = at(a + d * .45, 4.6, 5.5), D = at(a + d, 0, -1); for (const [u, v] of [[A, B], [B, C], [C, D]]) spires.push({ a: u, b: v, r0: 1.7, r1: 1.7, y0: y - 5, y1: y + 9 }); }
  const raw = new Int16Array(F.length), RS = 2600, top = new Float32Array(NY), low = new Float32Array(NY).fill(1e9); for (let a = 0; a < TA; a++) for (let j = 0; j < NY; j++) { const v = prof[a * NY + j]; if (v > top[j]) top[j] = v; if (v < low[j]) low[j] = v; }
  // bearing and radius are the same for every layer, so work them out once
  const cR = new Float64Array(N * N), cT = new Float64Array(N * N), cI = new Int16Array(N * N), cJ = new Int16Array(N * N), cF = new Float64Array(N * N); for (let k = 0, q = 0; k < N; k++) for (let i = 0; i < N; i++, q++) { const z = -EXT + k * CELL, x = -EXT + i * CELL; cR[q] = Math.sqrt(x * x + z * z); const t = cT[q] = Math.atan2(x, z), a = ((t / (Math.PI * 2) * TA) % TA + TA) % TA, n = Math.floor(a); cF[q] = a - n; cI[q] = n % TA; cJ[q] = (n + 1) % TA; }
  for (let j = 0, q = 0; j < NY; j++) { if (j % 8 == 7) yield .1 + .75 * j / NY; const y = Y0 + j * CELL, far = top[j] + 24, deep = low[j] - 22, py = path(y), near = caves.filter(c => y > c.a[1] - 5 && y < c.b[1] + 5), sp = spires.filter(c => y > c.y0 && y < c.y1);
    for (let k = 0, w = 0; k < N; k++) { const z = -EXT + k * CELL; for (let i = 0; i < N; i++, q++, w++) { const r = cR[w]; if (r > far) { raw[q] = 12 * RS; continue; } if (r < deep) { raw[q] = -12 * RS; continue; } const x = -EXT + i * CELL, p0 = prof[cI[w] * NY + j]; let f = r - (p0 + (prof[cJ[w] * NY + j] - p0) * cF[w]);
      for (const c of sp) { const dx = x - c.a[0], dz = z - c.a[2]; if (dx * dx + dz * dz > 420) continue; const q = segR(x, y, z, c); if (q < 12) { const k = clamp(.5 + (f - q) / 5, 0, 1); f = lerp(f, q, k) - 2.5 * k * (1 - k); } }
      if (f < 9 && f > -14) { let td = Math.abs(cT[w] - py) % (Math.PI * 2); if (td > Math.PI) td = Math.PI * 2 - td; const calm = sm(5, 13, td * Math.max(r, 8)), rough = y < 2 || y > H - 5 ? .12 : .3 + .7 * calm; f += rough * (2.9 * noise(x * .075, y * .095, z * .075) + 1.15 * noise(x * .21, y * .19, z * .21));
        for (const c of near) { const d = Math.min(seg(x, y, z, c.a, c.m), seg(x, y, z, c.m, c.b)); f = Math.max(f, 2.3 - d); } }
      raw[q] = clamp(f, -12, 12) * RS; } } }
  // turn it into an approximate distance
  const sx = 1, sz = N, sy = N * N, e2 = 2 * CELL; for (let j = 0, q = 0; j < NY; j++) { if (j % 32 == 31) yield .85 + .15 * j / NY; for (let k = 0; k < N; k++) for (let i = 0; i < N; i++, q++) { const w = raw[q]; if (w > 30940 || w < -30940) { F[q] = w > 0 ? CAP / K : -CAP / K; continue; } const v = w / RS; if (!i || !j || !k || i == N - 1 || k == N - 1 || j == NY - 1) { F[q] = clamp(v, -CAP, CAP) / K; continue; }
    const gx = raw[q + sx] - raw[q - sx], gz = raw[q + sz] - raw[q - sz], gy = raw[q + sy] - raw[q - sy], g = Math.sqrt(gx * gx + gz * gz + gy * gy) / e2 / RS; F[q] = clamp(v / Math.max(1, g), -CAP, CAP) / K; } }
}
function radius(prof, a, y, j) { a = ((a / (Math.PI * 2) * TA) % TA + TA) % TA; const i = Math.floor(a), f = a - i; if (j === undefined) j = clamp(Math.round((y - Y0) / CELL), 0, NY - 1); return lerp(prof[i % TA * NY + j], prof[(i + 1) % TA * NY + j], f); }
function segR(x, y, z, c) { const a = c.a, b = c.b, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return len3(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - lerp(c.r0, c.r1, t); }
function seg(x, y, z, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return len3(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t); }
export function ledge(x, y, z, w = 2.5, d = 2.3) { // flat-topped boss of rock with its top at height y
  const q = 5, i0 = Math.floor((x - q + EXT) / CELL), k0 = Math.floor((z - q + EXT) / CELL), j0 = Math.floor((y - q - Y0) / CELL), m = Math.ceil(q * 2 / CELL), l = Math.hypot(x, z) || 1, ox = x / l, oz = z / l;
  for (let j = Math.max(1, j0); j < Math.min(NY - 1, j0 + m); j++) for (let k = Math.max(1, k0); k < Math.min(N - 1, k0 + m); k++) for (let i = Math.max(1, i0); i < Math.min(N - 1, i0 + m); i++) { const X = -EXT + i * CELL - x, Y = Y0 + j * CELL - y, Z = -EXT + k * CELL - z, o = X * ox + Z * oz, t = X * oz - Z * ox, e = (Math.hypot(t / w, o / d, Math.min(0, Y) / 2.6) - 1) * 2.1, f = Math.max(Y, e), c = j * N * N + k * N + i; if (f < F[c] * K) F[c] = Math.max(-CAP, f) / K; 
    if (Y > 0 && Y < 2.6 && Math.abs(t) < w * .7 && o > -.7 && F[c] * K < .7) F[c] = Math.min(CAP, Math.max(F[c] * K, Math.min(Y, .7 + o))) / K; } }
export function rock(x, y, z) { // trilinear distance to the rock
  x = (x + EXT) / CELL; y = (y - Y0) / CELL; z = (z + EXT) / CELL; if (y < 0) return CAP; if (x < 0 || z < 0 || x >= N - 1 || z >= N - 1 || y >= NY - 1) return CAP; const i = x | 0, j = y | 0, k = z | 0; x -= i; y -= j; z -= k; const q = j * N * N + k * N + i, A = N * N;
  const a = F[q] + (F[q + 1] - F[q]) * x, b = F[q + N] + (F[q + N + 1] - F[q + N]) * x, c = F[q + A] + (F[q + A + 1] - F[q + A]) * x, d = F[q + A + N] + (F[q + A + N + 1] - F[q + A + N]) * x, u = a + (b - a) * z, v = c + (d - c) * z; return (u + (v - u) * y) * K; }
export function* meshes(material) { // naive surface nets, split into chunks for culling
  const A = N * N, id = new Int32Array(A * 2), quads = [], vx = [], chunks = new Map(), out = new THREE.Group();
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) quads.push(a, d, c, b); else quads.push(a, b, c, d); };
  for (let j = 0; j < NY - 1; j++) { if (j % 32 == 31) yield .5 * j / NY; const cur = (j & 1) * A, old = A - cur; id.fill(-1, cur, cur + A); for (let k = 0; k < N - 1; k++) for (let i = 0, q = j * A + k * N, R = (F[q] < 0 ? 1 : 0) | (F[q + N] < 0 ? 4 : 0) | (F[q + A] < 0 ? 16 : 0) | (F[q + A + N] < 0 ? 64 : 0); i < N - 1; i++, q++) { const L = R; R = (F[q + 1] < 0 ? 1 : 0) | (F[q + N + 1] < 0 ? 4 : 0) | (F[q + A + 1] < 0 ? 16 : 0) | (F[q + A + N + 1] < 0 ? 64 : 0); const m = L | R << 1; if (!m || m == 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (let c = 0; c < 8; c++) for (let b = 1; b < 8; b <<= 1) { const d = c | b; if (d == c || ((m >> c & 1) == (m >> d & 1))) continue; const fa = F[q + (c & 1) + (c >> 1 & 1) * N + (c >> 2) * A], fb = F[q + (d & 1) + (d >> 1 & 1) * N + (d >> 2) * A], t = fa / (fa - fb); x += (c & 1) + (b == 1 ? t : 0); z += (c >> 1 & 1) + (b == 2 ? t : 0); y += (c >> 2) + (b == 4 ? t : 0); n++; }
    id[cur + k * N + i] = vx.length / 3; vx.push(-EXT + (i + x / n) * CELL, Y0 + (j + y / n) * CELL, -EXT + (k + z / n) * CELL); }
    if (j) for (let k = 1; k < N - 1; k++) for (let i = 1; i < N - 1; i++) { const p = k * N + i, u = cur + p; if (id[u] < 0) continue; const q = j * A + p, d = old + p, s = F[q] < 0; if (s != F[q + 1] < 0) quad(id[d - N], id[u - N], id[u], id[d], !s); if (s != F[q + N] < 0) quad(id[d - 1], id[d], id[u], id[u - 1], !s); if (s != F[q + A] < 0) quad(id[u - N - 1], id[u - 1], id[u], id[u - N], !s); } }
  const nv = vx.length / 3, nm = new Float32Array(nv * 3), ao = new Float32Array(nv), e = .8;
  for (let v = 0; v < nv; v++) { if (v % 8192 == 8191) yield .5 + .4 * v / nv; const x = vx[v * 3], y = vx[v * 3 + 1], z = vx[v * 3 + 2]; let a = rock(x + e, y, z) - rock(x - e, y, z), b = rock(x, y + e, z) - rock(x, y - e, z), c = rock(x, y, z + e) - rock(x, y, z - e), l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; nm[v * 3] = a; nm[v * 3 + 1] = b; nm[v * 3 + 2] = c;
    let o = 0; for (const [h, w] of [[1.1, .28], [2.6, .26]]) o += Math.max(0, h - rock(x + a * h, y + b * h, z + c * h)) / h * w; for (const h of [2, 4, 6.5]) if (rock(x + a * .8, y + h, z + c * .8) < 0) o += .13; ao[v] = Math.max(.22, 1 - o); }
  const tri = (a, b, c) => { const key = Math.floor(vx[a * 3 + 1] / 30) * 16 + Math.floor((Math.atan2(vx[a * 3], vx[a * 3 + 2]) / Math.PI + 1) * 7) % 14; let o = chunks.get(key); if (!o) chunks.set(key, o = { m: new Map(), p: [], n: [], a: [], i: [] });
    for (const v of [a, b, c]) { let q = o.m.get(v); if (q === undefined) { q = o.a.length; o.m.set(v, q); o.p.push(vx[v * 3], vx[v * 3 + 1], vx[v * 3 + 2]); o.n.push(nm[v * 3], nm[v * 3 + 1], nm[v * 3 + 2]); o.a.push(ao[v]); } o.i.push(q); } };
  for (let i = 0; i < quads.length; i += 4) { tri(quads[i], quads[i + 1], quads[i + 2]); tri(quads[i], quads[i + 2], quads[i + 3]); }
  for (const o of chunks.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('ao', new THREE.Float32BufferAttribute(o.a, 1)); g.setIndex(o.i); const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; m.userData.rock = true; out.add(m); }
  return out;
}
export const noise3 = noise, grid = F;

// Rock surface drawn entirely in the shader: strata, cracks, soft tops and baked shade. No image files.
export function rockMaterial(ROCK, DARK, TOP) {
  const c = a => ({ value: a.map(v => new THREE.Color(v)) }), m = new THREE.MeshLambertMaterial(); m.u = { rk: c(ROCK), dk: c(DARK), tp: c(TOP), det: { value: 1 }, grit: { value: grit }, wl: { value: -9 }, wt: { value: 0 }, wb: { value: 1 }, sky: { value: new THREE.Color(0x6fb3b5) } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, m.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float ao;varying float vAo;varying vec3 vP,vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAo=ao;vP=position;vN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vAo;varying vec3 vP,vN;uniform vec3 rk[4],dk[4],tp[4];uniform float det,wl,wt,wb;uniform vec3 sky;uniform sampler2D grit;${WEB}
      vec4 tri(vec3 p,vec3 w,out vec3 g){vec4 a=texture2D(grit,p.zy),b=texture2D(grit,p.xz),c=texture2D(grit,p.xy);a.xy-=.502;b.xy-=.502;c.xy-=.502;g=vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z;return a*w.x+b*w.y+c*w.z;}
      float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
    .replace('#include <normal_fragment_maps>', `
      vec3 fn=normalize(cross(dFdx(vP),dFdy(vP)));vec3 wn=normalize(mix(normalize(vN),fn,.38));
      float dist=length(vViewPosition),fade=det*(1.-smoothstep(45.,110.,dist));
      float big=vn(vP*.055),mid=vn(vP*vec3(.32,.5,.32)),fine=.5,grain=.5;vec3 bw=pow(abs(wn),vec3(4.)),g1=vec3(0.),g2=vec3(0.);bw/=bw.x+bw.y+bw.z;vec4 s1=vec4(0.,0.,.8,.55),s2=s1;if(det>.5){s1=tri(vP*.13,bw,g1);s2=tri(vP*.46,bw,g2);}
      if(fade>.01){fine=vn(vP*vec3(1.3,3.1,1.3)+mid*2.);grain=s2.w;fine=mix(.5,fine,fade);grain=mix(.5,grain,fade);}
      float w=vP.y+10.*(big-.5)+3.*(mid-.5),zf=clamp(w/${ZH}.,0.,3.999);int zi=int(zf);int zj=min(zi+1,3);float zt=smoothstep(.86,1.,fract(zf));
      vec3 R=mix(rk[zi],rk[zj],zt),D=mix(dk[zi],dk[zj],zt),T=mix(tp[zi],tp[zj],zt);
      float bed=.5+.5*sin(vP.y*1.25+big*9.+mid*2.5);float crack=smoothstep(.18,.42,fine);
      vec3 col=mix(D,R,clamp(.25+.45*bed+.55*(mid-.3)+.35*(fine-.5),0.,1.));col*=mix(1.,.66+.34*crack,fade)*(.9+.2*grain);
      float top=smoothstep(.6,.74,wn.y+(fine-.5)*.22+(mid-.5)*.2);if(vP.y<2.4)T=mix(T,vec3(.62,.47,.27),smoothstep(2.4,.9,vP.y+mid*1.2));
      // ground: worn earth, damp stains and pebbles break up the green, the snow and the sand
      float stain=vn(vP*.21+7.),spot=smoothstep(.54,.7,stain+(s1.w-.5)*.55),dry=smoothstep(.6,.74,vn(vP*.47+31.)+(s2.w-.5)*.5);vec3 G=T*(.66+.42*mid+.45*(s2.w-.4)*fade+.3*(s1.w-.5));G=mix(G,G*vec3(.62,.50,.40),spot*.75);G=mix(G,G*vec3(1.28,1.18,.86),dry*.5);if(vP.y<2.4)G*=1.+.07*sin(dot(vP.xz,vec2(2.6,1.1))+mid*7.)*fade;
      G*=1.-.3*smoothstep(.5,.8,min(G.r,min(G.g,G.b)));col=mix(col*(.74+.5*s1.w),G,top);col*=mix(1.,smoothstep(.2,.55,s2.w)*.5+.5,fade*(1.-top*.65))*mix(1.,smoothstep(.25,.55,s1.w)*.45+.55,det*(1.-top*.65));
      // where it shines: ice sheets, ore veins, rock wetted by the rising dark
      float icy=clamp(1.-abs(w/${ZH}.-2.5)*2.6+.8,0.,1.)*smoothstep(.38,.6,mid+(s1.z-.6)*.5),ore=clamp(1.6-abs(w/${ZH}.-1.5)*2.6,0.,1.)*smoothstep(.93,.99,bed)*(1.-top),wet=smoothstep(4.5,.2,vP.y-wl+mid*2.5);
      eRough=clamp(mix(.62+.45*s1.z,.95,top*.6),.3,1.);eRough=mix(eRough,.16+.2*s2.z,icy*(1.-top*.5));eRough=mix(eRough,.3,ore);eRough=mix(eRough,.15+.15*s2.z,wet);if(det<.5)eRough=1.;col*=1.-.42*wet;col=mix(col,col*vec3(1.5,1.2,.7),ore*.6);eThin=icy*.22;eSky=sky;eRim=.3*(1.-wet);
      float sh=mix(vAo,1.,.05);col*=mix(vec3(.42,.46,.62),vec3(1.),sh)*mix(.62,1.,sh);
      diffuseColor.rgb=col;
      wn=normalize(wn+(g1*1.5+g2*1.15*mix(.35,1.,fade))*det*(1.-top*.72)*(1.-.55*icy));
      float under=(.16*smoothstep(11.,1.,vP.y-wl)+.84*smoothstep(1.2,-1.,vP.y-wl)+.45*smoothstep(7.,.5,vP.y-wl)*(1.-top))*wb;if(under>.01&&det>.5){vec2 cu=abs(fn.y)>.55?vP.xz:vec2(vP.x+vP.z,vP.y*1.3);totalEmissiveRadiance+=diffuseColor.rgb*vec3(.75,1.25,1.2)*web(cu*1.05,wt*.9)*under*1.1;}
      normal=normalize((viewMatrix*vec4(wn,0.)).xyz);`); };
  return m;
}
