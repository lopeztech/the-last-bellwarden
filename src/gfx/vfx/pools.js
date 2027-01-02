// OWNER: vfx. The GPU side: five pooled meshes, one draw call each. Everything is stateless in the shader: a spawn writes one
// instance once, the vertex shader derives the whole flight from the clock. A birth in the future is a free delay.
import * as THREE from 'three';
import { SHAPE, paintAtlas, noiseTexture } from './atlas.js';
const TAU = Math.PI * 2;
export const SH = {
  uT: { value: 0 },
  uAtlas: { value: null },
  uNoise: { value: null },
  uAmb: { value: new THREE.Color(1, 1, 1) },
  uSun: { value: new THREE.Vector3(0.5, 0.8, 0.3) },
  uFogC: { value: new THREE.Color() },
  uFogP: { value: new THREE.Vector3(0, 1e6, 2e6) },
  uGain: { value: 1 },
  uAddK: { value: 1 },
};
export function initTextures() {
  if (!SH.uAtlas.value) {
    SH.uAtlas.value = paintAtlas();
    SH.uNoise.value = noiseTexture();
  }
}
/** pack an sRGB hex into one float attribute */
export const pk = h => h;

const VCOMMON = /* glsl */ `
precision highp float;
uniform float uT; uniform vec3 uFogP;
vec3 unp(float f){ vec3 c=vec3(floor(f/65536.),floor(mod(f,65536.)/256.),mod(f,256.))/255.; return c*c*(c*.305+.695); }
float h1(float n){ return fract(sin(n*91.345)*47453.5453); }
vec3 qrot(vec4 q, vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
float fogAt(float d){ float a=uFogP.x>0.?1.-exp(-uFogP.x*uFogP.x*d*d):smoothstep(uFogP.y,uFogP.z,d); return a; }
vec4 pulled(vec4 mv,float pull){ vec4 c=projectionMatrix*mv; float l=length(mv.xyz); vec4 p=projectionMatrix*vec4(mv.xyz*(1.-min(pull/l,.6)),1.); c.z=p.z/p.w*c.w; return c; }
`;
const FCOMMON = /* glsl */ `
precision highp float;
uniform float uT,uGain,uAddK; uniform sampler2D uAtlas,uNoise; uniform vec3 uAmb,uFogC,uSun;
float hot(float glow,float x){ return glow<=1.?glow:mix(1.+(glow-1.)*.12,glow,smoothstep(.5,.95,x)); }  // only the core over-exposes, the body keeps its colour
vec3 ramp(float x,vec3 c0,vec3 c1,vec3 c2){ return x<.5?mix(c2,c1,smoothstep(0.,.5,x)):mix(c1,c0,smoothstep(.5,.92,x)); }
`;
// final colour is written straight, tone mapped for the direct-to-screen path, then premultiplied (additive = alpha not written)
const OUT = /* glsl */ `
 add*=uAddK;                                                                   // in daylight pure additive washes out, so it keeps some body
 a*=smoothstep(1.5,4.5,1./gl_FragCoord.w);                                     // nothing fills the picture because the camera flies through it
 col=mix(col,uFogC*(1.-add),fog); if(a<.003) discard;
 gl_FragColor=vec4(col*uGain,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 gl_FragColor=vec4(gl_FragColor.rgb*a,a*(1.-add));
`;
const mat = (vertexShader, fragmentShader, extra = {}) =>
  new THREE.ShaderMaterial({
    uniforms: SH,
    vertexShader: VCOMMON + vertexShader,
    fragmentShader: FCOMMON + fragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    ...extra,
  });

/** ring buffer of instances in one interleaved buffer */
class Pool {
  constructor(name, base, vecs, cap, material, order, lifeAt) {
    this.name = name;
    this.cap = cap;
    this.stride = vecs * 4;
    this.lifeAt = lifeAt;
    this.a = new Float32Array(cap * this.stride);
    this.head = 0;
    this.dirty = 0;
    this.high = 1;
    this.o = 0;
    const geo = (this.geo = new THREE.InstancedBufferGeometry());
    geo.index = base.index;
    geo.setAttribute('position', base.attributes.position);
    for (const k of ['normal', 'shape']) if (base.attributes[k]) geo.setAttribute(k, base.attributes[k]);
    const ib = (this.ib = new THREE.InstancedInterleavedBuffer(this.a, this.stride, 1));
    ib.setUsage(THREE.DynamicDrawUsage);
    ib.onUpload(() => {
      this.dirty = 0;
      this.heldDirty = this.full = false;
    });
    for (let i = 0; i < vecs; i++) geo.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
    geo.instanceCount = 1;
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.name = 'vfx_' + name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.castShadow = this.mesh.receiveShadow = false;
    this.mesh.userData.noCollide = true;
    this.mesh.raycast = () => {};
    this.r0 = { start: 0, count: 0 };
    this.r1 = { start: 0, count: 0 };
    this.r2 = { start: 0, count: 0 };
    this.last = -1;
    this.res = 0;
    this.force = -1;
    this.held = [];
  }
  /** keep the first n slots for long-lived instances that their owner moves every frame */
  reserve(n) {
    this.res = n;
    this.held = new Array(n).fill(null);
    this.head = n;
    this.high = Math.max(1, n);
    return this;
  }
  /** claim the next slot; returns its float offset */
  next() {
    if (this.force >= 0) {
      this.o = this.force * this.stride;
      this.force = -1;
      this.heldDirty = true;
      return this.o;
    }
    const i = this.head;
    this.head = i + 1 >= this.cap ? this.res : i + 1;
    if (this.dirty < this.cap - this.res) this.dirty++;
    if (i + 1 > this.high) this.high = i + 1;
    this.o = i * this.stride;
    return this.o;
  }
  alive(until) {
    if (until > this.last && this.o >= this.res * this.stride) this.last = until;
  }
  #range(r, from, to) {
    r.start = from * this.stride;
    r.count = (to - from) * this.stride;
    this.ib.updateRanges.push(r);
    this.ib.needsUpdate = true;
  }
  flush(t) {
    const { ib, res, cap } = this;
    if (this.dirty || this.heldDirty || this.full) {
      ib.updateRanges.length = 0;
      if (this.full) this.#range(this.r0, 0, this.high);
      else {
        if (this.heldDirty) this.#range(this.r2, 0, res);
        if (this.dirty) {
          const end = this.head === res ? cap : this.head,
            from = end - this.dirty;
          if (from >= res) this.#range(this.r0, from, end);
          else {
            this.#range(this.r0, res, end);
            this.#range(this.r1, cap - (res - from), cap);
          }
        }
      }
    }
    if (t > this.last && !this.dirty) {
      this.head = res;
      this.high = Math.max(1, res);
    } // all dead: restart at the front so the drawn range stays short
    let n = this.high;
    if (n <= res) {
      const { a, stride, lifeAt, held } = this;
      while (n > 1 && !held[n - 1] && !(t - a[(n - 1) * stride + 3] < a[(n - 1) * stride + lifeAt])) n--;
    } // idle reserved slots are not worth drawing
    this.geo.instanceCount = n;
  }
  reset() {
    for (let i = 0; i < this.high; i++) this.a[i * this.stride + this.lifeAt] = 0;
    this.full = true;
    this.last = -1;
    this.head = this.res;
  }
}

// ================================================================ sprites
const SPRITE_V = /* glsl */ `
uniform float uPullK;
attribute vec4 i0,i1,i2,i3,i4,i5,i6,i7,i8;
varying vec2 vUv; varying vec2 vQ; varying float vFog,vH,vK; flat varying vec3 vC0,vC1,vC2; flat varying vec4 vA,vB;
vec3 fly(float t){
  float mode=floor(i5.w/8.+.01),k=i2.y,q=clamp(t/i1.w,0.,1.); float e=k>0.?(1.-exp(-k*t))/k:t; vec3 d=i1.xyz*e; d.y+=k>0.?i2.x/k*(t-e):.5*i2.x*t*t;
  float ph=i7.w*6.283; d+=i7.x*min(1.,t*2.5)*vec3(sin(i7.y*t+ph)-sin(ph)*.0,.35*sin(i7.y*1.7*t+ph*2.),cos(i7.y*.83*t+ph*1.3));
  vec3 p=i0.xyz+d;
  if(mode==1.){ float w=q*q*(1.6*q-.6*q*q); p=mix(p,i6.xyz,clamp(w,0.,1.)); }
  if(mode==2.){ vec3 r=p-i6.xyz; float a=i7.z*t,c=cos(a),s=sin(a); p=i6.xyz+vec3(r.x*c+r.z*s,r.y,r.z*c-r.x*s); }
  if(mode==0.&&i6.w>-900.) p.y=max(p.y,i6.w+.04);
  return p; }
void main(){
  float t=uT-i0.w,q=t/max(i1.w,1e-4); vUv=vec2(0.); vQ=vec2(0.); vFog=0.; vH=9.; vK=0.; vC0=vC1=vC2=vec3(0.); vA=vB=vec4(0.);
  if(i1.w<=0.||q<0.||q>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float orient=mod(i5.w,8.); vec3 p=fly(t); vec2 c=position.xy;
  float g=1.-pow(1.-q,i8.z); float s=mix(i2.z,i2.w,g); if(i8.w>0.) s*=smoothstep(0.,1.,(1.-q)/i8.w); float pop=i5.y>0.?min(1.,t/i5.y):1.; s*=mix(1.,pop,step(.5,fract(i8.y))); // fractional .5 marks scale-in
  float rot=i3.x+i3.y*t; float asp=abs(i3.z); vec2 qd=c/${SHAPE.toFixed(2)}; vec4 mv;
  if(orient==1.){ vec3 v0=(viewMatrix*vec4(p,1.)).xyz,v1=(viewMatrix*vec4(fly(max(0.,t-.02)),1.)).xyz; vec2 d=v0.xy-v1.xy; float l=length(d); vec2 u=l>1e-4?d/l:vec2(0.,1.); float sp=clamp(length(v0-v1)*2.2,.0,1.); vec2 o=qd*s*vec2(1.,mix(1.,asp,sp)); mv=vec4(v0,1.); mv.xy+=vec2(u.y,-u.x)*o.x+u*o.y; }
  else if(orient==2.||orient==3.){ vec3 n=orient==2.?normalize(i6.xyz):normalize(vec3(sin(rot+i7.w*17.),cos(rot*.7+i7.w*9.),sin(rot*1.3))); vec3 a=normalize(cross(n,abs(n.y)>.9?vec3(0.,0.,1.):vec3(0.,1.,0.))),b=cross(a,n); float cr=cos(rot),sr=sin(rot); if(orient==3.){cr=cos(i7.w*40.);sr=sin(i7.w*40.);} vec2 o=mat2(cr,sr,-sr,cr)*(qd*vec2(1.,asp))*s; mv=viewMatrix*vec4(p+a*o.x+b*o.y,1.); }
  else if(orient==4.){ mv=viewMatrix*vec4(p,1.); vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz; vec3 rt=normalize(cross(up,-mv.xyz)); mv.xyz+=rt*qd.x*s+up*qd.y*s*asp; }
  else { float cr=cos(rot),sr=sin(rot); vec2 o=mat2(cr,sr,-sr,cr)*(qd*vec2(1.,asp))*s; mv=viewMatrix*vec4(p,1.); mv.xy+=o; }
  if(i3.z<0.) c.x=-c.x;
  vec4 wp=vec4(0.); vH=9.; if(i6.w>-900.&&orient!=2.&&floor(i5.w/8.+.01)==0.){ vec3 rowY=vec3(viewMatrix[1][0],viewMatrix[1][1],viewMatrix[1][2]); vH=(dot(rowY,mv.xyz-(viewMatrix*vec4(p,1.)).xyz)+p.y-i6.w)/max(.05,s*.45); }
  gl_Position=pulled(mv,orient==2.?.12+uPullK:.15+s*.7); vFog=fogAt(length(mv.xyz));
  float id=i3.w; vec2 cell=vec2(mod(id,8.),7.-floor(id/8.)); vUv=(cell+.5+c*.49)/8.; vQ=c; vK=q;
  vC0=unp(i4.x); vC1=unp(i4.y); vC2=unp(i4.z);
  float a=i5.y>0.&&fract(i8.y)<.5?smoothstep(0.,1.,t/i5.y):1.; vA=vec4(i4.w,i5.x,i5.z,i8.x); vB=vec4(a,floor(i8.y),i7.w,s);
}`;
const SPRITE_F = /* glsl */ `
varying vec2 vUv; varying vec2 vQ; varying float vFog,vH,vK; flat varying vec3 vC0,vC1,vC2; flat varying vec4 vA,vB;
void main(){
  vec4 tx=texture2D(uAtlas,vUv); float m=tx.g,add=vA.y,fog=vFog,flags=vB.y;                 // flags: 1 lit, 2 fade instead of erode, 4 soft edge
  bool lit=mod(flags,2.)>=1.,fade=mod(flags,4.)>=2.,soft=flags>=4.;
  float e=clamp((vK-vA.z)/max(.001,1.-vA.z),0.,1.),a=vB.x;
  float n=mix(tx.b,texture2D(uNoise,vQ*.35+vB.z*7.).r,.5); float edge=.5; if(fade) a*=1.-e*e; else edge=mix(.5,1.08,e)+(n-.5)*min(1.,e*3.)*.55;
  float w=clamp(fwidth(m)*.75,.004,.2); float body=soft?smoothstep(edge-.32,edge+.3,m):smoothstep(edge-w,edge+w,m);
  float heat=clamp(tx.r*(1.-e*.45)+(m-edge)*.25,0.,1.); if(soft){ heat=mix(.42,heat,.38); body*=.72; } vec3 col=ramp(heat,vC0,vC1,vC2);
  if(!fade&&e>.02) col=mix(vC1*1.15,col,smoothstep(edge,edge+.1,m));                       // bright rim where it burns away
  if(lit) col*=uAmb;
  float halo=pow(clamp(m*2.,0.,1.),3.)*vA.w*(1.-e)*(1.-e)*(1.-body); float ga=a*smoothstep(-.05,.9,vH);
  float aa=(body+halo)*ga; col=(col*body*hot(vA.x,heat)+mix(vC2,vC1,.72)*halo*min(vA.x,1.2))/max(.001,body+halo); add=mix(1.,add,body/max(.001,body+halo)); a=aa;
  ${OUT}
}`;
export class Sprites extends Pool {
  constructor(name, cap, order, pull = 0) {
    const m = mat(SPRITE_V, SPRITE_F);
    m.uniforms = { ...SH, uPullK: { value: pull } };
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    super(name, g, 9, cap, m, order, 7);
    this.now = 0;
    this.delay = 0;
  }
  // fluent writer: all setters poke the current slot, so spawning allocates nothing
  s(spr) {
    const o = this.next(),
      a = this.a;
    a.fill(0, o, o + 36);
    a[o + 3] = this.now + this.delay;
    a[o + 7] = 0.5;
    a[o + 10] = a[o + 11] = 0.3;
    a[o + 14] = 1;
    a[o + 15] = spr;
    a[o + 16] = a[o + 17] = a[o + 18] = 0xffffff;
    a[o + 19] = 1;
    a[o + 22] = 0.5;
    a[o + 27] = -999;
    a[o + 31] = Math.random();
    a[o + 32] = 0.35;
    a[o + 34] = 1;
    return this;
  }
  p(x, y, z) {
    const a = this.a,
      o = this.o;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    return this;
  }
  v(x, y, z) {
    const a = this.a,
      o = this.o;
    a[o + 4] = x;
    a[o + 5] = y;
    a[o + 6] = z;
    return this;
  }
  life(t, delay = 0) {
    const a = this.a,
      o = this.o;
    a[o + 3] += delay;
    a[o + 7] = t;
    this.alive(a[o + 3] + t);
    return this;
  }
  g(gravity, drag = 0) {
    const a = this.a,
      o = this.o;
    a[o + 8] = gravity;
    a[o + 9] = drag;
    return this;
  }
  size(s0, s1 = s0, grow = 1, shrink = 0) {
    const a = this.a,
      o = this.o;
    a[o + 10] = s0;
    a[o + 11] = s1;
    a[o + 34] = grow;
    a[o + 35] = shrink;
    return this;
  }
  rot(r, spin = 0) {
    const a = this.a,
      o = this.o;
    a[o + 12] = r;
    a[o + 13] = spin;
    return this;
  }
  asp(k) {
    this.a[this.o + 14] = k;
    return this;
  } // height multiplier; negative also mirrors
  pal(p, glow = 1) {
    const a = this.a,
      o = this.o;
    a[o + 16] = p[0];
    a[o + 17] = p[1];
    a[o + 18] = p[2];
    a[o + 19] = glow;
    return this;
  }
  add(k) {
    this.a[this.o + 20] = k;
    return this;
  }
  fade(fin, erodeFrom = 0.5) {
    const a = this.a,
      o = this.o;
    a[o + 21] = fin;
    a[o + 22] = erodeFrom;
    return this;
  }
  popIn(t, erodeFrom = 0.5) {
    const a = this.a,
      o = this.o;
    a[o + 21] = t;
    a[o + 22] = erodeFrom;
    a[o + 33] = Math.floor(a[o + 33]) + 0.5;
    return this;
  }
  #m(v) {
    const a = this.a,
      i = this.o + 23;
    a[i] = Math.floor(a[i] / 8) * 8 + v;
    return this;
  }
  vel(stretch = 3) {
    this.a[this.o + 14] = stretch;
    return this.#m(1);
  }
  flat(nx = 0, ny = 1, nz = 0) {
    const a = this.a,
      o = this.o;
    a[o + 24] = nx;
    a[o + 25] = ny;
    a[o + 26] = nz;
    return this.#m(2);
  }
  tumble() {
    return this.#m(3);
  }
  up() {
    return this.#m(4);
  }
  to(x, y, z) {
    const a = this.a,
      o = this.o;
    a[o + 24] = x;
    a[o + 25] = y;
    a[o + 26] = z;
    a[o + 23] = (a[o + 23] % 8) + 8;
    return this;
  } // drawn into a point
  orbit(x, y, z, w) {
    const a = this.a,
      o = this.o;
    a[o + 24] = x;
    a[o + 25] = y;
    a[o + 26] = z;
    a[o + 30] = w;
    a[o + 23] = (a[o + 23] % 8) + 16;
    return this;
  }
  floor(y) {
    this.a[this.o + 27] = y;
    return this;
  }
  wob(amp, freq) {
    const a = this.a,
      o = this.o;
    a[o + 28] = amp;
    a[o + 29] = freq;
    return this;
  }
  halo(h) {
    this.a[this.o + 32] = h;
    return this;
  }
  #f(b) {
    this.a[this.o + 33] += b;
    return this;
  }
  lit() {
    return this.#f(1);
  }
  dim() {
    return this.#f(2);
  }
  soft() {
    return this.#f(4);
  }
}

// ================================================================ arcs: slashes, shock rings, light walls, domes, vortices, portals
export const ARC = { slash: 0, shock: 1, wall: 2, dome: 3, bell: 4, wind: 5, portal: 6, beam: 7 };
const ARC_V = /* glsl */ `
attribute vec4 i0,i1,i2,i3,i4,i5,i6,i7;
varying vec2 vUv; varying float vFog,vK,vT,vRim; flat varying vec3 vC0,vC1,vC2; flat varying vec4 vA,vB;
void main(){
  float t=uT-i0.w,q=t/max(i2.x,1e-4); vUv=vec2(0.); vFog=vK=vT=vRim=0.; vC0=vC1=vC2=vec3(0.); vA=vB=vec4(0.); if(i2.x<=0.||q<0.||q>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float u=position.x,v=position.y,st=i2.y; float g=1.-pow(1.-q,i5.z),s=mix(i5.x,i5.y,g); float ang=i3.x+u*i3.y+i6.x*t; float r,y; vec3 n=vec3(0.,1.,0.);
  if(st==3.){ float f=mix(-.12,1.,v)*1.5708; r=i2.w*cos(f); y=i3.w*sin(f); n=vec3(sin(ang)*cos(f),sin(f),cos(ang)*cos(f)); }
  else { float r0=i2.z; if(st==0.) r0=mix(i2.w,i2.z,pow(max(0.,sin(3.14159*clamp(u,0.,1.))),.85)); r=mix(r0,i2.w,v); y=mix(i3.z,i3.w,v); if(st==2.||st==5.||st==7.) n=vec3(sin(ang),0.,cos(ang)); if(st==4.) y+=sin(ang*7.+t*13.+v*4.)*.05*i7.w*smoothstep(1.,5.,i2.w); }
  if(st==7.) { r*=1.+.06*sin(t*40.+v*20.); }
  vec3 l=vec3(sin(ang)*r,y,cos(ang)*r)*vec3(s,st==2.||st==7.||st==5.?1.:s,s); vec4 mv=viewMatrix*vec4(i0.xyz+qrot(i1,l),1.);
  vec3 nv=normalize((viewMatrix*vec4(qrot(i1,n),0.)).xyz); vRim=abs(dot(nv,normalize(-mv.xyz)));
  gl_Position=pulled(mv,i7.z); vFog=fogAt(length(mv.xyz)); vUv=vec2(u,v); vK=q; vT=t; vC0=unp(i4.x); vC1=unp(i4.y); vC2=unp(i4.z);
  float a=i6.z>0.?smoothstep(0.,1.,t/i6.z):1.; vA=vec4(i4.w*a,i5.w,i6.y,i6.w); vB=vec4(st,i7.x,i7.y,st==5.?i7.w:i3.y);
}`;
const ARC_F = /* glsl */ `
varying vec2 vUv; varying float vFog,vK,vT,vRim; flat varying vec3 vC0,vC1,vC2; flat varying vec4 vA,vB;
void main(){
  float add=vA.y,fog=vFog,st=vB.x,u=vUv.x,v=vUv.y,sd=vA.w,e=clamp((vK-vA.z)/max(.001,1.-vA.z),0.,1.),a=0.; vec3 col=vC1; float glow=1.;
  if(st==0.){ // slash: a crescent wiped on by the blade, streaked by motion, eaten from the tail
    float h=clamp(vT/vB.y,0.,1.); h=1.-(1.-h)*(1.-h); float back=(h-u); float n=texture2D(uNoise,vec2(u*1.1-vT*1.6+sd,v*.55+sd)).g,n2=texture2D(uNoise,vec2(u*.35-vT*.7,v*2.2+sd)).b;
    float tail=clamp(back/vB.z,0.,1.); float cut=tail*.75+e*1.15; float body=smoothstep(cut-.03,cut+.03,v*.72+n*.32)*smoothstep(0.,.012,back);
    float heat=clamp(v*v*1.25-tail*.55+(n2-.5)*.7-e*.3,0.,1.); col=ramp(heat,vC0,vC1,vC2); float lead=smoothstep(.86,.93,v)*(1.-smoothstep(.0,.75,tail+e)); col=mix(col,vC0*1.6,lead); a=body*mix(.55,1.,heat); a=max(a,lead*step(0.,back));
  } else if(st==1.){ // shock front: hard leading edge, torn trailing skirt
    float n=texture2D(uNoise,vec2(u*floor(vB.w*.5+.5),v*.35-vT*.5+sd)).g; float cut=e*1.05+(1.-v)*.62; a=smoothstep(cut-.05,cut+.05,v*.55+n*.62)*smoothstep(1.,.965,v); float heat=clamp(v*v+(n-.5)*.8-e*.4,0.,1.); col=ramp(heat,vC0,vC1,vC2); a*=mix(.5,1.,v);
  } else if(st==2.){ // wall of light: vertical shafts rising and thinning out
    float uu=u*floor(vB.w*.48+.5); float n=texture2D(uNoise,vec2(uu+sd,v*.05-vT*.08)).g,n2=texture2D(uNoise,vec2(uu*2.+sd,v*.3-vT*.55)).r; float top=.3+n*.85; float body=smoothstep(top,top-.45,v); float shaft=smoothstep(.38,.72,n)*.8+.28; a=body*shaft*(1.-e)*(.55+.6*n2); a+=smoothstep(.07,.0,v)*(1.-e); a*=smoothstep(0.,.35,vRim)*.6+.4; col=ramp(clamp(1.-v*1.1+(n2-.5)*.5,0.,1.),vC0,vC1,vC2);
  } else if(st==3.){ // ward: glassy bell dome with a rune lattice, bright at grazing angles
    float fr=pow(1.-vRim,2.2); vec2 hq=vec2(u*14.,v*6.); hq.x+=mod(floor(hq.y),2.)*.5; vec2 f=fract(hq)-.5; float d=max(abs(f.x)*.9+abs(f.y)*.5,abs(f.y)); float line=smoothstep(.445,.48,d); float sweep=fract(vT*.55+sd); float band=exp(-pow((v-sweep*1.5+.2)*6.,2.)); float cellv=texture2D(uNoise,floor(hq)*.137+sd).r; float lit=smoothstep(.62,.7,cellv+.12*sin(vT*3.+cellv*30.)); float ap=smoothstep(0.,1.,vT/.3); float rise=smoothstep(ap*1.2-.0,ap*1.2-.12,v);
    a=(fr*.95+line*(.16+band*.5)+lit*.14+band*.1+.05)*rise+smoothstep(.1,.0,abs(v-ap*1.12))*step(ap,.99); a*=1.-e; a*=smoothstep(0.,.05,v)*.8+.2; col=ramp(clamp(fr*1.1+line*band*.45+.2,0.,1.),vC0,vC1,vC2); add=mix(add,1.,line*.5); a=min(a,1.);
  } else if(st==4.){ // bell wave: one struck ring with fine overtones behind it and a dark lip, reads as air pushed aside
    float w=smoothstep(.80,.86,v)*smoothstep(1.,.95,v); float o1=smoothstep(.10,.0,abs(v-.58)),o2=smoothstep(.06,.0,abs(v-.36)),o3=smoothstep(.04,.0,abs(v-.18)); float n=texture2D(uNoise,vec2(u*4.+vT*.15,v*.3+sd)).g; float br=smoothstep(e*1.25-.05,e*1.25+.3,n+.1); a=(w+o1*.55+o2*.34+o3*.2+v*v*.16)*br*(1.-e*.55); col=ramp(clamp(w*1.05+o1*.6+o2*.4,0.,1.),vC0,vC1,vC2); 
  } else if(st==5.){ // wind: a few long ribbons corkscrewing up
    float uu=u*vB.y+v*vB.z-vT*1.1; float lane=mod(floor(uu*3.),max(1.,3.*vB.y)); float f=fract(uu*3.); float rnd=fract(sin(lane*12.9+sd*78.)*437.5); float len=fract(v*.9-vT*(.7+rnd*.6)+rnd); float ln=smoothstep(.03,-.01,abs(f-.5)-.16*vB.w*sin(3.1416*clamp((len-.3)/.7,0.,1.)))*step(.3,len); a=ln*(1.-e)*smoothstep(0.,.15,v)*smoothstep(1.,.75,v)*(.45+.55*rnd); col=ramp(len,vC0,vC1,vC2);
  } else if(st==6.){ // portal: a deep whirl of light with a burning rim
    float r=v,an=u*6.2832; vec2 pq=vec2(an/6.2832*3.+vT*.12-r*1.4,r*1.2+vT*.28); float n=texture2D(uNoise,pq*vec2(.34,.5)).g,n2=texture2D(uNoise,vec2(an/6.2832*2.-vT*.2+r*.9,r*.7-vT*.1)).r; float sw=smoothstep(.46,.66,n*.65+n2*.45+(r-.5)*.25); float rim=smoothstep(.85,.93,r+(n-.5)*.10)*smoothstep(1.02,.93,r+(n2-.5)*.10); col=mix(vC2*.55,vC1,sw); col=mix(col,vC0,smoothstep(.66,.95,n2*n*2.2)*.7); col=mix(col,vC0*1.5,rim); col=mix(vC0*1.1,col,smoothstep(-.05,.3,r+(n-.5)*.25)); a=smoothstep(1.,.94,r+(n2-.5)*.08)*(1.-e); add=mix(add,.9,rim);
  } else { // beam column
    float n=texture2D(uNoise,vec2(u*2.+sd,v*.5-vT*1.8)).g; float core=smoothstep(.25,.95,vRim),sh=smoothstep(.34,.68,texture2D(uNoise,vec2(u*2.+vT*.05+sd,v*.04-vT*.12)).g); a=(core*(.22+.6*sh)+.22*n)*smoothstep(1.,.3,v+(n-.5)*.3)*(1.-e); a*=smoothstep(0.,.3,vRim); col=ramp(clamp(core*.9+n*.4-e*.5,0.,1.),vC0,vC1,vC2);
  }
  float lum=dot(col,vec3(.3,.5,.2)); col*=hot(vA.x,lum*1.1); a=clamp(a,0.,1.)*min(1.,vA.x*2.); ${OUT}
}`;
export class Arcs extends Pool {
  constructor(cap, order) {
    const U = 56,
      V = 10,
      p = [],
      ix = [];
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) p.push(i / U, j / V, 0);
    for (let j = 0; j < V; j++)
      for (let i = 0; i < U; i++) {
        const a = j * (U + 1) + i;
        ix.push(a, a + 1, a + U + 2, a, a + U + 2, a + U + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    g.setIndex(ix);
    super('arcs', g, 8, cap, mat(ARC_V, ARC_F), order, 8);
    this.now = 0;
  }
  s(style) {
    const o = this.next(),
      a = this.a;
    a.fill(0, o, o + 32);
    a[o + 3] = this.now;
    a[o + 7] = 1;
    a[o + 8] = 0.5;
    a[o + 9] = style;
    a[o + 10] = 0.5;
    a[o + 11] = 1;
    a[o + 13] = TAU;
    a[o + 16] = a[o + 17] = a[o + 18] = 0xffffff;
    a[o + 19] = 1;
    a[o + 20] = a[o + 21] = a[o + 22] = 1;
    a[o + 23] = 0.7;
    a[o + 25] = 0.4;
    a[o + 27] = Math.random();
    a[o + 28] = 0.12;
    a[o + 29] = 0.7;
    a[o + 30] = 0.35;
    a[o + 31] = 1;
    return this;
  }
  p(x, y, z) {
    const a = this.a,
      o = this.o;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    return this;
  }
  q(q) {
    const a = this.a,
      o = this.o;
    a[o + 4] = q.x;
    a[o + 5] = q.y;
    a[o + 6] = q.z;
    a[o + 7] = q.w;
    return this;
  }
  life(t, delay = 0) {
    const a = this.a,
      o = this.o;
    a[o + 3] += delay;
    a[o + 8] = t;
    this.alive(a[o + 3] + t);
    return this;
  }
  r(r0, r1, h0 = 0, h1 = 0) {
    const a = this.a,
      o = this.o;
    a[o + 10] = r0;
    a[o + 11] = r1;
    a[o + 14] = h0;
    a[o + 15] = h1;
    return this;
  }
  arc(from, span) {
    const a = this.a,
      o = this.o;
    a[o + 12] = from;
    a[o + 13] = span;
    return this;
  }
  pal(p, glow = 1) {
    const a = this.a,
      o = this.o;
    a[o + 16] = p[0];
    a[o + 17] = p[1];
    a[o + 18] = p[2];
    a[o + 19] = glow;
    return this;
  }
  scale(s0, s1, grow = 1) {
    const a = this.a,
      o = this.o;
    a[o + 20] = s0;
    a[o + 21] = s1;
    a[o + 22] = grow;
    return this;
  }
  add(k) {
    this.a[this.o + 23] = k;
    return this;
  }
  spin(w) {
    this.a[this.o + 24] = w;
    return this;
  }
  fade(fin, erodeFrom = 0.4) {
    const a = this.a,
      o = this.o;
    a[o + 26] = fin;
    a[o + 25] = erodeFrom;
    return this;
  }
  k(a1, b1, pull = 0.35, wave = 1) {
    const a = this.a,
      o = this.o;
    a[o + 28] = a1;
    a[o + 29] = b1;
    a[o + 30] = pull;
    a[o + 31] = wave;
    return this;
  } // slash: sweep seconds, tail length. wind: turns, twist
}

// ================================================================ solids: crystals, rock, shards, planks (lit, opaque, tumbling and bouncing)
export const SOLID = { crystal: 0, rock: 1, shard: 2, plank: 3 };
const SOLID_V = /* glsl */ `
attribute float shape; attribute vec4 i0,i1,i2,i3,i4,i5;
varying vec3 vN,vW; varying float vY,vFog,vK; flat varying vec3 vC0,vC1,vC2; flat varying vec3 vA;
void main(){
  float t=uT-i0.w,q=t/max(i1.w,1e-4); vN=vW=vec3(0.); vY=vFog=vK=0.; vC0=vC1=vC2=vec3(0.); vA=vec3(0.); if(i1.w<=0.||q<0.||q>=1.||abs(shape-i2.w)>.5){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec3 p=i0.xyz,sc=i2.xyz; vec3 l=position*sc,n=normalize(normal/sc); float grow=i5.x;
  if(grow>0.){ // erupts from the ground along its axis with an overshoot, sinks back at the end
    float k=clamp(t/grow,0.,1.); float o=1.+2.7*pow(k-1.,3.)+1.7*pow(k-1.,2.); o*=1.-smoothstep(.0,1.,(q-.86)/.14); l*=vec3(mix(.5,1.,min(1.,o)),o,mix(.5,1.,min(1.,o))); vec4 qt=i3; l=qrot(qt,l); n=qrot(qt,n); p+=l; }
  else { // ballistic with three analytic bounces
    float g=i5.y,fl=i4.w,h=p.y,vy=i1.y,tt=t,rest=0.,hs=1.,x=0.; float spin=1.;
    for(int b=0;b<3;b++){ float th=(vy+sqrt(max(0.,vy*vy+2.*g*max(0.,h-fl))))/g; if(tt<th||rest>.5) break; tt-=th; x+=th*hs; float vi=vy-g*th; h=fl; vy=-vi*.38; hs*=.55; spin*=.55; if(vy<.6) { rest=1.; tt=0.; vy=0.; } }
    if(rest<.5){ x+=tt*hs; p.y=h+vy*tt-.5*g*tt*tt; } else p.y=fl; p.xz+=i1.xz*x; float ang=i5.z*(x)+i5.w; vec3 ax=normalize(i3.xyz); float c=cos(ang),s=sin(ang); l=l*c+cross(ax,l)*s+ax*dot(ax,l)*(1.-c); n=n*c+cross(ax,n)*s+ax*dot(ax,n)*(1.-c); l*=1.-smoothstep(0.,1.,(q-.8)/.2); p+=l; p.y=max(p.y,fl+.01); }
  vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; vFog=fogAt(length(mv.xyz)); vN=n; vW=normalize(cameraPosition-p); vY=position.y; vK=q; vC0=unp(i4.x); vC1=unp(i4.y); vC2=unp(i4.z); vA=vec3(i3.w<-1.5?0.:1.,abs(shape)<.5?1.:0.,t);
}`;
const SOLID_F = /* glsl */ `
varying vec3 vN,vW; varying float vY,vFog,vK; flat varying vec3 vC0,vC1,vC2; flat varying vec3 vA;
void main(){
  vec3 n=normalize(vN); float d=dot(n,normalize(uSun))*.5+.5; d=mix(d,smoothstep(.3,.7,d),.6); float add=0.,a=1.,fog=vFog; vec3 col=mix(vC1,vC0,d);
  if(vA.y>.5){ float fr=pow(1.-abs(dot(n,normalize(vW))),2.); float br=texture2D(uNoise,vec2(vY*.8,vN.x+vN.z)*.4).g; col=mix(vC1,vC0,clamp(d*.55+vY*.45+(br-.5)*.4,0.,1.)); col+=vC2*fr*1.4+vC0*smoothstep(.12,.0,vA.z)*2.; }     // ice and bell crystal glow by themselves
  else { float br=texture2D(uNoise,vec2(vY+vN.x,vN.z+vN.y)*.6).g; col*=.82+.36*br; col*=uAmb; col+=vC2*pow(1.-abs(dot(n,normalize(vW))),3.)*.35*uAmb; }
  ${OUT}
}`;
function solidGeometry() {
  const P = [],
    N = [],
    S = [],
    tri = (a, b, c, id, ctr) => {
      const u = new THREE.Vector3().subVectors(b, a),
        v = new THREE.Vector3().subVectors(c, a),
        n = u.cross(v).normalize(),
        m = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3).sub(ctr);
      if (n.dot(m) < 0) {
        [b, c] = [c, b];
        n.negate();
      }
      for (const p of [a, b, c]) {
        P.push(p.x, p.y, p.z);
        N.push(n.x, n.y, n.z);
        S.push(id);
      }
    };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const loft = (rings, id, ctr) => {
    for (let k = 0; k < rings.length - 1; k++) {
      const A = rings[k],
        B = rings[k + 1],
        n = Math.max(A.length, B.length);
      for (let i = 0; i < n; i++) {
        const a = A[i % A.length],
          b = A[(i + 1) % A.length],
          c = B[i % B.length],
          d = B[(i + 1) % B.length];
        if (A.length > 1) tri(a, b, d, id, ctr);
        if (B.length > 1) tri(a, d, c, id, ctr);
      }
    }
  };
  const ring = (n, r, y, rot = 0, j = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU + rot,
        k = r * (1 + (j ? Math.sin(i * 7.3 + y * 9) * j : 0));
      return V(Math.cos(a) * k, y, Math.sin(a) * k);
    });
  loft([ring(6, 0.2, -0.1), ring(6, 0.27, 0.62, 0.12, 0.12), [V(0.03, 1, 0.02)]], 0, V(0, 0.4, 0)); // crystal: base at the ground, 1 unit tall
  loft(
    [[V(0, -0.5, 0.05)], ring(5, 0.42, -0.24, 0.2, 0.18), ring(6, 0.5, 0.12, 0, 0.2), [V(0.08, 0.46, 0)]],
    1,
    V(0, 0, 0),
  ); // rock
  const sh = [V(-0.5, -0.3, 0.08), V(0.1, -0.46, -0.04), V(0.52, -0.05, 0.1), V(0.2, 0.5, 0.03), V(-0.36, 0.3, -0.06)],
    bk = sh.map(v => v.clone().add(V(0, 0, 0.16)));
  for (let i = 1; i < 4; i++) {
    tri(sh[0], sh[i], sh[i + 1], 2, V(0, 0, 0.1));
    tri(bk[0], bk[i], bk[i + 1], 2, V(0, 0, 0.1));
  }
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5;
    tri(sh[i], sh[j], bk[j], 2, V(0, 0, 0.1));
    tri(sh[i], bk[j], bk[i], 2, V(0, 0, 0.1));
  } // pottery shard
  const b = (x, y, z) => V(x * 0.16, y * 0.5 + (x > 0 && y > 0 ? 0.1 : 0), z * 0.05),
    q = (a, c, d, e) => {
      tri(a, c, d, 3, V(0, 0, 0));
      tri(a, d, e, 3, V(0, 0, 0));
    };
  for (const k of [-1, 1]) {
    q(b(-1, -1, k), b(1, -1, k), b(1, 1, k), b(-1, 1, k));
    q(b(k, -1, -1), b(k, 1, -1), b(k, 1, 1), b(k, -1, 1));
    q(b(-1, k, -1), b(1, k, -1), b(1, k, 1), b(-1, k, 1));
  } // splintered plank
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
  g.setAttribute('shape', new THREE.BufferAttribute(new Float32Array(S), 1));
  return g;
}
export class Solids extends Pool {
  constructor(cap, order) {
    super(
      'solids',
      solidGeometry(),
      6,
      cap,
      mat(SOLID_V, SOLID_F, { transparent: false, depthWrite: true, blending: THREE.NoBlending }),
      order,
      7,
    );
    this.now = 0;
  }
  s(shape) {
    const o = this.next(),
      a = this.a;
    a.fill(0, o, o + 24);
    a[o + 3] = this.now;
    a[o + 7] = 1;
    a[o + 8] = a[o + 9] = a[o + 10] = 0.3;
    a[o + 11] = shape;
    a[o + 12] = Math.random() - 0.5;
    a[o + 13] = Math.random() - 0.5;
    a[o + 14] = Math.random() - 0.5;
    a[o + 15] = 1;
    a[o + 21] = 22;
    a[o + 22] = (Math.random() - 0.5) * 26;
    a[o + 23] = Math.random() * 6;
    return this;
  }
  p(x, y, z) {
    const a = this.a,
      o = this.o;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    return this;
  }
  v(x, y, z) {
    const a = this.a,
      o = this.o;
    a[o + 4] = x;
    a[o + 5] = y;
    a[o + 6] = z;
    return this;
  }
  life(t, delay = 0) {
    const a = this.a,
      o = this.o;
    a[o + 3] += delay;
    a[o + 7] = t;
    this.alive(a[o + 3] + t);
    return this;
  }
  size(x, y = x, z = x) {
    const a = this.a,
      o = this.o;
    a[o + 8] = x;
    a[o + 9] = y;
    a[o + 10] = z;
    return this;
  }
  pal(p) {
    const a = this.a,
      o = this.o;
    a[o + 16] = p[0];
    a[o + 17] = p[1];
    a[o + 18] = p[2];
    return this;
  }
  floor(y) {
    this.a[this.o + 19] = y;
    return this;
  }
  grow(t, q) {
    const a = this.a,
      o = this.o;
    a[o + 20] = t;
    a[o + 12] = q.x;
    a[o + 13] = q.y;
    a[o + 14] = q.z;
    a[o + 15] = q.w;
    return this;
  }
}

// ================================================================ flames: every torch, candle and brazier in the scene is one instance here
const FLAME_V = /* glsl */ `
attribute vec4 i0,i1,i2; varying vec2 vUv; varying float vFog; flat varying vec3 vC0,vC1,vC2; flat varying vec3 vA;
void main(){ vUv=position.xy; vFog=0.; vC0=unp(i1.x); vC1=unp(i1.y); vC2=unp(i1.z); vA=vec3(i1.w,i2.x,i2.y); float s=i0.w; if(s<=0.||i1.w<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec4 mv=viewMatrix*vec4(i0.xyz,1.); vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz; vec3 toC=normalize(-mv.xyz); up=normalize(mix(up,vec3(0.,1.,0.),.35)); vec3 rt=normalize(cross(up,toC)); mv.xyz+=rt*position.x*s*i2.z+up*(position.y*1.35+.72)*s; gl_Position=pulled(mv,s*.5); vFog=fogAt(length(mv.xyz)); }`;
const FLAME_F = /* glsl */ `
varying vec2 vUv; varying float vFog; flat varying vec3 vC0,vC1,vC2; flat varying vec3 vA;
float sdDrop(vec2 p,float w,float h){ float y=clamp(p.y/h,0.,1.); float r=w*sqrt(max(0.,1.-pow(1.-min(y*3.2,1.),2.)))*pow(1.-y,.62); return p.y<0.?length(p*vec2(1.,1.4))-.0:abs(p.x)-r; }
void main(){
  float fog=vFog,add=0.; vec2 p=vec2(vUv.x,(vUv.y+.72)/1.72); float t=uT*vA.z+vA.y*13.; float y=clamp(p.y,0.,1.);     // p.y: 0 at the wick, 1 at the top of the card
  float n1=texture2D(uNoise,vec2(p.x*.16+vA.y,p.y*.24-t*.52)).r-.5,n2=texture2D(uNoise,vec2(p.x*.42+vA.y*3.,p.y*.55-t*1.05)).g-.5; float sway=sin(t*2.1)*.06+sin(t*5.3)*.03; 
  vec2 q=p; q.x+=(n1*1.05+n2*.42)*smoothstep(.04,.75,y)+sway*y*y*2.; float top=.86+.10*sin(t*3.7+sin(t*2.3)*2.);
  float d=sdDrop(q,.40,top); float tw=sdDrop(vec2(q.x+.15+n2*.12,q.y-.03),.23,top*.66); float th=sdDrop(vec2(q.x-.17+n1*.12,q.y-.03),.21,top*.55); d=min(d,min(tw,th));
  float lick=length((vec2(p.x+n1*.7+.05,p.y-.62-fract(t*.62)*.34))*vec2(1.7,.85))-.085*(1.-fract(t*.62)); d=min(d,lick);   // a tongue that tears free
  float w=max(fwidth(d),.004); float body=smoothstep(w,-w,d+n2*.05); if(p.y<-.02) body*=smoothstep(-.09,-.02,p.y);
  float dm=sdDrop(vec2(q.x*1.05,q.y+.0)*vec2(1.42,1.42),.40,top),dc=sdDrop(vec2(q.x*1.05-n2*.05,q.y)*vec2(2.35,2.35),.40,top); 
  vec3 col=mix(vC2,mix(vC1,vC2,.35),smoothstep(.9,.0,y)); float m1=smoothstep(w*1.5,-w*1.5,dm+n2*.08),m2=smoothstep(w*2.,-w*2.,dc+n2*.05); col=mix(col,vC1*1.25,m1); col=mix(col,vC0*1.7,m2); 
  float gl=length((p-vec2(0.,.34))*vec2(1.,.92)); float halo=pow(max(0.,1.-gl/.98),2.6)*(.34+.05*sin(t*6.)+.03*sin(t*11.));
  float edge=1.-smoothstep(.9,1.,max(abs(vUv.x),abs(vUv.y))); halo*=edge; body*=edge;
  col*=vA.x; float aa=body*.97+halo*(1.-body); col=(col*body+mix(vC2,vC1,.4)*halo*vA.x)/max(.001,aa); add=mix(1.,.25,body); float a=aa;
  ${OUT}
}`;
export class Flames extends Pool {
  constructor(cap, order) {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    super('flames', g, 3, cap, mat(FLAME_V, FLAME_F), order, 3);
  }
  begin() {
    this.n = 0;
  }
  put(x, y, z, size, pal, glow, seed, speed, width) {
    if (this.n >= this.cap) return;
    const a = this.a,
      o = this.n++ * 12;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = z;
    a[o + 3] = size;
    a[o + 4] = pal[0];
    a[o + 5] = pal[1];
    a[o + 6] = pal[2];
    a[o + 7] = glow;
    a[o + 8] = seed;
    a[o + 9] = speed;
    a[o + 10] = width;
  }
  commit() {
    const n = this.n;
    if (!n && !this.had) {
      this.geo.instanceCount = 1;
      return;
    }
    if (!n) this.a[3] = 0;
    this.had = n > 0;
    const ib = this.ib;
    ib.updateRanges.length = 0;
    this.r0.start = 0;
    this.r0.count = Math.max(1, n) * 12;
    ib.updateRanges.push(this.r0);
    ib.needsUpdate = true;
    this.geo.instanceCount = Math.max(1, n);
  }
}

// ================================================================ ribbons: sword trails, lightning, energy streams, projectile tails. Rebuilt each frame while any is alive.
export const RIB = { trail: 0, bolt: 1, stream: 2, comet: 3 };
const RIB_V = /* glsl */ `
attribute vec4 a0,a1; varying vec2 vUv; varying float vFog; varying vec4 vA; varying vec3 vC0,vC1,vC2;
void main(){ vec4 mv=viewMatrix*vec4(position,1.); gl_Position=pulled(mv,.3); vFog=fogAt(length(mv.xyz)); vUv=a0.xy; vA=vec4(a0.zw,a1.w,0.); vC0=unp(a1.x); vC1=unp(a1.y); vC2=unp(a1.z); }`;
const RIB_F = /* glsl */ `
varying vec2 vUv; varying float vFog; varying vec4 vA; varying vec3 vC0,vC1,vC2;
void main(){ float fog=vFog,add=.7,u=vUv.x,v=vUv.y,al=vA.x,st=floor(vA.y+.5),glow=vA.z,a; vec3 col;                      // u 0 at the tail, 1 at the head
  if(st<.5){ float n=texture2D(uNoise,vec2(u*.6-uT*.9,v*.7)).g,n2=texture2D(uNoise,vec2(u*.25-uT*.4,v*2.1)).b; float cut=(1.-u)*1.02; a=smoothstep(cut-.05,cut+.05,v*.62+n*.42+u*.12); float heat=clamp(v*.9+u*.45-.45+(n2-.5)*.6,0.,1.); col=ramp(heat,vC0,vC1,vC2); float ed=smoothstep(.88,.95,v)*smoothstep(.15,.6,u); col=mix(col,vC0*1.6,ed); a=max(a*mix(.45,1.,heat),ed); }
  else if(st<1.5){ float c=abs(v*2.-1.); float w=fwidth(c); float core=smoothstep(.2+w,.2-w,c),mid=smoothstep(.40+w,.40-w,c),rim=smoothstep(.54+w,.54-w,c); col=mix(vC2,vC1*1.15,mid); col=mix(col,vC0*2.,core); a=max(rim*.92,pow(max(0.,1.-c),1.6)*.55); add=mix(1.,0.,rim); }
  else if(st<2.5){ float c=abs(v*2.-1.); float n=texture2D(uNoise,vec2(u*1.2-uT*1.5,v*.6)).g,n2=texture2D(uNoise,vec2(u*.7-uT*2.1,v*.3+.4)).r; float w=.95*sin(3.14159*clamp(u,0.02,.98)); a=smoothstep(c-.12,c+.12,w*(.35+n*.8)); col=ramp(clamp(1.-c+(n2-.5)*.9,0.,1.),vC0,vC1,vC2); }
  else { float c=abs(v*2.-1.); float n=texture2D(uNoise,vec2(u*.9-uT*1.7,v*.5)).g; float w=pow(u,.8); a=smoothstep(c-.08,c+.08,w*(.45+n*.75)-.04)*smoothstep(0.,.25,u+n*.2); col=ramp(clamp(u*1.15-c*.7+(n-.5)*.5,0.,1.),vC0,vC1,vC2); }
  a*=al; col*=hot(glow,dot(col,vec3(.3,.5,.2))*1.1); ${OUT}
}`;
export class Ribbons {
  constructor(maxV, order) {
    this.maxV = maxV;
    this.pos = new Float32Array(maxV * 3);
    this.a0 = new Float32Array(maxV * 4);
    this.a1 = new Float32Array(maxV * 4);
    const g = (this.geo = new THREE.BufferGeometry());
    const mk = (a, n) => {
      const b = new THREE.BufferAttribute(a, n);
      b.setUsage(THREE.DynamicDrawUsage);
      return b;
    };
    g.setAttribute('position', mk(this.pos, 3));
    g.setAttribute('a0', mk(this.a0, 4));
    g.setAttribute('a1', mk(this.a1, 4));
    const ix = new Uint16Array((maxV / 2 - 1) * 6);
    for (let i = 0; i < maxV / 2 - 1; i++) {
      const k = i * 2;
      ix[i * 6] = k;
      ix[i * 6 + 1] = k + 1;
      ix[i * 6 + 2] = k + 3;
      ix[i * 6 + 3] = k;
      ix[i * 6 + 4] = k + 3;
      ix[i * 6 + 5] = k + 2;
    }
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    this.mesh = new THREE.Mesh(g, mat(RIB_V, RIB_F));
    this.mesh.name = 'vfx_ribbons';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.userData.noCollide = true;
    this.mesh.raycast = () => {};
    this.n = 0;
    this.had = false;
    this.ranges = [g.attributes.position, g.attributes.a0, g.attributes.a1].map(at => ({
      at,
      r: { start: 0, count: 0 },
    }));
    g.setDrawRange(0, 6);
  }
  begin() {
    this.n = 0;
  }
  /** a break between strips: collapses the quad that would join them */
  cut() {
    if (this.n && this.n + 4 < this.maxV) {
      const { pos, a0, n } = this;
      for (let k = 0; k < 2; k++) {
        const i = n + k,
          j = n - 1;
        pos[i * 3] = pos[j * 3];
        pos[i * 3 + 1] = pos[j * 3 + 1];
        pos[i * 3 + 2] = pos[j * 3 + 2];
        a0[i * 4 + 2] = 0;
      }
      this.n += 2;
      this.brk = true;
    }
  }
  pair(ax, ay, az, bx, by, bz, u, alpha, style, pal, glow) {
    if (this.brk) {
      this.brk = false;
      this.pair(ax, ay, az, ax, ay, az, u, 0, style, pal, glow);
    }
    if (this.n + 2 > this.maxV) return;
    const { pos, a0, a1 } = this;
    let i = this.n;
    this.n += 2;
    pos[i * 3] = ax;
    pos[i * 3 + 1] = ay;
    pos[i * 3 + 2] = az;
    pos[i * 3 + 3] = bx;
    pos[i * 3 + 4] = by;
    pos[i * 3 + 5] = bz;
    for (let k = 0; k < 2; k++, i++) {
      const o = i * 4;
      a0[o] = u;
      a0[o + 1] = k;
      a0[o + 2] = alpha;
      a0[o + 3] = style;
      a1[o] = pal[0];
      a1[o + 1] = pal[1];
      a1[o + 2] = pal[2];
      a1[o + 3] = glow;
    }
  }
  commit() {
    this.brk = false;
    const n = this.n;
    if (n < 4 && !this.had) return;
    this.had = n >= 4;
    if (n < 4) {
      this.pos.fill(0, 0, 12);
      this.a0.fill(0, 0, 16);
    }
    const c = Math.max(4, n);
    for (const { at, r } of this.ranges) {
      r.start = 0;
      r.count = c * at.itemSize;
      at.updateRanges.length = 0;
      at.updateRanges.push(r);
      at.needsUpdate = true;
    }
    this.geo.setDrawRange(0, (c / 2 - 1) * 6);
  }
}
