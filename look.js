// How EMBERWICK looks: surface texture, soft shadows, light through leaves and ice, rim light,
// mirrored water, drifting light shafts, bloom and a film curve. Everything is computed here; no image files.
import * as THREE from 'three';
const C = THREE.ShaderChunk, touch = matchMedia('(pointer: coarse)').matches;

/* ---------- one tiling texture baked at start: xy = bumps, z = roughness, w = height (cracks are low) ---------- */
export const grit = (() => {
  const n = 256, h = new Float32Array(n * n), r = new Float32Array(n * n), hs = (x, y, k) => { let v = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 974634777) | 0; v = Math.imul(v ^ v >>> 13, 1274126177); return ((v ^ v >>> 16) >>> 0) / 4294967295; };
  const vn = (x, y, p, k) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = hs(i % p, j % p, k), b = hs((i + 1) % p, j % p, k), c = hs(i % p, (j + 1) % p, k), d = hs((i + 1) % p, (j + 1) % p, k); return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v; };
  const cell = (x, y, p, k) => { let a = 9, b = 9; const i = Math.floor(x), j = Math.floor(y); for (let q = -1; q < 2; q++) for (let w = -1; w < 2; w++) { const X = (i + w + p) % p, Y = (j + q + p) % p, d = Math.hypot(i + w + hs(X, Y, k) - x, j + q + hs(X, Y, k + 7) - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; };
  for (let y = 0, q = 0; y < n; y++) for (let x = 0; x < n; x++, q++) { const u = x / n, v = y / n, f = vn(u * 6, v * 6, 6, 1) * .5 + vn(u * 14, v * 14, 14, 2) * .27 + vn(u * 34, v * 34, 34, 3) * .15 + vn(u * 80, v * 80, 80, 4) * .08, w = (vn(u * 8, v * 8, 8, 5) - .5) * .5, c = Math.min(1, cell(u * 5 + w + 5, v * 5 + w + 5, 5, 11) * 5), s = Math.min(1, cell(u * 13 + w + 13, v * 13 + w + 13, 13, 23) * 3.4);
    const mk = Math.max(0, Math.min(1, (vn(u * 4, v * 4, 4, 41) - .42) * 5)), ms = Math.max(0, Math.min(1, (vn(u * 7, v * 7, 7, 43) - .5) * 5)); h[q] = f * .86 + .16 - .2 * (1 - c) * mk - .1 * (1 - s) * ms; r[q] = Math.min(1, .35 + .75 * vn(u * 9, v * 9, 9, 31) + .2 * (1 - c)); }
  const d = new Uint8Array(n * n * 4), at = (x, y) => h[(y & n - 1) * n + (x & n - 1)]; for (let y = 0, q = 0; y < n; y++) for (let x = 0; x < n; x++, q++) { d[q * 4] = Math.max(0, Math.min(255, 128 + (at(x - 1, y) - at(x + 1, y)) * 900)); d[q * 4 + 1] = Math.max(0, Math.min(255, 128 + (at(x, y - 1) - at(x, y + 1)) * 900)); d[q * 4 + 2] = r[q] * 255; d[q * 4 + 3] = Math.min(1, h[q]) * 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; })();
// moving net of light under and beside the water
export const WEB = `float web1(vec2 p,float t){p+=.45*vec2(sin(p.y*1.3+t),cos(p.x*1.1-t*.8));p+=.32*sin(p.yx*2.3+vec2(1.7,-.6)*t);float a=abs(sin(p.x*1.4+sin(p.y*.9+t*.7)*1.2)),b=abs(sin(dot(p,vec2(-.7,1.21))+sin(p.x*1.1-t)*1.1)),c=abs(sin(dot(p,vec2(-.75,-1.15))+t*.5+sin(p.y*1.7+t*.6)*.9));return pow(1.-min(a,min(b,c)),5.);}
float web(vec2 p,float t){return web1(p,t)*.55+web1(p*1.7+3.1,t*1.25)*.3+web1(p,t)*web1(p*.8-1.7,-t*.9)*1.6;}`;

/* ---------- every lambert surface: sheen, light passing through, bright edges ---------- */
C.lights_lambert_pars_fragment = 'float eRough=.7,eThin=0.,eRim=1.;vec3 eSky=vec3(0.);\n' + C.lights_lambert_pars_fragment;
C.opaque_fragment = `
#if defined( LAMBERT ) && NUM_DIR_LIGHTS > 0
{ vec3 eV=normalize(vViewPosition),eL=directionalLights[0].direction,eS=directionalLights[0].color,eD=directLight.color;float nv=saturate(dot(normal,eV)),nl=saturate(dot(normal,eL));
  float leaf=saturate((diffuseColor.g-max(diffuseColor.r,diffuseColor.b))*4.),thin=max(eThin,leaf*.75);
  if(thin>.01)outgoingLight+=diffuseColor.rgb*(eS*.35+eD*.65)*thin*(pow(saturate(dot(eV,-normalize(eL+normal*.35))),3.)*.55+.09*saturate(.6-dot(normal,eL)));
  vec3 hv=normalize(eL+eV);float a2=max(.0025,eRough*eRough*eRough*eRough),nh=saturate(dot(normal,hv)),q=nh*nh*(a2-1.)+1.,F=.04+.96*pow(1.-saturate(dot(hv,eV)),5.);
  outgoingLight+=eD*min(6.,a2/(PI*q*q)*.25)*F*nl;outgoingLight+=eSky*(.04+.96*pow(1.-nv,5.))*(1.-eRough);
  outgoingLight+=eS*(.35+.65*saturate(dot(normal,eL)*.5+.5))*pow(1.-nv,3.5)*.17*eRim; }
#endif
` + C.opaque_fragment;

/* ---------- shadows: sharp where things touch, softer with distance ---------- */
{ const N = touch ? 8 : 14, a = '#if defined( SHADOWMAP_TYPE_PCF )'; if (C.shadowmap_pars_fragment.includes(a)) C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(a, `#if defined( SHADOWMAP_TYPE_PCF_SOFT )
  float rot=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),zb=0.,nb=0.;
  for(int i=0;i<6;i++){float r=sqrt((float(i)+.5)/6.)*.0045,b=float(i)*2.4+rot;float d=unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+vec2(cos(b),sin(b))*r));if(d<shadowCoord.z-r*.8){zb+=d;nb+=1.;}}
  if(nb>.5){float w=clamp((shadowCoord.z-zb/nb)*.11,.0007,.0062);shadow=0.;for(int i=0;i<${N};i++){float r=sqrt((float(i)+.5)/${N}.)*w,b=float(i)*2.4+rot;shadow+=texture2DCompare(shadowMap,shadowCoord.xy+vec2(cos(b),sin(b))*r,shadowCoord.z-r*.8);}shadow/=${N}.;}
#elif defined( SHADOWMAP_TYPE_PCF )`); }

/* ---------- water ---------- */
export function waterMaterial(sky) {
  return new THREE.ShaderMaterial({ transparent: true, uniforms: { t: { value: 0 }, f: { value: new THREE.Color() }, a: sky.a, b: sky.b, sd: sky.sd, sun: { value: 1 }, grit: { value: grit }, mir: { value: null }, on: { value: 0 }, mm: { value: new THREE.Matrix4() } },
    vertexShader: 'uniform float t;uniform mat4 mm;varying vec3 w;varying vec4 m;void main(){vec4 q=modelMatrix*vec4(position,1.);m=mm*q;q.y+=sin(q.x*.35+t)*.3+cos(q.z*.4+t*1.3)*.3;w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: `uniform float t,on,sun;uniform vec3 f,a,b,sd;uniform sampler2D grit,mir;varying vec3 w;varying vec4 m;${WEB}
      void main(){vec3 V=cameraPosition-w;float d=length(V);V/=d;float near=1./(1.+d*.03);
      vec2 g=(texture2D(grit,w.xz*.045+t*.012).xy+texture2D(grit,w.zx*.03-t*.009).xy-1.004)*.55;g+=vec2(-.35*.3*cos(w.x*.35+t),.4*.3*sin(w.z*.4+t*1.3))*.6;vec3 n=normalize(vec3(g.x*near,1.,g.y*near));
      float nv=max(dot(n,V),0.),F=.06+.94*pow(1.-nv,4.);vec3 r=reflect(-V,n);r.y=abs(r.y);
      vec3 sky=mix(a,b,smoothstep(-.05,.65,r.y));if(on>.5){vec2 u=m.xy/m.w+n.xz*.11;sky=texture2D(mir,clamp(u,.002,.998)).rgb;}
      float ripple=sin(w.x*.8+sin(w.z*.6+t))*sin(w.z*.7-t*.6);vec3 c=mix(vec3(.006,.006,.026),vec3(.035,.025,.10),smoothstep(.2,.95,ripple));
      c+=vec3(.05,.10,.15)*web(w.xz*.55,t*.8)*sun*(1.-F)*smoothstep(90.,10.,d);c=mix(c,sky,F*.85);
      float s=max(dot(r,sd),0.);c+=vec3(1.,.78,.5)*sun*(min(5.,pow(s,420.)*9.)+pow(s,40.)*.22);
      gl_FragColor=vec4(mix(c,f,smoothstep(60.,400.,d)),.97);
      #include <colorspace_fragment>
      }` }); }

/* ---------- the picture ---------- */
const fsG = new THREE.BufferGeometry(); fsG.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); fsG.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const quad = (u, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader, ...o });
const val = v => ({ value: v });
export class Look {
  constructor(ren, scene, cam, sun, tones, hidden) {
    Object.assign(this, { ren, scene, cam, sun, tones, hidden, level: 0, w: 0, h: 0, tick: 0, can: !!ren.getContext().getExtension('EXT_color_buffer_float') });
    this.fs = new THREE.Mesh(fsG); this.fs.frustumCulled = false; this.o = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const S = touch ? 7 : 14;
    this.bright = quad({ s: val(null), px: val(new THREE.Vector2()) }, 'uniform sampler2D s;uniform vec2 px;varying vec2 v;void main(){vec3 c=vec3(0.);float w=0.;for(int i=0;i<4;i++){vec3 q=min(texture2D(s,v+px*vec2(i<2?-.5:.5,(i==0||i==2)?-.5:.5)).rgb,vec3(12.));float l=max(q.r,max(q.g,q.b)),k=1./(1.+l);c+=q*max(0.,l-1.15)/max(l,.001)*k;w+=k;}gl_FragColor=vec4(c/w,1.);}');
    this.down = quad({ s: val(null), px: val(new THREE.Vector2()) }, 'uniform sampler2D s;uniform vec2 px;varying vec2 v;void main(){vec3 c=texture2D(s,v).rgb*4.;for(int i=0;i<4;i++)c+=texture2D(s,v+px*vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)).rgb;gl_FragColor=vec4(c/8.,1.);}');
    this.up = quad({ s: val(null), px: val(new THREE.Vector2()) }, 'uniform sampler2D s;uniform vec2 px;varying vec2 v;void main(){vec3 c=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.7854;c+=texture2D(s,v+px*vec2(cos(a),sin(a))*1.4).rgb;}gl_FragColor=vec4(c/8.*.85,1.);}', { blending: THREE.AdditiveBlending, transparent: true });
    // half size: rgb = light caught by the mist, a = shade in corners
    this.air = quad({ d: val(null), ip: val(new THREE.Matrix4()), cw: val(new THREE.Matrix4()), pr: val(new THREE.Vector2()), sd: val(new THREE.Vector3()), sc: val(new THREE.Color()), fc: val(new THREE.Color()), sm: val(null), sx: val(new THREE.Matrix4()), has: val(0), wl: val(0), t: val(0) }, `
      #include <packing>
      uniform sampler2D d,sm;uniform mat4 ip,cw,sx;uniform vec2 pr;uniform vec3 sd,sc,fc;uniform float has,wl,t;varying vec2 v;
      vec3 at(vec2 u){vec2 z=vec2(textureSize(d,0));u=(clamp(floor(u*z),vec2(0.),z-1.)+.5)/z;vec4 q=ip*vec4(vec3(u,texture2D(d,u).x)*2.-1.,1.);return q.xyz/q.w;}
      float lit(vec3 p){if(has<.5)return 1.;vec3 q=(sx*vec4(p,1.)).xyz;if(min(q.x,q.y)<0.||max(q.x,q.y)>1.||q.z>1.)return .75;return step(q.z-.004,unpackRGBAToDepth(texture2D(sm,q.xy)));}
      void main(){vec3 P=at(v);float L=length(P),ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),ao=1.;
        if(L>1.1&&L<75.){vec3 X=dFdx(P),Y=dFdy(P),N=normalize(cross(X,Y));if(dot(N,P)>0.)N=-N;vec2 R=min(vec2(.09),pr*.42/-P.z);float o=0.;for(int i=0;i<${touch ? 6 : 10};i++){float a=float(i)*2.4+ig*6.2832,r=sqrt((float(i)+.6)/${touch ? 6 : 10}.);vec3 D=at(v+vec2(cos(a),sin(a))*r*R)-P;o+=max(0.,dot(D,N)-.02-L*.0015)/(dot(D,D)+.08);}ao=clamp(1.-o/${touch ? 6 : 10}.*.95,.25,1.);ao=mix(ao,1.,smoothstep(35.,75.,L));}
        vec3 dir=normalize(mat3(cw)*P),o=cw[3].xyz;float M=min(L,72.),ds=M/${S}.,sun=0.,amb=0.,tr=1.;
        for(int i=0;i<${S};i++){vec3 p=o+dir*ds*(float(i)+ig);float h=max(p.y-wl,0.),wisp=.5+.5*sin(p.x*.13+t*.21+sin(p.z*.17-t*.16)*1.6)*sin(p.z*.11+p.y*.23+t*.13);float den=.0012+.0035*wisp+.02*exp(-h*.22)*(.3+wisp);sun+=den*ds*tr*lit(p);amb+=den*ds*tr;tr*=exp(-den*ds);}
        float c=max(dot(dir,sd),0.);gl_FragColor=vec4(sc*mix(vec3(1.),fc*2.6,.6)*sun*(.012+.07*pow(c,3.)+.75*pow(c,14.))+fc*amb*.55,ao);}`);
    this.film = quad({ s: val(null), g: val(null), m: val(null), px: val(new THREE.Vector2()) }, `uniform sampler2D s,g,m;uniform vec2 px;varying vec2 v;
      void main(){vec3 c=texture2D(s,v).rgb;vec4 a=vec4(0.);for(int i=0;i<9;i++)a+=texture2D(m,v+px*vec2(float(i%3)-1.,float(i/3)-1.)*1.15);a/=9.;float l=dot(c,vec3(.3,.6,.1));c=c*mix(a.a,1.,smoothstep(.9,2.,l))+a.rgb;c+=texture2D(g,v).rgb*.55;l=dot(c,vec3(.3,.6,.1));c=max(vec3(0.),mix(vec3(l),c,1.14));gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;}`);
    this.mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); this.vc = new THREE.PerspectiveCamera(); this.plane = new THREE.Plane(); this.size2 = new THREE.Vector2();
  }
  resize(w, h) { this.w = w; this.h = h; this.main?.depthTexture.dispose(); this.main?.dispose(); this.mist?.dispose(); this.gl?.forEach(r => r.dispose()); const rt = (a, b, o) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = rt(w, h, { samples: this.level > 1 ? 4 : 2, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.mist = rt(w / 2, h / 2); this.gl = [2, 4, 8, 16, 32].map(k => rt(w / k, h / k)); this.mirror.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); }
  set(level) { if (!this.can) level = 0; if (level != this.level) { this.level = level; this.w = 0; } }
  blit(m, to) { this.fs.material = m; this.ren.setRenderTarget(to); this.ren.render(this.fs, this.o); }
  reflect(water, y) { const u = water.material.uniforms, on = this.level > 1 && this.cam.position.y > y + .4 && this.cam.position.y - y < 70; u.on.value = on ? 1 : 0; if (!on || this.tick % 2) return; const { cam, vc, ren, scene } = this; cam.updateMatrixWorld();
    // the same view from below the surface
    const e = cam.matrixWorld.elements, p = v => new THREE.Vector3(v.x, 2 * y - v.y, v.z), pos = p(cam.position), dir = new THREE.Vector3(-e[8], e[9], -e[10]), up = new THREE.Vector3(e[4], -e[5], e[6]); vc.position.copy(pos); vc.up.copy(up); vc.lookAt(pos.clone().add(dir)); vc.near = cam.near; vc.far = cam.far; vc.updateMatrixWorld(); vc.projectionMatrix.copy(cam.projectionMatrix);
    u.mm.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
    const pl = this.plane.set(new THREE.Vector3(0, 1, 0), -(y - .25)).applyMatrix4(vc.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), m = vc.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + m[8]) / m[0], (Math.sign(c.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); c.multiplyScalar(2 / c.dot(q)); m[2] = c.x; m[6] = c.y; m[10] = c.z + 1; m[14] = c.w; vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
    const off = [water, ...this.hidden()].filter(o => o.visible), au = ren.shadowMap.autoUpdate, nu = ren.shadowMap.needsUpdate; off.forEach(o => o.visible = false); ren.shadowMap.autoUpdate = ren.shadowMap.needsUpdate = false; u.mir.value = null; ren.setRenderTarget(this.mirror); ren.render(scene, vc); ren.setRenderTarget(null); u.mir.value = this.mirror.texture; ren.shadowMap.autoUpdate = au; ren.shadowMap.needsUpdate = nu; off.forEach(o => o.visible = true); }
  // the film curve lifts mid tones, so sky and haze go in darker and come out as painted
  draw(water, y, T) { const keep = this.level ? this.tones.map(c => [c, c.clone()]) : []; keep.forEach(([c]) => { c.r = c.r ** 1.25 * .62; c.g = c.g ** 1.25 * .62; c.b = c.b ** 1.25 * .62; }); try { this.paint(water, y, T); } finally { keep.forEach(([c, o]) => c.copy(o)); } }
  paint(water, y, T) { const { ren, scene, cam, sun } = this; this.tick++; if (!this.level) { water.material.uniforms.on.value = 0; ren.setRenderTarget(null); return ren.render(scene, cam); }
    ren.getDrawingBufferSize(this.size2); if (this.size2.x != this.w || this.size2.y != this.h) this.resize(this.size2.x, this.size2.y); this.reflect(water, y);
    ren.setRenderTarget(this.main); ren.render(scene, cam); const { main, gl } = this, px = (m, r) => m.uniforms.px.value.set(1 / r.width, 1 / r.height), a = this.air.uniforms;
    a.d.value = main.depthTexture; a.ip.value.copy(cam.projectionMatrixInverse); a.cw.value.copy(cam.matrixWorld); a.pr.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]); a.sd.value.copy(sun.position).sub(sun.target.position).normalize(); a.sc.value.copy(sun.color).multiplyScalar(sun.intensity); a.fc.value.copy(scene.fog.color); a.has.value = sun.castShadow && sun.shadow.map ? 1 : 0; a.sm.value = sun.shadow.map?.texture || null; a.sx.value.copy(sun.shadow.matrix); a.wl.value = y; a.t.value = T; this.blit(this.air, this.mist);
    this.bright.uniforms.s.value = main.texture; px(this.bright, main); this.blit(this.bright, gl[0]); for (let i = 1; i < 5; i++) { this.down.uniforms.s.value = gl[i - 1].texture; px(this.down, gl[i - 1]); this.blit(this.down, gl[i]); }
    const ac = ren.autoClear; ren.autoClear = false; for (let i = 4; i; i--) { this.up.uniforms.s.value = gl[i].texture; px(this.up, gl[i]); this.blit(this.up, gl[i - 1]); } ren.autoClear = ac;
    const f = this.film.uniforms; f.s.value = main.texture; f.g.value = gl[0].texture; f.m.value = this.mist.texture; px(this.film, this.mist); this.blit(this.film, null); }
}
