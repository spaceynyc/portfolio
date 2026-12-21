import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { STUDIO, reducedMotion, svgRelief } from './chrome';
import { cubeMaterial, ringMaterial, starGeometry, starMaterial } from './sculpture';

// position, rotation, size. One main cube with smaller ones around it: none touch, and all share roughly one tilt.
const CUBES: Array<[THREE.Vector3Tuple, THREE.Vector3Tuple, number]> = [
  [[0.20, 0.62, 0.20], [0.50, 0.62, 0.16], 1.86],
  [[-1.92, -0.06, 0.10], [0.44, 0.40, 0.26], 1.12],
  [[2.10, -0.58, 0.25], [0.52, 0.86, 0.06], 1.22],
  [[0.42, -1.56, 0.50], [0.58, 0.50, 0.22], 0.92],
  [[-1.62, 1.52, -0.90], [0.42, 0.74, 0.10], 0.74],
  [[2.62, 1.55, -1.00], [0.56, 0.46, 0.24], 0.80],
];
const RING = 3.5, FOV = 30, CAM = 10.5, TITLE_Z = 1.1;
const ease = (t: number) => 1 - (1 - t) ** 4;

export function mountHero(section: HTMLElement, host: HTMLElement, slot: HTMLElement, anchor: HTMLElement) {
  const reduced = reducedMotion();
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.setClearColor(0x050607);
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.z = CAM;
  const shared = { uTurn: { value: 0 }, uTime: { value: 0 } };
  const uHead = { value: 0 };

  // Smoky studio air and far stars, drawn as one full-screen triangle.
  const uCentre = { value: new THREE.Vector2(0.65, 0.6) }, uAspect = { value: 1 };
  const air = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { ...shared, uCentre, uAspect },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform vec2 uCentre; uniform float uAspect, uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ return noise(p)*0.55 + noise(p*2.1+7.0)*0.28 + noise(p*4.3+3.0)*0.17; }
      void main(){
        vec2 p = (vUv - uCentre) * vec2(uAspect, 1.0);
        float t = uTime * 0.03;
        float smoke = fbm(p * 2.0 + vec2(t, -t) + fbm(p * 1.5 - t) * 1.6);
        float beams = pow(noise(normalize(p + 1e-4) * 2.6 + t * 2.0), 2.0);
        float fall = exp(-dot(p, p) * 2.6);
        vec3 c = vec3(0.0015, 0.0018, 0.0024);
        c += vec3(0.42, 0.42, 0.56) * fall * smoothstep(0.32, 0.9, smoke) * (0.10 + beams) * 0.34;
        c += vec3(0.16, 0.10, 0.55) * exp(-dot(p + vec2(0.15, 0.25), p + vec2(0.15, 0.25)) * 3.2) * 0.07;
        vec2 g = vUv * vec2(uAspect, 1.0) * 26.0, id = floor(g);
        float h = hash(id);
        vec2 o = fract(g) - 0.5 - (vec2(hash(id + 3.0), hash(id + 9.0)) - 0.5) * 0.8;
        float tw = 0.55 + 0.45 * sin(uTime * (0.4 + h) + h * 40.0);
        c += vec3(0.75, 0.78, 1.0) * step(0.86, h) * (1.0 - smoothstep(0.0, 0.035 + 0.03 * h, length(o))) * tw * 0.8;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  air.frustumCulled = false; air.renderOrder = -1;
  scene.add(air);

  // Sculpture
  const rig = new THREE.Group(); scene.add(rig);
  const inv = CUBES.map(() => new THREE.Matrix4()), ringInv = new THREE.Matrix4();
  const cubes = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 6, 0.115),
    cubeMaterial(shared, { uInv: { value: inv }, uRingInv: { value: ringInv }, uRingR: { value: RING }, uHead }, CUBES.length), CUBES.length);
  cubes.frustumCulled = false;
  rig.add(cubes);

  const orbit = new THREE.Group(); rig.add(orbit);
  const ringMat = ringMaterial(shared, uHead);
  ringMat.transparent = true; // draws after the lettering so it can pass in front of it
  const ring = new THREE.Mesh(new THREE.TorusGeometry(RING, 0.026, 12, 360), ringMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(RING + 0.085, 0.009, 8, 360), ringMat);
  ring.renderOrder = ring2.renderOrder = 2;
  orbit.add(ring, ring2);

  const starGeo = starGeometry(), starMat = starMaterial(shared);
  starMat.transparent = true;
  const stars = [[0, 0.62], [0.46, 0.44], [0.71, 0.2]].map(([phase, size]) => {
    const m = new THREE.Mesh(starGeo, starMat);
    m.renderOrder = 3; m.userData = { phase, size };
    scene.add(m);
    return m;
  });

  // Lettering: the original traced artwork, inflated into chrome.
  const svg = slot.querySelector('svg')!;
  const pad = 24, texW = innerWidth < 700 ? 1400 : 2200;
  const rel = svgRelief(svg, texW, pad);
  const tex = new THREE.DataTexture(rel.data, rel.w, rel.h, THREE.RGBAFormat, THREE.FloatType);
  tex.internalFormat = 'RGBA16F'; tex.flipY = true; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const uReveal = { value: 0 };
  const title = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, uniforms: { ...shared, uTex: { value: tex }, uReveal },
    vertexShader: 'varying vec2 vUv, vAt; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vAt = gl_Position.xy / gl_Position.w; }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv, vAt; uniform sampler2D uTex; uniform float uTurn, uReveal;
      ${STUDIO}
      void main(){
        vec4 rel = texture2D(uTex, vUv);
        if (rel.a < 0.02) discard;
        vec3 c = chromeType(rel, vAt, uTurn) * 0.92;
        float sweep = uReveal * 1.5 - vUv.x;
        c += vec3(1.6, 1.7, 2.4) * exp(-pow((sweep - 0.12) * 9.0, 2.0));
        gl_FragColor = vec4(c, rel.a * smoothstep(0.0, 0.18, sweep));
      }`,
  }));
  title.renderOrder = 1;
  scene.add(title);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.20, 0.62, 1.35);
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());

  const home = new THREE.Vector3(); let scale = 1;
  const layout = () => {
    const box = host.getBoundingClientRect(), w = box.width, h = box.height;
    renderer.setPixelRatio(Math.min(devicePixelRatio, w < 700 ? 2 : 1.5));
    renderer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
    camera.aspect = uAspect.value = w / h; camera.updateProjectionMatrix();
    const world = (z: number) => (2 * (CAM - z) * Math.tan((FOV * Math.PI) / 360)) / h; // world units per css px
    const place = (el: HTMLElement, z: number, out: THREE.Vector3) => {
      const r = el.getBoundingClientRect(), k = world(z);
      out.set((r.left + r.width / 2 - box.left - w / 2) * k, -(r.top + r.height / 2 - box.top - h / 2) * k, z);
      return r;
    };
    const s = place(slot, TITLE_Z, title.position), k = world(TITLE_Z), grow = texW / (texW - pad * 2);
    title.scale.set(s.width * k * grow, s.width * k * grow * (rel.h / rel.w), 1);
    const a = place(anchor, 0, home);
    scale = (Math.min(a.width / 1.25, a.height) * world(0)) / 4.7;
    uCentre.value.set((a.left + a.width / 2 - box.left) / w, 1 - (a.top + a.height / 2 - box.top) / h);
  };

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  let t = 0, last = 0, frame = 0, visible = true;

  const draw = () => {
    const intro = reduced ? 1 : ease(Math.min(1, t / 2.2));
    const scroll = reduced ? 0 : THREE.MathUtils.clamp(-section.getBoundingClientRect().top / section.offsetHeight, 0, 1);
    shared.uTime.value = t;
    shared.uTurn.value = pointer.sx * 0.55 + scroll * 1.6 + Math.sin(t * 0.22) * 0.16 + (1 - intro) * 1.8;
    uReveal.value = reduced ? 1.2 : THREE.MathUtils.clamp((t - 0.35) / 1.5, 0, 1.2);

    rig.position.copy(home); rig.position.y += scroll * 0.9;
    rig.scale.setScalar(scale);
    rig.rotation.set(pointer.sy * 0.10 + 0.04, pointer.sx * 0.16 + scroll * 0.5 + Math.sin(t * 0.17) * 0.10, 0);
    orbit.rotation.set(-1.22 + Math.sin(t * 0.3) * 0.02, 0.30, 0.08);
    const spread = 1 + (1 - intro) * 1.6 + scroll * 0.75;
    CUBES.forEach(([pos, rot, size], i) => {
      const w = i * 1.7, wild = (1 - intro) * 1.4 + scroll * 0.7;
      p.set(pos[0] * spread, pos[1] * spread + Math.sin(t * 0.6 + w) * 0.035, pos[2] * spread);
      e.set(rot[0] + wild * Math.sin(w + 1), rot[1] + wild * Math.cos(w), rot[2] + Math.sin(t * 0.35 + w) * 0.02);
      cubes.setMatrixAt(i, m.compose(p, q.setFromEuler(e), sc.setScalar(size * (0.2 + 0.8 * intro))));
    });
    cubes.instanceMatrix.needsUpdate = true;
    rig.updateMatrixWorld(true);
    CUBES.forEach((_, i) => { cubes.getMatrixAt(i, m); inv[i].multiplyMatrices(cubes.matrixWorld, m).invert(); });
    ringInv.copy(orbit.matrixWorld).invert();

    const lap = 0.03 + t * 0.022;
    uHead.value = lap % 1;
    stars.forEach((s) => {
      const a = (lap + s.userData.phase) * Math.PI * 2;
      s.position.set(Math.cos(a) * RING, Math.sin(a) * RING, 0).applyMatrix4(orbit.matrixWorld);
      s.rotation.set(-pointer.sy * 0.3, pointer.sx * 0.5 + Math.sin(t * 0.7 + a) * 0.35, Math.sin(t * 0.4 + s.userData.phase * 9) * 0.14);
      s.scale.setScalar(s.userData.size * scale * intro * (1 + Math.sin(t * 1.3 + s.userData.phase * 20) * 0.05));
    });
    composer.render();
  };

  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; t += dt;
    const k = 1 - Math.exp(-dt * 4);
    pointer.sx += (pointer.x - pointer.sx) * k; pointer.sy += (pointer.y - pointer.sy) * k;
    draw();
    frame = visible ? requestAnimationFrame(loop) : 0;
  };

  layout();
  if (reduced) { t = 9; draw(); }
  else frame = requestAnimationFrame(loop);
  const relayout = () => { layout(); draw(); };
  new ResizeObserver(relayout).observe(host);
  document.fonts.ready.then(relayout); // a late font can move the title's slot
  if (!reduced) {
    addEventListener('pointermove', (ev) => {
      if (ev.pointerType === 'touch') return;
      pointer.x = (ev.clientX / innerWidth) * 2 - 1; pointer.y = (ev.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
    new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible && !frame) { last = performance.now(); frame = requestAnimationFrame(loop); }
    }).observe(host);
  }
}
