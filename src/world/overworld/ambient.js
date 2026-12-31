// Everything alive but not interactive: butterflies, birds, petals, pollen, chimney smoke, lantern glow, cloth. All motion happens on the GPU, one draw call each.
import * as THREE from 'three';
import { rng } from '../../core/ctx.js';
import { U, stylize } from '../../gfx/materials.js';
import { haloTexture, flame } from '../../actors/field/parts.js';
const inst = (geo, n, attrs) => {
  const g = new THREE.InstancedBufferGeometry();
  g.index = geo.index;
  for (const k of ['position', 'normal']) if (geo.attributes[k]) g.setAttribute(k, geo.attributes[k]);
  for (const [k, [a, s]] of Object.entries(attrs))
    g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), s));
  g.instanceCount = n;
  return g;
};
const sm = (vertexShader, fragmentShader, o = {}) =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunDir: U.uSunDir, uSunColor: U.uSunColor, ...(o.uniforms ?? {}) },
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    ...o,
    uniforms: { uTime: U.uTime, uSunDir: U.uSunDir, uSunColor: U.uSunColor, ...(o.uniforms ?? {}) },
  });
const done = (g, m, order = 0) => {
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.userData.noCollide = true;
  o.renderOrder = order;
  return o;
};
const FADE = `float fade(vec3 w, float d){ return smoothstep(d, d * .75, distance(w, cameraPosition)); }`;

export function butterflies(spots, per = 6, seed = 4) {
  const R = rng(seed),
    home = [],
    col = [],
    pal = [0xfff3c4, 0xffb347, 0x7fd4ff, 0xff8fb0, 0xc9a0ff].map(c => new THREE.Color(c));
  for (const p of spots)
    for (let i = 0; i < per; i++) {
      home.push(p.x + R.range(-3, 3), p.y + R.range(0.7, 2), p.z + R.range(-3, 3), R() * 50);
      const c = R.pick(pal);
      col.push(c.r, c.g, c.b);
    }
  const n = home.length / 4;
  const geo = new THREE.BufferGeometry();
  const w = [
    0, 0, -0.12, 1, 0, -0.75, 0.95, 0, 0.1, 0, 0, -0.05, 0.95, 0, 0.1, 0.55, 0, 0.62, 0, 0, 0.1, 0, 0, -0.12, 0.55, 0,
    0.62,
  ];
  const L = [];
  for (const s of [1, -1]) for (let i = 0; i < w.length; i += 3) L.push(w[i] * s, w[i + 1], w[i + 2]);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
  return done(
    inst(geo, n, { aH: [home, 4], aC: [col, 3] }),
    sm(
      `attribute vec4 aH; attribute vec3 aC; uniform float uTime; varying vec3 vC; ${FADE} vec3 path(float t, float p){ return vec3(sin(t*.55+p)*2.4+sin(t*1.7+p*3.)*.4, sin(t*1.3+p*2.)*.45+sin(t*3.1+p)*.18, cos(t*.43+p*1.7)*2.4+cos(t*1.9+p)*.4); }
    void main(){ float t=uTime, p=aH.w; vec3 a=path(t,p), b=path(t+.05,p); vec2 d=normalize(b.xz-a.xz+1e-4); float f=sin(t*19.+p*7.)*1.05+.25; vec3 q=position; float s=sign(q.x); q=vec3(q.x*cos(f), abs(q.x)*sin(f), q.z)*.2; q.xz=vec2(q.x*d.y+q.z*d.x, -q.x*d.x+q.z*d.y); vec3 w=aH.xyz+a; q*=fade(w,48.); vC=aC*(.75+.35*abs(position.x)); gl_Position=projectionMatrix*viewMatrix*vec4(w+q,1.); }`,
      `varying vec3 vC; uniform vec3 uSunColor; void main(){ gl_FragColor=vec4(vC*(.35+.75*uSunColor),1.); }`,
    ),
  );
}
/** flocks: [{x,y,z,r,n}] wheeling slowly */
export function birds(flocks, seed = 8) {
  const R = rng(seed),
    a = [],
    b = [];
  for (const f of flocks)
    for (let i = 0; i < f.n; i++) {
      a.push(f.x, f.y + R.range(-2.5, 2.5), f.z, f.r * R.range(0.75, 1.2));
      b.push(R() * 1.2 + (f.ph ?? 0), R.range(0.85, 1.1) * (f.v ?? 0.22), R.range(0.8, 1.2) * (f.s ?? 1));
    }
  const geo = new THREE.BufferGeometry();
  const L = [];
  for (const s of [1, -1])
    L.push(
      0,
      0,
      0.5,
      0,
      0,
      -0.35,
      s * 0.75,
      0,
      0.02,
      s * 0.75,
      0,
      0.02,
      0,
      0,
      -0.35,
      s * 0.8,
      0,
      -0.3,
      s * 0.75,
      0,
      0.02,
      s * 0.8,
      0,
      -0.3,
      s * 1.75,
      0,
      -0.42,
    );
  L.push(0, 0, -0.3, 0.2, 0, -0.8, -0.2, 0, -0.8, 0.09, 0.02, 0.5, 0, 0.02, 0.85, -0.09, 0.02, 0.5);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
  return done(
    inst(geo, a.length / 4, { aA: [a, 4], aB: [b, 3] }),
    sm(
      `attribute vec4 aA; attribute vec3 aB; uniform float uTime; varying float vT;
    void main(){ float th=aB.x*6.283+uTime*aB.y; vec3 c=aA.xyz+vec3(cos(th)*aA.w, sin(uTime*.4+aB.x*9.)*1.4, sin(th)*aA.w); vec3 f=vec3(-sin(th),0.,cos(th))*sign(aB.y), r=vec3(cos(th),0.,sin(th)); float g=smoothstep(-.2,.5,sin(uTime*.7+aB.x*20.)); float fl=sin(uTime*9.+aB.x*31.)*.75*g+.12; vec3 q=position*aB.z; float ax=abs(q.x); q.y+=ax*sin(fl)+max(0.,ax-.75)*-sin(fl)*.55; q.x*=mix(1.,cos(fl),.7); vec3 up=normalize(vec3(0.,1.,0.)-r*.45), rr=normalize(cross(f,up)); vec3 w=c+f*q.z+up*q.y-rr*q.x; vT=smoothstep(.6,1.7,ax); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      `varying float vT; uniform vec3 uSunColor; void main(){ gl_FragColor=vec4(mix(vec3(.95,.97,1.),vec3(.2,.25,.38),vT)*(.4+.6*uSunColor),1.); }`,
    ),
  );
}
/** petals drifting inside boxes [{x,y,z,r,h,n}] */
export function petals(zones, seed = 3) {
  const R = rng(seed),
    a = [],
    b = [];
  for (const z of zones)
    for (let i = 0; i < z.n; i++) {
      const t = R() * 6.283,
        d = Math.sqrt(R()) * z.r;
      a.push(z.x + Math.cos(t) * d, z.y, z.z + Math.sin(t) * d, R());
      b.push(z.h, R.range(0.7, 1.3), R());
    }
  const g = new THREE.CircleGeometry(0.11, 5);
  g.scale(1, 0.62, 1);
  return done(
    inst(g, a.length / 4, { aA: [a, 4], aB: [b, 3] }),
    sm(
      `attribute vec4 aA; attribute vec3 aB; uniform float uTime; varying float vS; varying float vC; ${FADE} void main(){ float l=fract(uTime*.045*aB.y+aA.w); float t=uTime*aB.y+aB.z*60.; vec3 w=aA.xyz+vec3(l*5.+sin(t*.9)*.8, aB.x*(1.-l), l*6.+cos(t*.7)*.8); float ca=cos(t*2.3), sa=sin(t*2.3), cb=cos(t*1.6), sb=sin(t*1.6); vec3 q=position; q.yz=mat2(ca,sa,-sa,ca)*q.yz; q.xz=mat2(cb,sb,-sb,cb)*q.xz; q*=smoothstep(0.,.06,l)*smoothstep(1.,.94,l)*fade(w,70.); vS=.72+.28*abs(ca); vC=aB.z; gl_Position=projectionMatrix*viewMatrix*vec4(w+q,1.); }`,
      `varying float vS, vC; uniform vec3 uSunColor; void main(){ gl_FragColor=vec4(mix(vec3(1.,.55,.68),vec3(1.,.86,.9),vC)*vS*(.45+.7*uSunColor),1.); }`,
    ),
  );
}
/** puffy stylised chimney smoke */
export function smoke(points, per = 13, seed = 6) {
  const R = rng(seed),
    a = [],
    b = [];
  for (const p of points)
    for (let i = 0; i < per; i++) {
      a.push(p.x, p.y, p.z, (i + R() * 0.5) / per);
      b.push(R(), R.range(0.8, 1.2), p.s ?? 1);
    }
  const g = new THREE.IcosahedronGeometry(1, 2);
  return done(
    inst(g, a.length / 4, { aA: [a, 4], aB: [b, 3] }),
    sm(
      `attribute vec4 aA; attribute vec3 aB; uniform float uTime; varying vec3 vN; varying float vL; ${FADE} void main(){ float l=fract(uTime*.085+aA.w); vec3 w=aA.xyz+vec3(l*l*3.4+sin(uTime*.6+aB.x*20.)*.25*l, l*5.2*aB.y, l*l*3.+cos(uTime*.5+aB.x*30.)*.25*l)*aB.z; float s=(.13+.44*sqrt(l))*smoothstep(1.,.5,l)*aB.y*aB.z*fade(w,130.); vN=normal; vL=l; gl_Position=projectionMatrix*viewMatrix*vec4(w+position*s*(1.+.12*sin(position.x*5.+aB.x*40.)),1.); }`,
      `varying vec3 vN; varying float vL; uniform vec3 uSunDir,uSunColor; void main(){ float d=dot(normalize(vN),uSunDir)*.5+.5; vec3 c=mix(vec3(.55,.6,.78),vec3(1.,.97,.92),smoothstep(.25,.8,d)); gl_FragColor=vec4(c*(.5+.5*uSunColor)*mix(.78,1.,vL),1.); }`,
      { side: THREE.FrontSide },
    ),
  );
}
/** pollen and dust in the sunlight, wrapped around the camera */
export function motes(n = 160, seed = 12) {
  const R = rng(seed),
    p = [];
  for (let i = 0; i < n * 3; i++) p.push(R() * 30);
  const s = Array.from({ length: n }, () => R());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 1));
  const m = sm(
    `attribute float aS; uniform float uTime; varying float vA; void main(){ vec3 p=position+vec3(uTime*.35,sin(uTime*.4+aS*20.)*.6+uTime*.06,uTime*.42)*(.6+aS*.8); vec3 c=cameraPosition; vec3 q=mod(p-c,30.)-15.; vec4 v=viewMatrix*vec4(q+c,1.); float d=length(q); vA=smoothstep(15.,9.,d)*smoothstep(1.2,3.,d)*(.45+.55*sin(uTime*(1.+aS)+aS*40.)); gl_PointSize=(1.4+2.6*aS)*projectionMatrix[1][1]*14./max(1.,-v.z); gl_Position=projectionMatrix*v; }`,
    `uniform vec3 uSunColor; varying float vA; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.05,d)*vA*.5; if(a<.01) discard; gl_FragColor=vec4(vec3(1.,.93,.68)*uSunColor*a,a); }`,
    { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending },
  );
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.userData.noCollide = true;
  o.renderOrder = 5;
  return o;
}
/** soft halo at every lantern, crystal and fire: one Points draw */
export function glows(list) {
  if (!list.length) return new THREE.Group();
  const p = [],
    c = [],
    s = [],
    C = new THREE.Color();
  for (const q of list) {
    p.push(q.pos.x, q.pos.y, q.pos.z);
    C.set(q.color ?? 0xffb347);
    c.push(C.r, C.g, C.b);
    s.push(q.size ?? 1.6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 1));
  const o = new THREE.Points(
    g,
    sm(
      `attribute vec3 aC; attribute float aS; uniform float uTime; varying vec3 vC; void main(){ vec4 v=viewMatrix*vec4(position,1.); v.z+=.45; float f=.86+.14*sin(uTime*3.+position.x*9.+position.z*4.); vC=aC*f*smoothstep(110.,60.,-v.z); gl_PointSize=min(256.,aS*projectionMatrix[1][1]*float(${'720'})*.5/max(.6,-v.z)); gl_Position=projectionMatrix*v; }`,
      `uniform sampler2D uTex; varying vec3 vC; void main(){ float a=texture2D(uTex,gl_PointCoord).a; gl_FragColor=vec4(vC*a*a*.62,a); }`,
      {
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTex: { value: haloTexture() } },
      },
    ),
  );
  o.frustumCulled = false;
  o.userData.noCollide = true;
  o.renderOrder = 6;
  return o;
}
export function fire(pos, size = 1.3) {
  const f = flame(size);
  const o = f.isObject3D ? f : new THREE.Mesh(f.geometry, f.material);
  o.position.copy(pos);
  o.userData.noCollide = true;
  return o;
}
/** cloth: vertex colours plus 'aW' 0..1 freedom to move */
let clothMat;
export function cloth() {
  if (clothMat) return clothMat;
  clothMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  clothMat.onBeforeCompile = s => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader =
      'attribute float aW; uniform float uTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n { float k=dot(position.xz,vec2(.9,.7))+position.y*.35; transformed += normal*(sin(k*1.9-uTime*4.2)*.22+sin(k*3.7-uTime*6.8)*.08)*aW; }',
      );
  };
  clothMat.customProgramCacheKey = () => 'owcloth';
  stylize(clothMat, { kind: 'prop', kit: 'paint' });
  return clothMat;
}
