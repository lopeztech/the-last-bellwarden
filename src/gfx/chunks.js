// OWNER: graphics. House changes to three's shared shader chunks, applied once at import, so that every built-in material
// (ours or another team's) gets the same soft light ramp, atmospheric fog and shadow handling without extra uniforms to wire up.
import * as THREE from 'three';
const C = THREE.ShaderChunk;
const swap = (chunk, a, b) => {
  if (!C[chunk].includes(a)) {
    console.warn('house shader: chunk changed', chunk, a.slice(0, 40));
    return;
  }
  C[chunk] = C[chunk].replaceAll(a, b);
};

/** Live fog block, shared by reference with every material. 0 sun tint rgb + amount | 1 sun dir + height falloff | 2 low-fog colour + level | 3 low-fog density, max opacity, start distance, - */
export const FOG = new Float32Array(16);
FOG[0] = 0;
for (const k in THREE.ShaderLib) {
  const u = THREE.ShaderLib[k].uniforms;
  if (u && u.fogColor) u.houseFog = { value: FOG };
}
export const FOG_PARS = /* glsl */ `
uniform vec4 houseFog[4];
/** amount of (distance, low) fog along ray r (camera to point) */
vec3 houseFogMix(vec3 col, vec3 r, vec3 fogCol, float dens) {
  float d = length(r); vec3 v = r / max(d, 1e-3); float q = dens * max(0., d - houseFog[3].z); float amt = (1. - exp(-q * q)) * (houseFog[3].y > 0. ? houseFog[3].y : 1.);
  vec3 base = mix(fogCol, houseFog[0].rgb, pow(max(dot(v, houseFog[1].xyz), 0.), 5.) * houseFog[0].a); col = mix(col, base, amt);
  float k = houseFog[1].w; if (k > 0.) { float a = clamp(k * (cameraPosition.y - houseFog[2].w), -3., 60.), f = k * r.y; float g = abs(f) > .002 ? (1. - exp(clamp(-f, -40., 12.))) / f : 1.; col = mix(col, houseFog[2].rgb, 1. - exp(-min(houseFog[3].x * d * exp(-a) * g, 30.))); }
  return col;
}`;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogRay;\n#endif';
C.fog_vertex =
  '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogRay = ( vec4( mvPosition.xyz, 0. ) * viewMatrix ).xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogRay;
 #ifdef FOG_EXP2
  uniform float fogDensity; ${FOG_PARS}
 #else
  uniform float fogNear; uniform float fogFar;
 #endif
#endif`;
C.fog_fragment = `#ifdef USE_FOG
 #ifdef FOG_EXP2
  gl_FragColor.rgb = houseFogMix( gl_FragColor.rgb, vFogRay, fogColor, fogDensity );
 #else
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, vFogDepth ) );
 #endif
#endif`;

// soft wrapped light ramp: rounder terminator, a gentle step into full light
const RAMP = `float houseRamp( float x ) { x = saturate( ( x + .16 ) / 1.16 ); return mix( x, smoothstep( .1, .6, x ), .55 ); }\n`;
swap('lights_physical_pars_fragment', 'void RE_Direct_Physical(', RAMP + 'void RE_Direct_Physical(');
swap(
  'lights_physical_pars_fragment',
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  'float dotNL = houseRamp( dot( geometryNormal, directLight.direction ) );',
);
swap('lights_lambert_pars_fragment', 'void RE_Direct_Lambert(', RAMP + 'void RE_Direct_Lambert(');
swap(
  'lights_lambert_pars_fragment',
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  'float dotNL = houseRamp( dot( geometryNormal, directLight.direction ) );',
);
// far cascade has much bigger texels, so it needs a bigger normal offset
swap(
  'shadowmap_pars_fragment',
  'vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );',
  '',
);
swap(
  'shadowmap_pars_fragment',
  'sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition',
  'sunShadowMatrix[ cascadeOffset + i ] * vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias * ( i == 0 ? 1. : 4. ), 1.0 )',
);
