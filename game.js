// EMBERWICK — original climbing game.
// The mountain in terrain.js is a distance field; climbing follows its surface at any angle.
import * as THREE from 'three';
import { props, loadProps, loadCharacter, propMesh, Instances } from './assets.js';
import { Room, cleanCode } from './net.js';
import { Sound } from './sound.js';
import { H, shape, rock, meshes, caves, spires, ledge, rockMaterial } from './terrain.js';
const $ = s => document.querySelector(s), LIM = 140;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const ZONES = [
  { n: '조수 기슭', c: [0x3f7f80, 0x7fb0a0], fog: 0x6fb3b5, sky: 0x2f6f95, tip: '절벽을 바라보고 붙잡으면 어디든 오를 수 있습니다' },
  { n: '버려진 광산', c: [0x7d5238, 0xc08a4c], fog: 0xd9a26c, sky: 0x7a5a86, tip: '오르내리는 철판을 타세요. 위에서 나무통이 떨어집니다' },
  { n: '유리 서리', c: [0x6d86b8, 0xc3d9ee], fog: 0x9fb9dc, sky: 0x33477e, tip: '바위가 미끄러워 빛이 빨리 닳고, 돌풍이 옆으로 밉니다' },
  { n: '별무덤', c: [0x40263f, 0x9c4038], fog: 0x5a4a8c, sky: 0x0d0c2c, tip: '빛나는 균열은 곧 별불을 뿜습니다' }];
const zoneOf = y => clamp(Math.floor((y + 2.5) / 60), 0, 3);

/* ---------- scene ---------- */
const ren = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true });
ren.setPixelRatio(Math.min(devicePixelRatio, 1.75)); ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.25; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .1, 600);
scene.fog = new THREE.Fog(0x6fb3b5, 35, 330);
const hemi = new THREE.HemisphereLight(0xbfdcff, 0x5a4a50, 1.5), sun = new THREE.DirectionalLight(0xffd9a0, 4.2);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.002; sun.shadow.normalBias = .06;
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
const lamp = new THREE.PointLight(0xffa94d, 14, 13, 1.6); scene.add(hemi, sun, sun.target, lamp);
const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { sd: { value: new THREE.Vector3(0, 1, 0) }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, s: { value: 0 } },
  vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 a,b,sd;uniform float s;varying vec3 p;float h(vec3 q){return fract(sin(dot(q,vec3(127.1,311.7,74.7)))*43758.5);}
  void main(){vec3 c=mix(a,b,smoothstep(-.05,.65,p.y));vec3 q=p*70.;float d=length(fract(q)-.5);c+=s*step(.985,h(floor(q)))*smoothstep(.22,.0,d);float g=max(dot(normalize(p),sd),0.);c+=vec3(1.,.72,.42)*(pow(g,6.)*.16+pow(g,60.)*.3)+vec3(1.,.93,.8)*smoothstep(.9975,.9985,g);gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` }));
scene.add(sky);
function world(x, y, z, o = new THREE.Vector3()) { return o.set(x, y, z); }
const glowT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(.25, '#fff8'); q.addColorStop(1, '#fff0'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const glow = (col, s, o = .8) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: col, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.setScalar(s); return m; };
const mat = (c, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, flatShading: true, emissive: e });
const draftM = new THREE.MeshBasicMaterial({ color: 0xe9fff4, transparent: true, opacity: .5, depthWrite: false });
const draftG = new THREE.BoxGeometry(.05, 1.6, .05), wood = mat(0x4a2f2a);

/* ---------- hero: animated KayKit character with a lantern on its back ---------- */
const CHARS = ['rogue_hooded', 'mage', 'knight', 'barbarian'], hero = new THREE.Group(), body = new THREE.Group(); hero.add(body); scene.add(hero);
let rig = null, lampM = null, hat = new THREE.Group(), who = 0; body.add(hat); const rigs = {}, eye = new THREE.MeshBasicMaterial({ color: 0x2a1712 });
async function makeRig(n) {
  const cape = [], g = await loadCharacter(n), o = g.scene; o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; if (/cape/i.test(m.name)) cape.push(m); } });
  const h = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y; o.scale.setScalar(1.42 / h); const mx = new THREE.AnimationMixer(o), act = {}; g.animations.forEach(a => act[a.name] = mx.clipAction(a)); const b = {}; o.traverse(x => { if (x.isBone) b[x.name.replace(/[._]/g, '')] = x; }); return { o, mx, act, b, cape, cur: null };
}
async function setHero(i) { who = i; const n = CHARS[i]; if (!rigs[n]) rigs[n] = await makeRig(n); if (who != i) return; if (rig) body.remove(rig.o); rig = rigs[n]; body.add(rig.o); }
function play(rig, n, speed = 1) { const a = rig.act[n]; if (!a) return; a.timeScale = speed; if (rig.cur == a) return; a.reset().fadeIn(.14).play(); rig.cur?.fadeOut(.14); rig.cur = a; }
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), vd = new THREE.Vector3();
function aim(rig, a, b, dir) { // turn bone a so that its child b lies along dir (world space)
  a = rig.b[a]; b = rig.b[b]; if (!a || !b) return; a.updateWorldMatrix(true, false); b.updateWorldMatrix(false, false); a.getWorldPosition(va); b.getWorldPosition(vb).sub(va).normalize(); qa.setFromUnitVectors(vb, dir.normalize()); a.getWorldQuaternion(qb).premultiply(qa); a.parent.getWorldQuaternion(qa).invert(); a.quaternion.copy(qa.multiply(qb)); }
const limbDir = (a, side, out, up, fwd) => vd.set(Math.cos(a) * out * side + Math.sin(a) * fwd, up, -Math.sin(a) * out * side + Math.cos(a) * fwd);
// two-bone reach: put the end of a limb on a world point, elbow or knee towards the pole
const k0 = new THREE.Vector3(), k1 = new THREE.Vector3(), k2 = new THREE.Vector3(), k3 = new THREE.Vector3(), k4 = new THREE.Vector3();
function reach(rig, A, B, E, goal, pole) { const a = rig.b[A], b = rig.b[B], e = rig.b[E]; if (!a || !b || !e) return; a.updateWorldMatrix(true, false); b.updateWorldMatrix(false, false); e.updateWorldMatrix(false, false);
  a.getWorldPosition(k0); b.getWorldPosition(k1); e.getWorldPosition(k2); const l1 = k0.distanceTo(k1), l2 = k1.distanceTo(k2); k3.copy(goal).sub(k0); const d = clamp(k3.length(), Math.abs(l1 - l2) + .01, (l1 + l2) * .995); k3.normalize();
  const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sn = Math.sqrt(1 - c * c); k4.copy(pole).addScaledVector(k3, -pole.dot(k3)).normalize(); k1.copy(k3).multiplyScalar(c * l1).addScaledVector(k4, sn * l1); const ex = k0.x + k1.x, ey = k0.y + k1.y, ez = k0.z + k1.z, gx = k0.x + k3.x * d - ex, gy = k0.y + k3.y * d - ey, gz = k0.z + k3.z * d - ez;
  aim(rig, A, B, vd.set(k1.x, k1.y, k1.z)); aim(rig, B, E, vd.set(gx, gy, gz)); }
const LIMBS = [['upperarml', 'lowerarml', 'handl', 1, 1.16, .52], ['upperlegr', 'lowerlegr', 'footr', -1, .1, .3], ['upperarmr', 'lowerarmr', 'handr', -1, 1.16, .52], ['upperlegl', 'lowerlegl', 'footl', 1, .1, .3]], hp = new THREE.Vector3(), hq = new THREE.Vector3();
function grip(rig, x, y, z, dt, tired, mine) { // each hand and foot stays planted on the rock until the body has moved on, then swings to a new hold
  const n = normal(x, y + .7, z, .5), l = Math.hypot(n.x, n.z) || 1, rx = -n.z / l, rz = n.x / l, ux = -n.x * n.y / l, uy = l, uz = -n.z * n.y / l; // rx,rz: the climber's left
  const st = rig.grip ||= { h: LIMBS.map(() => null), p: [x, y, z], v: [0, 0, 0] }; const k = 1 - Math.exp(-dt * 10); for (const [i, c] of [x, y, z].entries()) { st.v[i] = lerp(st.v[i], (c - st.p[i]) / Math.max(dt, .004), k); st.p[i] = c; }
  const lead = .13, T = performance.now() / 1000;
  LIMBS.forEach(([A, B, E, side, up, out], i) => { let gx = x + rx * out * side + ux * (up - .7) + st.v[0] * lead, gy = y + .7 + uy * (up - .7) + st.v[1] * lead, gz = z + rz * out * side + uz * (up - .7) + st.v[2] * lead;
    const d = clamp(field(gx, gy, gz), -.4, 1.1); gx -= n.x * d; gy -= n.y * d; gz -= n.z * d; let h = st.h[i]; if (!h) h = st.h[i] = { x: gx, y: gy, z: gz, fx: gx, fy: gy, fz: gz, t: 1 };
    const far = Math.hypot(gx - h.x, gy - h.y, gz - h.z), pair = st.h[(i + 2) % 4]; if (far > 1.6) Object.assign(h, { x: gx, y: gy, z: gz, fx: gx, fy: gy, fz: gz, t: 1 });
    else if (h.t >= 1 && far > (i % 2 ? .3 : .36) && (!pair || pair.t >= .85)) Object.assign(h, { fx: h.x, fy: h.y, fz: h.z, x: gx, y: gy, z: gz, t: 0 });
    if (h.t < 1) { h.t += dt * 6.5; if (h.t >= 1 && mine && i % 2 == 0) { sfx('hold'); puff(h.x, h.y, h.z, 1, 0xcfc4b4, .5); } } const t = clamp(h.t, 0, 1), e = t * t * (3 - 2 * t), arc = Math.sin(t * Math.PI) * .16, sh = tired * (i % 2 ? .012 : .035);
    hp.set(lerp(h.fx, h.x, e) + n.x * (arc + .05) + Math.sin(T * 47 + i) * sh, lerp(h.fy, h.y, e) + n.y * arc + Math.sin(T * 53 + i * 2) * sh, lerp(h.fz, h.z, e) + n.z * (arc + .05)); hq.set(rx * side * .8 + n.x * .5, i % 2 ? .5 : -.7, rz * side * .8 + n.z * .5); reach(rig, A, B, E, hp, hq); });
}
function carriage(body, st, p, dt) { // whole-body weight: lean with the rock, sway towards the leading hand, tumble, land heavily
  const k = 1 - Math.exp(-dt * 11); let lean = 0, roll = 0, dy = 0; if (p.climb && p.n) { lean = Math.asin(clamp(p.n.y, -.8, .8)) * .75; const h = st.grip?.h; if (h?.[0] && h[2]) roll = clamp((h[0].y - h[2].y) * .28, -.16, .16); } else if (p.move && !p.air) lean = .1; else if (p.air && !p.hat) lean = clamp(-p.vy * .012, -.1, .2);
  st.lean = lerp(st.lean || 0, lean, k); st.roll = lerp(st.roll || 0, roll, k); st.sq = Math.max(0, (st.sq || 0) - dt * 4.5); if (p.land) st.sq = Math.min(1, p.land / 14); const q = Math.sin(st.sq * Math.PI) * .3 * (st.sq > 0 ? 1 : 0);
  if (p.tumble > 0) { st.spin = (st.spin || 0) + dt * 11; body.rotation.set(st.spin, Math.sin(st.spin * .4) * .5, Math.sin(st.spin * .7) * .6); const c = .5; body.position.set(0, c - Math.cos(st.spin) * c, -Math.sin(st.spin) * c); return; }
  st.spin = 0; body.rotation.set(st.lean, 0, st.roll); body.position.set(0, 0, 0); body.scale.set(1 + q * .5, 1 - q, 1 + q * .5); }
const flail = (rig, a, T) => { for (const [k, s] of [['l', 1], ['r', -1]]) { aim(rig, 'upperarm' + k, 'lowerarm' + k, limbDir(a, s, .9, .5 + Math.sin(T * 17 + s) * .7, Math.cos(T * 15 + s * 2) * .7)); aim(rig, 'lowerarm' + k, 'hand' + k, limbDir(a, s, .7, .5 + Math.cos(T * 19 + s) * .8, Math.sin(T * 13 + s) * .6)); aim(rig, 'upperleg' + k, 'lowerleg' + k, limbDir(a, s, .35, -.7, Math.sin(T * 14 + s * 1.6) * .8)); } };
function pose(rig, grp, p, dt) { // p: climb, air, move, hat, down, win, help, walk
  const a = grp.rotation.y, sw = Math.sin(p.walk); play(rig, p.down || p.sit ? 'Sit_Floor_Idle' : p.win || p.cheer ? 'Cheer' : p.climb ? 'Idle' : p.air ? 'Jump_Idle' : p.move ? 'Running_A' : 'Idle', p.move && !p.climb && !p.air ? 1.15 : 1); rig.mx.update(dt); if (p.down || p.sit) return; grp.updateMatrixWorld(true);
  rig.cape.forEach(c => c.visible = !p.climb); if (!p.climb) rig.grip = null; if (p.tumble > 0 || p.air && !p.hat && p.vy < -9) return flail(rig, a, performance.now() / 1000); if (p.climb && p.at) return grip(rig, ...p.at, dt, p.tired, p.mine);
  if (p.climb || p.hat) for (const [k, s] of [['l', 1], ['r', -1]]) { const q = p.hat ? 0 : sw * s; aim(rig, 'upperarm' + k, 'lowerarm' + k, limbDir(a, s, .55 - q * .2, .75 + q * .45, .35)); aim(rig, 'lowerarm' + k, 'hand' + k, limbDir(a, s, -.05, 1, .3 - q * .15));
    if (p.climb) { aim(rig, 'upperleg' + k, 'lowerleg' + k, limbDir(a, s, .4, -.75 - q * .4, .45)); aim(rig, 'lowerleg' + k, 'foot' + k, limbDir(a, s, .05, -1, -.1)); } }
  else if (p.help) for (const [k, s] of [['l', 1], ['r', -1]]) { aim(rig, 'upperarm' + k, 'lowerarm' + k, limbDir(a, s, .1, -.5, 1)); aim(rig, 'lowerarm' + k, 'hand' + k, limbDir(a, s, 0, -.5, 1)); }
}
const ghost = new THREE.Group(), ghM = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: .35, depthWrite: false }); { const m = new THREE.Group(); ghost.add(m, glow(0x9fe8ff, 1.8, .3)); ghost.children[1].position.y = .7; } scene.add(ghost);
const halo = glow(0xff9d3c, 1.1, .4); halo.position.set(.2, .46, -.36); body.add(halo);
function gear(body, hat) { const l = propMesh('lantern_standing', .42, true); l.material.emissiveMap = l.material.map; l.material.emissive.set(0xff9a3c); l.position.set(0, .3, -.4); body.add(l); const t = propMesh('tent', 2); t.position.y = 1.55; l.scale.multiplyScalar(.72); l.position.set(.2, .34, -.3); hat.add(t); hat.visible = false; return l.material; }
function dress() { lampM = gear(body, hat); setTint(+ls('emberwick-tint') || 0); }

/* ---------- level ---------- */
let temper = 0, birds = [], bells = [], chests = [], fruits = [], solids = [], moving, pickups, vents, ribbons, camps, drafts, crumbs, level = null, seed = 1, rnd;
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (a, b, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
const ROCK = [0x93a08a, 0xd29a63, 0x9db4d8, 0x8a72b8], TOP = [0x6fa53a, 0xd9ac58, 0xf2f7ff, 0xb9a6ea], up = new THREE.Vector3(0, 1, 0);
const vary = (c, k) => new THREE.Color(c).offsetHSL(0, 0, (k - .5) * .09);
function mtx(name, x, y, z, s = 1, turn = 0) { const q = new THREE.Quaternion().setFromAxisAngle(up, turn), v = s.isVector3 ? s : new THREE.Vector3(s, s, s); return new THREE.Matrix4().compose(world(x, y, z), q, v); }
function slab(name, b) { // stretch a module over a platform's physics box
  const p = props[name], c = p.box.getCenter(new THREE.Vector3()), g = new THREE.Group(), m = new THREE.Mesh(p.geo, p.mat); m.scale.set(b.hx * 2 / p.size.x, b.hy * 2 / p.size.y, b.hz * 2 / p.size.z); m.position.copy(c.multiply(m.scale)).negate(); m.castShadow = m.receiveShadow = true; g.add(m); g.position.set(b.x, b.y, b.z); g.rotation.y = b.a; level.add(g); return g; }
function place(o, x, y, z) { world(x, y, z, o.position); level.add(o); return o; }
const rockMat = rockMaterial(ROCK, [0x33505a, 0x6b3a2c, 0x3d5688, 0x2e2358], TOP);
function surface(a, y) { // walk in from outside at bearing a: the cliff point there and its normal
  let r = 92; const s = Math.sin(a), c = Math.cos(a); for (; r > 4; r -= .4) if (rock(s * r, y, c * r) < .15) break; const p = { x: s * r, y, z: c * r, r, a }; p.n = normal(p.x, y, p.z, .6); return p; }
function floorAt(x, y, z, deep = 9) { for (let d = 0; d < deep; d += .12) if (field(x, y - d, z) < .06) return y - d; return null; }
// relics: each chest offers one of two, kept until the end of the climb
const BOONS = [['이끼 장갑', '절벽을 탈 때 빛이 덜 닳습니다'], ['깃털 망토', '떨어져도 절반만 다칩니다'], ['긴 심지', '기름이 절반만 줄어듭니다'], ['바람 장화', '더 높이 뜁니다'], ['밀랍 외투', '비와 서리에 지치지 않습니다'], ['별 조각', '쉴 때 빛이 훨씬 빨리 찹니다']];
const beamG = new THREE.CylinderGeometry(.12, .5, 26, 10, 1, true).translate(0, 13.5, 0), beamM = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
const has = i => G.boons.includes(i);
function chestStep() { if (G.pick) return; const c = chests.find(c => !G.open.has(c) && Math.abs(c.y - G.y) < 1.6 && Math.hypot(c.x - G.x, c.z - G.z) < 1.7); if (!c || !G.ground) return;
  const l = c.c.filter(i => !has(i)); while (l.length < 2 && l.length < BOONS.length - G.boons.length) l.push(BOONS.findIndex((b, i) => !has(i) && !l.includes(i))); G.open.add(c); c.beam.visible = false; sfx('chest'); puff(c.x, c.y + .6, c.z, 9, 0xffe08a, 3); if (!l.length) return; G.pick = l; pickUI(); }
function pickUI() { const e = $('#pick'); e.hidden = !G.pick; if (!G.pick) return; e.replaceChildren(...G.pick.map((i, k) => { const b = document.createElement('button'), h = document.createElement('b'), p = document.createElement('span'), q = document.createElement('kbd'); q.textContent = k + 1; h.append(q, BOONS[i][0]); p.textContent = BOONS[i][1]; b.append(h, p); b.onclick = () => choose(k); return b; })); }
function choose(k) { const i = G.pick?.[k]; if (i === undefined) return; G.boons.push(i); G.pick = null; pickUI(); say('유물: ' + BOONS[i][0], 2); sfx('get'); }
const join = l => { const pos = [], nor = []; l.forEach(g => { g = g.toNonIndexed(); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }); return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); };
const fruitG = join([[.2, .5, .1], [-.2, .42, .12], [.02, .68, -.1], [.05, .34, .3], [-.12, .3, -.26]].map(([x, y, z]) => new THREE.SphereGeometry(.13, 10, 8).scale(1, 1.2, 1).translate(x, y, z))), leafG = join([...Array(7)].map((_, i) => new THREE.ConeGeometry(.16, .7, 4).scale(1, 1, .25).translate(0, .35, 0).rotateX(.75).rotateY(i * .9)));
const fruitM = [0xff5a4a, 0x4aa8ff, 0xffd23c, 0xb06aff, 0xf4f0ff].map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .35, roughness: .35 })), leafM = new THREE.MeshLambertMaterial({ color: 0x3f7a4a });
const tri3 = l => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(l.flat(2), 3)); g.computeVertexNormals(); return g; }, paperM = new THREE.MeshLambertMaterial({ color: 0xffe9e0, side: THREE.DoubleSide, emissive: 0x7a3428, flatShading: true }), nestM = new THREE.MeshLambertMaterial({ color: 0x9a7148 }), nestG = new THREE.TorusGeometry(.62, .2, 5, 12).rotateX(Math.PI / 2);
const birdG = tri3([[[0, .3, .5], [.22, 0, 0], [-.22, 0, 0]], [[0, .3, .5], [.22, 0, 0], [0, -.25, .1]], [[0, .3, .5], [-.22, 0, 0], [0, -.25, .1]], [[0, .1, -.9], [.22, 0, 0], [-.22, 0, 0]], [[0, .1, -.9], [.22, 0, 0], [0, -.25, .1]], [[0, .1, -.9], [-.22, 0, 0], [0, -.25, .1]], [[0, .3, .5], [.07, .75, .75], [-.07, .75, .75]], [[.07, .75, .75], [-.07, .75, .75], [0, .62, 1.15]], [[0, .1, -.9], [.3, .5, -1.4], [-.3, .5, -1.4]]]), wingG = [1, -1].map(k => tri3([[[0, 0, .4], [1.15 * k, .12, .2], [0, 0, -.45]], [[1.15 * k, .12, .2], [2.1 * k, -.05, -.35], [0, 0, -.45]]]));
const bellG = new THREE.LatheGeometry([[.01, 0], [.14, -.02], [.24, -.16], [.28, -.45], [.36, -.66], [.46, -.78], [.42, -.8], [.3, -.66]].map(([x, y]) => new THREE.Vector2(x, y)), 16), bellM = new THREE.MeshStandardMaterial({ color: 0xc9913f, metalness: .35, roughness: .4, emissive: 0x5a3208, side: THREE.DoubleSide });
const frameG = join([new THREE.CylinderGeometry(.09, .13, 2.5, 6).rotateZ(.09).translate(.78, 1.2, 0), new THREE.CylinderGeometry(.09, .13, 2.5, 6).rotateZ(-.09).translate(-.78, 1.2, 0), new THREE.CylinderGeometry(.09, .09, 2, 6).rotateZ(1.5708).translate(0, 2.35, 0)]), frameM = new THREE.MeshLambertMaterial({ color: 0x7a4a30 });
function build(s) {
  temper = temperOf(s);
  seed = s; rnd = rng(s); if (level) { scene.remove(level); level.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.userData.rock) o.geometry.dispose(); }); }
  level = new THREE.Group(); scene.add(level); solids = []; moving = []; pickups = []; vents = []; ribbons = []; camps = []; drafts = []; crumbs = []; pegs.length = 0; level.torches = [];
  const a0 = rnd() * 6.28, path = y => .55 * Math.sin(y * .021 + a0) - .55 * Math.sin(a0); shape(s, rnd, path);
  const I = new Instances();
  // the lantern trail: a line to the summit where a resting place is never more than a short climb away; bare stretches grow a ledge
  level.trail = []; { let last = 1, side = 1;
    const spot = (a, y) => { const c = surface(a, y), sn = Math.sin(a), cs = Math.cos(a); for (const d of [1.1, 1.7, 2.4]) { const x = c.x - sn * d, z = c.z - cs * d, g = floorAt(x, y + 1, z, 2.4); if (g !== null && roomy(x, g + .1, z) && normal(x, g, z, .4).y > .86) return [x, g, z]; } return null; };
    for (let y = 3; y < H - 3; y += 1) { const a = path(y), p = spot(a, y);
      if (p && p[1] - last > 4.5) { last = p[1]; level.trail.push({ x: p[0], y: p[1], z: p[2], a }); continue; }
      if (y - last < 8) continue; side = -side;
      for (const o of [2.7, -2.7, 4, -4]) { const e = a + side * o / Math.max(6, surface(a, y).r), q = surface(e, y), x = q.x + Math.sin(e) * .7, z = q.z + Math.cos(e) * .7; if (rock(x + Math.sin(e), y + 1.6, z + Math.cos(e)) < .6) continue; ledge(x, y, z); const g = floorAt(x, y + 1, z, 2.5); if (g === null || !roomy(x, g + .1, z)) continue; last = y; level.trail.push({ x, y: g, z, a: e, grown: true }); break; } } }
  const perches = spires.filter(p => p.tower).flatMap(({ b: [x, y, z] }) => { const g = floorAt(x, y + 5, z, 9); if (g === null || g > H - 12) return []; ledge(x, g, z, 2.3, 2.3); return [[x, g, z]]; });
  level.add(meshes(rockMat)); chests = [];
  perches.forEach(([x, y, z], i) => { const g = floorAt(x, y + 1, z, 3); if (g === null || !roomy(x, g + .1, z)) return; const o = propMesh('chest_gold', 1.05), beam = new THREE.Mesh(beamG, beamM), a = Math.atan2(x, z); const m = new THREE.Group(); m.add(o, beam); m.rotation.y = a; place(m, x, g - .04, z); const k = hash(seed % 9973, i, 7) * BOONS.length | 0; chests.push({ x, y: g, z, m, beam, c: [k, (k + 1 + (hash(seed % 9973, i, 8) * (BOONS.length - 1) | 0)) % BOONS.length] }); });
  // standing places: sampled all over the mountain, sorted by zone
  const spots = [[], [], [], []];
  for (let i = 0; i < 5200; i++) { const y = 3 + rnd() * (H - 8), c = surface(rnd() * 6.283, y); if (c.r < 6) continue; const x = c.x - Math.sin(c.a) * (.9 + rnd() * 2), z = c.z - Math.cos(c.a) * (.9 + rnd() * 2), g = floorAt(x, y + 5, z, 10); if (g === null || rock(x, g + 1.2, z) < .9 || rock(x, g + 5.2, z) < .3) continue; const n = normal(x, g, z, .5); if (n.y > .82) spots[zoneOf(g)].push({ x, y: g, z, a: c.a }); }
  const take = z => spots[z][rnd() * spots[z].length | 0], DRESS = [[['trees_A_medium', 2.6], ['tree_single_B', 2.3], ['tree_pine_yellow_medium', 3.4], ['rock_single_E', 1.2], ['waterplant_C', .9], ['rock_single_C', .9]], [['barrel_small', .8], ['box_small', .7], ['keg', .9], ['box_large', 1.1], ['candle_triple', .5], ['rock_single_E', 1.2], ['lantern_standing', .7], ['tree_pine_orange_small', 2.4]], [['tree_dead_small', 2.2], ['rock_single_E', 1.4], ['rock_single_C', 1.1], ['tree_dead_small', 1.6]], [['shrine_candles', 1.3], ['skull_candle', .7], ['pillar', 2.6], ['candle_triple', .6], ['tree_dead_small', 2], ['lantern_standing', .7]]];
  const COLD = [0xffffff, 0xffffff, 0xcfe4ff, 0xc9bcff], dress = (n, sz, x, y, z, t) => { const q = props[n]; I.add(n, mtx(n, x, y, z, sz / Math.max(q.size.x, q.size.y, q.size.z), t), COLD[zoneOf(y)]); };
  for (let z = 0; z < 4; z++) for (let i = 0; i < 230 && spots[z].length; i++) { const p = take(z), [m, sz] = DRESS[z][rnd() * DRESS[z].length | 0]; dress(m, sz * (.75 + rnd() * .5), p.x, p.y - .05, p.z, rnd() * 6.28); }
  for (let i = 0; i < 150; i++) { const a = rnd() * 6.283, d = 78 + rnd() * 9; if (Math.abs(a - Math.PI) > 2.95) continue; const x = Math.sin(a) * d, z = Math.cos(a) * d, g = floorAt(x, 6, z, 9); if (g !== null && g > -.6) dress(...[['trees_A_medium', 3.6], ['tree_single_B', 2.8], ['rock_single_E', 1.6], ['tree_pine_yellow_medium', 4.2]][rnd() * 4 | 0], x, g - .05, z, rnd() * 6.28); }
  const GRASS = [[0x7fb542, 0x9cc85a, 0x5f9a3c], [0xc9a24e, 0xb98a3e, 0xd8bd6c], null, [0x9c86d8, 0xb49cf0, 0x7f6ac0]];
  for (let z = 0; z < 4; z++) if (GRASS[z]) for (const p of spots[z]) for (let i = 0; i < (z ? 5 : 11); i++) { const x = p.x + (rnd() - .5) * 4.4, q = p.z + (rnd() - .5) * 4.4, g = floorAt(x, p.y + 1, q, 2.4); if (g === null || g < 1.8 || rock(x, g + .5, q) < .3) continue; I.add('tuft', mtx('tuft', x, g - .04, q, .7 + rnd() * .8, rnd() * 6), GRASS[z][rnd() * 3 | 0], false); }
  // camps on the three broad shoulders
  for (let z = 1; z < 4; z++) for (let k = 0; k < 8; k++) { const a = (k + rnd() * .5) * Math.PI / 4, c = surface(a, z * 60 + 2.4), at = d => { const x = c.x + Math.sin(a) * d, q = c.z + Math.cos(a) * d; return [x, floorAt(x, z * 60 + 5, q, 9), q]; }, [x, y, q] = at(2); if (y === null || Math.abs(y - z * 60) > 5) continue;
    camps.push({ z, x, y, q, f: place(glow(0xffb04a, 2.4, .25), x + Math.sin(a) * .85, y + 1.8, q + Math.cos(a) * .85) }); I.add('post_lantern', mtx('post_lantern', x, y - .05, q, .75, a)); const T = props.tent.size.x; I.add('tent', mtx('tent', c.x + Math.sin(a + .05) * 3.4, (at(3.4)[1] ?? y) - .05, c.z + Math.cos(a + .05) * 3.4, 2.4 / T, a), COLD[z]); dress('box_large', 1, ...((v) => [v[0] + Math.cos(a) * 1.6, v[1] ?? y, v[2] - Math.sin(a) * 1.6])(at(1.6)), a); }
  // planks, lifts, star-fire cracks, updrafts, torches on the cliffs
  const cliff = (z, lo = 6, hi = 54) => { for (let i = 0; i < 60; i++) { const y = z * 60 + lo + rnd() * (hi - lo), c = surface(rnd() * 6.283, y); if (c.r > 8 && Math.abs(c.n.y) < .3 && rock(c.x + Math.sin(c.a) * 2, y + 1.2, c.z + Math.cos(c.a) * 2) > 1.1) return c; } return null; };
  const plat = (c, hx, hy, hz, o) => { const b = { x: c.x + Math.sin(c.a) * (hz - .5), y: c.y, z: c.z + Math.cos(c.a) * (hz - .5), a: c.a, cs: Math.cos(c.a), sn: Math.sin(c.a), hx, hy, hz, ...o }; solids.push(b); return b; };
  for (let z = 0; z < 4; z++) for (let i = 0; i < 16; i++) { const c = cliff(z); if (!c || level.trail.some(t => Math.hypot(t.x - c.x, t.y - c.y, t.z - c.z) < 6)) continue; const lift = z == 1 && i % 2; const b = plat(c, 1.5, .2, 1.3, lift ? { by: c.y, amp: 3, ph: rnd() * 6 } : { st: 0, top: c.y }); b.mesh = slab(lift ? 'floor_tile_big_grate' : 'floor_wood_large', b); (lift ? moving : crumbs).push(b); }
  for (let i = 0; i < 34; i++) { const c = cliff(3, 4, 56); if (c) vents.push({ x: c.x, y: c.y, z: c.z, a: c.a, w: 2, ph: rnd() * 5 }); }
  for (const z of [0, 2]) for (let i = 0; i < 7; i++) { const c = cliff(z, 3, 26); if (c) drafts.push({ x: c.x + Math.sin(c.a) * 2.6, z: c.z + Math.cos(c.a) * 2.6, y0: c.y, h: 26, r: 2.3 }); }
  for (let z = 0; z < 4; z++) for (let i = 0; i < 20; i++) { const c = cliff(z, 2, 58); if (!c) continue; I.add('torch_mounted', mtx('torch_mounted', c.x, c.y, c.z, 1.3, c.a)); const f = place(glow(0xffa040, 2.6, .5), c.x + Math.sin(c.a) * .55, c.y + .85, c.z + Math.cos(c.a) * .55); f.torch = rnd() * 9; level.torches.push(f); }
  for (const t of level.trail) { const x = t.x + Math.cos(t.a) * .8, z = t.z - Math.sin(t.a) * .8, y = floorAt(x, t.y + 1, z, 3) ?? t.y; I.add('lantern_standing', mtx('lantern_standing', x, y - .02, z, .62, t.a)); t.f = place(glow(0x66ffe0, 2.2, .6), x, y + .4, z); }
  vents = vents.filter(v => !level.trail.some(t => Math.hypot(t.x - v.x, t.y - v.y, t.z - v.z) < 4.5));
  { const q = rng(seed ^ 0x5bd1e995); fruits = []; for (let z = 0; z < 4; z++) for (let i = 0; i < (temper == 4 ? 18 : 9) && spots[z].length; i++) { const p = spots[z][q() * spots[z].length | 0], c = q() * 5 | 0, m = new THREE.Group(); m.add(new THREE.Mesh(fruitG, fruitM[c]), new THREE.Mesh(leafG, leafM), glow(FRUIT[c][1], 2.2, .55)); m.children[2].position.y = .5; m.scale.setScalar(1.35); m.rotation.y = q() * 6.28; place(m, p.x, p.y, p.z); fruits.push({ x: p.x, y: p.y, z: p.z, c, m }); } }
  { const q = rng(seed ^ 0x2c1b3c6d); bells = []; for (let z = 0; z < 4; z++) for (let i = 0, n = 0; i < 80 && n < 2 && spots[z].length; i++) { const p = spots[z][q() * spots[z].length | 0]; if (p.y > H - 14 || level.trail.some(t => Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) < 11) || bells.some(b => Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < 16) || !roomy(p.x, p.y + .1, p.z)) continue; n++;
    const m = new THREE.Group(), sw = new THREE.Group(), g = glow(0xffd36a, 4, .5); m.add(new THREE.Mesh(frameG, frameM)); sw.position.y = 2.2; sw.add(new THREE.Mesh(bellG, bellM)); g.position.y = 1.7; m.add(sw, g); m.rotation.y = Math.atan2(p.x, p.z); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); place(m, p.x, p.y - .05, p.z); bells.push({ x: p.x, y: p.y, z: p.z, m, sw, g, rung: false, swing: 0 }); } }
  { const q = rng(seed ^ 0x71f3a9b5); birds = []; for (let z = 0; z < 4; z++) for (let i = 0; i < 120 && spots[z].length; i++) { const p = spots[z][q() * spots[z].length | 0], a = Math.atan2(p.x, p.z); if (level.trail.some(t => Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) < 9) || [...bells, ...birds].some(b => Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) < 9) || !roomy(p.x, p.y + .1, p.z)) continue;
    const to = level.trail.filter(t => t.y > p.y + 14 && t.y < p.y + 27 && Math.cos(Math.atan2(t.x, t.z) - a) > -.2).pop(); if (!to) continue; const m = new THREE.Group(), w = [1, -1].map(sd => { const h = new THREE.Group(); h.add(new THREE.Mesh(wingG[sd > 0 ? 0 : 1], paperM)); h.position.set(.1 * sd, .12, 0); m.add(h); return h; }); m.add(new THREE.Mesh(birdG, paperM)); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); level.add(m); place(new THREE.Mesh(nestG, nestM), p.x, p.y + .12, p.z); place(glow(0xffb0a0, 3.2, .35), p.x, p.y + .9, p.z); birds.push({ x: p.x, y: p.y, z: p.z, a, to, m, w, used: false, gone: 0 }); break; } }
  // finds: tools on shelves, three sparks a zone (one of them deep in a cave)
  for (let z = 0; z < 4; z++) { for (let i = 0; i < 26 && spots[z].length; i++) { const p = take(z); pickups.push({ x: p.x, y: p.y + .6, z: p.z, k: rnd() < .4 ? 0 : rnd() * 3 + 1 | 0 }); }
    let n = 0; for (const c of caves) { if (n || zoneOf(c.m[1]) != z) continue; const g = floorAt(c.m[0], c.m[1], c.m[2], 5); if (g === null) continue; n++; pickups.push({ x: c.m[0], y: g + .7, z: c.m[2], k: 4 }); I.add('lantern_standing', mtx('lantern_standing', c.m[0] + .9, g - .05, c.m[2], .8)); level.torches.push(Object.assign(place(glow(0xffb050, 3, .5), c.m[0] + .9, g + .45, c.m[2]), { torch: z })); }
    for (; n < 3 && spots[z].length; n++) { const p = take(z); pickups.push({ x: p.x, y: p.y + .7, z: p.z, k: 4 }); } }
  // summit ring of old pillars round the star
  for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, g = floorAt(Math.sin(a) * 10.5, H + 5, Math.cos(a) * 10.5, 12); if (g !== null) I.add('pillar', mtx('pillar', Math.sin(a) * 10.5, g - .1, Math.cos(a) * 10.5, .45, a), COLD[3]); }
  for (let i = 0; i < 14; i++) { const a = (i + rnd() * .6) / 14 * 6.283, d = 150 + rnd() * 70, x = Math.sin(a) * d, z = Math.cos(a) * d; dress(['mountain_A_grass_trees', 'mountain_B', 'hills_A_trees'][i % 3], 34 + rnd() * 26, x, -9, z, rnd() * 6); if (i % 2) dress(['building_castle_blue', 'building_windmill_yellow', 'building_home_A_red', 'building_tower_B_red'][(i >> 1) % 4], 13, x * .86, i % 4 == 1 ? 1 : -4, z * .86, rnd() * 6); }
  drafts.forEach(d => { d.m = []; for (let i = 0; i < 14; i++) { const q = place(new THREE.Mesh(draftG, draftM), d.x + (rnd() - .5) * d.r * 2, d.y0, d.z + (rnd() - .5) * d.r * 2); q.ph = rnd(); d.m.push(q); } });
  const cols = [0xffc04a, 0x8fd0ff, 0x9affa8, 0xff9ac8, 0xfff2c0], ms = [['bottle_A_brown', .75], ['dagger', .75], ['banner_thin_green', .85], ['tent', .7], ['candle_lit', .8]];
  pickups.forEach(p => { p.m = new THREE.Group(); const o = propMesh(...ms[p.k], true), c = props[ms[p.k][0]].box.getCenter(new THREE.Vector3()).multiplyScalar(o.scale.x); o.position.copy(c).negate(); o.material.emissive.set(cols[p.k]); o.material.emissiveIntensity = .22; const spin = new THREE.Group(); spin.add(o); p.m.add(spin, glow(cols[p.k], 1.7, .5)); place(p.m, p.x, p.y, p.z); });
  vents.forEach(v => { v.mat = new THREE.MeshBasicMaterial({ color: 0xb48cff, transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false }); const m = place(new THREE.Mesh(new THREE.OctahedronGeometry(.9, 0), v.mat), v.x, v.y, v.z); m.scale.set(.5, 1.7, .5); m.rotation.z = hash(v.x, v.y) - .5; v.g = place(glow(0xa070ff, 5, 0), v.x + Math.sin(v.a), v.y, v.z + Math.cos(v.a)); });
  level.spots = spots; level.chunks = I.flush(level);
}
// distant drowned spires and drifting cloud banks
const farM = new THREE.MeshBasicMaterial({ fog: false }), farG = new THREE.Group(), clouds = new THREE.Group(); scene.add(farG, clouds);
{ const v = [], n = []; for (let i = 0; i < 7; i++) { const a = i * .9, r = .05 + (i % 3) * .05, l = .1 + (i % 2) * .09, x = Math.sin(a) * r, z = Math.cos(a) * r, w = .032, h = .26 + (i * 7 % 5) * .05; v.push(x - Math.cos(a) * w, 0, z + Math.sin(a) * w, x + Math.cos(a) * w, 0, z - Math.sin(a) * w, x + Math.sin(a) * l, h, z + Math.cos(a) * l); for (let k = 0; k < 3; k++) n.push(0, 1, 0); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.computeBoundingBox(); const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.t = inkM.uniforms.t; s.vertexShader = 'uniform float t;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat sw=sin(t*1.7+instanceMatrix[3].x*.6+instanceMatrix[3].z*.5)*.22*position.y;transformed.x+=sw;transformed.z+=sw*.6;'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);diffuseColor.rgb*=1.15;'); };
  props.tuft = { geo, mat: m, box: geo.boundingBox, size: geo.boundingBox.getSize(new THREE.Vector3()) }; }
function backdrop() {
  for (let i = 0; i < 11; i++) { const a = i / 11 * 6.28 + hash(i, 1) * .4, d = 230 + hash(i, 2) * 120, p = props[i % 2 ? 'building_castle_blue' : 'building_tower_B_red'], h = 120 + hash(i, 3) * 190, m = new THREE.Mesh(p.geo, farM); m.scale.set(h / p.size.y * .6, h / p.size.y, h / p.size.y * .6); m.position.set(Math.sin(a) * d, -60, Math.cos(a) * d); m.rotation.y = i; farG.add(m); }
  const cm = props.cloud_big.mat.clone(); cm.fog = false; cm.emissive.set(0x404858); clouds.cm = cm;
  for (let i = 0; i < 26; i++) { const a = hash(i, 19) * 6.28, d = 70 + hash(i, 18) * 70, m = new THREE.Mesh(props[i % 3 ? 'cloud_big' : 'cloud_small'].geo, cm); m.position.set(Math.sin(a) * d, 18 + hash(i, 17) * 225, Math.cos(a) * d); m.scale.setScalar(4 + hash(i, 16) * 5); m.rotation.y = a; clouds.add(m); }
}
for (let i = 0; i < 34; i++) { const a = hash(i, 9) * 6.28, d = 75 + hash(i, 8) * 110, m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, transparent: true, opacity: .22, depthWrite: false, fog: false })); m.position.set(Math.sin(a) * d, 12 + hash(i, 7) * 235, Math.cos(a) * d); m.scale.set(50 + hash(i, 6) * 50, 9 + hash(i, 5) * 12, 1); clouds.add(m); }
// short-lived dust
const puffs = Array.from({ length: 48 }, () => { const m = glow(0xffffff, .5, 0); m.material.blending = THREE.NormalBlending; m.life = 0; m.v = new THREE.Vector3(); scene.add(m); return m; }); let pi = 0;
function puff(x, y, z, n, col, sp = 1.5) { for (let i = 0; i < n; i++) { const m = puffs[pi++ % 48]; world(x, y, z, m.position); m.material.color.set(col); m.life = 1; m.v.set((Math.random() - .5) * sp, Math.random() * sp * .7, (Math.random() - .5) * sp); } }
const star = new THREE.Group(); star.position.y = H + 9; scene.add(star);
const starM = mat(0x8890a8, 0x222a44); star.add(new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 0), starM)); const starGlow = glow(0xffd98a, 14, .12); star.add(starGlow);
const inkM = new THREE.ShaderMaterial({ transparent: true, uniforms: { t: { value: 0 }, f: { value: new THREE.Color() } },
  vertexShader: 'uniform float t;varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);q.y+=sin(q.x*.35+t)*.3+cos(q.z*.4+t*1.3)*.3;w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
  fragmentShader: `uniform float t;uniform vec3 f;varying vec3 w;void main(){float b=sin(w.x*.8+sin(w.z*.6+t))*sin(w.z*.7-t*.6);vec3 c=mix(vec3(.012,.008,.035),vec3(.07,.045,.17),smoothstep(.2,.95,b));float d=distance(w,cameraPosition);gl_FragColor=vec4(mix(c,f,smoothstep(60.,300.,d)),.96);
  #include <colorspace_fragment>
  }` });
const inkMesh = new THREE.Mesh(new THREE.PlaneGeometry(620, 620, 110, 110), inkM); inkMesh.rotation.x = -Math.PI / 2; scene.add(inkMesh);
const NP = 160, moteP = new Float32Array(NP * 3).map(() => Math.random() * 30 - 15), motes = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: glowT, size: .22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2a8 }));
motes.geometry.setAttribute('position', new THREE.BufferAttribute(moteP, 3)); motes.frustumCulled = false; scene.add(motes);

/* ---------- state & collision ---------- */
const inp = { x: 0, y: 0, jump: false, grab: false }, keys = {};
let diff = 1, ghostRun = null, shake = 0; const DIFF = [{ n: '산책', ink: 0, dmg: .5 }, { n: '모험', ink: 1, dmg: 1 }, { n: '폭풍', ink: 1.8, dmg: 1.25 }];
const white = new THREE.Color(0xffffff); let G, mode = 'menu', yaw = 0, pitch = .12, dist = 6, bestKey = 'emberwick-peak';
function reset() {
  G = { x: 0, y: 1, z: 84, vx: 0, vy: 0, vz: 0, n: null, oil: 100, sta: 100, t: 0, ink: -9, hold: 0, camp: 0, ground: null, face: Math.PI, mv: null, items: [1, 2, 1, 1], d: diff, hat: false, down: 0, rev: 0, helping: 0, helpCd: 0, sparks: 0, rec: [], draft: null, cool: 0, falls: 0, wind: 0, rock: null, rockT: 6, zone: -1, jumpBuf: 0, coyote: 0, peak: 0, sky: 0, dry: true, used: false, boons: [], open: new Set(), pick: null, moth: null, mothT: 12, met: false, hurts: 0, tumble: 0, ride: null, starT: 55 + Math.random() * 25, wisp: true, lift: false, tie: null, rope: ROPE, dangle: false, fx: 0, fxT: 0, hic: 0, known: new Set(), sit: false, cheer: 0, hang: 0, landed: 0, sy: null, hurt: 0, walk: 0 };
  yaw = 0; pitch = .12; pickups.forEach(p => { p.got = false; p.m.visible = true; }); ribbons.forEach(r => level.remove(r.m)); ribbons.length = 0; pegs.forEach(p => level.remove(p.m)); pegs.length = 0; close = null; G.y = floorAt(0, 6, 84, 14) ?? 1; crumbs.forEach(c => { c.st = 0; c.off = false; }); fruits.forEach(f => { f.got = false; f.m.visible = true; }); bells.forEach(b => { b.rung = false; b.swing = 0; b.g.visible = true; }); pickUI(); chests.forEach(c => c.beam.visible = true); birds.forEach(b => { b.used = false; b.gone = 0; b.m.position.set(b.x, b.y + .55, b.z); b.m.rotation.y = b.a; }); fallen = null; W.t = 0; W.to = null; ghostRun = room ? null : store.ghost(); starM.emissive.set(0x222a44); starM.color.set(0x8890a8); starGlow.material.opacity = .12; starGlow.scale.setScalar(14);
}
const pegs = [], RAD = .34;
const box = (b, x, y, z) => { const dx = x - b.x, dz = z - b.z, u = Math.abs(dx * b.cs - dz * b.sn) - b.hx, w = Math.abs(dx * b.sn + dz * b.cs) - b.hz, v = Math.abs(y - b.y) - b.hy; return Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(w, 0)) + Math.min(0, Math.max(u, v, w)); };
let close = null; // platforms near the player, refreshed every step
function field(x, y, z) { let d = rock(x, y, z); for (const b of close || solids) if (!b.off) { const q = box(b, x, y, z); if (q < d) d = q; } return d; }
function normal(x, y, z, e = .3) { const a = field(x + e, y, z) - field(x - e, y, z), b = field(x, y + e, z) - field(x, y - e, z), c = field(x, y, z + e) - field(x, y, z - e), l = Math.hypot(a, b, c) || 1; return { x: a / l, y: b / l, z: c / l }; }
const roomy = (x, y, z) => field(x, y + .45, z) > .3 && field(x, y + 1.05, z) > .28; // can a climber stand here?
function pushOut(hs = [.34, .72, 1.08]) { // keep feet, chest and head outside the rock; returns the steepest support found
  let g = null; for (let i = 0; i < 3; i++) for (const h of hs) { const d = field(G.x, G.y + h, G.z); if (d >= RAD) continue; const n = normal(G.x, G.y + h, G.z, .22), q = Math.min(RAD - d, .3); G.x += n.x * q; G.y += n.y * q; G.z += n.z * q; const v = G.vx * n.x + G.vy * n.y + G.vz * n.z; if (v < 0) { G.vx -= n.x * v; G.vy -= n.y * v; G.vz -= n.z * v; } if (h == .34 && (!g || n.y > g.y)) g = n; }
  return g; }
function tween(pts, dur, cb) { G.mv = { pts: [[G.x, G.y, G.z], ...pts], t: 0, dur, cb }; G.vx = G.vy = G.vz = 0; }
function hurt(n, why) { n *= DIFF[G.d].dmg; shake = .35; G.oil = Math.max(0, G.oil - n); G.sta = Math.min(G.sta, G.oil); G.hurt = 1; G.hurts++; if (why) say(why, 1.6); sfx('hurt'); }
function die(why) {
  if (room) return respawn(why);
  G.falls++; Object.assign(G, { vx: 0, vy: 0, vz: 0, n: null, mv: null, hat: false, oil: 100, sta: 100, rock: null, ground: null }); atCamp(); G.ink = Math.min(G.ink, G.y - 14); G.hold = 12; G.wisp = true; W.t = 0; G.moth = null; G.mothT = 15; say(why + ' 마지막 화로에서 다시 타오릅니다.', 3.5); sfx('die');
}
const SKY = [null, { n: '비', tip: '비가 내립니다. 바위가 젖어 빛이 빨리 닳습니다. 지붕이나 동굴 아래는 괜찮습니다' }, { n: '안개', tip: '짙은 안개가 낍니다. 청록색 등불을 따라가세요' }, { n: '별비', tip: '별비가 내립니다! 잠시 빛이 훨씬 덜 닳습니다' }];
const skyAt = t => { const i = Math.floor(t / 45); if (i < 1 || i % 2 == 0) return 0; const h = hash(seed % 9973, i, 3); return h < .4 ? 1 : h < .7 ? 2 : 3; };
function weather() { const w = skyAt(G.t); if (w != G.sky) { G.sky = w; if (w) say(SKY[w].tip, 4); } G.dry = true; if (w == 1) { G.dry = false; for (let h = 2; h < 9; h += .6) if (field(G.x, G.y + h, G.z) < .1) { G.dry = true; break; } } }
const skyCost = () => G.sky == 3 ? .55 : G.sky == 1 && !G.dry ? 1.2 : 1;
// shade moths come up out of the dark for the lantern: shake them off, or stand by a teal lantern where they dare not follow
const moth = new THREE.Group(), wings = []; { const dark = new THREE.MeshLambertMaterial({ color: 0x2a1c46, side: THREE.DoubleSide, emissive: 0x1a0c38 }), b = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), dark); b.scale.set(1, 1, 2.1); moth.add(b);
  for (const sd of [1, -1]) { const w = new THREE.Group(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .16, .62 * sd, .04, .42, .5 * sd, 0, -.04, 0, 0, .16, .5 * sd, 0, -.04, 0, 0, -.12, 0, 0, -.02, .4 * sd, 0, -.08, .26 * sd, -.03, -.46], 3)); g.computeVertexNormals(); w.add(new THREE.Mesh(g, dark)); wings.push(w); const e = new THREE.Mesh(new THREE.SphereGeometry(.035, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffe07a })); e.position.set(.06 * sd, .04, .22); moth.add(w, e); } moth.add(glow(0x9a5cff, 1.5, .4)); moth.scale.setScalar(1.25); moth.visible = false; scene.add(moth); }
const safe = () => level.trail.some(t => Math.abs(t.y - G.y) < 3 && Math.hypot(t.x - G.x, t.z - G.z) < 3) || camps.some(c => c.z <= G.camp && Math.abs(c.y - G.y) < 4 && Math.hypot(c.x - G.x, c.q - G.z) < 8);
function mothStep(dt) { let m = G.moth; if (!m) { if (G.y > 45 && G.y < H - 8 && DIFF[G.d].ink && (G.mothT -= dt * (temper == 1 ? 2.4 : 1)) < 0 && !safe()) { const a = Math.atan2(G.x, G.z) + (Math.random() - .5), d = 13; G.moth = { x: G.x + Math.sin(a) * d, y: G.y - 5, z: G.z + Math.cos(a) * d, t: 0, on: false, sh: 0, dir: 0, flap: 0 }; if (!G.met) { G.met = true; say('어둠나방이 빛을 노립니다! 붙으면 점프하거나 좌우로 흔들어 떨쳐내세요', 4.5); } } return; }
  m.t += dt; if ((m.flap -= dt) < 0) { m.flap = .7; if (Math.hypot(m.x - G.x, m.y - G.y, m.z - G.z) < 9) sfx('flap'); }
  if (m.away) { m.y += dt * 5; m.x += m.ax * dt * 6; m.z += m.az * dt * 6; if (m.t > 2.5) { G.moth = null; G.mothT = (G.d == 2 ? 14 : 24) + Math.random() * 16; } return; }
  const flee = () => { const l = Math.hypot(G.x, G.z) || 1; m.on = false; m.away = true; m.t = 0; m.ax = G.x / l; m.az = G.z / l; };
  if (safe() || G.mv && !m.on || G.down || !m.on && m.t > 16) return flee();
  if (!m.on) { const dx = G.x - m.x, dy = G.y + .8 - m.y, dz = G.z - m.z, l = Math.hypot(dx, dy, dz) || 1, v = (G.d == 2 ? 5 : 4) * dt; m.x += dx / l * v + Math.sin(m.t * 5) * dt * 1.6; m.y += dy / l * v + Math.sin(m.t * 7) * dt * 1.4; m.z += dz / l * v + Math.cos(m.t * 5) * dt * 1.6; if (l < .75) { m.on = true; m.sh = 0; sfx('latch'); say('어둠나방이 붙었습니다! 점프하거나 좌우로 흔드세요', 2); } return; }
  m.x = G.x; m.y = G.y + 1.05; m.z = G.z; G.sta = Math.max(0, G.sta - 7.5 * dt); m.sh = Math.max(0, m.sh - dt * .8); const d = Math.abs(inp.x) > .5 ? Math.sign(inp.x) : 0; if (d && d != m.dir) { m.dir = d; m.sh++; } if (m.sh > 2.4 || G.vy > 5) { flee(); G.oil = Math.min(100, G.oil + (temper == 1 ? 12 : 4)); sfx('shoo'); say('떨쳐냈습니다', 1.2); } }
// lifeline: two lantern keepers tied together. Whoever slips dangles from whoever still holds on
const ROPE = 7, ropes = [0, 1].map(() => { const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(.035, .035, 1, 5), new THREE.MeshLambertMaterial({ color: 0xffc98a, emissive: 0x8a4a18 }), 12); m.frustumCulled = false; m.visible = false; scene.add(m); return m; });
function untie(msg, tellIt = true) { if (G.tie === null) return; if (tellIt) tell({ k: 'untie', to: G.tie }); G.tie = null; G.rope = ROPE; if (msg) say(msg, 2); }
function tieStep(dt) {
  G.dangle = false; if (G.tie === null) return; const p = pals.get(G.tie); if (!p || !live(p)) return untie('줄이 풀렸습니다');
  const dx = G.x - p.tx, dy = G.y - p.ty, dz = G.z - p.tz, d = Math.hypot(dx, dy, dz) || 1, air = !G.ground && !G.n, slip = p.fl & 2; if (d > 24) return untie('너무 멀어져 줄이 풀렸습니다');
  const pull = q => { G.x -= dx / d * q; G.y -= dy / d * q; G.z -= dz / d * q; pushOut(); };
  if (air && !slip) { if (d > G.rope) { if (inp.y > .3 && dy < 0) G.rope = Math.max(1.2, G.rope - 2.4 * dt); const v = (G.vx * dx + G.vy * dy + G.vz * dz) / d; if (v > 0) { G.vx -= v * dx / d; G.vy -= v * dy / d; G.vz -= v * dz / d; } if (v > 6) { shake = .3; sfx('grab'); say(p.name + ' 님의 줄에 매달렸습니다! 앞으로 밀면 줄을 타고 오릅니다', 3); } pull((d - G.rope) * Math.min(1, dt * 14)); G.peak = G.y; G.tumble = 0; G.dangle = true; } }
  else if (!air) { G.rope = Math.min(ROPE, G.rope + 3 * dt); if (slip && d > ROPE - 1.2 && dy > 2.5) { if (!G.bear) say(p.name + ' 님이 줄에 매달렸습니다! 버티세요', 2.5); G.bear = 1; if (G.n) G.sta -= 6 * dt; } else { G.bear = Math.max(0, (G.bear || 0) - dt); if (!slip && d > ROPE + .5) { pull((d - ROPE - .5) * Math.min(1, dt * 10)); G.peak = Math.min(G.peak, G.y + 1); } } }
}
const ra = new THREE.Vector3(), rb = new THREE.Vector3(), rq = new THREE.Quaternion(), rs = new THREE.Vector3(), rm = new THREE.Matrix4();
function drawRopes() { const E = []; if (room && running) { const at = i => i == room.id ? [G.x, G.y, G.z] : (p => p && p.g.visible ? [p.x, p.y, p.z] : null)(pals.get(i)), seen = new Set(), add = (a, b) => { const k = Math.min(a, b) + '-' + Math.max(a, b), A = at(a), B = at(b); if (A && B && !seen.has(k)) { seen.add(k); E.push([A, B]); } }; if (G.tie !== null) add(room.id, G.tie); for (const p of pals.values()) if (p.tie >= 0 && p.tie != room.id) add(p.id, p.tie); }
  ropes.forEach((m, k) => { m.visible = !!E[k]; if (!E[k]) return; const [A, B] = E[k], sag = Math.max(0, ROPE - Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2])) * .28, pt = (t, v) => v.set(lerp(A[0], B[0], t), lerp(A[1], B[1], t) + .6 - Math.sin(t * Math.PI) * sag, lerp(A[2], B[2], t)); for (let i = 0; i < 12; i++) { pt(i / 12, ra); pt((i + 1) / 12, rb); const f = Math.max(ra.y, floorAt(ra.x, ra.y + .8, ra.z, .8) ?? -99); ra.y = f; rb.sub(ra); const l = rb.length() || .01; rq.setFromUnitVectors(up, rb.clone().divideScalar(l)); m.setMatrixAt(i, rm.compose(ra.addScaledVector(rb, .5), rq, rs.set(1, l * 1.06, 1))); } m.instanceMatrix.needsUpdate = true; }); }
// mountain fruit: five colours whose effects are reshuffled on every mountain, so somebody has to taste them
const FRUIT = [['붉은', 0xff5a4a], ['푸른', 0x4aa8ff], ['노란', 0xffd23c], ['보라', 0xb06aff], ['하얀', 0xf4f0ff]], TASTE = [['기름진 맛', '기름이 찹니다', 0], ['솜털 맛', '천천히 떨어집니다', 14], ['톡 쏘는 맛', '힘들이지 않고 오릅니다', 12], ['딸꾹질', '딸꾹질이 납니다', 14], ['졸린 맛', '몸이 느려집니다', 10]];
const taste = c => { const l = [0, 1, 2, 3, 4]; for (let i = 4; i > 0; i--) { const j = hash(seed % 9973, i, 31) * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l[c]; };
function eat(f) { f.got = true; f.m.visible = false; const e = taste(f.c), fresh = !G.known.has(f.c); G.known.add(f.c); if (fresh) tell({ k: 'kn', c: f.c }); puff(f.x, f.y + .5, f.z, 8, FRUIT[f.c][1], 2.5); sfx(e > 2 ? 'latch' : 'get'); if (e == 0) { G.oil = Math.min(100, G.oil + 30); G.sta = Math.min(G.oil, G.sta + 30); } else { G.fx = e; G.fxT = TASTE[e][2]; G.hic = 1; } say(`${FRUIT[f.c][0]} 열매: ${TASTE[e][0]}! ${TASTE[e][1]}`, 3); }
function fxStep(dt) { if (!G.fx) return; if ((G.fxT -= dt) <= 0) { G.fx = 0; return; } if (G.fx == 4) { inp.x *= .55; inp.y *= .55; } if (G.fx == 3 && (G.hic -= dt) < 0) { G.hic = 1.8 + Math.random() * 1.6; say('딸꾹!', .8); sfx('jump'); shake = .15; if (G.ground) { G.vy = 5; G.ground = null; G.coyote = 0; G.sit = false; } else if (G.n) { G.sta = Math.max(1, G.sta - 5); G.walk += 2; } } }
// every mountain has a temper of its own, decided by its seed
const TEMPER = [['고요한 산', '바람도 나방도 평소와 같습니다'], ['나방 떼', '어둠나방이 훨씬 자주 옵니다. 대신 떨쳐내면 기름이 많이 찹니다'], ['깃털 같은 산', '몸이 가벼워 더 높이 뛰고 천천히 떨어집니다'], ['거센 바람', '어느 높이에서나 돌풍이 붑니다. 대신 빛이 덜 닳습니다'], ['열매 풍년', '산열매가 두 배로 열렸습니다'], ['깊은 어둠', '어둠이 더 빨리 차오릅니다. 대신 옛 종이 어둠을 더 멀리 밀어냅니다']];
const temperOf = s => hash(s % 9973, 5, 77) * TEMPER.length | 0;
// old bells away from the lantern trail: ringing one drives the dark back for everyone
function ring(i, by) { const b = bells[i]; if (!b || b.rung) return; b.rung = true; b.swing = 3; b.g.visible = false; sfx('bell'); puff(b.x, b.y + 1.5, b.z, 10, 0xffe08a, 3); const n = temper == 5 ? 20 : 12; if (!room || room.host) { G.ink = Math.max(-9, G.ink - n); G.hold = Math.max(G.hold, 6); } if (!G.down) G.oil = Math.min(100, G.oil + 12); say(`${by ? by + ' 님이 ' : ''}옛 종을 울렸습니다. ${DIFF[G.d].ink ? '어둠이 물러나고 ' : ''}불씨가 되살아납니다`, 3); }
// one context action: ring, eat, tie, untie or sit
function findAct() { if (mode != 'play' || G.down || G.mv || G.pick) return null; const nb = birds.find(b => !b.used && Math.abs(b.y - G.y) < 2 && Math.hypot(b.x - G.x, b.z - G.z) < 2); if (nb) return ['ride', `종이새에 매달리기 (위로 ${Math.round(nb.to.y - G.y)}m)`, nb]; const bi = bells.findIndex(b => !b.rung && Math.abs(b.y - G.y) < 2 && Math.hypot(b.x - G.x, b.z - G.z) < 2); if (bi >= 0) return ['ring', '옛 종 울리기', bi]; const f = fruits.find(f => !f.got && Math.abs(f.y - G.y) < 1.6 && Math.hypot(f.x - G.x, f.z - G.z) < 1.6); if (f) return ['eat', `${FRUIT[f.c][0]} 열매 먹기 (${G.known.has(f.c) ? TASTE[taste(f.c)][0] : '무슨 맛일까?'})`, f];
  if (room && running) { if (G.tie !== null) return ['untie', '인연줄 풀기']; const p = [...pals.values()].filter(p => live(p) && !p.down && p.tie < 0 && near(p) < 4).sort((a, b) => near(a) - near(b))[0]; if (p) return ['tie', p.name + ' 님과 인연줄 묶기', p]; } return G.ground && !G.sit && G.camp && camps.some(c => c.z <= G.camp && Math.abs(c.y - G.y) < 4 && Math.hypot(c.x - G.x, c.q - G.z) < 5) ? ['sit', '화로 곁에 앉기'] : null; }
function act() { const a = findAct(); if (!a) return; if (a[0] == 'ride') ride(a[2]); else if (a[0] == 'ring') { ring(a[2]); tell({ k: 'bell', i: a[2] }); } else if (a[0] == 'eat') eat(a[2]); else if (a[0] == 'untie') untie('줄을 풀었습니다'); else if (a[0] == 'tie') tell({ k: 'tie', to: a[2].id }); else sit(); }
function sit() { if (mode == 'play' && G.ground && !G.down && !(G.tumble > 0)) { G.sit = true; G.cheer = 0; } }
function cheer() { if (mode == 'play' && G.ground && !G.down) { G.sit = false; G.cheer = 1.8; sfx('spark'); } }
function restStep(dt) { G.cheer = Math.max(0, G.cheer - dt); if (Math.hypot(inp.x, inp.y) > .15 || inp.grab || G.jumpBuf > 0 || !G.ground && G.coyote <= 0 || G.hurt > .2) { G.sit = false; if (!G.ground || Math.hypot(inp.x, inp.y) > .15) G.cheer = 0; }
  if (G.sit && G.y > G.ink) { G.sta = Math.min(G.oil, G.sta + 25 * dt); if (room && [...pals.values()].some(p => live(p) && p.fl & 256 && near(p) < 4)) { if (!G.cosy) { G.cosy = true; say('함께 쉬니 불씨가 살아납니다', 2.5); } G.oil = Math.min(100, G.oil + 6 * dt); } } else G.cosy = false; }
// Bandi, a firefly who keeps a lone climber company: points the way to hidden things, and breaks one long fall per brazier
const wisp = new THREE.Group(); { const b = new THREE.Mesh(new THREE.SphereGeometry(.085, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf4ffb0 })); wisp.add(b, glow(0xc8ff6a, 1.1, .75)); for (const sd of [1, -1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(.12, 8).scale(1, .55, 1).translate(.12 * sd, 0, 0), new THREE.MeshBasicMaterial({ color: 0xeaffff, transparent: true, opacity: .6, side: THREE.DoubleSide, depthWrite: false })); w.position.set(.03 * sd, .06, 0); w.sd = sd; wisp.add(w); } wisp.visible = false; scene.add(wisp); }
const W = { x: 0, y: 0, z: 0, to: null, t: 0, cd: 0, trail: 0 };
function wispGoal() { const l = []; if (fallen?.hit) l.push([fallen, '별똥별']); pickups.forEach(p => p.k == 4 && !p.got && l.push([p, '잃어버린 불씨'])); bells.forEach(b => b.rung || l.push([b, '옛 종'])); birds.forEach(b => b.used || l.push([b, '종이새 둥지'])); chests.forEach(c => G.open.has(c) || l.push([c, '유물 상자'])); const far = ([o]) => Math.hypot(o.x - G.x, (o.y - G.y) * 1.2, o.z - G.z), n = l.filter(e => e[0].y > G.y - 8 && e[0].y > G.ink + 3 && far(e) < 42).sort((a, b) => far(a) - far(b))[0]; if (n) return n; const t = level.trail.find(t => t.y > G.y + 2); return t ? [t, '다음 등불'] : null; }
function callWisp() { if (mode != 'play' || G.down || W.cd > 0) return; const g = wispGoal(); W.cd = 1.5; if (!g) return say('반디: 이제 정상뿐이에요!', 2); W.to = g[0]; W.t = 7; const dy = Math.round(g[0].y - G.y), d = Math.round(Math.hypot(g[0].x - G.x, g[0].z - G.z)); sfx('get'); say(`반디: ${g[1]}! ${Math.abs(dy) < 2 ? '비슷한 높이' : dy > 0 ? `위로 ${dy}m` : `아래로 ${-dy}m`}, 옆으로 ${d}m`, 3); }
function wispStep(dt) { if (room) { G.lift = false; return; } W.cd -= dt; if (G.ground || G.n || G.mv || G.hat) { G.lift = false; return; }
  if (!G.lift && G.wisp && G.vy < -13 && G.peak - G.y > 8) { G.wisp = false; G.lift = true; G.tumble = 0; sfx('shoo'); puff(G.x, G.y + 1, G.z, 8, 0xd8ff8a, 3); say('반디가 붙들었습니다! 어서 바위를 잡으세요', 3); }
  if (G.lift) { if (G.vy < -3) G.vy = Math.min(-3, G.vy + 80 * dt); G.peak = G.y; } }
function wispFrame(dt, T) { wisp.visible = !room && mode != 'menu' && !!G; if (!wisp.visible) return; const a = T * 1.1; let x = G.x + Math.sin(yaw + 1.1 + Math.sin(a) * .5) * 1.15, y = G.y + 1.55 + Math.sin(T * 2.3) * .18, z = G.z + Math.cos(yaw + 1.1 + Math.sin(a) * .5) * 1.15;
  if (G.lift) { x = G.x; y = G.y + 1.75; z = G.z; } else if ((W.t -= dt) > 0 && W.to) { const o = W.to, dx = o.x - G.x, dy = o.y + .8 - G.y, dz = o.z - G.z, d = Math.hypot(dx, dy, dz) || 1, k = Math.min(1, (2.6 + Math.sin(T * 3) * .9) / d), n = Math.hypot(G.x, G.z) || 1; x = G.x + dx * k + G.x / n * .7; y = G.y + 1 + dy * k; z = G.z + dz * k + G.z / n * .7; if ((W.trail -= dt) < 0) { W.trail = .12; puff(W.x, W.y, W.z, 1, 0xd8ff8a, .3); } }
  if (Math.hypot(W.x - x, W.y - y, W.z - z) > 12) Object.assign(W, { x, y, z }); const k = 1 - Math.exp(-dt * (G.lift ? 20 : 5)); W.x = lerp(W.x, x, k); W.y = lerp(W.y, y, k); W.z = lerp(W.z, z, k); wisp.position.set(W.x, W.y, W.z); wisp.rotation.y = yaw; const on = G.wisp || G.lift; wisp.children[1].material.opacity = (on ? .75 : .25) + .15 * Math.sin(T * 6); wisp.children.forEach(c => { if (c.sd) c.rotation.z = c.sd * (.4 + Math.sin(T * 40) * .6); }); }
// falling stars: now and then one lands nearby and burns for a while. Go for it, or keep climbing?
const FALL = 2.4, BURN = 42, shard = new THREE.Group(); let fallen = null; { const c = new THREE.Mesh(new THREE.OctahedronGeometry(.34, 0).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: 0xdff4ff })), m = beamM.clone(); m.color.set(0x8fd8ff); m.opacity = .24; shard.add(c, glow(0x8fd8ff, 4.5, .8), new THREE.Mesh(beamG, m)); shard.visible = false; scene.add(shard); }
function starSpot() { const l = level.spots.flat().filter(p => { const d = Math.hypot(p.x - G.x, p.z - G.z); return p.y > G.y - 3 && p.y < Math.min(H - 6, G.y + 15) && p.y > G.ink + 8 && d > 6 && d < 24 && roomy(p.x, p.y + .1, p.z); }); return l[Math.random() * l.length | 0]; }
function dropStar(x, y, z) { fallen = { x, y, z, t: 0, hit: false }; const dy = Math.round(y - G.y); sfx('shoo'); say(`별똥별이 떨어집니다! ${Math.abs(dy) < 2 ? '비슷한 높이' : dy > 0 ? `위로 ${dy}m` : `아래로 ${-dy}m`}, 옆으로 ${Math.round(Math.hypot(x - G.x, z - G.z))}m`, 4); }
function grabStar(by) { const f = fallen; if (!f) return; fallen = null; G.starT = 75 + Math.random() * 50; puff(f.x, f.y + .8, f.z, 14, 0xcdf0ff, 4); sfx('chest'); if (!G.down) G.oil = Math.min(100, G.oil + (by ? 15 : 30)); if (by) return say(`${by} 님이 별똥별을 주웠습니다. 모두의 기름이 찹니다`, 2.5); const a = Math.random() * 4 | 0, b = (a + 1 + (Math.random() * 3 | 0)) % 4, N = ['기름병', '쉼못', '빛실', '낙하산']; G.items[a]++; G.items[b]++; G.sta = G.oil; say(`별똥별을 주웠습니다! ${N[a]}, ${N[b]}`, 3); }
function starStep(dt) { if (fallen) { const f = fallen; f.t += dt; if (!f.hit && f.t > FALL) { f.hit = true; sfx('crack'); puff(f.x, f.y + .4, f.z, 12, 0xcdf0ff, 4); if (Math.hypot(f.x - G.x, f.y - G.y, f.z - G.z) < 22) shake = .3; } if (f.t > FALL + BURN) { fallen = null; G.starT = 60 + Math.random() * 50; say('별똥별이 식어 사라졌습니다', 1.8); return; } if (f.hit && !G.down && Math.abs(f.y - G.y) < 1.7 && Math.hypot(f.x - G.x, f.z - G.z) < 1.5) { grabStar(); tell({ k: 'mg' }); } return; }
  if (room && !room.host || G.y < 8 || G.y > H - 14 || (G.starT -= dt) > 0) return; const p = starSpot(); if (!p) { G.starT = 6; return; } dropStar(p.x, p.y, p.z); tell({ k: 'mt', x: p.x, y: p.y, z: p.z }); }
function starFrame(T) { shard.visible = !!fallen && mode != 'menu'; if (!fallen) return; const f = fallen, u = 1 - Math.min(1, f.t / FALL), left = FALL + BURN - f.t; shard.position.set(f.x + u * 26, f.y + .75 + u * 70, f.z + u * 18); shard.children[0].rotation.y = T * 2; const k = left < 8 ? .45 + .55 * Math.abs(Math.sin(T * 5)) : 1; shard.children[1].material.opacity = .8 * k; shard.children[2].visible = f.hit; shard.children[2].material.opacity = .24 * k; if (u > 0) puff(shard.position.x, shard.position.y, shard.position.z, 1, 0xbfe8ff, .4); }
// paper birds: each nest off the trail holds one; hang from its feet and it carries you up to a lantern, once per climb
function birdPath(b) { const T = b.to, a0 = Math.atan2(b.x, b.z), da = Math.atan2(Math.sin(Math.atan2(T.x, T.z) - a0), Math.cos(Math.atan2(T.x, T.z) - a0)), r0 = Math.hypot(b.x, b.z), r1 = Math.hypot(T.x, T.z), pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40, e = u * u * (3 - 2 * u), a = a0 + da * e, y = lerp(b.y, T.y + .1, e) + Math.sin(u * Math.PI) * 3.5; let r = lerp(r0, r1, e); if (i && i < 40) for (let k = 0; k < 60 && (field(Math.sin(a) * r, y + .7, Math.cos(a) * r) < 1.6 * Math.min(1, i / 4, (40 - i) / 4)); k++) r += .5; pts.push([Math.sin(a) * r, y, Math.cos(a) * r]); }
  for (let n = 0; n < 6; n++) for (let i = 2; i < 39; i++) { const p = pts[i], q = Math.max(Math.hypot(p[0], p[2]), (Math.hypot(pts[i - 1][0], pts[i - 1][2]) + Math.hypot(pts[i + 1][0], pts[i + 1][2])) / 2), a = Math.atan2(p[0], p[2]); p[0] = Math.sin(a) * q; p[2] = Math.cos(a) * q; } return pts; }
function ride(b) { b.used = true; const pts = birdPath(b); if (G.tie !== null) untie('줄을 풀고 날아오릅니다'); G.sit = false; G.n = null; G.hat = false; G.tumble = 0; G.ride = b; tween(pts, 6.5, () => { G.ride = null; G.peak = G.y; G.vx = G.vy = G.vz = 0; G.sta = G.oil; say('종이새가 내려 주었습니다', 2); }); sfx('shoo'); say('종이새에 매달렸습니다! 점프하면 손을 놓습니다', 3); }
function birdFrame(dt, T) { birds.forEach(b => { const on = G.ride === b; b.m.visible = on || !b.used || b.gone > 0; if (!b.m.visible) return; let f = Math.sin(T * 1.6 + b.x) * .12 + .75; if (on) { b.gone = 3; const m = b.m.position, dx = G.x - m.x, dz = G.z - m.z; if (Math.hypot(dx, dz) > .002) { const d = Math.atan2(dx, dz) - b.m.rotation.y; b.m.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 6); G.face = b.m.rotation.y; } m.set(G.x, G.y + 1.75, G.z); f = Math.sin(T * 9) * .6; } else if (b.used) { b.gone -= dt; b.m.position.y += dt * 9; b.m.position.addScaledVector(v1.set(Math.sin(b.m.rotation.y), 0, Math.cos(b.m.rotation.y)), dt * 7); f = Math.sin(T * 12) * .6; } b.w[0].rotation.z = f; b.w[1].rotation.z = -f; }); }
function step(dt) {
  G.t += dt; G.cool -= dt; G.jumpBuf -= dt; G.coyote -= dt; G.hurt = Math.max(0, G.hurt - dt * 1.5);
  close = null; for (const m of moving) { const o = m.y; m.y = m.by + Math.sin(G.t * .7 + m.ph) * m.amp; if (!G.mv && (G.ground || G.n) && box(m, G.x, G.y + .3, G.z) < .6) G.y += m.y - o; }
  close = solids.filter(b => Math.abs(b.x - G.x) < 5 && Math.abs(b.z - G.z) < 5 && Math.abs(b.y - G.y) < 5);
  for (const c of crumbs) { // cracks when weight lands on it, falls, then grows back
    if (!c.st && !c.off && (G.ground || G.n) && box(c, G.x, G.y + (G.n ? .7 : .25), G.z) < .55) { c.st = .001; tell({ k: 'cr', i: crumbs.indexOf(c) }); sfx('crack'); puff(G.x, c.top, G.z, 5, 0xc8b8a8); }
    if (c.st) { c.st += dt; if (c.st > 1.5 && !c.off) { c.off = true; sfx('fall'); puff(c.x, c.y, c.z, 10, 0xc8b8a8, 3); } if (c.st > 7) { c.off = false; if (box(c, G.x, G.y + .6, G.z) < .8) c.off = true; else c.st = 0; } } }
  if (G.rec.length < 9000 && G.t * 5 >= G.rec.length / 3) G.rec.push(+G.x.toFixed(1), +G.y.toFixed(1), +G.z.toFixed(1));
  const z = zoneOf(G.y); if (z != G.zone) { G.zone = z; if (z > (G.seen ?? -1)) { G.seen = z; say(z == 0 && G.t < 3 ? `${TEMPER[temper][0]}: ${TEMPER[temper][1]}` : ZONES[z].tip, 4); } }
  // the ink rises, waits while you rest at a newly reached brazier
  if (G.hold > 0) G.hold -= dt; else if (G.t > 25) G.ink += dt * DIFF[G.d].ink * (temper == 5 ? 1.25 : 1) * (.34 + z * .05 + (G.y - G.ink > 45 ? .5 : 0)); if (room) G.ink = Math.min(G.ink, H - 6);
  weather(); chestStep(); mothStep(dt); fxStep(dt); wispStep(dt); starStep(dt); if (G.down) { stepDown(dt); return; }
  if (room) teamStep(dt);
  if (G.y < H - 1.5) G.oil -= dt * (has(2) ? .1 : .2); if (G.y < G.ink - .3) { G.oil -= dt * 28; G.hurt = Math.max(G.hurt, .7); }
  G.sta = Math.min(G.sta, G.oil); if (G.oil <= 0) return room && mates().length ? fallDown() : die('불씨가 꺼졌습니다.');
  G.wind = z == 2 || temper == 3 ? Math.max(0, Math.sin(G.t * .55) - .45) * (temper == 3 && z == 2 ? 2.3 : 1.8) * (Math.sin(G.t * .17) > 0 ? 1 : -1) : 0;
  if (z == 1) { if (!G.rock && (G.rockT -= dt) < 0) { G.rock = { x: G.x, y: G.y + 24, z: G.z, v: 0 }; sfx('tick'); } }
  if (G.rock) { const r = G.rock; r.v += 9 * dt; r.y -= r.v * dt; if (Math.hypot(r.x - G.x, r.z - G.z) < .9 && Math.abs(r.y - G.y - .6) < 1) { hurt(12, '나무통에 맞았습니다'); if (G.n) { G.vx = G.n.x * 2.5; G.vz = G.n.z * 2.5; G.n = null; G.cool = .5; } G.rock = null; G.rockT = 7; } else if (r.y < G.y - 14) { G.rock = null; G.rockT = 5 + Math.random() * 6; } }
  for (const v of vents) { v.s = ((G.t + v.ph) % 5) / 5; if (v.s > .76 && G.t > (G.burn || 0) && Math.hypot(v.x - G.x, v.y - G.y - .6, v.z - G.z) < 1.9) { hurt(11, '별불에 그을렸습니다'); G.burn = G.t + 1.5; }; }
  for (const p of pickups) if (!p.got && Math.abs(p.y - G.y - .5) < 1.1 && Math.abs(p.z - G.z) < 1.1 && Math.abs(p.x - G.x) < 1.1) { p.got = true; p.m.visible = false; puff(p.x, p.y, p.z, 6, 0xfff0c0, 2.5);
    if (p.k == 4) { tell({ k: 'sp', i: pickups.indexOf(p) }); G.sparks++; G.oil = Math.min(100, G.oil + 10); say(`잃어버린 불씨 ${G.sparks} / 12`, 2); sfx('spark'); } else { G.items[p.k]++; say(['기름병', '쉼못', '빛실', '낙하산'][p.k] + '을 얻었습니다', 1.4); sfx('get'); }  }
  if (G.ride && G.jumpBuf > 0 && G.mv) { G.jumpBuf = 0; G.mv = null; G.ride = null; G.vx = G.vy = G.vz = 0; G.peak = G.y; G.cool = .15; }
  if (G.mv) { const m = G.mv; m.t += dt; const n = m.pts.length - 1, u = Math.min(m.t / m.dur, 1) * n, i = Math.min(n - 1, Math.floor(u)), f = u - i, a = m.pts[i], b = m.pts[i + 1]; G.x = lerp(a[0], b[0], f); G.y = lerp(a[1], b[1], f); G.z = lerp(a[2], b[2], f); if (m.t >= m.dur) { G.mv = null; m.cb && m.cb(); } return; }
  const sy = Math.sin(yaw), cy = Math.cos(yaw), wx = inp.x * cy - inp.y * sy, wz = -inp.x * sy - inp.y * cy; // camera-relative wish
  for (const c of camps) if (c.z > G.camp && Math.abs(c.y - G.y) < 4 && Math.hypot(c.x - G.x, c.q - G.z) < 24 && G.ground) { G.camp = c.z; G.wisp = true; G.oil = G.sta = 100; G.hold = 35; G.items[1]++; say('화로에 불을 붙였습니다. 기름이 가득 찼습니다', 3); sfx('camp'); }
  // pressing into a slope too steep to walk: grab it after all
  const spd = Math.hypot(G.x - (G.px ?? G.x), G.z - (G.pz ?? G.z)) / dt; G.px = G.x; G.pz = G.z; G.slow = inp.grab && G.ground && Math.hypot(wx, wz) > .3 && spd < 1.2 ? (G.slow || 0) + dt : 0; if (G.slow > .25) { G.steep = .7; G.slow = 0; } G.steep = (G.steep || 0) - dt;
  const was = G.n; G.n = null;
  G.hang = Math.max(0, G.hang - dt); if ((inp.grab || G.hang > 0) && G.sta > 0 && G.cool <= 0 && !(G.tumble > 0)) { const cy2 = G.y + .68, d = field(G.x, cy2, G.z); if (d < (was ? 1.15 : .85)) { const n = normal(G.x, cy2, G.z, .45); if (n.y < (G.steep > 0 ? .95 : was ? .72 : .58)) G.n = n; } }
  if (G.n && !was) { sfx('grab'); G.vx = G.vy = G.vz = 0; } if (G.n) G.hat = false;
  if (G.n) climb(dt, sy, cy); else walk(wx, wz, dt); restStep(dt); tieStep(dt);
  if (G.y > H - 1.5 && Math.hypot(G.x, G.z) < 11 && G.ground) win();
  if (G.y < G.ink - 25 || G.y < -12) die('어둠에 잠겼습니다.');
}
function climb(dt, sy, cy) {
  const n = G.n, zn = G.zone, move = Math.hypot(inp.x, inp.y) > .15, tired = clamp(1 - G.sta / 22, 0, 1), sp = 3.5 * (.62 + .5 * Math.abs(Math.sin(G.walk * .5))) * (1 - tired * .45) * (inp.y < -.3 ? 1.35 : 1); // each pull surges, weak arms slow down, going down is quick
  let hx = n.z, hz = -n.x, l = Math.hypot(hx, hz); if (l < .2) { hx = cy; hz = -sy; l = 1; } hx /= l; hz /= l; if (hx * cy - hz * sy < 0) { hx = -hx; hz = -hz; } // along the face, to the camera's right
  let ux = -n.y * n.x, uy = 1 - n.y * n.y, uz = -n.y * n.z; { const h = Math.hypot(n.x, n.z); if (n.y > -.45 && h > .7) G.out = [n.x / h, n.z / h]; G.pry = Math.max(0, (G.pry || 0) - dt); G.roof = n.y < (G.roof ? -.3 : -.6) || G.pry > 0 && n.y < .1; if (G.roof) { const o = G.out || [sy, cy]; ux = o[0]; uy = 0; uz = o[1]; } } // under a roof, 'up' means out towards the lip l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
  if (l = Math.hypot(n.x, n.z), l > .25) G.face = Math.atan2(-n.x, -n.z); G.walk += (Math.abs(inp.x) + Math.abs(inp.y)) * dt * 8;
  const peg = pegs.some(p => Math.hypot(p.x - G.x, p.y - G.y - .7, p.z - G.z) < 1.7), rib = ribbons.some(p => p.pts.some(q => Math.hypot(q[0] - G.x, q[1] - G.y - .7, q[2] - G.z) < 1.5));
  if (peg && !move) G.sta = Math.min(G.oil, G.sta + 26 * dt); else G.sta -= dt * (!move ? 3 : inp.y < -.3 ? 4.5 : 10.5) * (has(4) ? 1 : (zn == 2 ? 1.25 : 1) * Math.max(1, skyCost())) * Math.min(1, skyCost()) * (has(0) ? .8 : 1) * (rib ? .25 : 1) * (G.fx == 2 ? 0 : 1) * (temper == 3 ? .85 : 1) * (n.y < -.35 ? 1.25 : n.y > .3 ? .6 : 1);
  if (G.jumpBuf > 0) { G.jumpBuf = 0; if (G.sta > 12) { G.sta -= 11; G.vy = inp.y < -.3 ? 3 : (has(3) ? 8.8 : 7.6) - Math.abs(inp.x) * 1.6; const kick = inp.y < -.3 ? 5 : .7; G.vx = hx * inp.x * 5.5 + n.x * kick; G.vz = hz * inp.x * 5.5 + n.z * kick; G.n = null; G.cool = .3; sfx('jump'); return; } }
  if (G.sta <= 0) { G.sta = 0; G.n = null; G.cool = .6; G.vx = n.x * 1.5; G.vy = 0; G.vz = n.z * 1.5; say('빛이 바닥났습니다! 평평한 곳에서 쉬면 돌아옵니다', 1.8); return; }
  if (inp.y > .3 && n.y > .12 && mantle(n)) return;
  const w = G.wind * .6, bx = G.x, by = G.y, bz = G.z; G.x += (hx * (inp.x * sp + w * hx) + ux * inp.y * sp) * dt; G.y += uy * inp.y * sp * dt; G.z += (hz * (inp.x * sp + w * hx) + uz * inp.y * sp) * dt;
  const d = field(G.x, G.y + .68, G.z), k = clamp(d - .4, -.3, .3) * Math.min(1, dt * 14), m = normal(G.x, G.y + .68, G.z, .45); G.x -= m.x * k; G.y -= m.y * k; G.z -= m.z * k; pushOut([.68]); if (inp.y > .3 && Math.hypot(G.x - bx, G.y - by, G.z - bz) < .7 * dt) { if ((G.jam = (G.jam || 0) + dt) > .25) { G.jam = 0; G.pry = 1.1; } } else G.jam = 0; G.vx = G.vy = G.vz = 0; // wedged in a corner: work outwards past the lip
  G.ground = null; G.peak = G.y;
  if (inp.y < -.3) { const f = field(G.x, G.y + .1, G.z); if (f < .16 && normal(G.x, G.y + .1, G.z, .25).y > .75) { G.n = null; G.cool = .15; } }
}
function mantle(n) { // a shelf within reach: pull up onto it
  const l = Math.hypot(n.x, n.z); if (l < .1) return false; const ix = -n.x / l, iz = -n.z / l;
  for (const d of [.55, .85, 1.2, 1.6]) { const X = G.x + ix * d, Z = G.z + iz * d; if (field(X, G.y + 1.75, Z) < .3) continue; const Y = floorAt(X, G.y + 1.6, Z, 1.9); if (Y === null || !roomy(X, Y + .05, Z) || normal(X, Y, Z, .3).y < .68) continue;
    tween([[G.x - ix * .1, Math.max(G.y, Y + .1), G.z - iz * .1], [X, Y + .04, Z]], .38, () => { G.n = null; G.cool = .12; G.vy = -.5; G.ground = { x: 0, y: 1, z: 0 }; G.peak = G.y; }); sfx('up'); return true; }
  return false; }
function walk(wx, wz, dt) {
  if (G.tumble > 0) { G.tumble -= dt; wx = Math.sin(Math.atan2(G.vx, G.vz)) * .45; wz = Math.cos(Math.atan2(G.vx, G.vz)) * .45; G.jumpBuf = 0; if (G.ground && floorAt(G.x + wx * 1.6, G.y + .6, G.z + wz * 1.6, 2.6) === null) { wx = wz = 0; G.vx *= .5; G.vz *= .5; } } // a roll ends at the brink
  if (room) for (const p of pals.values()) { if (!live(p) || p.down) continue; const dx = G.x - p.tx, dz = G.z - p.tz, d = Math.hypot(dx, dz); if (d < .62 && Math.abs(G.y - p.ty) < 1.1) { const q = (.62 - d) * 7 * dt, a = d > .01 ? Math.atan2(dx, dz) : room.id; G.vx += Math.sin(a) * q * 6; G.vz += Math.cos(a) * q * 6; } } // friends jostle
  const g = G.ground, k = 1 - Math.exp(-dt * (g ? 14 : 3.2)); G.vx = lerp(G.vx, wx * (G.hat ? 6.5 : 5), k); G.vz = lerp(G.vz, wz * 5, k); if (!g) G.vx += G.wind * dt * 2;
  if (Math.hypot(wx, wz) > .1) { let d = Math.atan2(wx, wz) - G.face; d = Math.atan2(Math.sin(d), Math.cos(d)); G.face += d * (1 - Math.exp(-dt * 14)); G.walk += dt * 11 * (g ? 1 : .2); }
  if (g && G.down) G.peak = G.y; else if (g) { G.coyote = .12; const warm = G.camp && camps.some(c => Math.abs(c.y - G.y) < 4 && Math.hypot(c.x - G.x, c.q - G.z) < 7); if (warm && G.y > G.ink) G.oil = Math.min(100, G.oil + 14 * dt); else if (G.oil < 70 && G.y > G.ink) G.oil = Math.min(70, G.oil + 7 * dt); G.sta = Math.min(G.oil, G.sta + (has(5) ? 58 : 34) * dt); G.peak = G.y; }
  if (G.jumpBuf > 0 && G.coyote > 0) { G.vy = has(3) ? 8.4 : 7; G.jumpBuf = G.coyote = 0; G.ground = null; sfx('jump'); }
  G.draft = !g && drafts.find(d => Math.hypot(d.x - G.x, d.z - G.z) < d.r && G.y > d.y0 - 5 && G.y < d.y0 + d.h) || null;
  if (G.draft) { G.vy = Math.min(8.5, G.vy + 30 * dt); G.peak = G.y; } else G.vy = Math.max(G.hat ? -2.2 : -32, G.vy - (G.vy > 0 ? 18 : 23) * (temper == 2 ? .72 : 1) * dt); if (G.fx == 1 && !G.draft) { G.vy = Math.max(G.vy, -4.5); G.peak = G.y; } if (G.hat) G.peak = G.y; G.peak = Math.max(G.peak, G.y);
  const x0 = G.x, z0 = G.z, vy = G.vy, sub = Math.ceil(Math.hypot(G.vx, G.vy, G.vz) * dt / .2) || 1; let s = null; for (let i = 0; i < sub; i++) { G.x += G.vx * dt / sub; G.y += G.vy * dt / sub; G.z += G.vz * dt / sub; const q = pushOut(); if (q && (!s || q.y > s.y)) s = q; }
  if (g && !s && G.vy <= 0 && vy > -3) { const f = field(G.x, G.y + .1, G.z); if (f < .4 && f > .02) { G.y -= Math.min(f, .1); s = { y: 1 }; pushOut(); } } // stay glued to gentle downhill
  if (g && s && s.y > .56 && Math.hypot(wx, wz) < .05 && Math.hypot(G.vx, G.vz) < 1.7 && !(G.tumble > 0) && Math.hypot(G.x - x0, G.z - z0) < .04 && rock(x0, G.y + .72, z0) > .24) { G.x = x0; G.z = z0; G.vx = G.vz = 0; } // firm footing: resting on a slope never creeps
  G.ground = null; if (s && s.y > .56 && vy <= .5) { G.ground = s; if (!g && vy < -2) { const f = G.peak - G.y; puff(G.x, G.y + .1, G.z, Math.min(9, -vy | 0), 0xd8cbb8); G.hat = false; G.landed = -vy; if (f > 5) { hurt(Math.min(40, (f - 5) * 4) * (has(1) ? .5 : 1), '쿵!'); G.tumble = Math.min(1.5, .45 + f * .05); const l = Math.hypot(G.vx, G.vz), a = l > 1 ? Math.atan2(G.vx, G.vz) : Math.atan2(s.x, s.z) , q = Math.min(7, 2.5 + f * .2); G.vx = Math.sin(a) * q; G.vz = Math.cos(a) * q; } else if (vy < -3) sfx('land'); } G.peak = G.y; G.vy = -.5; }
  const e = Math.hypot(G.x, G.z); if (e > LIM) { G.x *= LIM / e; G.z *= LIM / e; }
}
function addTool({ i, x, y, z }) { const n = normal(x, y + .68, z, .45), a = Math.atan2(n.x, n.z), m = new THREE.Group();
  if (i == 1) { const p = propMesh('dagger', 1); p.rotation.x = -Math.PI / 2; m.add(p, glow(0x8fd0ff, 1.6, .5)); m.rotation.y = a; place(m, x - n.x * .3, y + 1.2, z - n.z * .3); pegs.push({ x, y, z, m }); }
  else { const pts = []; let px = x, pz = z; for (let k = 0; k < 9; k++) { const yy = y + .7 + k * 1.3; let q = 0; while (q < 40 && field(px, yy, pz) < .3) { px += n.x * .15; pz += n.z * .15; q++; } q = 0; while (q < 40 && field(px, yy, pz) > .4) { px -= n.x * .15; pz -= n.z * .15; q++; } pts.push([px, yy, pz]); }
    pts.forEach(([a1, b1, c1]) => { const b = propMesh('banner_thin_green', 0, true); b.material.emissive.set(0x2f8a4a); b.scale.set(.7, .5, .3); b.position.set(a1 - x - n.x * .4, b1 - y - 1.1, c1 - z - n.z * .4); b.rotation.y = a; m.add(b); }); place(m, x, y, z); ribbons.push({ x, y, z, m, pts }); } }
function use(i) {
  if (mode != 'play' || G.down || !G.items[i]) return;
  if (i == 0) { if (G.oil > 97) return say('기름이 이미 가득합니다', 1.2); G.oil = Math.min(100, G.oil + 35); G.sta = Math.min(G.oil, G.sta + 35); }
  else if (i == 3) { if (G.ground) return say('공중이나 절벽에서 펼 수 있습니다', 1.5); if (G.hat) return; if (G.n) { G.vx = G.n.x * 4; G.vz = G.n.z * 4; G.vy = 3; G.n = null; } G.cool = .7; G.hat = true; say('낙하산을 폈습니다. 절벽을 잡거나 착지하면 접힙니다', 2); }
  else { if (!G.n) return say('절벽에 매달린 상태에서 쓸 수 있습니다', 1.5);
    const t = { i, x: G.x, y: G.y, z: G.z }; addTool(t); tell({ k: 'tool', t }); say(i == 1 ? '쉼못 곁에서 멈추면 빛이 회복됩니다' : '빛실을 따라 오르면 힘이 거의 들지 않습니다', 2); }
  G.items[i]--; G.used = true; sfx('get');
}
const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const ls = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const store = { get: (d = diff) => +ls(bestKey + (d == 1 ? '' : d)) || 0, set: v => ls(bestKey + (G.d == 1 ? '' : G.d), v),
  ghost: () => { try { const g = JSON.parse(ls('emberwick-trail')); return g && g.seed == seed && g.d == diff ? g : null; } catch { return null; } } };
const LIGHTS = [['호박빛', 0xff9a3c, 0], ['바다빛', 0x3cd0ff, 1], ['새싹빛', 0x7dff6a, 2], ['꽃빛', 0xff6ab0, 4], ['별빛', 0xc9b0ff, 6]];
const BADGES = [['첫 별', '정상에 오르기', () => true], ['불씨지기', '한 번에 불씨 12개 모으기', () => G.sparks >= 12], ['꺼지지 않는 빛', '한 번도 꺼지지 않고 오르기', () => !G.falls], ['폭풍을 넘어', '폭풍 난이도로 오르기', () => G.d == 2], ['바람처럼', '4분 안에 오르기', () => G.t < 240], ['맨손', '도구 없이 오르기', () => !G.used], ['상처 없이', '한 번도 다치지 않고 오르기', () => !G.hurts], ['함께', '친구와 함께 오르기', () => !!room && pals.size > 0]];
let got = new Set((ls('emberwick-badges') || '').split(',').filter(Boolean).map(Number).filter(i => BADGES[i])), tint = 0;
function lightCol(m, h, l, i) { const c = LIGHTS[i][1]; if (m) m.emissive.set(c); if (h) h.material.color.set(c); if (l) l.color.set(c).lerp(white, .25); }
function setTint(i, save) { if (!LIGHTS[i] || got.size < LIGHTS[i][2]) i = 0; tint = i; lightCol(lampM, halo, lamp, i); if (save) { ls('emberwick-tint', i); if (room?.open) { if (room.host) roster(); else room.send({ k: 'me', name: myName(), who, c: tint, to: 0 }); } } showBadges(); }
function showBadges() {
  $('#badgeN').textContent = `${got.size} / ${BADGES.length}`; $('#badges').replaceChildren(...BADGES.map(([n, d], i) => { const e = document.createElement('li'), b = document.createElement('b'); b.textContent = n; e.append(b, d); e.className = got.has(i) ? 'on' : ''; return e; }));
  $('#lights').replaceChildren(...LIGHTS.map(([n, c, need], i) => { const b = document.createElement('button'), open = got.size >= need; b.style.setProperty('--c', '#' + c.toString(16).padStart(6, '0')); b.textContent = open ? n : `훈장 ${need}개`; b.disabled = !open; b.setAttribute('aria-pressed', i == tint); b.onclick = () => setTint(i, true); return b; })); }
// star map: every mountain finished lights one star for good; seven make a constellation, and all of them hang over later climbs
const SHAPES = [['등불', [[.5, .05], [.32, .25], [.3, .7], [.5, .92], [.7, .7], [.68, .25], [.5, .5]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [6, 3]]], ['두루미', [[.08, .2], [.25, .3], [.42, .5], [.62, .5], [.92, .38], [.55, .78], [.5, .97]], [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [5, 6]]], ['돛단배', [[.5, .05], [.5, .62], [.82, .55], [.1, .65], [.25, .88], [.75, .88], [.9, .65]], [[0, 1], [0, 2], [2, 1], [3, 4], [4, 5], [5, 6], [6, 1], [1, 3]]], ['열쇠', [[.18, .2], [.38, .12], [.42, .34], [.24, .42], [.62, .6], [.85, .85], [.9, .62]], [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4], [4, 5], [4, 6]]], ['산마루', [[.04, .85], [.24, .45], [.36, .62], [.56, .12], [.7, .5], [.8, .4], [.97, .85]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]], ['반딧불', [[.5, .3], [.5, .55], [.5, .85], [.18, .15], [.12, .45], [.82, .15], [.88, .45]], [[0, 1], [1, 2], [0, 3], [3, 4], [4, 1], [0, 5], [5, 6], [6, 1]]], ['옛 종', [[.5, .06], [.34, .3], [.28, .62], [.12, .8], [.88, .8], [.72, .62], [.66, .3]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0]]]];
let lit = (() => { try { const a = JSON.parse(ls('emberwick-sky')); return Array.isArray(a) ? a.filter(e => e && Number.isFinite(e.s) && Number.isFinite(e.t) && DIFF[e.d]).slice(0, 343) : []; } catch { return []; } })();
const HUES = ['#a8e6c8', '#ffd98a', '#ff9f8a'], dayNo = n => Date.UTC(n / 10000 | 0, (n / 100 | 0) % 100 - 1, n % 100) / 864e5;
function streak() { const days = new Set(lit.filter(e => e.day).map(e => dayNo(e.day))); let d = dayNo(daily), n = 0; if (!days.has(d)) d--; while (days.has(d--)) n++; return n; }
function lightStar() { const old = lit.find(e => e.s == seed && e.d == G.d); let note = ''; if (old) { if (G.t < old.t) Object.assign(old, { t: Math.round(G.t), f: G.falls, sp: Math.max(old.sp, G.sparks) }); } else if (lit.length < 343) { lit.push({ s: seed, d: G.d, t: Math.round(G.t), f: G.falls, sp: G.sparks, co: room ? 1 : 0, day: seed == daily ? daily : 0 }); const k = lit.length; note = k % 7 ? `. 별지도에 ${k}번째 별이 켜졌습니다` : `. 별자리 '${SHAPES[(k / 7 - 1) % 7][0]}'가 완성됐습니다!`; } ls('emberwick-sky', JSON.stringify(lit)); skyStars(); return note; }
// each group of seven gets its own patch of sky, above the horizon all the way round
const lsP = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: glowT, size: 26, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })), lsL = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffe9c0, transparent: true, depthWrite: false, fog: false })); lsP.frustumCulled = lsL.frustumCulled = false; scene.add(lsP, lsL);
function skyStars() { const at = (g, [x, y]) => { const ring = g / 7 | 0, a = g * 2.4 + ring * .7 + (x - .5) * .62, e = .42 + (g % 3) * .2 + (.5 - y) * .5; return [Math.sin(a) * Math.cos(e) * 430, Math.sin(e) * 430, Math.cos(a) * Math.cos(e) * 430]; }, P = [], C = [], L = [], c = new THREE.Color(); lit.forEach((e, i) => { const g = i / 7 | 0, sh = SHAPES[g % 7]; P.push(...at(g, sh[1][i % 7])); c.set(HUES[e.d]); C.push(c.r, c.g, c.b); if (i % 7 == 6) sh[2].forEach(([a, b]) => L.push(...at(g, sh[1][a]), ...at(g, sh[1][b]))); });
  for (const [o, p, col] of [[lsP, P, C], [lsL, L]]) { o.geometry.dispose(); o.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (col) o.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); o.visible = p.length > 0; } drawMap(); }
let page = -1; const mapAt = [];
function drawMap() { const n = lit.length, pages = Math.max(1, Math.ceil((n + 1) / 7)), c = $('#map'), g = c.getContext('2d'), w = c.width = 800, h = c.height = 460; if (page < 0 || page >= pages) page = Math.min(pages - 1, n && n % 7 == 0 ? n / 7 - 1 : n / 7 | 0); const sh = SHAPES[page % 7], X = p => 190 + p[0] * 420, Y = p => 50 + p[1] * 350, q = lit.slice(page * 7, page * 7 + 7);
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0a1230'); bg.addColorStop(1, '#22305a'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = '#ffffff66'; for (let i = 0; i < 90; i++) g.fillRect(hash(i, 1, page) * w, hash(i, 2, page) * h, 2, 2);
  g.lineWidth = 3; sh[2].forEach(([a, b]) => { const on = q[a] && q[b]; g.strokeStyle = on ? '#ffe9c0b0' : '#ffffff22'; g.setLineDash(on ? [] : [6, 9]); g.beginPath(); g.moveTo(X(sh[1][a]), Y(sh[1][a])); g.lineTo(X(sh[1][b]), Y(sh[1][b])); g.stroke(); }); g.setLineDash([]); mapAt.length = 0;
  sh[1].forEach((p, i) => { const e = q[i], x = X(p), y = Y(p); if (!e) { g.strokeStyle = '#ffffff55'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke(); return; } const R = e.f ? 34 : 48, l = g.createRadialGradient(x, y, 0, x, y, R); l.addColorStop(0, HUES[e.d]); l.addColorStop(1, HUES[e.d] + '00'); g.fillStyle = l; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, e.f ? 6 : 9, 0, 7); g.fill(); mapAt.push([x, y, e]); });
  $('#mapN').textContent = n ? `별 ${n}개` : ''; $('#mapT').textContent = `${q.length == 7 ? sh[0] : '이름 없는 별자리'} ${q.length}/7`; $('#mapP').disabled = page == 0; $('#mapX').disabled = page >= pages - 1; const k = streak(); $('#mapI').textContent = n ? `지금까지 ${(n * H).toLocaleString('ko')}m를 올랐습니다.${k > 1 ? ` 오늘의 산 ${k}일 연속!` : ''} 별을 누르면 그날의 기록이 보입니다.` : '산을 하나 오를 때마다 별이 하나 켜지고, 켠 별은 다음 등반의 하늘에 뜹니다.'; }
const MARK = 'EMBER1.'; function exportSky() { return MARK + btoa(JSON.stringify({ l: lit.map(e => [e.s, e.d, e.t, e.f, e.sp, e.co, e.day]), b: [...got] })); }
function importSky(txt) { const t = String(txt || '').trim(); if (!t.startsWith(MARK) || t.length > 60000) return -1; let o; try { o = JSON.parse(atob(t.slice(MARK.length))); } catch { return -1; } if (!Array.isArray(o?.l) || !Array.isArray(o.b)) return -1; let n = 0; const int = (v, a, b) => num(+v, a, b) | 0;
  for (const a of o.l.slice(0, 343)) { if (!Array.isArray(a) || !Number.isInteger(a[0]) || a[0] < 0 || a[0] > 1e9 || !DIFF[a[1]] || !(a[2] > 0)) continue; const e = { s: a[0], d: a[1], t: int(a[2], 1, 1e5), f: int(a[3], 0, 999), sp: int(a[4], 0, 12), co: a[5] ? 1 : 0, day: a[6] === a[0] ? a[0] : 0 }, old = lit.find(q => q.s == e.s && q.d == e.d); if (old) { if (e.t < old.t) Object.assign(old, e); } else if (lit.length < 343) { lit.push(e); n++; } }
  o.b.forEach(i => Number.isInteger(i) && BADGES[i] && got.add(i)); ls('emberwick-sky', JSON.stringify(lit)); ls('emberwick-badges', [...got].join(',')); page = -1; skyStars(); showBadges(); return n; }
$('#mapO').onclick = async () => { const t = exportSky(); try { await navigator.clipboard.writeText(t); $('#mapI').textContent = '기록 코드를 복사했습니다. 다른 기기에서 가져오기를 누르고 붙여 넣으세요.'; } catch { prompt('이 코드를 다른 기기로 옮기세요', t); } };
$('#mapG').onclick = () => { const t = prompt('다른 기기에서 복사한 기록 코드를 붙여 넣으세요'); if (t === null) return; const n = importSky(t); $('#mapI').textContent = n < 0 ? '올바른 기록 코드가 아닙니다. 처음부터 끝까지 복사했는지 확인해 주세요.' : `기록을 합쳤습니다. 새 별 ${n}개`; };
$('#mapP').onclick = () => { page--; drawMap(); }; $('#mapX').onclick = () => { page++; drawMap(); };
$('#map').onclick = ev => { const b = ev.target.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width * 800, y = (ev.clientY - b.top) / b.height * 460, m = mapAt.map(a => [Math.hypot(a[0] - x, a[1] - y), a[2]]).sort((a, b) => a[0] - b[0])[0]; if (!m || m[0] > 60) return; const e = m[1], D = e.day; $('#mapI').textContent = `${D ? `${D / 10000 | 0}년 ${(D / 100 | 0) % 100}월 ${D % 100}일의 산` : '무작위 산'} · ${TEMPER[temperOf(e.s)][0]} · ${DIFF[e.d].n} ${fmt(e.t)} · 불씨 ${e.sp}/12 · ${e.f ? `꺼진 횟수 ${e.f}번` : '한 번도 꺼지지 않음'}${e.co ? ' · 함께' : ''}`; };
function award() { const fresh = BADGES.flatMap((b, i) => !got.has(i) && b[2]() ? [i] : []); fresh.forEach(i => got.add(i)); if (fresh.length) ls('emberwick-badges', [...got].join(',')); showBadges(); return fresh.map(i => BADGES[i][0]); }
let duel = null;
function chart() { // height over time, with the camps and every fall
  const c = $('#graph'), W = c.width = 880, Hh = c.height = 260, g = c.getContext('2d'), p = G.rec, n = p.length / 3, X = i => 14 + i / Math.max(1, n - 1) * (W - 90), Y = y => Hh - 22 - clamp(y, 0, H) / H * (Hh - 44); if (n < 2) return; $('#after').hidden = false; $('#share').textContent = '기록 자랑하기';
  g.font = '600 20px sans-serif'; [0, 60, 120, 180, 240].forEach(y => { g.strokeStyle = '#ffffff2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, Y(y)); g.lineTo(W - 76, Y(y)); g.stroke(); g.fillStyle = '#ffffffb0'; g.fillText(y + 'm', W - 66, Y(y) + 7); });
  g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(X(i), Y(p[i * 3 + 1])); g.strokeStyle = '#ffc375'; g.lineWidth = 5; g.lineJoin = 'round'; g.stroke(); g.lineTo(X(n - 1), Y(0)); g.lineTo(X(0), Y(0)); g.fillStyle = '#ffb45422'; g.fill();
  let top = 0; for (let i = 1; i < n; i++) { const y = p[i * 3 + 1]; if (y > p[i * 3 - 2]) top = i; if (p[top * 3 + 1] - y > 7) { g.fillStyle = '#ff7a5c'; g.beginPath(); g.arc(X(top), Y(p[top * 3 + 1]), 7, 0, 7); g.fill(); while (i < n - 1 && p[i * 3 + 4] <= p[i * 3 + 1]) i++; top = i; } } }
async function share() { const u = new URL(location.pathname, location.href); u.searchParams.set('seed', seed); u.searchParams.set('d', G.d); u.searchParams.set('t', Math.round(G.t)); const txt = `EMBERWICK 240m 정상! ${DIFF[G.d].n} ${fmt(G.t)}, 불씨 ${G.sparks}/12. 같은 산에서 이겨 보세요: ${u.href}`; try { await navigator.clipboard.writeText(txt); $('#share').textContent = '복사했습니다. 친구에게 붙여 넣으세요'; } catch { prompt('이 글을 친구에게 보내세요', txt); } }
function win(together) {
  if (room && !together) return; if (mode != 'play' && !(room && paused)) return; const solo = !room; paused = false; $('#menu').hidden = true; $('#hud').hidden = false; mode = 'win'; G.vx = G.vz = 0; starM.emissive.set(0xffb040); starM.color.set(0xffe9b0); sfx('win'); say('별이 다시 켜졌습니다', 5); const fresh = award(), note = lightStar();
  const b = store.get(G.d); if (solo && (!b || G.t < b)) store.set(G.t); if (solo && (!ghostRun || G.t < ghostRun.t)) ls('emberwick-trail', JSON.stringify({ seed, d: G.d, t: G.t, p: G.rec }));
  const best = solo && (!b || G.t < b); setTimeout(() => { if (mode != 'win') return; showMenu(`별을 켰습니다! 기록 ${fmt(G.t)}, 꺼진 횟수 ${G.falls}번, 불씨 ${G.sparks}/12${best ? ' — 최고 기록' : ''}${fresh.length ? `. 새 훈장: ${fresh.join(', ')}` : ''}${note}${duel && duel.seed == seed ? G.t < duel.t ? `. 친구의 기록 ${fmt(duel.t)}을 ${fmt(duel.t - G.t)} 앞섰습니다!` : `. 친구의 기록 ${fmt(duel.t)}까지 ${fmt(G.t - duel.t)} 모자랐습니다` : ''}`); chart(); }, 5000);
}

/* ---------- co-op: every browser simulates its own climber, the room shares the rest ---------- */
let room = null, running = false; const pals = new Map(), COL = ['#ffc375', '#8fd8ff', '#a6f0a0', '#ff9ec4'], num = (v, a, b, d = 0) => Number.isFinite(v) ? clamp(v, a, b) : d;
const tell = m => { if (room && running) room.send(m); };
const live = p => performance.now() - p.at < 12000 && p.in, mates = () => [...pals.values()].filter(p => live(p) && !p.down), near = p => Math.hypot((p.tx - G.x), p.ty - G.y, p.tz - G.z);
const myName = () => ($('#name').value.trim() || '등불지기').slice(0, 10);
function label(txt, col) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.font = '700 34px sans-serif'; g.textAlign = 'center'; g.lineWidth = 8; g.strokeStyle = '#0b1320cc'; g.strokeText(txt, 128, 44); g.fillStyle = col; g.fillText(txt, 128, 44); const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, fog: false })); m.material.map.colorSpace = THREE.SRGBColorSpace; m.scale.set(2, .5, 1); m.position.y = 1.95; return m; }
function addPal(id, name, w, c) { const p = makePal(id, name, w); p.c = num(c, 0, LIGHTS.length - 1) | 0; lightCol(p.lamp, p.halo, null, p.c); return p; }
function makePal(id, name, w) {
  name = String(name ?? '등불지기').slice(0, 10); w = num(w, 0, 3) | 0; let p = pals.get(id); if (p && p.name == name && p.w == w) return p;
  if (!p) { p = { id, x: 0, y: 0, z: 5, tx: 0, ty: 0, tz: 84, face: Math.PI, tf: Math.PI, fl: 0, walk: 0, tw: 0, sta: 100, oil: 100, at: performance.now(), tie: -1, in: false, down: false, g: new THREE.Group(), body: new THREE.Group(), hat: new THREE.Group() }; p.g.add(p.body); p.body.add(p.hat); p.lamp = gear(p.body, p.hat); p.halo = glow(0xff9d3c, 1.9, .4); p.halo.position.set(0, .5, -.42); p.body.add(p.halo); p.g.visible = false; scene.add(p.g); pals.set(id, p); }
  if (p.tag) { p.g.remove(p.tag); p.tag.material.map.dispose(); } p.tag = label(name, COL[id % 4]); p.g.add(p.tag); p.name = name;
  if (p.w != w) { p.w = w; makeRig(CHARS[w]).then(k => { if (pals.get(id) != p || p.w != w) return; if (p.rig) p.body.remove(p.rig.o); p.rig = k; p.body.add(k.o); }).catch(() => {}); } return p;
}
function dropPal(id) { const p = pals.get(id); if (!p) return; scene.remove(p.g); pals.delete(id); say(p.name + ' 님이 나갔습니다', 2.5); roomUI(); }
const roster = () => { room.send({ k: 'ros', l: [[0, myName(), who, tint], ...[...pals.values()].map(p => [p.id, p.name, p.w, p.c])] }); roomUI(); };
const snapshot = () => ({ k: 'go', seed, d: G.d, t: G.t, ink: G.ink, camp: G.camp, kn: [...G.known], bl: bells.flatMap((b, i) => b.rung ? [i] : []), sp: pickups.flatMap((p, i) => p.k == 4 && p.got ? [i] : []), tools: [...pegs.map(p => ({ i: 1, x: p.x, y: p.y, z: p.z })), ...ribbons.map(p => ({ i: 2, x: p.x, y: p.y, z: p.z }))].slice(-60) });
function hostStart(s) { audio(); running = true; start(s); room.send(snapshot()); roomUI(); }
function takeSpark(i) { const p = pickups[i]; if (!p || p.k != 4 || p.got) return; p.got = true; p.m.visible = false; G.sparks++; }
function tool(t) { if (t && (t.i == 1 || t.i == 2)) addTool({ i: t.i, x: num(t.x, -LIM, LIM), y: num(t.y, 0, H), z: num(t.z, -LIM, LIM) }); }
function onNet(m, f) {
  const p = pals.get(f); if (p) p.at = performance.now();
  switch (m.k) {
    case 'me': if (room.host && f) { const fresh = !p; addPal(f, m.name, m.who, m.c); roster(); if (fresh) { say(pals.get(f).name + ' 님이 들어왔습니다', 2.5); if (running) room.send({ ...snapshot(), to: f }); } } break;
    case 'ros': if (f == 0 && Array.isArray(m.l)) { const ids = new Set(); m.l.slice(0, 4).forEach(([id, n, w, c]) => { id |= 0; if (id != room.id && id >= 0 && id < 4) { ids.add(id); addPal(id, n, w, c); } }); [...pals.keys()].forEach(id => ids.has(id) || dropPal(id)); roomUI(); } break;
    case 'go': if (f == 0 && !room.host) { diff = num(m.d, 0, 2, 1) | 0; running = true; start(num(m.seed, 0, 1e9) | 0); G.x = room.id * 1.4; G.y = (floorAt(G.x, 6, G.z, 14) ?? 1); G.t = num(m.t, 0, 1e5); G.ink = num(m.ink, -40, H, -9); G.camp = num(m.camp, 0, 3) | 0; (m.sp || []).slice(0, 12).forEach(takeSpark); (m.bl || []).slice(0, 8).forEach(i => { const b = bells[i | 0]; if (b) { b.rung = true; b.g.visible = false; } }); (m.kn || []).slice(0, 5).forEach(c => G.known.add(num(c, 0, 4) | 0)); (m.tools || []).slice(0, 60).forEach(tool); if (G.t > 5) G.joining = 1.2; roomUI(); } break;
    case 's': if (p && Array.isArray(m.v)) { const v = m.v; { const now = performance.now(), ot = p.vt || now; p.vy = now > ot ? lerp(p.vy || 0, (num(v[1], -60, H + 30) - p.ty) / Math.max(.03, (now - ot) / 1000), .6) : 0; p.vt = now; } p.tx = num(v[0], -LIM, LIM); p.ty = num(v[1], -60, H + 30); p.tz = num(v[2], -LIM, LIM); p.tf = num(v[3], -50, 50); p.fl = v[4] | 0; p.tw = num(v[5], 0, 1e7); p.sta = num(v[6], 0, 100); p.oil = num(v[7], 0, 100); p.tie = num(v[10], -1, 3, -1) | 0; p.down = !!(p.fl & 16);
        if (!p.in) { p.in = true; p.x = p.tx; p.y = p.ty; p.z = p.tz; } if (running) { const t = num(v[8], 0, 1e5); if (t > G.t + .3) G.t = t; const c = num(v[9], 0, 3) | 0; if (c > G.camp) { G.camp = c; G.hold = 35; say(p.name + ' 님이 화로를 밝혔습니다', 2.5); sfx('camp'); } } } break;
    case 'w': if (f == 0 && !room.host && running) G.ink = num(m.ink, -40, H, G.ink); break;
    case 'sp': if (running) { const n = G.sparks; takeSpark(m.i | 0); if (G.sparks > n) { say(`${p?.name || '동료'} 님이 불씨를 찾았습니다 ${G.sparks} / 12`, 2); sfx('spark'); } } break;
    case 'cr': { const c = crumbs?.[m.i | 0]; if (running && c && !c.st) c.st = .001; } break;
    case 'tool': if (running && pegs.length + ribbons.length < 90) tool(m.t); break;
    case 'pull': if (running && p && !G.down && !G.mv && near(p) < 9) { const X0 = num(m.x, -LIM, LIM), Y0 = num(m.y, -9, H + 3), Z0 = num(m.z, -LIM, LIM), a = Math.atan2(X0, Z0); let ok = null; for (const [t, d] of [[1.57, .9], [-1.57, .9], [3.14, .9], [2.3, 1], [-2.3, 1], [0, .5]]) { const X = X0 + Math.sin(a + t) * d, Z = Z0 + Math.cos(a + t) * d, Y = floorAt(X, Y0 + 1, Z, 2.2); if (Y !== null && roomy(X, Y + .05, Z)) { ok = [X, Y + .05, Z]; break; } }
        if (ok) { const o = [X0 + Math.sin(a) * 1.7, Math.max(Y0 + .4, G.y), Z0 + Math.cos(a) * 1.7]; G.n = null; G.hat = false; tween([o, ok], .8, () => { G.n = null; G.peak = G.y; G.sta = Math.min(G.oil, G.sta + 20); }); say(p.name + ' 님이 끌어올렸습니다', 2); sfx('up'); } } break;
    case 'catch': if (running && p && !G.down && !G.mv && near(p) < 9) { const X = num(m.x, -LIM, LIM), Y = num(m.y, -9, H + 3), Z = num(m.z, -LIM, LIM); G.hat = false; G.tumble = 0; close = null; tween([[(G.x + X) / 2, Math.min(G.y, Y) - .4, (G.z + Z) / 2], [X, Y, Z]], .45, () => { G.peak = G.y; G.sta = Math.min(G.oil, Math.max(G.sta, 35)); G.cool = 0; G.hang = 1.6; }); shake = .3; say(p.name + ' 님이 붙잡았습니다! 어서 바위를 잡으세요', 2.5); sfx('grab'); } break;
    case 'rev': if (running && p && G.down && near(p) < 5) { G.down = 0; G.oil = 45; G.sta = 45; G.peak = G.y; say(p.name + ' 님이 불씨를 나눠 주었습니다', 2.5); sfx('camp'); } break;
    case 'wipe': if (running) wipe(false); break;
    case 'tie': if (running && p && G.tie === null && !G.down && near(p) < 9) { G.tie = f; G.rope = ROPE; tell({ k: 'tied', to: f }); say(p.name + ' 님과 인연줄을 묶었습니다. 한 명이 떨어지면 다른 한 명이 버팁니다', 3.5); sfx('camp'); } break;
    case 'tied': if (running && p) { if (G.tie !== null && G.tie != f) { tell({ k: 'untie', to: f }); break; } G.tie = f; G.rope = ROPE; say(p.name + ' 님과 인연줄을 묶었습니다. 한 명이 떨어지면 다른 한 명이 버팁니다', 3.5); sfx('camp'); } break;
    case 'untie': if (G.tie === f) { untie(null, false); say((p?.name || '동료') + ' 님이 줄을 풀었습니다', 2); } break;
    case 'mt': if (f == 0 && running && !room.host) dropStar(num(m.x, -LIM, LIM), num(m.y, 0, H), num(m.z, -LIM, LIM)); break;
    case 'mg': if (running) grabStar(p?.name || '동료'); break;
    case 'bell': if (running) ring(m.i | 0, p?.name || '동료'); break;
    case 'kn': { const c = num(m.c, 0, 4) | 0; if (running && !G.known.has(c)) { G.known.add(c); say(`${p?.name || '동료'} 님이 ${FRUIT[c][0]} 열매를 먹었습니다: ${TASTE[taste(c)][0]}`, 2.5); } } break;
    case 'ping': if (running && p) { mark(num(m.x, -LIM, LIM), num(m.y, -5, H + 5), num(m.z, -LIM, LIM), COL[f % 4]); say(p.name + ': 여기예요!', 2); sfx('spark'); } break;
    case 'bye': dropPal(room.host ? f : m.who | 0); break;
    case 'lost': closeRoom('방장과 연결이 끊겼습니다.'); break;
  }
}
const beacon = glow(0xffffff, 1, 0); scene.add(beacon); beacon.material.depthTest = false; beacon.material.fog = false; beacon.life = 0;
function mark(x, y, z, col) { world(x, y + 1.4, z, beacon.position); beacon.material.color.set(col); beacon.life = 4; }
function ping() { if (!room) return callWisp(); if ( !running || mode != 'play' || G.helpCd > 0) return; G.helpCd = .6; mark(G.x, G.y, G.z, COL[room.id]); tell({ k: 'ping', x: G.x, y: G.y, z: G.z }); say('동료에게 위치를 알렸습니다', 1.2); }
function fallDown() { G.down = 25; G.oil = G.sta = 0; G.n = null; G.mv = null; G.hat = false; G.falls++; G.rev = 0; sfx('die'); sendState(); if (!mates().length) wipe(true); }
function stepDown(dt) { G.down -= dt; G.jumpBuf = 0; G.oil = G.sta = 0; close = null; walk(0, 0, dt); if (!mates().length) return wipe(true); if (G.down <= 0 || G.y < G.ink - 1) respawn('불씨가 꺼졌습니다.'); }
function atCamp() { const id = room ? room.id : 0, c = camps.filter(c => c.z == G.camp).sort((a, b) => Math.hypot(a.x - G.x, a.q - G.z) - Math.hypot(b.x - G.x, b.q - G.z))[0]; close = null; let x = (id - 1.5) * 1.3, z = 84, y = 6; if (c) { const a = Math.atan2(c.x, c.q) + 1.57 + id * 1.2; x = c.x + Math.sin(a) * 1.1; z = c.q + Math.cos(a) * 1.1; y = c.y + 1.5; } Object.assign(G, { x, z, y: (floorAt(x, y, z, 14) ?? y) + .03 }); G.peak = G.y; }
function respawn(why) { // come back beside a teammate; only a full wipe pushes the ink back down
  const m = mates().filter(p => p.ty > G.ink + 1 && roomy(p.tx, p.ty + .1, p.tz)).sort((a, b) => (a.fl & 3) - (b.fl & 3) || b.ty - a.ty)[0]; if (!m && G.camp * 60 < G.ink + 2) return wipe(true);
  Object.assign(G, { vx: 0, vy: 0, vz: 0, n: null, mv: null, hat: false, down: 0, oil: 60, sta: 60, rock: null, ground: null }); if (m) { close = null; let spot = null; const a0 = Math.atan2(m.tx, m.tz); // firm ground beside them if there is any, else drift down on a parachute
    for (const d of [0, .6, 1.2, 2, 3]) for (const t of [Math.PI, 2.2, -2.2, 1.57, -1.57]) { if (spot) break; const X = m.tx + Math.sin(a0 + t) * d, Z = m.tz + Math.cos(a0 + t) * d, Y = floorAt(X, m.ty + 1.6, Z, 5); if (Y !== null && roomy(X, Y + .1, Z) && normal(X, Y, Z, .4).y > .8) spot = [X, Y + .05, Z]; }
    const [x, y, z] = spot || [m.tx, m.ty + .05, m.tz]; Object.assign(G, { x, y, z, peak: y, hat: !spot }); } else atCamp(); say(why + (m ? ` ${m.name} 님 곁에서 다시 타오릅니다.` : ' 화로에서 다시 타오릅니다.'), 3); }
function wipe(first) { if (first) tell({ k: 'wipe' }); Object.assign(G, { vx: 0, vy: 0, vz: 0, n: null, mv: null, hat: false, down: 0, oil: 100, sta: 100, rock: null, ground: null }); atCamp(); G.ink = Math.min(G.ink, G.camp * 60 - 14); G.hold = 12; for (const p of pals.values()) p.down = false; say('모두의 불씨가 꺼졌습니다. 마지막 화로에서 다시 모입니다.', 3.5); sfx('die'); }
let target = null;
function teamStep(dt) {
  G.helpCd -= dt; G.helping = Math.max(0, G.helping - dt); if (G.joining && (G.joining -= dt) <= 0) { G.joining = 0; const n = mates().filter(p => p.ty > 3); if (n.length || G.ink > 0) respawn('산에 합류했습니다.'); }
  if ((keys.KeyE || tHelp || pad.help) && G.helpCd <= 0 && G.sta > 25 && (G.n || G.ground)) { const c = [...pals.values()].find(p => live(p) && !p.down && p.fl & 2 && p.vy < -5 && near(p) < 4); if (c) { G.helpCd = 1.5; G.helping = 1; G.sta -= 18; shake = .3; const n = G.n || { x: 0, z: 0 }; tell({ k: 'catch', to: c.id, x: G.x - n.z * .75, y: G.y + (G.n ? 0 : .1), z: G.z + n.x * .75, g: !G.n }); say(c.name + ' 님을 붙잡았습니다!', 2); sfx('camp'); return; } }
  const held = keys.KeyE || tHelp || pad.help, all = [...pals.values()].filter(live); target = null;
  const d = all.filter(p => p.down && near(p) < 2.4).sort((a, b) => near(a) - near(b))[0];
  if (d) { target = [d, 'rev']; if (held && G.oil > 20) { G.rev += dt; G.helping = .2; if (G.rev > 1.5) { G.rev = 0; d.down = false; G.oil -= 12; tell({ k: 'rev', to: d.id }); say(d.name + ' 님의 불씨를 다시 켰습니다', 2); sfx('camp'); } } else G.rev = 0; }
  else { G.rev = 0; const q = G.ground && all.filter(p => { const dy = G.y - p.ty; return !p.down && dy > .9 && dy < 5 && Math.abs((p.tx - G.x)) < 3.2 && Math.abs(p.tz - G.z) < 4; }).sort((a, b) => near(a) - near(b))[0];
    if (q) { target = [q, 'pull']; if (held && G.helpCd <= 0 && G.sta > 15) { G.helpCd = 1.2; G.helping = .8; G.sta -= 12; G.face = Math.atan2((q.tx - G.x), q.tz - G.z); tell({ k: 'pull', to: q.id, x: G.x, y: G.y, z: G.z }); say(q.name + ' 님을 끌어올립니다', 1.5); sfx('grab'); } } }
}
let sendT = 0, inkT = 0, teamT = 0;
function sendState() { if (!room || !running) return; const cl = G.n || G.mv, r2 = v => Math.round(v * 100) / 100; room.send({ k: 's', v: [r2(G.x), r2(G.y), r2(G.z), r2(G.face), (cl ? 1 : 0) | (!G.ground && G.coyote <= 0 && !cl ? 2 : 0) | (Math.hypot(G.vx, G.vz) > .6 ? 4 : 0) | (G.hat ? 8 : 0) | (G.down ? 16 : 0) | (G.helping > 0 ? 32 : 0) | (mode == 'win' ? 64 : 0) | (G.tumble > 0 ? 128 : 0) | (G.sit ? 256 : 0) | (G.cheer > 0 ? 512 : 0), r2(G.walk), Math.round(G.sta), Math.round(G.oil), r2(G.t), G.camp, G.tie ?? -1] }); }
function coopFrame(dt, T) {
  beacon.life = Math.max(0, beacon.life - dt); beacon.material.opacity = Math.min(1, beacon.life) * (.6 + .4 * Math.sin(T * 8)); beacon.scale.setScalar(2.2);
  if (!room) { $('#hint').textContent = ''; return; }
  if (running && mode != 'win' || mode == 'win') { if ((sendT -= dt) < 0) { sendT = 1 / 15; sendState(); } if (room.host && running && (inkT -= dt) < 0) { inkT = .5; tell({ k: 'w', ink: G.ink }); } }
  const k = 1 - Math.exp(-dt * 13);
  for (const p of pals.values()) { p.g.visible = running && p.in && live(p); if (!p.g.visible) continue; const dx = (p.tx - p.x); if (Math.hypot(dx, p.ty - p.y, p.tz - p.z) > 9) { p.x = p.tx; p.y = p.ty; p.z = p.tz; } else { p.x += dx * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k; }
    const df = p.tf - p.face; p.face += Math.atan2(Math.sin(df), Math.cos(df)) * k; p.walk = lerp(p.walk, p.tw, k); world(p.x, p.y, p.z, p.g.position); p.g.rotation.y = p.face; p.hat.visible = !!(p.fl & 8); const e = p.sta / 100; p.lamp.emissiveIntensity = p.down ? 0 : .1 + e * 1.1; p.halo.material.opacity = p.down ? 0 : .08 + e * .5;
    if (p.rig) { const cl = p.fl & 1; carriage(p.body, p.rig, { climb: cl, n: cl && normal(p.x, p.y + .7, p.z, .45), move: p.fl & 4, air: p.fl & 2, hat: p.fl & 8, vy: p.vy || 0, tumble: p.fl & 128 }, dt); pose(p.rig, p.g, { at: cl && [p.x, p.y, p.z], tired: clamp(1 - p.sta / 22, 0, 1), tumble: p.fl & 128, vy: p.vy || 0, climb: p.fl & 1, air: p.fl & 2, move: p.fl & 4, hat: p.fl & 8, down: p.down, sit: p.fl & 256, cheer: p.fl & 512, help: p.fl & 32, win: p.fl & 64, walk: p.walk }, dt); } }
  if ((teamT -= dt) > 0) return summit(); teamT = .15; const list = [...pals.values()].filter(p => p.in); $('#team').replaceChildren(...list.map(p => { const r = document.createElement('div'), n = document.createElement('span'), b = document.createElement('i'), o = document.createElement('em'); n.textContent = p.name; n.style.color = COL[p.id % 4]; b.style.width = p.sta * .7 + 'px'; const dy = Math.round(p.ty - G.y); o.textContent = !live(p) ? '자리 비움' : p.down ? '꺼짐!' : dy ? (dy > 0 ? '▲' : '▼') + Math.abs(dy) + 'm' : '곁에 있음'; r.className = p.down ? 'down' : ''; r.append(n, b, o); return r; }));
  const key = isT ? '돕기 버튼' : 'E'; $('#hint').textContent = mode != 'play' ? '' : G.down ? `불씨가 꺼졌습니다. 동료를 기다리세요 ${Math.ceil(G.down)}초` : target ? target[1] == 'rev' ? `${key}를 눌러 ${target[0].name} 님 다시 켜기 ${G.rev ? Math.round(G.rev / 1.5 * 100) + '%' : ''}` : `${key}: ${target[0].name} 님 끌어올리기` : G.y > H - 1.5 && G.ground ? '정상에서 동료를 기다리는 중' : '';
  summit();
}
function summit() {
  if (running && mode != 'win' && !G.down && G.y > H - 1.5 && G.ground && !G.mv && [...pals.values()].filter(live).every(p => !p.down && p.ty > H - 1.8 || p.fl & 64)) win(true);
}
function closeRoom(msg) { if (!room) return; const r = room; room = null; r.leave(); running = false; for (const p of pals.values()) scene.remove(p.g); pals.clear(); $('#team').replaceChildren(); if (G.down) die('동료와 헤어졌습니다.'); if (mode == 'menu') { roomUI(); $('#result').textContent = msg || ''; } else say(msg + ' 혼자 계속 오릅니다.', 4); roomUI(); }
function roomUI() {
  const on = !!room?.open, g = on && !room.host; $('#coopForm').hidden = on; $('#roomBox').hidden = !on; $('#rand').hidden = on && running; $('#diff').hidden = g; $('#best').hidden = g;
  if (on) { $('#code').textContent = room.code; const n = [[room.id, myName() + ' (나)'], ...[...pals.values()].map(p => [p.id, p.name])].sort((a, b) => a[0] - b[0]); $('#members').replaceChildren(...n.map(([id, t]) => { const e = document.createElement('span'); e.textContent = t; e.style.color = COL[id % 4]; return e; })); }
  $('#play').disabled = $('#rand').disabled = g && !running; $('#play').textContent = paused ? '계속 오르기' : g ? '방장이 시작하기를 기다리는 중' : on ? '오늘의 산 함께 오르기' : '오늘의 산 오르기'; $('#rand').hidden = (on && running) || g;
}
async function enter(code) {
  const btns = [$('#mk'), $('#jn')], out = $('#coopMsg'); if (btns[0].disabled) return; audio(); btns.forEach(b => b.disabled = true); out.textContent = code ? '방에 들어가는 중…' : '방을 만드는 중…'; ls('emberwick-name', myName()); const r = new Room((m, f) => room == r && onNet(m, f));
  try { if (code) { room = r; await r.join(code); r.send({ k: 'me', name: myName(), who, c: tint, to: 0 }); } else { await r.create(); room = r; } running = false; paused = false; out.textContent = ''; $('#back').hidden = true; roomUI(); }
  catch (e) { room = null; r.leave(); out.textContent = { 'peer-unavailable': '그 코드의 방을 찾을 수 없습니다.', full: '방이 가득 찼습니다. 최대 4명입니다.', closed: '방에 연결하지 못했습니다.' }[e?.type] || '연결하지 못했습니다. 인터넷이나 방화벽을 확인하고 다시 시도해 주세요.'; }
  btns.forEach(b => b.disabled = false);
}

/* ---------- sound: everything synthesised ---------- */
let snd = null;
const SET = Object.assign({ sens: 1, music: .8, fx: 1, inv: false, tog: false }, (() => { try { return JSON.parse(ls('emberwick-set')) || {}; } catch { return {}; } })()); let tog = false;
function applySet(save) { for (const [k, a, b] of [['sens', .3, 2.5], ['music', 0, 1], ['fx', 0, 1]]) SET[k] = num(+SET[k], a, b, 1); snd?.volume(SET.music, SET.fx); if (save) ls('emberwick-set', JSON.stringify(SET)); if (!SET.tog) tog = false; }
function audio() { if (snd) return snd.c.resume(); try { snd = new Sound(new AudioContext()); applySet(); } catch {} }
const sfx = k => snd?.play(k, Math.max(0, G.zone));
function ambience() { snd?.update({ play: mode != 'menu' && !document.hidden, y: clamp(G.y / H, 0, 1), wind: Math.abs(G.wind), air: G.ground || G.n || G.mv ? 0 : clamp(Math.abs(G.vy) / 20 + (G.draft ? .3 : 0), 0, 1), ink: DIFF[G.d].ink ? clamp(1 - (G.y - G.ink) / 18, 0, 1) : 0, rain: G.sky == 1 ? G.dry ? .4 : 1 : 0, zone: Math.max(0, G.zone), climb: !!G.n, tired: G.n || G.ground ? clamp(1 - G.sta / 28, 0, 1) : 0 }); }

/* ---------- input & ui ---------- */
let msgT = 0; function say(s, t = 2) { $('#msg').textContent = s; $('#msg').style.opacity = 1; msgT = t; }
const isT = matchMedia('(pointer:coarse)').matches; if (isT) document.body.classList.add('t');
function start(s, fresh = true) { audio(); if (fresh) { build(s); reset(); } mode = 'play'; $('#menu').hidden = true; $('#hud').hidden = false; $('#touch').hidden = !isT; if (!isT) lock(); }
const lock = () => { try { ren.domElement.requestPointerLock()?.catch?.(() => {}); } catch {} };
let paused = false;
function showMenu(txt) { paused = mode == 'play'; mode = 'menu'; inp.grab = false; if (room && !paused) running = false; for (const k in keys) keys[k] = 0; $('#menu').hidden = false; $('#hud').hidden = $('#touch').hidden = true; $('#back').hidden = !paused; $('#result').textContent = txt || ''; $('#after').hidden = true; $('#duel').hidden = !duel || paused || !!room; $('#play').textContent = paused ? '계속 오르기' : '오늘의 산 오르기'; { const t = TEMPER[paused ? temper : temperOf(daily)]; $('#temper').textContent = `${paused ? '이 산의' : '오늘 산의'} 기운: ${t[0]}. ${t[1]}`; } $('#back').textContent = room ? '동료 곁으로' : '마지막 화로로'; showDiff(); roomUI(); if (document.pointerLockElement) document.exitPointerLock(); }
function showDiff() { document.querySelectorAll('#diff button').forEach((b, i) => { b.setAttribute('aria-pressed', i == diff); b.disabled = paused; }); const b = store.get(); $('#best').textContent = ['어둠이 차오르지 않고 덜 다칩니다.', '어둠이 천천히 차오릅니다.', '어둠이 빠르게 차오르고 더 크게 다칩니다.'][diff] + (b ? ` 최고 기록 ${fmt(b)}` : ''); }
document.querySelectorAll('#diff button').forEach((b, i) => b.onclick = () => { diff = i; ls('emberwick-diff', i); showDiff(); });
{ const d = ls('emberwick-diff'); if (d !== null && DIFF[d]) diff = +d; }
const now = new Date(), daily = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
$('#play').onclick = () => { if (paused) start(0, false); else if (room) room.host && hostStart(daily); else start(daily); }; $('#rand').onclick = () => { const s = Math.random() * 1e9 | 0; if (room) room.host && hostStart(s); else start(s); };
$('#name').value = ls('emberwick-name') || ''; $('#mk').onclick = () => enter(); $('#jn').onclick = () => { const c = cleanCode($('#codeIn').value); if (c.length == 5) enter(c); else $('#coopMsg').textContent = '방 코드 5자리를 입력해 주세요.'; }; $('#codeIn').onkeydown = e => { if (e.key == 'Enter') $('#jn').click(); };
{ const q = new URLSearchParams(location.search), sd = +q.get('seed'), t = +q.get('t'); if (Number.isInteger(sd) && sd > 0 && sd < 1e9 && t > 0 && t < 1e5) { duel = { seed: sd, t, d: clamp(+q.get('d') | 0, 0, 2) }; $('#duel').textContent = `친구의 산에 도전 (${DIFF[duel.d].n} ${fmt(t)})`; $('#duel').onclick = () => { diff = duel.d; start(duel.seed); }; } } $('#share').onclick = share;
$('#lv').onclick = () => { closeRoom('방에서 나왔습니다.'); };
$('#cp').onclick = async () => { const u = new URL(location.href); u.searchParams.set('room', room.code); u.hash = ''; try { await navigator.clipboard.writeText(u.href); $('#cp').textContent = '복사했습니다'; } catch { prompt('이 주소를 친구에게 보내세요', u.href); } setTimeout(() => $('#cp').textContent = '초대 링크 복사', 1800); };
{ const c = cleanCode(new URLSearchParams(location.search).get('room')); if (c.length == 5) { $('#codeIn').value = c; $('#coop').open = true; $('#coopMsg').textContent = '초대를 받았습니다. 이름을 적고 들어가기를 누르세요.'; } } $('#back').onclick = () => { start(0, false); die('불씨를 거두었습니다.'); }; $('#pauseB').onclick = () => showMenu('일시정지');
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode == 'play' && !isT) showMenu('일시정지'); });
addEventListener('blur', () => { if (mode == 'play') showMenu('일시정지'); });
addEventListener('keydown', e => { if (e.target.tagName == 'INPUT') return; if (e.code == 'KeyQ' && !e.repeat) ping(); if (mode == 'play' && ['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = 1; if (/^Shift/.test(e.code) && mode == 'play') tog = SET.tog && !tog; if (e.code == 'Space' && mode == 'play') G.jumpBuf = .15; if (/^Digit[1234]$/.test(e.code)) G.pick && mode == 'play' ? choose(+e.code[5] - 1) : use(+e.code[5] - 1); if (e.code == 'KeyF') act(); if (e.code == 'KeyC') sit(); if (e.code == 'KeyP') photo(); if (e.code == 'KeyT') cheer(); if (e.code == 'KeyM') { if (snd) snd.mute = !snd.mute; say(snd?.mute ? '소리 끔' : '소리 켬', 1); } if (e.code == 'Escape' && mode == 'play') showMenu('일시정지'); });
addEventListener('keyup', e => keys[e.code] = 0);
let mGrab = false, tGrab = false, tHelp = false, st = { x: 0, y: 0 };
ren.domElement.addEventListener('mousedown', e => { if (mode != 'play' || isT) return; if (!document.pointerLockElement) lock(); if (e.button == 0) { mGrab = true; tog = SET.tog && !tog; } }); addEventListener('mouseup', () => mGrab = false);
let lookT = 0; const look = (dx, dy, k) => { lookT = 1.6; k *= SET.sens; yaw -= dx * k; pitch = clamp(pitch + dy * k * (SET.inv ? -1 : 1), -1.15, 1.2); };
addEventListener('mousemove', e => { if (mode == 'play' && !isT && (document.pointerLockElement || e.buttons)) look(e.movementX, e.movementY, .0024); });
addEventListener('contextmenu', e => e.preventDefault()); addEventListener('wheel', e => { if (mode == 'play') dist = clamp(dist + e.deltaY * .005, 3.5, 11); });
const cv = ren.domElement; let lp = null; cv.addEventListener('pointerdown', e => { if (e.pointerType != 'mouse') { lp = { id: e.pointerId, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); } });
cv.addEventListener('pointermove', e => { if (lp?.id == e.pointerId && mode == 'play') { look(e.clientX - lp.x, e.clientY - lp.y, .006); lp.x = e.clientX; lp.y = e.clientY; } }); cv.addEventListener('pointerup', () => lp = null); cv.addEventListener('pointercancel', () => lp = null);
const stick = $('#stick'), knob = stick.firstElementChild, sm = e => { const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - 62) / 48, y = (e.clientY - r.top - 62) / 48; const l = Math.max(1, Math.hypot(x, y)); st = { x: x / l, y: -y / l }; knob.style.transform = `translate(${st.x * 40}px,${-st.y * 40}px)`; }, se = () => { st = { x: 0, y: 0 }; knob.style.transform = ''; };
stick.onpointerdown = e => { stick.setPointerCapture(e.pointerId); sm(e); }; stick.onpointermove = e => { if (stick.hasPointerCapture(e.pointerId)) sm(e); }; stick.onpointerup = stick.onpointercancel = se;
const gb = $('#bGrab'); gb.onpointerdown = e => { gb.setPointerCapture(e.pointerId); tGrab = true; tog = SET.tog && !tog; gb.classList.add('on'); }; gb.onpointerup = gb.onpointercancel = () => { tGrab = false; if (!tog) gb.classList.remove('on'); }; $('#bJump').onpointerdown = () => { if (mode == 'play') G.jumpBuf = .15; };
{ const h = $('#bHelp'); h.onpointerdown = e => { h.setPointerCapture(e.pointerId); tHelp = true; h.classList.add('on'); }; h.onpointerup = h.onpointercancel = () => { tHelp = false; h.classList.remove('on'); }; $('#bPing').onpointerdown = ping; $('#bCheer').onpointerdown = cheer; $('#act').onpointerdown = e => { e.preventDefault(); e.stopPropagation(); act(); }; }
document.querySelectorAll('#items button').forEach(b => b.onclick = () => use(+b.dataset.i));
function readInput() { if (mode == 'menu') { inp.x = inp.y = 0; inp.grab = !!G.n; return; } if (window.__bot) return window.__bot(G, inp); inp.x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + st.x; inp.y = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + st.y; const l = Math.hypot(inp.x, inp.y); if (l > 1) { inp.x /= l; inp.y /= l; } inp.x += pad.x; inp.y += pad.y; { const q = Math.hypot(inp.x, inp.y); if (q > 1) { inp.x /= q; inp.y /= q; } } inp.grab = pad.grab || (SET.tog ? tog : !!(mGrab || tGrab || keys.ShiftLeft || keys.ShiftRight)); }
// gamepad: left stick move, right stick look, triggers or shoulders hold, A jump, X help, Y call, d-pad tools
const pad = { x: 0, y: 0, grab: false, b: [], help: false };
function readPad(dt) { const g = [...(navigator.getGamepads?.() || [])].find(g => g?.connected && g.mapping == 'standard'); if (!g) { pad.x = pad.y = 0; pad.grab = pad.help = false; pad.b = []; return; }
  const dz = v => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84, on = g.buttons.map(b => b.pressed || b.value > .4), hit = i => on[i] && !pad.b[i]; pad.x = dz(g.axes[0]); pad.y = -dz(g.axes[1]); pad.grab = [4, 5, 6, 7].some(i => on[i]); pad.help = !!on[2];
  if (mode == 'play') { const lx = dz(g.axes[2]), ly = dz(g.axes[3]); if (lx || ly) look(lx * Math.abs(lx), ly * Math.abs(ly), dt * 3.4); if (hit(0)) G.jumpBuf = .15; if (hit(3)) ping(); if (hit(1)) act(); if (hit(10)) sit(); if (hit(11)) cheer(); if (G.pick) { if (hit(14)) choose(0); else if (hit(15)) choose(1); } else [14, 12, 15, 13].forEach((b, i) => hit(b) && use(i)); if (hit(9)) showMenu('일시정지'); }
  else if (mode == 'menu' && (hit(9) || hit(0)) && !$('#play').disabled) $('#play').click(); pad.b = on; }

/* ---------- frame ---------- */
const rockM = new THREE.Group(); scene.add(rockM);
const fogC = new THREE.Color(ZONES[0].fog), skyC = new THREE.Color(ZONES[0].sky), tmp = new THREE.Color(), cp = { x: 0, y: 3, z: 12 }, v1 = new THREE.Vector3(), v2 = new THREE.Vector3(); let camD = 6, camK = 1;
let foot = 0;
const LESSON = [
  [() => isT ? '왼쪽 스틱으로 산을 향해 걸어 보세요' : 'WASD로 산을 향해 걸어 보세요', () => Math.hypot(G.x, G.z) < 80 || G.n],
  [() => isT ? '절벽 앞에서 잡기를 누른 채 스틱을 위로 미세요' : '절벽 앞에서 Shift나 왼쪽 클릭을 누른 채 W로 오르세요', () => G.n && G.y > 4],
  [() => '청록색 등불이 쉴 곳을 알려 줍니다. 가장 가까운 등불까지 올라가세요', () => G.ground && level.trail.some(t => Math.hypot(t.x - G.x, t.y - G.y, t.z - G.z) < 2.5)],
  [() => '평평한 곳에 가만히 서면 빛이 다시 찹니다', () => G.ground && G.sta > G.oil - 2]]; let lesson = ls('emberwick-lesson') ? 9 : 0;
function teach() { if (room || mode != 'play' || lesson >= LESSON.length) return; if (LESSON[lesson][1]()) { if (++lesson == LESSON.length) { ls('emberwick-lesson', 1); say('준비됐습니다. 이제 정상까지!', 3); sfx('spark'); return; } } $('#hint').textContent = LESSON[lesson][0](); }
// rain and falling stars around the camera
const NR = 260, rainP = new Float32Array(NR * 6), rainS = Array.from({ length: NR }, () => [Math.random() * 28 - 14, Math.random() * 20, Math.random() * 28 - 14]), rainM = new THREE.LineBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0, fog: false }), rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(rainP, 3)), rainM); rain.frustumCulled = false; scene.add(rain); let mist = 0;
function skyFx(dt, T) {
  const w = mode == 'menu' ? 0 : G.sky, st = w == 3, on = w == 1 || st; rainM.opacity = lerp(rainM.opacity, on ? st ? .85 : .4 : 0, 1 - Math.exp(-dt * 2)); rain.visible = rainM.opacity > .02; if (on) rainM.color.set(st ? 0xffe9a0 : 0xcfe6ff);
  if (rain.visible) { const sp = st ? 9 : 24, len = st ? .9 : .55, c = cam.position; rainS.forEach(([x, y, z], i) => { const q = i * 6, far = st ? 2.2 : 1, yy = c.y + 10 - (y + T * sp) % 20, xx = c.x + x * far, zz = c.z + z * far, hide = st && i % 4 || rock(xx, yy + 1, zz) < .4; rainP[q] = xx; rainP[q + 1] = yy; rainP[q + 2] = zz; rainP[q + 3] = xx + (st ? len * .7 : 0); rainP[q + 4] = yy + (hide ? 0 : len); rainP[q + 5] = zz; if (hide) rainP[q + 3] = xx; }); rain.geometry.attributes.position.needsUpdate = true; }
  mist = lerp(mist, w == 2 ? 1 : 0, 1 - Math.exp(-dt * .8)); scene.fog.near = lerp(35, 6, mist); scene.fog.far = lerp(330, 58, mist); level.trail.forEach(t => { t.f.material.opacity = .5 + .2 * Math.sin(T * 2.5 + t.y); t.f.material.fog = false; t.f.visible = Math.abs(t.y - G.y) < 45; });
}
// picture quality: drops by itself when the frame rate does
const Q = ['자동', '높음', '낮음']; let qMode = clamp(+ls('emberwick-q') || 0, 0, 2), qLv = 0, slow = 0, frames = 0;
let dyn = 1, calm = 0, wait = 6; const ratio = () => ren.setPixelRatio(Math.max(.5, Math.min(devicePixelRatio, [isT ? 1.35 : 1.6, 1.1, .8][qLv]) * dyn));
function setQ(l) { qLv = l; dyn = 1; calm = 0; ratio(); ren.shadowMap.autoUpdate = l == 0 && !isT; ren.shadowMap.needsUpdate = true; sun.castShadow = l < 2; rockMat.u.det.value = l < 2 ? 1 : 0; size(); }
for (const [id, k] of [['#sSens', 'sens'], ['#sMus', 'music'], ['#sFx', 'fx']]) { $(id).value = SET[k]; $(id).oninput = e => { SET[k] = +e.target.value; applySet(true); }; }
for (const [id, k] of [['#sInv', 'inv'], ['#sTog', 'tog']]) { $(id).checked = SET[k]; $(id).onchange = e => { SET[k] = e.target.checked; applySet(true); }; } applySet();
function pickQ(i) { qMode = i; ls('emberwick-q', i); $('#q').textContent = '화질: ' + Q[i]; setQ(i == 2 ? 2 : 0); slow = frames = 0; }
// resolution follows the frame time in small steps; only when that is not enough does the detail level drop
function watchQ(ms) { if (qMode || document.hidden || mode != 'play' || ms > 400) return; slow += ms; if (++frames < 45) return; const avg = slow / frames; slow = frames = 0;
  if (avg > 23) { calm = 0; if (dyn > .72) { if (dyn < 1) wait = Math.min(60, wait * 2); dyn = Math.max(.7, dyn * (avg > 34 ? .78 : .88)); ratio(); size(); } else if (qLv < 2) setQ(qLv + 1); }
  else if (avg < 18 && dyn < 1 && ++calm >= wait) { calm = 0; dyn = Math.min(1, dyn * 1.1); ratio(); size(); } }
// photo: one clean frame with a caption, shared on phones and saved elsewhere
let shooting = false;
async function photo() { if (shooting || mode != 'play') return; shooting = true; const pr = ren.getPixelRatio(); try { ren.setPixelRatio(Math.min(2, 1600 / innerWidth)); size(); ren.render(scene, cam); const a = ren.domElement, c = document.createElement('canvas'), g = c.getContext('2d'), k = c.width = a.width; c.height = a.height; g.drawImage(a, 0, 0); const f = Math.max(15, Math.min(k, c.height) * .035), h = f * 3.4, sh = g.createLinearGradient(0, c.height - h, 0, c.height); sh.addColorStop(0, '#0d182600'); sh.addColorStop(1, '#0d1826d0'); g.fillStyle = sh; g.fillRect(0, c.height - h, k, h); g.fillStyle = '#ffcf8a'; g.font = `800 ${f * 1.15}px sans-serif`; g.fillText('EMBERWICK', f, c.height - f); g.fillStyle = '#f4ecdc'; g.font = `600 ${f * .8}px sans-serif`; g.textAlign = 'right'; g.fillText(`${ZONES[zoneOf(G.y)].n} · ${Math.max(0, Math.round(G.y))}m · ${fmt(G.t)}`, k - f, c.height - f);
    ren.setPixelRatio(pr); size(); sfx('get'); $('#flash').classList.remove('go'); void $('#flash').offsetWidth; $('#flash').classList.add('go');
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .9)), file = new File([b], `emberwick-${Math.round(G.y)}m.jpg`, { type: 'image/jpeg' }); if (isT && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name == 'AbortError') return; } }
    const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = file.name; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000); say('사진을 저장했습니다', 1.8); } catch { say('사진을 찍지 못했습니다', 1.8); } finally { if (ren.getPixelRatio() != pr) { ren.setPixelRatio(pr); size(); } shooting = false; } }
$('#shotB').onclick = photo;
function effects(dt, T) {
  moth.visible = !!G.moth && mode != 'menu'; if (moth.visible) { const m = G.moth; moth.position.set(m.x, m.y, m.z); moth.rotation.y = Math.atan2(G.x - m.x || Math.sin(G.face), G.z - m.z || Math.cos(G.face)); const f = Math.sin(T * (m.on ? 34 : 17)) * .85; wings[0].rotation.z = f; wings[1].rotation.z = -f; }
  ambience(); const f = Math.floor(G.walk / Math.PI); if (f != foot) { foot = f; if (mode == 'play' && G.ground && !G.n) { sfx('step'); if (G.ground) puff(G.x, G.y + .05, G.z, 1, 0xd8cbb8, .6); } }
  puffs.forEach(m => { if (m.life > 0) { m.life -= dt * 1.7; m.position.addScaledVector(m.v, dt); m.scale.setScalar(.3 + (1 - m.life) * .6); m.material.opacity = Math.max(0, m.life) * .5; } });
  crumbs.forEach(c => { const s = c.st; c.mesh.visible = s < 3; c.mesh.position.y = c.top - (s > 1.5 ? (s - 1.5) ** 2 * 9 : 0); c.mesh.rotation.y = c.a + (s > 0 && s < 1.5 ? Math.sin(T * 60) * .025 : 0); });
  drafts.forEach(d => d.m.forEach(q => { const u = (T * .3 + q.ph) % 1; q.position.y = d.y0 - 3 + u * d.h; q.scale.setScalar(Math.sin(u * Math.PI)); }));
  hat.visible = G.hat; hat.rotation.z = Math.sin(T * 2.4) * .06; clouds.rotation.y = T * .004;
  farM.color.copy(fogC).lerp(skyC, .28); clouds.children.forEach(c => { if (c.isSprite) c.material.color.copy(fogC).lerp(white, .45); }); if (clouds.cm) clouds.cm.color.copy(fogC).lerp(white, .5);
  level.chunks.forEach(c => c.visible = c.userData.name == 'tuft' ? qLv < 2 && Math.abs(c.userData.y - G.y) < 26 && c.boundingSphere.center.distanceTo(hero.position) < 34 + c.boundingSphere.radius : Math.abs(c.userData.y - G.y) < (qLv == 2 ? 45 : isT ? 60 : 105) || c.userData.y < 13 && G.y < 130); level.torches.forEach(f => { f.material.opacity = .42 + .1 * Math.sin(T * 11 + f.torch) * Math.sin(T * 6.3 + f.torch); });
  ghost.visible = false; if (ghostRun && mode == 'play') { const u = G.t * 5, i = Math.floor(u) * 3, p = ghostRun.p; if (i + 5 < p.length) { const k = u % 1; ghost.visible = true; world(lerp(p[i], p[i + 3], k), lerp(p[i + 1], p[i + 4], k), lerp(p[i + 2], p[i + 5], k), ghost.position); } }
  shake = Math.max(0, shake - dt);
}
let hudT = 0, cullT = 0;
let odd = false;
function render(dt, T) {
  effects(dt, T); coopFrame(dt, T); drawRopes(); wispFrame(dt, T); starFrame(T); birdFrame(dt, T); if (G.fx == 4 && mode == 'play') cam.up.set(Math.sin(T * 1.1) * .16, 1, 0); else cam.up.set(0, 1, 0); teach(); skyFx(dt, T);
  document.body.classList.toggle('co', !!room && running); const menu = mode == 'menu', z = zoneOf(G.y), k = 1 - Math.exp(-dt * 1.2);
  fogC.lerp(tmp.set(ZONES[z].fog), k); skyC.lerp(tmp.set(ZONES[z].sky), k); scene.fog.color.copy(fogC); sky.material.uniforms.a.value.copy(fogC); sky.material.uniforms.b.value.copy(skyC); { const a = Math.atan2(G.x, G.z) + .55; sky.material.uniforms.sd.value.set(Math.sin(a) * 19, 21, Math.cos(a) * 19).normalize(); } sky.material.uniforms.s.value = clamp((G.y - 90) / 100, 0, 1);
  hemi.intensity = lerp(hemi.intensity, [1.7, 1.6, 1.9, 1.7][z], k);
  // hero pose
  world(G.x, G.y, G.z, hero.position); hero.rotation.y = G.face; const cl = !!G.n || !!G.mv, sw = Math.sin(G.walk), mv = Math.hypot(G.vx, G.vz) > .6;
  const land = G.landed; G.landed = 0; if (rig) carriage(body, rig, { climb: !!G.n, n: G.n, move: mv, air: !G.ground && !cl, hat: G.hat, vy: G.vy, tumble: G.tumble, land }, dt);
  if (rig) pose(rig, hero, menu && !paused ? { walk: 0 } : { at: G.n && [G.x, G.y, G.z], tired: clamp(1 - G.sta / 22, 0, 1), mine: mode == 'play', tumble: G.tumble, vy: G.vy, climb: cl, air: !G.ground && !cl, move: mv, hat: G.hat, down: G.down > 0, sit: G.sit, cheer: G.cheer > 0, win: mode == 'win', help: G.helping > 0, walk: G.walk }, dt);
  const e = G.sta / 100, fl = .92 + .08 * Math.sin(T * 13) * Math.sin(T * 7); if (lampM) lampM.emissiveIntensity = (.1 + e * 1.1) * fl; halo.material.opacity = (.08 + e * .5) * fl; lamp.intensity = (2 + e * 5) * fl; world(G.x + Math.sin(yaw) * 1.6, G.y + 1.5, G.z + Math.cos(yaw) * 1.6, lamp.position);
  // camera: when left alone it eases round behind the climber
  if ((lookT -= dt) < 0 && mode == 'play' && G.n && Math.hypot(G.n.x, G.n.z) > .5) { const a = Math.atan2(G.n.x, G.n.z) - yaw; yaw += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-dt * 1.4)); }
  const yy = menu ? .35 + Math.sin(T * .1) * .25 : yaw, pp = menu ? -.12 : pitch, dd = menu ? 8 : dist, ty = (G.sy = G.sy === null || Math.abs(G.sy - G.y) > 6 ? G.y : lerp(G.sy, G.y, 1 - Math.exp(-dt * (G.vy < -6 ? 22 : 9)))) + 1.15 + (G.n && !menu ? .35 : 0); cam.fov = lerp(cam.fov, baseFov + clamp(-G.vy - 6, 0, 16) * 1.1, 1 - Math.exp(-dt * 5)); cam.updateProjectionMatrix(); let fx, fy, fz;
  const cq = Math.cos(pp); fx = Math.sin(yy) * cq; fz = Math.cos(yy) * cq; fy = Math.sin(pp); let d = .5; for (; d < dd; d += .2) if (rock(G.x + fx * d, ty + fy * d, G.z + fz * d) < .28) break; d = Math.max(.6, d - .1);
  camD = d < camD ? d : lerp(camD, d, 1 - Math.exp(-dt * 5)); world(G.x + fx * camD, ty + fy * camD, G.z + fz * camD, v1); world(G.x, ty, G.z, v2); cam.position.copy(v1); if (shake) cam.position.add(v2.clone().setScalar(0).set(Math.sin(T * 71), Math.sin(T * 83), Math.sin(T * 67)).multiplyScalar(shake * .35)); cam.lookAt(v2); if (menu) { cam.setViewOffset(innerWidth, innerHeight, innerWidth > 800 ? -innerWidth * .2 : 0, 0, innerWidth, innerHeight); } else if (cam.view) cam.clearViewOffset();
  if ((cullT -= dt) < 0) { cullT = .3; const far = (o, d) => Math.hypot(o.x - G.x, o.y - G.y, o.z - G.z) < d, R = qLv == 2 ? .6 : 1; pickups.forEach(p => { if (!p.got) p.m.visible = far(p, 42 * R); }); fruits.forEach(f => { f.m.visible = !f.got && far(f, 38 * R); }); bells.forEach(b => b.m.visible = far(b, 75 * R)); level.torches.forEach(f => f.visible = far(f.position, 60 * R)); vents.forEach(v => v.g.parent && (v.g.visible = far(v, 60 * R))); drafts.forEach(d => d.m.forEach(q => q.visible = Math.hypot(d.x - G.x, d.z - G.z) < 60 * R)); }
  hero.visible = camD > 1; sky.position.copy(cam.position); lsP.position.copy(cam.position); lsL.position.copy(cam.position); { const o = clamp(.3 + (G.y - 40) / 130, .3, 1) * (1 - mist * .8); lsP.material.opacity = o * (.88 + .12 * Math.sin(T * 1.7)); lsL.material.opacity = o * .4; } 
  { const a = Math.atan2(G.x, G.z) + .55, q = 19; world(G.x + Math.sin(a) * q, G.y + 21, G.z + Math.cos(a) * q, sun.position); } world(G.x, G.y, G.z, sun.target.position);
  moving.forEach(m => m.mesh.position.y = m.y);
  pickups.forEach(p => { if (!p.got) { p.m.children[0].rotation.y = T * 1.5; p.m.position.y = p.y + Math.sin(T * 2 + p.x) * .1; } });
  camps.forEach(c => { const on = c.z <= G.camp; c.f.material.opacity = on ? .85 + .1 * Math.sin(T * 9 + c.x) : .2; c.f.scale.setScalar(on ? 3.2 : 1.6); });
  vents.forEach(v => { const s = v.s || 0, on = s > .76, w = s > .5 && !on; v.mat.opacity = on ? .95 : w ? .25 + .3 * Math.abs(Math.sin(T * 12)) : .1; v.g.material.opacity = on ? .9 : 0; });
  bells.forEach(b => { b.swing = Math.max(0, b.swing - dt * .8); b.sw.rotation.x = Math.sin(T * 7) * .22 * b.swing + (b.rung ? 0 : Math.sin(T * 1.3 + b.x) * .05); });
  rockM.visible = !!G.rock; if (G.rock) { world(G.rock.x, G.rock.y, G.rock.z, rockM.position); rockM.rotation.x = T * 5; }
  inkMesh.position.y = G.ink; inkM.uniforms.t.value = T; inkM.uniforms.f.value.copy(fogC); star.rotation.y = T * .2; if (mode == 'win') { starGlow.material.opacity = lerp(starGlow.material.opacity, 1, dt); starGlow.scale.setScalar(lerp(starGlow.scale.x, 70, dt)); pitch = lerp(pitch, .16, dt * 1.5); yaw = lerp(yaw, .3, dt); }
  const wx = G.wind * 9; for (let i = 0; i < NP; i++) { const q = i * 3; moteP[q] += dt * (Math.sin(T + i) * .3 + wx); moteP[q + 1] += dt * (z == 2 ? -.9 : .35); moteP[q + 2] += dt * Math.cos(T + i) * .3; for (let a = 0; a < 3; a++) { const c = cam.position.getComponent(a); let r = moteP[q + a] - c; if (Math.abs(r) > 15) moteP[q + a] = c + ((r + 15) % 30 + 30) % 30 - 15; } } motes.geometry.attributes.position.needsUpdate = true; motes.material.color.set([0xbff5e6, 0xffd08a, 0xffffff, 0xff7a3a][z]);
  // hud
  if (!menu && (hudT -= dt) < 0) { hudT = .1; $('#zone').textContent = ZONES[z].n; $('#alt').textContent = `${Math.max(0, Math.round(G.y))} / ${H}m`; $('#time').textContent = `${fmt(G.t)} · 불씨 ${G.sparks}/12${G.sky ? ' · ' + SKY[G.sky].n : ''}`; $('#oil').style.width = G.oil + '%'; $('#sta').style.width = G.sta + '%'; $('#sta').className = G.sta < 25 ? 'low' : ''; $('#boons').textContent = [...(room ? [] : [G.wisp ? '반디 ✦' : '반디 지침']), ...(G.fx ? [`${TASTE[G.fx][0]} ${Math.ceil(G.fxT)}초`] : []), ...G.boons.map(i => BOONS[i][0])].join(' · '); { const a = findAct(), b = $('#act'); b.hidden = !a; if (a) b.textContent = (isT ? '' : 'F  ') + a[1]; } $('#staT').textContent = '빛 ' + Math.ceil(G.sta); $('#oilT').textContent = '기름 ' + Math.ceil(G.oil); $('#railMe').style.bottom = clamp(G.y / H, 0, 1) * 97 + '%'; $('#railInk').style.height = clamp(G.ink / H, 0, 1) * 100 + '%'; document.querySelectorAll('#items button').forEach((b, i) => { b.lastElementChild.textContent = G.items[i]; b.classList.toggle('none', !G.items[i]); }); }
  $('#vig').style.opacity = menu ? 0 : Math.max(G.hurt * .9, G.sta < 20 ? .5 : 0, G.y - G.ink < 4 ? .7 : 0);
  if ((msgT -= dt) < 0) $('#msg').style.opacity = 0; if (!ren.shadowMap.autoUpdate) ren.shadowMap.needsUpdate = odd = !odd; ren.render(scene, cam);
}
let baseFov = 62; function size() { ren.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = baseFov = cam.aspect < 1 ? 74 : 62; cam.updateProjectionMatrix(); } addEventListener('resize', size); size();
let last = performance.now(), acc = 0; const DT = 1 / 90;
function loop(t) { watchQ(t - last); const dt = Math.min(.1, (t - last) / 1000); readPad(dt); last = t; const go = () => mode == 'play' || (mode == 'menu' && paused && room && running); if (go()) { acc += dt; while (acc >= DT && go()) { readInput(); step(DT); acc -= DT; } } render(dt, t / 1000); requestAnimationFrame(loop); }
document.querySelectorAll('#who button').forEach((b, i) => b.onclick = () => { ls('emberwick-who', i); pick(i); });
const pick = i => { document.querySelectorAll('#who button').forEach((b, k) => b.setAttribute('aria-pressed', k == i)); setTimeout(() => { if (!room?.open) return; if (room.host) roster(); else room.send({ k: 'me', name: myName(), who, c: tint, to: 0 }); }); return setHero(i).catch(() => say('캐릭터를 불러오지 못했습니다', 3)); };
$('#q').onclick = () => pickQ((qMode + 1) % 3); pickQ(qMode); $('#play').disabled = $('#rand').disabled = true; $('#play').textContent = '모델 불러오는 중…';
try {
  await Promise.all([loadProps(), pick(clamp(+ls('emberwick-who') || 0, 0, 3))]);
  dress(); backdrop(); rockM.add(propMesh('barrel_large', 1.4)); { const m = new THREE.Mesh(props.lantern_standing.geo, ghM); m.scale.setScalar(1.1); ghost.children[0].add(m); }
  build(daily); reset(); skyStars(); $('#play').disabled = $('#rand').disabled = false; showMenu(); requestAnimationFrame(loop);
} catch (e) { console.error(e); $('#play').textContent = '불러오지 못했습니다. 새로고침해 주세요'; }
// small hook for automated play-testing
window.__ember = { get level() { return level; }, get chests() { return chests; }, get fruits() { return fruits; }, get bells() { return bells; }, W, wisp, callWisp, get fallen() { return fallen; }, get birds() { return birds; }, birdPath, ride, dropStar, exportSky, importSky, get lit() { return lit; }, set lit(v) { lit = v; page = -1; skyStars(); }, streak, lsP, lsL, watchQ, photo, get rig() { return rig; }, get dyn() { return dyn; }, get temper() { return temper; }, temperOf, ring, ropes, taste, eat, act, SET, chart, get pad() { return pad; }, get snd() { return snd; }, get q() { return qLv; }, setQ, get tint() { return tint; }, get got() { return got; }, skyAt, get room() { return room; }, get pals() { return pals; }, get daily() { return daily; },  ren, setHero,  get G() { return G; }, get solids() { return solids; }, get camps() { return camps; }, field, normal, floorAt, roomy, surface, caves, get crumbs() { return crumbs; }, get drafts() { return drafts; }, get pickups() { return pickups; }, get mode() { return mode; }, start, showMenu, use, H, sim(n) { for (let i = 0; i < n && mode == 'play'; i++) { readInput(); step(DT); } }, view(y, p, d) { yaw = y; pitch = p; dist = d; } };
// installable, and playable offline after the first visit
if ('serviceWorker' in navigator && !/[?&]nosw/.test(location.search)) { const go = () => navigator.serviceWorker.register('./sw.js').catch(() => {}); document.readyState == 'complete' ? go() : addEventListener('load', go); }
let ask = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('#install').hidden = false; }); addEventListener('appinstalled', () => { ask = null; $('#install').hidden = true; });
$('#install').onclick = async () => { if (!ask) return; ask.prompt(); await ask.userChoice; ask = null; $('#install').hidden = true; };
if (document.documentElement.requestFullscreen && isT) { $('#full').hidden = false; $('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); }
