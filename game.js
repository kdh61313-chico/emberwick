// EMBERWICK — original climbing game.
// Physics runs in "unrolled" space: x = arc length round the tower, y = up, z = distance out from the wall.
// Every ledge is therefore a plain box; only rendering bends it round the cylinder.
import * as THREE from 'three';
const $ = s => document.querySelector(s), R = 30, C = 2 * Math.PI * R, H = 240, PW = .35, PH = 1.3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const wrap = d => ((d + C / 2) % C + C) % C - C / 2;
const ZONES = [
  { n: '조수 폐허', c: [0x3f7f80, 0x7fb0a0], fog: 0x6fb3b5, sky: 0x2f6f95, tip: '벽을 바라보고 붙잡으면 어디든 오를 수 있습니다' },
  { n: '멈춘 태엽', c: [0x7d5238, 0xc08a4c], fog: 0xd9a26c, sky: 0x7a5a86, tip: '황동 승강판을 타세요. 위에서 태엽추가 떨어집니다' },
  { n: '유리 서리', c: [0x6d86b8, 0xc3d9ee], fog: 0x9fb9dc, sky: 0x33477e, tip: '벽이 미끄러워 빛이 빨리 닳고, 돌풍이 옆으로 밉니다' },
  { n: '별의 화로', c: [0x40263f, 0x9c4038], fog: 0x5b2b4c, sky: 0x120d2c, tip: '붉게 달아오르는 벽은 곧 불을 뿜습니다' }];
const zoneOf = y => clamp(Math.floor(y / 60), 0, 3);

/* ---------- scene ---------- */
const ren = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true });
ren.setPixelRatio(Math.min(devicePixelRatio, 1.75)); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .1, 600);
scene.fog = new THREE.Fog(0x6fb3b5, 22, 120);
const hemi = new THREE.HemisphereLight(0xdcefff, 0x4a4058, 1.5), sun = new THREE.DirectionalLight(0xffe2b8, 2.4);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.002; sun.shadow.normalBias = .06;
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
const lamp = new THREE.PointLight(0xffa94d, 14, 13, 1.6); scene.add(hemi, sun, sun.target, lamp);
const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, s: { value: 0 } },
  vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 a,b;uniform float s;varying vec3 p;float h(vec3 q){return fract(sin(dot(q,vec3(127.1,311.7,74.7)))*43758.5);}
  void main(){vec3 c=mix(a,b,smoothstep(-.05,.65,p.y));vec3 q=p*70.;float d=length(fract(q)-.5);c+=s*step(.985,h(floor(q)))*smoothstep(.22,.0,d);gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` }));
scene.add(sky);
function world(x, y, z, o = new THREE.Vector3()) { const t = x / R, r = R + z; return o.set(r * Math.sin(t), y, r * Math.cos(t)); }
const glowT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(.25, '#fff8'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const glow = (col, s, o = .8) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: col, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.setScalar(s); return m; };
const mat = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, flatShading: true, emissive: e });
const draftM = new THREE.MeshBasicMaterial({ color: 0xe9fff4, transparent: true, opacity: .5, depthWrite: false });
const vmat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .9 });

/* ---------- hero: a paper lantern with legs ---------- */
const hero = new THREE.Group(), body = new THREE.Group(); hero.add(body); scene.add(hero);
const paper = new THREE.MeshStandardMaterial({ color: 0xffc98a, emissive: 0xff8a2a, emissiveIntensity: .75, roughness: .7, flatShading: true });
const wood = mat(0x4a2f2a), teal = mat(0x2fa39a);
const add = (g, m, x, y, z, p = body) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
add(new THREE.CylinderGeometry(.27, .33, .3, 8), paper, 0, .88, 0); add(new THREE.CylinderGeometry(.33, .24, .3, 8), paper, 0, .58, 0);
add(new THREE.CylinderGeometry(.22, .29, .08, 8), wood, 0, 1.06, 0); add(new THREE.CylinderGeometry(.24, .2, .08, 8), wood, 0, .4, 0);
add(new THREE.TorusGeometry(.12, .025, 5, 10), wood, 0, 1.18, 0); add(new THREE.CylinderGeometry(.345, .345, .1, 8), teal, 0, .73, 0);
const eye = new THREE.MeshBasicMaterial({ color: 0x2a1712 });
for (const s of [-1, 1]) add(new THREE.SphereGeometry(.035, 8, 6), eye, s * .1, .9, .285).scale.y = 1.5;
const limb = (x, y, m, l) => { const g = new THREE.Group(); g.position.set(x, y, 0); body.add(g); add(new THREE.CylinderGeometry(.045, .05, l, 6), wood, 0, -l / 2, 0, g); add(new THREE.IcosahedronGeometry(.085, 0), m, 0, -l, .02, g); return g; };
const arms = [limb(-.33, .8, teal, .36), limb(.33, .8, teal, .36)], legs = [limb(-.12, .4, wood, .32), limb(.12, .4, wood, .32)];
const tail = [0, 1, 2, 3].map(i => add(new THREE.BoxGeometry(.16 - i * .02, .04, .2), teal, 0, .73, -.4 - i * .18));
const hat = add(new THREE.ConeGeometry(1.05, .42, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xff9ac8, emissive: 0x7a2a50, side: THREE.DoubleSide, flatShading: true }), 0, 1.75, 0); hat.visible = false;
const ghost = new THREE.Group(), ghM = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: .35, depthWrite: false }); { const m = new THREE.Mesh(new THREE.CylinderGeometry(.27, .27, .7, 8), ghM); m.position.y = .7; ghost.add(m, glow(0x9fe8ff, 1.8, .3)); ghost.children[1].position.y = .7; } scene.add(ghost);
const halo = glow(0xff9d3c, 2.6, .45); halo.position.y = .8; body.add(halo);

/* ---------- level ---------- */
let blocks, moving, pickups, vents, ribbons, camps, drafts, crumbs, level = null, seed = 1, rnd;
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (a, b, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
class Geo { constructor() { this.p = []; this.c = []; }
  quad(a, b, c, d, col) { this.p.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) this.c.push(col.r, col.g, col.b); }
  mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, vmat); m.castShadow = m.receiveShadow = true; return m; } }
const tint = (z, k, d = 0) => new THREE.Color(ZONES[z].c[0]).lerp(new THREE.Color(ZONES[z].c[1]), clamp(k, 0, 1)).offsetHSL(0, 0, d);
function bend(geo, b, base = 0) { // subdivided, slightly eroded box
  const nx = Math.max(1, Math.round((b.x1 - b.x0) / 1.4)), ny = Math.max(1, Math.round((b.y1 - b.y0) / 1.2)), nz = Math.max(1, Math.round((b.z1 - b.z0) / 1.4)), z = zoneOf((b.y0 + b.y1) / 2);
  const P = (i, j, k) => { let x = lerp(b.x0, b.x1, i / nx), y = lerp(b.y0, b.y1, j / ny), q = lerp(b.z0, b.z1, k / nz); const e = .2;
    if (!b.mv) { if (i == 0) x += e * hash(j, k, b.x0); if (i == nx) x -= e * hash(j, k, b.x1); if (j == 0) y += e * 2 * hash(i, k, b.y0); if (k == nz) q -= e * hash(i, j, b.x0 + 3); if (j == ny) y -= .05 * hash(i, k, 5); }
    return world(x, y - base, q).toArray(); };
  const sh = (i, j) => tint(z, hash(i, j, b.x0) * .55 + .1), topC = (i, j) => b.mv ? new THREE.Color(0xe0b04e) : tint(z, .8 + hash(i, j) * .2, .06);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) geo.quad(P(i, j, nz), P(i + 1, j, nz), P(i + 1, j + 1, nz), P(i, j + 1, nz), sh(i, j));
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { geo.quad(P(nx, j, k + 1), P(nx, j, k), P(nx, j + 1, k), P(nx, j + 1, k + 1), sh(k, j)); geo.quad(P(0, j, k), P(0, j, k + 1), P(0, j + 1, k + 1), P(0, j + 1, k), sh(k, j)); }
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { geo.quad(P(i, ny, k + 1), P(i + 1, ny, k + 1), P(i + 1, ny, k), P(i, ny, k), topC(i, k)); geo.quad(P(i, 0, k), P(i + 1, 0, k), P(i + 1, 0, k + 1), P(i, 0, k + 1), sh(i, k)); }
}
function place(o, x, y, z) { world(x, y, z, o.position); o.rotation.y = x / R; level.add(o); return o; }
function build(s) {
  seed = s; rnd = rng(s); if (level) { scene.remove(level); level.traverse(o => o.geometry && !o.isSprite && o.geometry.dispose()); }
  level = new THREE.Group(); scene.add(level); blocks = []; moving = []; pickups = []; vents = []; ribbons = []; camps = []; drafts = []; crumbs = [];
  const B = (x, y, w, h, d, z0 = 0) => { const b = { x0: x - w / 2, x1: x + w / 2, y0: y - h, y1: y, z0, z1: d }; blocks.push(b); return b; };
  // three independent routes per zone, spread round the tower, so there is always another way
  for (let z = 0; z < 4; z++) {
    const base = z * 60;
    if (z) for (let k = 0; k < 8; k++) { const b = B(k * C / 8, base, C / 8 - 2.4, 1.6, 3.2); b.camp = z; }
    else B(0, 0, C, 6, 14);
    for (let r = 0; r < 8; r++) {
      let x = r * C / 8 + (rnd() - .5) * 6, y = base, lift = true; const gap = 5.6 + z * .9;
      while (y < base + 60 - gap - 2) {
        y += gap + rnd() * 2.6; x += (rnd() - .5) * 13; if (y > base + 55) break;
        const w = 2.8 + rnd() * (4.4 - z * .5), d = 1.6 + rnd() * 1.8;
        if (z == 1 && !lift && rnd() < .45) { lift = true; const m = { x0: x - 1.5, x1: x + 1.5, y0: y - .5, y1: y, z0: 0, z1: 2.4, mv: 1, by: y, amp: 2.6, ph: rnd() * 6 }; blocks.push(m); moving.push(m); B(x + (rnd() < .5 ? -3.4 : 3.4), y, 2.4, .9, 1.7); } // fixed foothold beside every lift
        else if (z != 1 && !lift && rnd() < .28) { lift = true; const m = B(x, y, 3, .6, 2.2); m.cr = 1; m.st = 0; m.top = y; crumbs.push(m); B(x + (rnd() < .5 ? -3.4 : 3.4), y, 2.4, .9, 1.7); }
        else { lift = false; B(x, y, w, .8 + rnd() * 1.6, d); if (rnd() < .4) B(x + (rnd() - .5) * w, y - 1.8, w * .6, 1.4 + rnd() * 2, d * .6);
          if (rnd() < .42) pickups.push({ x: x + (rnd() - .5) * w * .5, y: y + .55, z: d * .55, k: rnd() < .4 ? 0 : rnd() * 3 + 1 | 0 }); }
        if (z == 3 && rnd() < .55) vents.push({ x: x + (rnd() - .5) * 7, y: y + 3, w: 2.2, h: 2.4, ph: rnd() * 5 });
      }
    }
  }
  for (let z = 0; z < 4; z++) {
    const c = blocks.filter(b => !b.mv && !b.cr && !b.camp && b.y1 > z * 60 + 8 && b.y1 < z * 60 + 56); let n = 0;
    for (let i = 0; i < 200 && n < 3; i++) { const b = c[rnd() * c.length | 0], x = (b.x0 + b.x1) / 2, q = b.z1 * .6; if (b.sp || hit(x, b.y1 + .05, q)) continue; b.sp = 1; n++; pickups.push({ x, y: b.y1 + .7, z: q, k: 4 }); }
    if (z % 2 == 0) for (let i = 0; i < 5; i++) drafts.push({ x: (i + rnd() * .6) * C / 5, y0: z * 60 + 4 + rnd() * 8, h: 34, r: 2.2, z: 4.2 });
  }
  const g = new Geo(); blocks.forEach(b => b.mv || b.cr || b.y1 == 0 || bend(g, b)); 
  const NX = 110, NY = 150; // core wall, eroded inward only so it never pokes through the collision plane
  const W = (i, j) => { i %= NX; return world(i / NX * C, j == NY ? H : j / NY * (H + 6) - 6, -.05 - .75 * hash(i, j, s % 97)).toArray(); };
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const y = j / NY * H, zf = y / 60 - .5, a = clamp(Math.floor(zf), 0, 3), zz = zoneOf(y); g.quad(W(i, j), W(i + 1, j), W(i + 1, j + 1), W(i, j + 1), tint(zz, hash(i, j) * .4 + .1 * Math.sin(j * .9)).lerp(tint(clamp(a + 1, 0, 3), .3), .12)); }
  level.add(g.mesh());
  const shore = new THREE.Mesh(new THREE.CylinderGeometry(R + 14, R + 20, 6, 48), mat(0xb9b08a)); shore.position.y = -3; shore.receiveShadow = true; level.add(shore);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(R, 48), mat(0x9c4038)); cap.rotation.x = -Math.PI / 2; cap.position.y = H; level.add(cap);
  moving.forEach(m => { const q = new Geo(); bend(q, m, m.by); m.mesh = q.mesh(); level.add(m.mesh);
    const rail = place(new THREE.Mesh(new THREE.BoxGeometry(.16, 7, .16), mat(0x5a3b28)), (m.x0 + m.x1) / 2, m.by, .05); rail.receiveShadow = true; });
  crumbs.forEach(m => { const q = new Geo(); bend(q, m, m.top); m.mesh = q.mesh(); level.add(m.mesh);
    for (let i = 0; i < 3; i++) { const c = place(new THREE.Mesh(new THREE.BoxGeometry(.07, .03, 1.1 + rnd()), eye), lerp(m.x0, m.x1, .2 + i * .3), 0, 1.15); c.rotation.y += rnd() - .5; m.mesh.add(c); } });
  drafts.forEach(d => { d.m = []; for (let i = 0; i < 14; i++) { const q = place(new THREE.Mesh(new THREE.BoxGeometry(.05, 1.6, .05), draftM), d.x + (rnd() - .5) * d.r * 2, d.y0, d.z + (rnd() - .5) * d.r * 2); q.ph = rnd(); d.m.push(q); } });
  // decoration
  const gearG = (() => { const sh = new THREE.Shape(); for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, r = i % 4 < 2 ? 1 : .8; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const h = new THREE.Path(); h.absarc(0, 0, .35, 0, 7); sh.holes.push(h); return new THREE.ExtrudeGeometry(sh, { depth: .16, bevelEnabled: false }); })();
  level.gears = []; const coral = [mat(0xe8776b), mat(0xf0c36a), mat(0x4fb3a5)], ice = new THREE.MeshStandardMaterial({ color: 0xd5efff, emissive: 0x3a6fae, emissiveIntensity: .35, roughness: .2, flatShading: true }), slag = mat(0x2a1a2e, 0x6a1c10), brass = mat(0xc9953f);
  blocks.forEach(b => { if (b.y1 <= 0 || b.mv || b.cr) return; const z = zoneOf(b.y1 - .5), n = b.camp ? 5 : 2;
    for (let i = 0; i < n; i++) { const x = lerp(b.x0 + .3, b.x1 - .3, rnd()), q = b.z1 * (.15 + rnd() * .25), h = .3 + rnd() * .7;
      const m = z == 0 ? new THREE.Mesh(new THREE.ConeGeometry(.12, h, 5), coral[rnd() * 3 | 0]) : z == 1 ? new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, h * .5, 6), brass) : new THREE.Mesh(new THREE.OctahedronGeometry(.2, 0), z == 2 ? ice : slag);
      if (z > 1) m.scale.y = 1 + h * 2; place(m, x, b.y1 + h * .25, q).rotation.z = (rnd() - .5) * .5; } });
  for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(gearG, brass), sc = 1 + rnd() * 2.6; m.scale.set(sc, sc, 1); place(m, rnd() * C, 64 + rnd() * 50, -.35); m.dir = rnd() < .5 ? 1 : -1; level.gears.push(m); }
  for (let i = 0; i < 70; i++) { const a = rnd() * C, z = rnd() * 9 + 4, h = .5 + rnd() * 1.8; if (Math.abs(wrap(a)) > 7) place(new THREE.Mesh(new THREE.ConeGeometry(.12 + h * .12, h, 5), coral[rnd() * 3 | 0]), a, h / 2 - .05, z); }
  for (let z = 1; z < 4; z++) for (let k = 0; k < 8; k++) { const x = k * C / 8, bowl = place(new THREE.Mesh(new THREE.CylinderGeometry(.5, .25, .5, 8), wood), x, z * 60 + .25, 1.6), f = place(glow(0xffb04a, 2.4, .25), x, z * 60 + .9, 1.6); bowl.castShadow = true; camps.push({ z, x, f }); }
  const cols = [0xffc04a, 0x8fd0ff, 0xc9ff9a, 0xff9ac8, 0xfff2c0], gs = [new THREE.CylinderGeometry(.14, .2, .42, 7), new THREE.ConeGeometry(.12, .5, 5), new THREE.TorusKnotGeometry(.16, .05, 40, 5), new THREE.ConeGeometry(.3, .22, 8), new THREE.IcosahedronGeometry(.17, 0)];
  pickups.forEach(p => { p.m = new THREE.Group(); p.m.add(new THREE.Mesh(gs[p.k], mat(cols[p.k], cols[p.k])), glow(cols[p.k], 1.7, .5)); p.m.children[0].material.emissiveIntensity = .4; place(p.m, p.x, p.y, p.z); });
  vents.forEach(v => { v.mat = new THREE.MeshBasicMaterial({ color: 0xff5a22, transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false }); place(new THREE.Mesh(new THREE.BoxGeometry(v.w, v.h, .3), v.mat), v.x, v.y, .1); v.g = place(glow(0xff6a22, 5, 0), v.x, v.y, 1); });
}
// distant drowned spires and drifting cloud banks
const farM = new THREE.MeshBasicMaterial({ fog: false }), farG = new THREE.Group(), clouds = new THREE.Group(); scene.add(farG, clouds);
for (let i = 0; i < 11; i++) { const a = i / 11 * 6.28 + hash(i, 1) * .4, d = 230 + hash(i, 2) * 120, h = 90 + hash(i, 3) * 190; for (let k = 0; k < 4; k++) { const w = (15 - k * 3) * (.7 + hash(i, k) * .6), m = new THREE.Mesh(new THREE.CylinderGeometry(w * .8, w, h / 4 + (k ? 1 : 81), 7), farM); m.position.set(Math.sin(a) * d + hash(k, i) * 6, h * (k + .5) / 4 - (k ? 25 : 65), Math.cos(a) * d); farG.add(m); } }
for (let i = 0; i < 34; i++) { const a = hash(i, 9) * 6.28, d = 75 + hash(i, 8) * 110, m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, transparent: true, opacity: .22, depthWrite: false, fog: false })); m.position.set(Math.sin(a) * d, 12 + hash(i, 7) * 235, Math.cos(a) * d); m.scale.set(50 + hash(i, 6) * 50, 9 + hash(i, 5) * 12, 1); clouds.add(m); }
// short-lived dust
const puffs = Array.from({ length: 48 }, () => { const m = glow(0xffffff, .5, 0); m.material.blending = THREE.NormalBlending; m.life = 0; m.v = new THREE.Vector3(); scene.add(m); return m; }); let pi = 0;
function puff(x, y, z, n, col, sp = 1.5) { for (let i = 0; i < n; i++) { const m = puffs[pi++ % 48]; world(x, y, z, m.position); m.material.color.set(col); m.life = 1; m.v.set((Math.random() - .5) * sp, Math.random() * sp * .7, (Math.random() - .5) * sp); } }
const star = new THREE.Group(); star.position.y = H + 15; scene.add(star);
const starM = mat(0x8890a8, 0x222a44); star.add(new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 0), starM)); const starGlow = glow(0xffd98a, 14, .12); star.add(starGlow);
const inkM = new THREE.ShaderMaterial({ transparent: true, uniforms: { t: { value: 0 }, f: { value: new THREE.Color() } },
  vertexShader: 'uniform float t;varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);q.y+=sin(q.x*.35+t)*.3+cos(q.z*.4+t*1.3)*.3;w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
  fragmentShader: `uniform float t;uniform vec3 f;varying vec3 w;void main(){float b=sin(w.x*.8+sin(w.z*.6+t))*sin(w.z*.7-t*.6);vec3 c=mix(vec3(.018,.008,.04),vec3(.16,.07,.34),smoothstep(.55,.95,b));float d=distance(w,cameraPosition);gl_FragColor=vec4(mix(c,f,smoothstep(40.,140.,d)),.96);
  #include <colorspace_fragment>
  }` });
const inkMesh = new THREE.Mesh(new THREE.RingGeometry(R - 2, 150, 96, 24), inkM); inkMesh.rotation.x = -Math.PI / 2; scene.add(inkMesh);
const NP = 160, moteP = new Float32Array(NP * 3).map(() => Math.random() * 30 - 15), motes = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: glowT, size: .22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2a8 }));
motes.geometry.setAttribute('position', new THREE.BufferAttribute(moteP, 3)); motes.frustumCulled = false; scene.add(motes);

/* ---------- state & collision ---------- */
const inp = { x: 0, y: 0, jump: false, grab: false }, keys = {};
let diff = 1, ghostRun = null, shake = 0; const DIFF = [{ n: '산책', ink: 0, dmg: .5 }, { n: '모험', ink: 1, dmg: 1 }, { n: '폭풍', ink: 1.8, dmg: 1.25 }];
let G, mode = 'menu', yaw = 0, pitch = .12, dist = 6.2, bestKey = 'emberwick-best';
function reset() {
  G = { x: 0, y: .01, z: 5, vx: 0, vy: 0, vz: 0, n: null, oil: 100, sta: 100, t: 0, ink: -9, hold: 0, camp: 0, ground: null, face: Math.PI, mv: null, items: [1, 2, 1, 1], d: diff, hat: false, sparks: 0, rec: [], draft: null, cool: 0, falls: 0, wind: 0, rock: null, rockT: 6, zone: -1, jumpBuf: 0, coyote: 0, peak: 0, hurt: 0, walk: 0 };
  yaw = 0; pitch = .12; pickups.forEach(p => { p.got = false; p.m.visible = true; }); ribbons.forEach(r => level.remove(r.m)); ribbons.length = 0; pegs.forEach(p => level.remove(p.m)); pegs.length = 0; crumbs.forEach(c => { c.st = 0; c.off = false; c.y1 = c.top; }); ghostRun = store.ghost(); starM.emissive.set(0x222a44); starM.color.set(0x8890a8); starGlow.material.opacity = .12; starGlow.scale.setScalar(14);
}
const pegs = [], CORE = { core: 1, y1: H };
function hit(x, y, z, w = PW, h = PH) { // box overlap
  if (z - w < 0 && y < H) return CORE;
  for (const b of blocks) { if (b.off || y + h <= b.y0 || y >= b.y1 || z - w >= b.z1 || z + w <= b.z0) continue; if (b.y1 == 0 || Math.abs(wrap(x - (b.x0 + b.x1) / 2)) < (b.x1 - b.x0) / 2 + w) return b; }
  return null;
}
const NORM = [[0, 1], [1, 0], [-1, 0], [0, -1]];
const touch = (x, y, z, n, h0 = .1, h = .9) => hit(x - n[0] * .22, y + h0, z - n[1] * .22, PW, h);
function findWall() {
  const f = [Math.sin(G.face), Math.cos(G.face)]; let best = null, bs = -9;
  for (const n of NORM) { const b = touch(G.x, G.y, G.z, n); if (!b || b.y1 == 0) continue; const s = -(n[0] * f[0] + n[1] * f[1]) + (G.n == n ? 2 : 0); if (s > bs) { bs = s; best = n; } }
  return best;
}
function axis(k, d) { // move along one axis, stop at contact
  if (!d) return null; const o = G[k]; G[k] += d; let b = hit(G.x, G.y, G.z); if (!b) return null;
  let a = 0, c = 1; for (let i = 0; i < 7; i++) { const m = (a + c) / 2; G[k] = o + d * m; hit(G.x, G.y, G.z) ? c = m : a = m; } G[k] = o + d * a; return b;
}
function tween(pts, dur, cb) { G.mv = { pts: [[G.x, G.y, G.z], ...pts], t: 0, dur, cb }; G.vx = G.vy = G.vz = 0; }
function hurt(n, why) { n *= DIFF[G.d].dmg; shake = .35; G.oil = Math.max(0, G.oil - n); G.sta = Math.min(G.sta, G.oil); G.hurt = 1; if (why) say(why, 1.6); sfx('hurt'); }
function die(why) {
  G.falls++; const z = G.camp; Object.assign(G, { y: z * 60 + .02, z: z ? 2.3 : 5, vx: 0, vy: 0, vz: 0, n: null, mv: null, hat: false, oil: 100, sta: 100, rock: null, peak: z * 60 });
  G.x = z ? Math.round(G.x / (C / 8)) * C / 8 : 0; G.ink = Math.min(G.ink, z * 60 - 14); G.hold = 12; say(why + ' 마지막 화로에서 다시 타오릅니다.', 3.5); sfx('die');
}
function step(dt) {
  G.t += dt; G.cool -= dt; G.jumpBuf -= dt; G.coyote -= dt; G.hurt = Math.max(0, G.hurt - dt * 1.5);
  for (const m of moving) { const o = m.y1; m.y1 = m.by + Math.sin(G.t * .7 + m.ph) * m.amp; m.y0 = m.y1 - .5; if (G.ground == m && !G.mv) G.y += m.y1 - o; }
  for (const c of crumbs) { // cracks when weight lands on it, falls, then grows back
    if (!c.st && (G.ground == c || (G.n && touch(G.x, G.y, G.z, G.n) == c))) { c.st = .001; sfx('crack'); puff(G.x, c.y1, G.z, 5, 0xc8b8a8); }
    if (c.st) { c.st += dt; if (c.st > 1.5 && !c.off) { c.off = true; if (G.ground == c) G.ground = null; sfx('fall'); puff((c.x0 + c.x1) / 2, c.y1, 1.2, 10, 0xc8b8a8, 3); } if (c.st > 7) { c.off = false; if (hit(G.x, G.y, G.z) == c) c.off = true; else c.st = 0; } } }
  if (G.rec.length < 9000 && G.t * 5 >= G.rec.length / 3) G.rec.push(+G.x.toFixed(1), +G.y.toFixed(1), +G.z.toFixed(1));
  const z = zoneOf(G.y); if (z != G.zone) { G.zone = z; say(ZONES[z].n + ' — ' + ZONES[z].tip, 4.5); }
  // the ink rises, waits while you rest at a newly reached brazier
  if (G.hold > 0) G.hold -= dt; else if (G.t > 25) G.ink += dt * DIFF[G.d].ink * (.34 + z * .05 + (G.y - G.ink > 45 ? .5 : 0));
  G.oil -= dt * .2; if (G.y < G.ink - .3) { G.oil -= dt * 28; G.hurt = Math.max(G.hurt, .7); }
  G.sta = Math.min(G.sta, G.oil); if (G.oil <= 0) return die('불씨가 꺼졌습니다.');
  G.wind = z == 2 ? Math.max(0, Math.sin(G.t * .55) - .45) * 1.8 * (Math.sin(G.t * .17) > 0 ? 1 : -1) : 0;
  if (z == 1) { if (!G.rock && (G.rockT -= dt) < 0) { G.rock = { x: G.x, y: G.y + 24, z: Math.max(.6, G.z), v: 0 }; sfx('tick'); } }
  if (G.rock) { const r = G.rock; r.v += 9 * dt; r.y -= r.v * dt; if (Math.abs(wrap(r.x - G.x)) < .8 && Math.abs(r.z - G.z) < .9 && Math.abs(r.y - G.y - .6) < 1) { hurt(12, '태엽추에 맞았습니다'); if (G.n) { G.vz = 2.5; G.n = null; G.cool = .5; } G.rock = null; G.rockT = 7; } else if (r.y < G.y - 14) { G.rock = null; G.rockT = 5 + Math.random() * 6; } }
  for (const v of vents) { v.s = ((G.t + v.ph) % 5) / 5; if (v.s > .76 && G.t > (G.burn || 0) && Math.abs(wrap(v.x - G.x)) < v.w / 2 + .2 && Math.abs(v.y - G.y - .6) < v.h / 2 + .4 && G.z < 2) { hurt(11, '화염에 그을렸습니다'); G.burn = G.t + 1.5; }; }
  for (const p of pickups) if (!p.got && Math.abs(p.y - G.y - .5) < 1.1 && Math.abs(p.z - G.z) < 1 && Math.abs(wrap(p.x - G.x)) < 1) { p.got = true; p.m.visible = false; puff(p.x, p.y, p.z, 6, 0xfff0c0, 2.5);
    if (p.k == 4) { G.sparks++; G.oil = Math.min(100, G.oil + 10); say(`잃어버린 불씨 ${G.sparks} / 12`, 2); sfx('spark'); } else { G.items[p.k]++; say(['기름병', '쉼못', '빛실', '종이갓'][p.k] + '을 얻었습니다', 1.4); sfx('get'); }  }
  if (G.mv) { const m = G.mv; m.t += dt; const n = m.pts.length - 1, u = Math.min(m.t / m.dur, 1) * n, i = Math.min(n - 1, Math.floor(u)), f = u - i, a = m.pts[i], b = m.pts[i + 1]; G.x = lerp(a[0], b[0], f); G.y = lerp(a[1], b[1], f); G.z = lerp(a[2], b[2], f); if (m.t >= m.dur) { G.mv = null; m.cb && m.cb(); } return; }
  const sy = Math.sin(yaw), cy = Math.cos(yaw), wx = inp.x * cy - inp.y * sy, wz = -inp.x * sy - inp.y * cy; // camera-relative wish
  let n = inp.grab && G.sta > 0 && G.cool <= 0 ? findWall() : null;
  if (n && !G.n) { sfx('grab'); G.vx = G.vy = G.vz = 0; } 
  const was = G.n; G.n = n;
  if (!n && was && inp.grab && G.sta > 0 && G.cool <= 0) { // swing round an outside corner
    const o = [G.x, G.y, G.z]; G.x -= was[0] * .75; G.z -= was[1] * .75; if (!hit(G.x, G.y, G.z) && (n = findWall())) G.n = n; else [G.x, G.y, G.z] = o; }
  if (n) G.hat = false;
  if (n) climb(n, dt, sy, cy); else walk(wx, wz, dt);
  if (G.y < G.ink - 25 || G.y < -20) die('어둠에 잠겼습니다.');
  if (G.x > C) G.x -= C; if (G.x < 0) G.x += C;
}
function climb(n, dt, sy, cy) {
  const tx = n[1], tz = -n[0], s = tx * cy - tz * sy >= 0 ? 1 : -1, sp = 2.7, zn = G.zone;
  const peg = pegs.some(p => Math.abs(wrap(p.x - G.x)) < 1.3 && Math.abs(p.y - G.y - .7) < 1.3), rib = ribbons.some(p => Math.abs(wrap(p.x - G.x)) < 1 && G.y > p.y - 1.5 && G.y < p.y + 11);
  const move = Math.hypot(inp.x, inp.y) > .15; G.face = Math.atan2(-n[0], -n[1]); G.walk += (Math.abs(inp.x) + Math.abs(inp.y)) * dt * 8;
  if (peg && !move) G.sta = Math.min(G.oil, G.sta + 26 * dt); else G.sta -= dt * (move ? 10.5 : 3) * (zn == 2 ? 1.3 : 1) * (rib ? .25 : 1);
  if (G.jumpBuf > 0) { G.jumpBuf = 0; if (G.sta > 12) { G.sta -= 11; const side = inp.x * s; G.vy = 7.4; G.vx = tx * side * 4 + n[0] * .3; G.vz = tz * side * 4 + n[1] * .3; G.n = null; G.cool = .42; sfx('jump'); return; } }
  if (G.sta <= 0) { G.sta = 0; G.n = null; G.cool = .6; G.vx = n[0] * 1.5; G.vz = n[1] * 1.5; say('빛이 바닥났습니다! 땅에서 쉬면 돌아옵니다', 1.8); return; }
  const l = inp.x * s * sp * dt + G.wind * dt * .7 * tx; const side = axis('x', tx * l - n[0] * dt); axis('z', tz * l - n[1] * dt);
  if (side && !side.core && n[1] == 1 && Math.abs(inp.x) > .5 && Math.abs(inp.y) < .5) { // ledge in the way: swing round onto its face
    const Z = side.z1 + PW + .03, X = G.x + Math.sign(l) * .8, c = Math.min(22, 5 * (Z - G.z)); if (Z < 8 && G.sta > c && !hit(G.x, G.y, Z) && !hit(X, G.y, Z)) { G.sta -= c; tween([[G.x, G.y, Z], [X, G.y, Z]], .3 + (Z - G.z) * .15); sfx('grab'); return; } }
  const dy = inp.y * sp * dt, wall = touch(G.x, G.y, G.z, n); let b = axis('y', dy);
  if (b && dy < 0) { G.ground = b; G.n = null; G.cool = .15; return; }
  if (dy > 0 && wall) {
    if (!touch(G.x, G.y, G.z, n, .85, .4)) { // chest over the lip: pull up
      const X = G.x - n[0] * .85, lip = wall.y1 + .03; let Y = lip, Z = G.z - n[1] * .85, o;
      if (n[1] == 1) for (let i = 0; i < 4 && (o = hit(X, Y, Z)) && !o.core; i++) { Z = o.z1 + PW + .03; if (Z > wall.z1) Y = Math.max(Y, o.y0 - .35); } // narrow lip under another ledge: step onto what room there is, or carry on up its face
      if (Math.abs(lip - G.y) < 1.4 && Z < 8 && !hit(X, Y, Z)) { const top = wall.core; tween([[G.x, Y, G.z], [X, Y, Z]], .42, () => { G.n = null; G.cool = .1; if (top) win(); }); sfx('up'); return; } }
    if (b && !b.core && n[1] == 1) { // overhang: swing out and round it
      let Z = b.z1 + PW + .03, Y = b.y0 + .1, o; // stacked ledges: keep moving out until the whole swing is clear
      for (let i = 0; i < 6 && (o = hit(G.x, G.y, Z) || hit(G.x, Y, Z)); i++) { Z = o.z1 + PW + .03; Y = Math.max(Y, o.y0 - .35); }
      const c = Math.min(22, 5 * (Z - G.z)); if (!o && Z < 8 && G.sta > c) { G.sta -= c; tween([[G.x, G.y, Z], [G.x, Y, Z]], .3 + (Z - G.z) * .2); sfx('grab'); } } }
}
function walk(wx, wz, dt) {
  const g = G.ground, k = 1 - Math.exp(-dt * (g ? 14 : 3.2)); G.vx = lerp(G.vx, wx * (G.hat ? 6.5 : 5), k); G.vz = lerp(G.vz, wz * 5, k); if (!g) G.vx += G.wind * dt * 2;
  if (Math.hypot(wx, wz) > .1) { let d = Math.atan2(wx, wz) - G.face; d = Math.atan2(Math.sin(d), Math.cos(d)); G.face += d * (1 - Math.exp(-dt * 14)); G.walk += dt * 11 * (g ? 1 : .2); }
  if (g) { G.coyote = .12; if (g.camp && G.y > G.ink) G.oil = Math.min(100, G.oil + 14 * dt); else if (G.oil < 70 && G.y > G.ink) G.oil = Math.min(70, G.oil + 7 * dt); G.sta = Math.min(G.oil, G.sta + 34 * dt); G.peak = G.y; if (g.camp && G.camp < g.camp) { G.camp = g.camp; G.oil = G.sta = 100; G.hold = 35; G.items[1]++; say('화로에 불을 붙였습니다. 기름이 가득 찼습니다', 3); sfx('camp'); } }
  if (G.jumpBuf > 0 && G.coyote > 0) { G.vy = 7; G.jumpBuf = G.coyote = 0; sfx('jump'); }
  G.draft = !g && drafts.find(d => Math.abs(wrap(d.x - G.x)) < d.r && Math.abs(G.z - d.z) < d.r && G.y > d.y0 - 5 && G.y < d.y0 + d.h) || null;
  if (G.draft) { G.vy = Math.min(8.5, G.vy + 30 * dt); G.peak = G.y; } else G.vy = Math.max(G.hat ? -2.2 : -32, G.vy - 18 * dt); if (G.hat) G.peak = G.y; G.peak = Math.max(G.peak, G.y);
  if (axis('x', G.vx * dt)) G.vx = 0; if (axis('z', G.vz * dt)) G.vz = 0;
  const lim = G.y < 0 ? 40 : 60; if (G.z > lim) G.z = lim;
  const b = axis('y', G.vy * dt); G.ground = null;
  if (b) { if (G.vy < 0) { G.ground = b; if (G.vy < -2) { puff(G.x, G.y + .1, G.z, Math.min(9, -G.vy | 0), 0xd8cbb8); G.hat = false; } const f = G.peak - G.y; if (f > 5) hurt(Math.min(40, (f - 5) * 4), '쿵! 높은 곳에서 떨어졌습니다'); else if (G.vy < -3) sfx('land'); if (b.core) win(); G.peak = G.y; } G.vy = G.ground ? -.5 : 0; }
}
function use(i) {
  if (mode != 'play' || !G.items[i]) return;
  if (i == 0) { if (G.oil > 97) return say('기름이 이미 가득합니다', 1.2); G.oil = Math.min(100, G.oil + 35); G.sta = Math.min(G.oil, G.sta + 35); }
  else if (i == 3) { if (G.ground) return say('공중이나 벽에서 펼 수 있습니다', 1.5); if (G.hat) return; if (G.n) { G.vx = G.n[0] * 4; G.vz = G.n[1] * 4; G.vy = 3; G.n = null; } G.cool = .7; G.hat = true; say('종이갓을 폈습니다. 다시 벽을 잡거나 착지하면 접힙니다', 2); }
  else { if (!G.n || G.n[1] != 1) return say('벽에 매달린 상태에서 쓸 수 있습니다', 1.5);
    const z = G.z - PW, m = new THREE.Group();
    if (i == 1) { const p = new THREE.Mesh(new THREE.ConeGeometry(.1, .8, 6), mat(0x8fd0ff, 0x2a5f88)); p.rotation.x = -Math.PI / 2; m.add(p, glow(0x8fd0ff, 1.6, .5)); place(m, G.x, G.y + 1.2, z + .2); pegs.push({ x: G.x, y: G.y + 1.2, m }); say('쉼못 곁에서 멈추면 빛이 회복됩니다', 2); }
    else { m.add(new THREE.Mesh(new THREE.BoxGeometry(.5, 11, .05), new THREE.MeshBasicMaterial({ color: 0xc9ff9a, transparent: true, opacity: .55 }))); place(m, G.x, G.y + 5.5, z + .04); ribbons.push({ x: G.x, y: G.y, m }); say('빛실을 따라 오르면 힘이 거의 들지 않습니다', 2); } }
  G.items[i]--; sfx('get');
}
const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const store = { get: (d = diff) => +ls(bestKey + (d == 1 ? '' : d)) || 0, set: v => ls(bestKey + (G.d == 1 ? '' : G.d), v),
  ghost: () => { try { const g = JSON.parse(ls('emberwick-ghost')); return g && g.seed == seed && g.d == diff ? g : null; } catch { return null; } } };
function win() {
  if (mode != 'play') return; mode = 'win'; G.vx = G.vz = 0; starM.emissive.set(0xffb040); starM.color.set(0xffe9b0); sfx('win'); say('별이 다시 켜졌습니다', 5);
  const b = store.get(G.d); if (!b || G.t < b) store.set(G.t); if (!ghostRun || G.t < ghostRun.t) ls('emberwick-ghost', JSON.stringify({ seed, d: G.d, t: G.t, p: G.rec }));
  setTimeout(() => showMenu(`별을 켰습니다! 기록 ${fmt(G.t)}, 꺼진 횟수 ${G.falls}번, 불씨 ${G.sparks}/12${!b || G.t < b ? ' — 최고 기록' : ''}`), 5000);
}

/* ---------- sound: everything synthesised ---------- */
let windF, windG, inkG, ac, master, mute = false, noteT = 0;
function audio() { if (ac) return ac.resume(); try { ac = new AudioContext(); master = ac.createGain(); master.gain.value = .35; master.connect(ac.destination);
  const nb = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(); src.buffer = nb; src.loop = true; windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.Q.value = .8; windG = ac.createGain(); windG.gain.value = 0; src.connect(windF).connect(windG).connect(master); src.start();
  const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 43; const lf = ac.createBiquadFilter(); lf.frequency.value = 130; inkG = ac.createGain(); inkG.gain.value = 0; o.connect(lf).connect(inkG).connect(master); o.start(); } catch {} }
function tone(f, d, v = .2, type = 'sine', to = f, at = 0) { if (!ac || mute) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(master); o.start(t); o.stop(t + d + .05); }
function ambience() { if (!windG) return; const t = ac.currentTime, on = mode == 'menu' || mute ? 0 : 1, air = G.ground || G.n ? 0 : Math.min(1, Math.abs(G.vy) / 20);
  windG.gain.setTargetAtTime(on * (.03 + G.y / H * .06 + Math.abs(G.wind) * .3 + air * .25 + (G.draft ? .15 : 0)), t, .15); windF.frequency.setTargetAtTime(320 + Math.abs(G.wind) * 500 + air * 500 + Math.sin(t * .4) * 90, t, .2); inkG.gain.setTargetAtTime(on * .35 * clamp(1 - (G.y - G.ink) / 16, 0, 1), t, .3); }
const sfx = k => ({ step: () => tone(120 + Math.random() * 40, .05, .09, 'triangle', 70), crack: () => [0, .12, .3].forEach(a => tone(210, .07, .25, 'square', 70, a)), fall: () => tone(90, .6, .35, 'sawtooth', 35), spark: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, .5, .12, 'sine', f, i * .07)),  jump: () => tone(260, .18, .2, 'triangle', 480), grab: () => tone(150, .09, .25, 'triangle', 90), up: () => tone(300, .2, .15, 'triangle', 400), land: () => tone(110, .12, .3, 'sine', 60), hurt: () => tone(180, .35, .25, 'sawtooth', 70), get: () => [660, 990].forEach((f, i) => tone(f, .3, .15, 'sine', f, i * .08)), tick: () => [0, .2, .4].forEach(a => tone(1300, .06, .2, 'square', 1200, a)), camp: () => [294, 370, 440, 587].forEach((f, i) => tone(f, .9, .16, 'triangle', f, i * .11)), die: () => tone(330, 1, .25, 'triangle', 60), win: () => [294, 370, 440, 587, 740, 880].forEach((f, i) => tone(f, 2, .15, 'triangle', f, i * .16)) })[k]();
function music(dt) { if ((noteT -= dt) > 0) return; noteT = .9 + Math.random() * 1.6; const z = G.zone < 0 ? 0 : G.zone, root = [147, 131, 165, 110][z], sc = [1, 1.2, 1.333, 1.5, 1.8, 2, 2.4]; const f = root * sc[Math.random() * 7 | 0]; tone(f, 3, .06, 'sine'); if (Math.random() < .4) tone(root / 2, 4.5, .1, 'triangle'); }

/* ---------- input & ui ---------- */
let msgT = 0; function say(s, t = 2) { $('#msg').textContent = s; $('#msg').style.opacity = 1; msgT = t; }
const isT = matchMedia('(pointer:coarse)').matches; if (isT) document.body.classList.add('t');
function start(s, fresh = true) { audio(); if (fresh) { build(s); reset(); } mode = 'play'; $('#menu').hidden = true; $('#hud').hidden = false; $('#touch').hidden = !isT; if (!isT) lock(); }
const lock = () => { try { ren.domElement.requestPointerLock()?.catch?.(() => {}); } catch {} };
let paused = false;
function showMenu(txt) { paused = mode == 'play'; mode = 'menu'; inp.grab = false; for (const k in keys) keys[k] = 0; $('#menu').hidden = false; $('#hud').hidden = $('#touch').hidden = true; $('#back').hidden = !paused; $('#result').textContent = txt || ''; $('#play').textContent = paused ? '계속 오르기' : '오늘의 탑 오르기'; const b = store.get(); showDiff(); if (document.pointerLockElement) document.exitPointerLock(); }
function showDiff() { document.querySelectorAll('#diff button').forEach((b, i) => { b.setAttribute('aria-pressed', i == diff); b.disabled = paused; }); const b = store.get(); $('#best').textContent = ['어둠이 차오르지 않고 덜 다칩니다.', '어둠이 천천히 차오릅니다.', '어둠이 빠르게 차오르고 더 크게 다칩니다.'][diff] + (b ? ` 최고 기록 ${fmt(b)}` : ''); }
document.querySelectorAll('#diff button').forEach((b, i) => b.onclick = () => { diff = i; ls('emberwick-diff', i); showDiff(); });
{ const d = ls('emberwick-diff'); if (d !== null && DIFF[d]) diff = +d; }
const now = new Date(), daily = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
$('#play').onclick = () => start(daily, !paused); $('#rand').onclick = () => start(Math.random() * 1e9 | 0); $('#back').onclick = () => { start(0, false); die('불씨를 거두었습니다.'); }; $('#pauseB').onclick = () => showMenu('일시정지');
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode == 'play' && !isT) showMenu('일시정지'); });
addEventListener('blur', () => { if (mode == 'play') showMenu('일시정지'); });
addEventListener('keydown', e => { if (mode == 'play' && ['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = 1; if (e.code == 'Space' && mode == 'play') G.jumpBuf = .15; if (/^Digit[1234]$/.test(e.code)) use(+e.code[5] - 1); if (e.code == 'KeyM') { mute = !mute; say(mute ? '소리 끔' : '소리 켬', 1); } if (e.code == 'Escape' && mode == 'play') showMenu('일시정지'); });
addEventListener('keyup', e => keys[e.code] = 0);
let mGrab = false, tGrab = false, st = { x: 0, y: 0 };
ren.domElement.addEventListener('mousedown', e => { if (mode != 'play' || isT) return; if (!document.pointerLockElement) lock(); if (e.button == 0) mGrab = true; }); addEventListener('mouseup', () => mGrab = false);
const look = (dx, dy, k) => { yaw -= dx * k; pitch = clamp(pitch + dy * k, -1.15, 1.2); };
addEventListener('mousemove', e => { if (mode == 'play' && !isT && (document.pointerLockElement || e.buttons)) look(e.movementX, e.movementY, .0024); });
addEventListener('contextmenu', e => e.preventDefault()); addEventListener('wheel', e => { if (mode == 'play') dist = clamp(dist + e.deltaY * .005, 3.5, 11); });
const cv = ren.domElement; let lp = null; cv.addEventListener('pointerdown', e => { if (e.pointerType != 'mouse') { lp = { id: e.pointerId, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); } });
cv.addEventListener('pointermove', e => { if (lp?.id == e.pointerId && mode == 'play') { look(e.clientX - lp.x, e.clientY - lp.y, .006); lp.x = e.clientX; lp.y = e.clientY; } }); cv.addEventListener('pointerup', () => lp = null); cv.addEventListener('pointercancel', () => lp = null);
const stick = $('#stick'), knob = stick.firstElementChild, sm = e => { const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - 62) / 48, y = (e.clientY - r.top - 62) / 48; const l = Math.max(1, Math.hypot(x, y)); st = { x: x / l, y: -y / l }; knob.style.transform = `translate(${st.x * 40}px,${-st.y * 40}px)`; }, se = () => { st = { x: 0, y: 0 }; knob.style.transform = ''; };
stick.onpointerdown = e => { stick.setPointerCapture(e.pointerId); sm(e); }; stick.onpointermove = e => { if (stick.hasPointerCapture(e.pointerId)) sm(e); }; stick.onpointerup = stick.onpointercancel = se;
const gb = $('#bGrab'); gb.onpointerdown = e => { gb.setPointerCapture(e.pointerId); tGrab = true; gb.classList.add('on'); }; gb.onpointerup = gb.onpointercancel = () => { tGrab = false; gb.classList.remove('on'); }; $('#bJump').onpointerdown = () => { if (mode == 'play') G.jumpBuf = .15; };
document.querySelectorAll('#items button').forEach(b => b.onclick = () => use(+b.dataset.i));
function readInput() { if (window.__bot) return window.__bot(G, inp); inp.x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + st.x; inp.y = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + st.y; const l = Math.hypot(inp.x, inp.y); if (l > 1) { inp.x /= l; inp.y /= l; } inp.grab = !!(mGrab || tGrab || keys.ShiftLeft || keys.ShiftRight); }

/* ---------- frame ---------- */
const rockM = new THREE.Mesh(new THREE.DodecahedronGeometry(.65, 0), mat(0xd9a441)); rockM.castShadow = true; scene.add(rockM);
const fogC = new THREE.Color(ZONES[0].fog), skyC = new THREE.Color(ZONES[0].sky), tmp = new THREE.Color(), cp = { x: 0, y: 3, z: 12 }, v1 = new THREE.Vector3(), v2 = new THREE.Vector3(); let camD = 6, camK = 1;
let foot = 0;
function effects(dt, T) {
  ambience(); const f = Math.floor(G.walk / Math.PI); if (f != foot) { foot = f; if (mode == 'play' && (G.n || G.ground)) { sfx('step'); if (G.ground) puff(G.x, G.y + .05, G.z, 1, 0xd8cbb8, .6); } }
  puffs.forEach(m => { if (m.life > 0) { m.life -= dt * 1.7; m.position.addScaledVector(m.v, dt); m.scale.setScalar(.3 + (1 - m.life) * .6); m.material.opacity = Math.max(0, m.life) * .5; } });
  crumbs.forEach(c => { const s = c.st; c.mesh.visible = s < 3; c.mesh.position.y = c.top - (s > 1.5 ? (s - 1.5) ** 2 * 9 : 0); c.mesh.rotation.y = s > 0 && s < 1.5 ? Math.sin(T * 60) * .0012 : 0; });
  drafts.forEach(d => d.m.forEach(q => { const u = (T * .3 + q.ph) % 1; q.position.y = d.y0 - 3 + u * d.h; q.scale.setScalar(Math.sin(u * Math.PI)); }));
  hat.visible = G.hat; hat.rotation.z = Math.sin(T * 2.4) * .08; clouds.rotation.y = T * .004;
  farM.color.copy(fogC).lerp(skyC, .28); clouds.children.forEach(c => c.material.color.copy(fogC).lerp(white, .45));
  ghost.visible = false; if (ghostRun && mode == 'play') { const u = G.t * 5, i = Math.floor(u) * 3, p = ghostRun.p; if (i + 5 < p.length) { const k = u % 1; ghost.visible = true; world(p[i] + wrap(p[i + 3] - p[i]) * k, lerp(p[i + 1], p[i + 4], k), lerp(p[i + 2], p[i + 5], k), ghost.position); } }
  shake = Math.max(0, shake - dt);
}
const white = new THREE.Color(0xffffff);
function render(dt, T) {
  effects(dt, T);
  const menu = mode == 'menu', z = zoneOf(G.y), k = 1 - Math.exp(-dt * 1.2);
  fogC.lerp(tmp.set(ZONES[z].fog), k); skyC.lerp(tmp.set(ZONES[z].sky), k); scene.fog.color.copy(fogC); sky.material.uniforms.a.value.copy(fogC); sky.material.uniforms.b.value.copy(skyC); sky.material.uniforms.s.value = clamp((G.y - 90) / 100, 0, 1);
  hemi.intensity = lerp(hemi.intensity, [1.6, 1.4, 1.5, 1.05][z], k);
  // hero pose
  world(G.x, G.y, G.z, hero.position); hero.rotation.y = G.x / R + G.face; const cl = !!G.n || !!G.mv, sw = Math.sin(G.walk), mv = Math.hypot(G.vx, G.vz) > .6;
  arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.x = cl ? -2.6 + s * sw * .45 : !G.ground ? -1.9 : mv ? s * sw * .9 : 0; a.rotation.z = cl ? s * .15 : s * (G.ground ? .25 : .8); });
  legs.forEach((a, i) => { const s = i ? -1 : 1; a.rotation.x = cl ? -.6 + s * sw * .5 : !G.ground ? .4 * s : mv ? s * sw : 0; });
  body.position.y = G.ground && mv ? Math.abs(sw) * .06 : Math.sin(T * 2) * .012; body.rotation.x = G.ground && mv ? .12 : 0;
  tail.forEach((t, i) => { t.position.y = .73 + Math.sin(T * 5 - i * .9) * .05 * i - clamp(G.vy, -8, 8) * .02 * i; t.position.x = Math.sin(T * 3 - i) * .04 * i; });
  const e = G.sta / 100, fl = .92 + .08 * Math.sin(T * 13) * Math.sin(T * 7); paper.emissiveIntensity = (.15 + e * .8) * fl; halo.material.opacity = (.08 + e * .42) * fl; lamp.intensity = (3 + e * 15) * fl; world(G.x, G.y + 1, G.z + .9, lamp.position);
  // camera, in unrolled space
  const yy = menu ? .35 + Math.sin(T * .1) * .25 : yaw, pp = menu ? -.12 : pitch, dd = menu ? 8 : dist, ty = G.y + 1.15; let fx, fy, fz;
  const reach = q => { fx = Math.sin(yy * q) * Math.cos(pp * q); fz = Math.cos(yy * q) * Math.cos(pp * q); fy = Math.sin(pp * q); let d = .5; for (; d < dd; d += .2) if (hit(G.x + fx * d, ty + fy * d - .15, G.z + fz * d, .2, .3)) break; return Math.max(.5, d - .1); };
  // if a ledge blocks the view, swing the camera back out from the wall instead of burying it in rock
  let want = 1; if (Math.cos(yy) > .2) for (const q of [1, .7, .4, .1]) { want = q; if (reach(q) > 3) break; } camK = lerp(camK, want, 1 - Math.exp(-dt * 6)); const d = reach(camK);
  camD = d < camD ? d : lerp(camD, d, 1 - Math.exp(-dt * 5)); world(G.x + fx * camD, ty + fy * camD, G.z + fz * camD, v1); world(G.x, ty, G.z, v2); cam.position.copy(v1); if (shake) cam.position.add(v2.clone().setScalar(0).set(Math.sin(T * 71), Math.sin(T * 83), Math.sin(T * 67)).multiplyScalar(shake * .35)); cam.lookAt(v2); if (menu) { cam.setViewOffset(innerWidth, innerHeight, innerWidth > 800 ? -innerWidth * .2 : 0, 0, innerWidth, innerHeight); } else if (cam.view) cam.clearViewOffset();
  hero.visible = camD > 1; sky.position.copy(cam.position); 
  world(G.x + 9, G.y + 20, G.z + 17, sun.position); world(G.x, G.y, G.z, sun.target.position);
  moving.forEach(m => m.mesh.position.y = m.y1); level.gears.forEach(g => g.rotateZ(dt * .25 * g.dir));
  pickups.forEach(p => { if (!p.got) { p.m.children[0].rotation.y = T * 1.5; p.m.position.y = p.y + Math.sin(T * 2 + p.x) * .1; } });
  camps.forEach(c => { const on = c.z <= G.camp; c.f.material.opacity = on ? .85 + .1 * Math.sin(T * 9 + c.x) : .2; c.f.scale.setScalar(on ? 3.2 : 1.6); });
  vents.forEach(v => { const s = v.s || 0, on = s > .76, w = s > .5 && !on; v.mat.opacity = on ? .95 : w ? .25 + .3 * Math.abs(Math.sin(T * 12)) : .1; v.g.material.opacity = on ? .9 : 0; });
  rockM.visible = !!G.rock; if (G.rock) { world(G.rock.x, G.rock.y, G.rock.z, rockM.position); rockM.rotation.x = T * 5; }
  inkMesh.position.y = G.ink; inkM.uniforms.t.value = T; inkM.uniforms.f.value.copy(fogC); star.rotation.y = T * .2; if (mode == 'win') { starGlow.material.opacity = lerp(starGlow.material.opacity, 1, dt); starGlow.scale.setScalar(lerp(starGlow.scale.x, 70, dt)); pitch = lerp(pitch, -.55, dt * 1.5); yaw = lerp(yaw, .3, dt); }
  const wx = G.wind * 9; for (let i = 0; i < NP; i++) { const q = i * 3; moteP[q] += dt * (Math.sin(T + i) * .3 + wx * Math.cos(G.x / R)); moteP[q + 1] += dt * (z == 2 ? -.9 : .35); moteP[q + 2] += dt * (Math.cos(T + i) * .3 - wx * Math.sin(G.x / R)); for (let a = 0; a < 3; a++) { const c = cam.position.getComponent(a); let r = moteP[q + a] - c; if (Math.abs(r) > 15) moteP[q + a] = c + ((r + 15) % 30 + 30) % 30 - 15; } } motes.geometry.attributes.position.needsUpdate = true; motes.material.color.set([0xbff5e6, 0xffd08a, 0xffffff, 0xff7a3a][z]);
  // hud
  if (!menu) { $('#zone').textContent = ZONES[z].n; $('#alt').textContent = `${Math.max(0, Math.round(G.y))} / ${H}m`; $('#time').textContent = `${fmt(G.t)} · 불씨 ${G.sparks}/12`; $('#oil').style.width = G.oil + '%'; $('#sta').style.width = G.sta + '%'; $('#sta').className = G.sta < 25 ? 'low' : ''; $('#staT').textContent = '빛 ' + Math.ceil(G.sta); $('#oilT').textContent = '기름 ' + Math.ceil(G.oil); $('#railMe').style.bottom = clamp(G.y / H, 0, 1) * 97 + '%'; $('#railInk').style.height = clamp(G.ink / H, 0, 1) * 100 + '%'; document.querySelectorAll('#items button').forEach((b, i) => { b.lastElementChild.textContent = G.items[i]; b.classList.toggle('none', !G.items[i]); }); }
  $('#vig').style.opacity = menu ? 0 : Math.max(G.hurt * .9, G.sta < 20 ? .5 : 0, G.y - G.ink < 4 ? .7 : 0);
  if ((msgT -= dt) < 0) $('#msg').style.opacity = 0; ren.render(scene, cam);
}
function size() { ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 74 : 62; cam.updateProjectionMatrix(); } addEventListener('resize', size); size();
let last = performance.now(), acc = 0; const DT = 1 / 90;
function loop(t) { const dt = Math.min(.1, (t - last) / 1000); last = t; if (mode == 'play') { acc += dt; while (acc >= DT && mode == 'play') { readInput(); step(DT); acc -= DT; } music(dt); } render(dt, t / 1000); requestAnimationFrame(loop); }
build(daily); reset(); showMenu(); requestAnimationFrame(loop);
// small hook for automated play-testing
window.__ember = { get G() { return G; }, get blocks() { return blocks; }, get crumbs() { return crumbs; }, get drafts() { return drafts; }, get pickups() { return pickups; }, get mode() { return mode; }, start, showMenu, hit, wrap, H, sim(n) { for (let i = 0; i < n && mode == 'play'; i++) { readInput(); step(DT); } }, view(y, p, d) { yaw = y; pitch = p; dist = d; } };
