// Procedural chrome parts shared by the hero and the services scene.
import * as THREE from 'three';
import { STUDIO } from './chrome';

const VERT = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec2 vUv;
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif
  vec4 w = m * vec4(position, 1.0);
  vP = w.xyz; vUv = uv;
  vN = normalize(mat3(m) * (normal + position * BULGE));
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const HEAD = /* glsl */ `
varying vec3 vN; varying vec3 vP; varying vec2 vUv;
uniform float uTurn; uniform float uTime;
${STUDIO}
vec3 eye(){ return isOrthographic ? vec3(0.0, 0.0, -1.0) : normalize(vP - cameraPosition); }
`;

export type Shared = { uTurn: { value: number }; uTime: { value: number } };
const material = (shared: Shared, fragment: string, uniforms = {}, bulge = '0.0') =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: HEAD + fragment, uniforms: { ...shared, ...uniforms }, defines: { BULGE: bulge } });

/** Four-point star, puffy in the middle and needle-thin at the tips. */
export function starGeometry() {
  const g = new THREE.SphereGeometry(1, 128, 64).rotateX(Math.PI / 2);
  const p = g.attributes.position, e = 0.56;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const flat = (Math.abs(x) ** e + Math.abs(y) ** e) ** (1 / e);
    const r = 1 / Math.hypot(flat, z / 0.26);
    p.setXYZ(i, x * r, y * r, z * r);
  }
  g.computeVertexNormals();
  return g;
}

export const starMaterial = (shared: Shared) => material(shared, /* glsl */ `
void main(){
  vec3 n = normalize(vN), v = eye(), r = spin(reflect(v, n), uTurn);
  float f = 1.0 - abs(dot(n, v));
  vec3 foil = holo(f * 0.95 + n.x * 0.28 - n.y * 0.22 + uTime * 0.03);
  vec3 c = foil * (0.30 + 0.85 * smoothstep(0.1, 0.95, f)) + studio(r) * mix(vec3(0.55), foil, 0.5);
  c += vec3(0.5, 0.5, 0.9) * pow(1.0 - f, 6.0) * 0.35;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`);

/** Orbit ring. uHead (0..1) is where the light comet sits on it; uDraw (0..1) is how much of the lap behind it exists yet. */
export const ringMaterial = (shared: Shared, uHead = { value: 0 }, gain = 1, uDraw = { value: 1 }) => material(shared, /* glsl */ `
uniform float uHead; uniform float uGain; uniform float uDraw;
void main(){
  if (fract(uHead - vUv.x) > uDraw) discard;
  vec3 n = normalize(vN), v = eye(), r = spin(reflect(v, n), uTurn);
  float f = 1.0 - abs(dot(n, v));
  float tail = pow(fract(vUv.x - uHead), 7.0) + pow(fract(uHead - vUv.x), 40.0);
  vec3 c = studio(r) * 0.7 + mix(vec3(0.16, 0.20, 0.95), vec3(0.45, 0.30, 1.0), 0.5 + 0.5 * sin(vUv.x * 12.566)) * (0.35 + f);
  c += vec3(0.80, 0.86, 1.25) * tail * 2.4;
  gl_FragColor = vec4(c * uGain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`, { uHead, uDraw, uGain: { value: gain } });

/**
 * Black-chrome cubes that reflect the studio, each other and the orbit ring.
 * Reflections are traced against the cubes as boxes, so the pile reads as one solid object.
 * uPower dims the studio, uDraw hides the undrawn ring, and uComet/uHot is the intro's flying light.
 */
export const cubeMaterial = (shared: Shared, uniforms: Record<string, THREE.IUniform>, count: number) => material(shared, /* glsl */ `
uniform mat4 uInv[${count}]; uniform mat4 uRingInv; uniform float uRingR; uniform float uHead;
uniform float uDraw; uniform float uPower; uniform float uHot; uniform vec3 uComet;
float ringGlow(vec3 o, vec3 d, float far){
  vec3 a = (uRingInv * vec4(o, 1.0)).xyz, b = (uRingInv * vec4(d, 0.0)).xyz;
  float t = -a.z / b.z;
  if (t < 0.0 || t > far) return 0.0;
  vec2 h = a.xy + b.xy * t;
  float e = abs(length(h) - uRingR), back = fract(uHead - atan(h.y, h.x) / 6.28318);
  return ((1.0 - smoothstep(0.03, 0.10, e)) + 0.20 * exp(-e * 5.0)) * step(back, uDraw) * (1.0 + uHot * 3.0 * exp(-back * 9.0));
}
vec3 comet(vec3 o, vec3 d){
  vec3 l = uComet - o; float far = length(l), k = max(0.0, dot(d, l / far));
  return vec3(0.85, 0.88, 1.35) * uHot * (pow(k, 260.0) * 9.0 + pow(k, 14.0) * 0.30) / (0.6 + far * far * 0.16);
}
vec3 look(vec3 o, vec3 d){ return studio(spin(d, uTurn)) * uPower + comet(o, d); }
void main(){
  vec3 n = normalize(vN), v = eye(), r = reflect(v, n);
  float fres = 0.42 + 0.58 * pow(1.0 - max(0.0, -dot(n, v)), 3.0);
  float best = 1e5; vec3 hitN = vec3(0.0);
  for (int i = 0; i < ${count}; i++){
    vec3 o = (uInv[i] * vec4(vP, 1.0)).xyz, d = (uInv[i] * vec4(r, 0.0)).xyz;
    vec3 m = 1.0 / d, k = abs(m) * 0.5, t1 = -m * o - k, t2 = -m * o + k;
    float tN = max(max(t1.x, t1.y), t1.z), tF = min(min(t2.x, t2.y), t2.z);
    if (tN < tF && tN > 0.02 && tN < best){
      best = tN;
      vec3 q = o + d * tN;
      vec3 ln = -sign(d) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz);
      ln = normalize(ln + pow(abs(q) * 2.0, vec3(14.0)) * sign(q) + q * 0.24);
      hitN = normalize(ln * mat3(uInv[i]));
    }
  }
  vec3 c;
  if (best < 1e4) {
    vec3 p = vP + r * best, r2 = reflect(r, hitN);
    c = look(p, r2) * (0.40 + 0.5 * pow(1.0 - abs(dot(r, hitN)), 3.0));
    c += vec3(0.30, 0.36, 1.2) * ringGlow(p, r2, 1e4) * 0.4;
  } else c = look(vP, r);
  c += vec3(0.42, 0.46, 1.5) * ringGlow(vP, r, best) * 0.9;
  gl_FragColor = vec4(c * fres * vec3(0.96, 0.97, 1.04), 1.0);
}`, uniforms, '0.24');
