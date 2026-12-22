import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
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
const { clamp, lerp, smootherstep } = THREE.MathUtils;
const ease = (t: number) => 1 - (1 - t) ** 4;
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);

/**
 * The intro is one shot on the scene's own clock (seconds). In the dark, a comet draws the orbit around a single cube;
 * when the ring closes the lights slam on, the other cubes burst out, the camera is thrown back and the title ignites.
 * After END every intro term is zero. A return visit in the same session starts just before BURST.
 */
const DRAW = 0.55, BURST = 3.1, TITLE = 3.65, UI = 4.7, END = 6.2;
// Camera stops for the dark half, measured from the sculpture's centre in sculpture units: [position, looking at].
const MACRO = [new THREE.Vector3(-1.5, 1.5, 2.3), new THREE.Vector3(0.45, 0.72, 0.2)];
const CHASE = [new THREE.Vector3(0.9, 0.55, 6.9), new THREE.Vector3(0.05, 0.42, 0)];

export function mountHero(section: HTMLElement, host: HTMLElement, slot: HTMLElement, anchor: HTMLElement) {
  const reduced = reducedMotion(), root = document.documentElement;
  const full = !reduced && root.dataset.intro === 'on' && scrollY < innerHeight / 2;
  if (full) root.dataset.intro = 'play';
  const release = () => { if (root.dataset.intro === 'play') root.dataset.intro = 'out'; }; // the page itself may come in now
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.setClearColor(0x050607);
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.z = CAM;
  const shared = { uTurn: { value: 0 }, uTime: { value: 0 } };
  const uHead = { value: 0 }, uDraw = { value: 1 }, uPower = { value: 1 }, uHot = { value: 0 }, uComet = { value: new THREE.Vector3() };

  // Smoky studio air and far stars, drawn as one full-screen triangle.
  const uCentre = { value: new THREE.Vector2(0.65, 0.6) }, uAspect = { value: 1 };
  const air = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { ...shared, uCentre, uAspect, uPower },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform vec2 uCentre; uniform float uAspect, uTime, uPower;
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
        c += vec3(0.42, 0.42, 0.56) * fall * smoothstep(0.32, 0.9, smoke) * (0.10 + beams) * 0.34 * uPower;
        c += vec3(0.16, 0.10, 0.55) * exp(-dot(p + vec2(0.15, 0.25), p + vec2(0.15, 0.25)) * 3.2) * 0.07 * uPower;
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

  // Near dust with real depth, so a camera move is felt.
  const dust = new THREE.BufferGeometry(), N = 900, at = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) at.set([(Math.random() - 0.5) * 26, (Math.random() - 0.5) * 15, Math.random() * 20 - 12], i * 3);
  dust.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const uPx = { value: 1 };
  const motes = new THREE.Points(dust, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uPx },
    vertexShader: /* glsl */ `
      uniform float uTime, uPx; varying float vA;
      void main(){
        vec4 v = modelViewMatrix * vec4(position + vec3(0.0, sin(uTime * 0.2 + position.x * 3.0) * 0.08, 0.0), 1.0);
        gl_Position = projectionMatrix * v;
        float s = 0.018 * uPx / max(0.2, -v.z);
        gl_PointSize = clamp(s, 1.0, 9.0 * uPx / 900.0);
        vA = min(1.0, s) * smoothstep(0.3, 1.4, -v.z) * (0.45 + 0.35 * sin(uTime * 0.9 + position.y * 9.0));
      }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.72, 0.76, 1.0) * smoothstep(0.5, 0.05, d) * vA, 1.0); }',
  }));
  motes.frustumCulled = false;
  scene.add(motes);

  // Sculpture
  const rig = new THREE.Group(); scene.add(rig);
  const inv = CUBES.map(() => new THREE.Matrix4()), ringInv = new THREE.Matrix4();
  const cubes = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 6, 0.115),
    cubeMaterial(shared, { uInv: { value: inv }, uRingInv: { value: ringInv }, uRingR: { value: RING }, uHead, uDraw, uPower, uHot, uComet }, CUBES.length), CUBES.length);
  cubes.frustumCulled = false;
  rig.add(cubes);

  const orbit = new THREE.Group(); rig.add(orbit);
  const ringMat = ringMaterial(shared, uHead, 1, uDraw);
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

  // The comet's lens flare: a hot core with one long anamorphic streak. Only drawn during the intro.
  const uFlare = { value: 0 };
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uFlare },
    vertexShader: 'varying vec2 q; void main(){ q = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 q; uniform float uFlare;
      void main(){
        float edge = (1.0 - smoothstep(0.55, 1.0, abs(q.x))) * (1.0 - smoothstep(0.55, 1.0, abs(q.y)));
        float core = exp(-dot(q, q) * 130.0) * 2.2 + exp(-length(q) * 9.0) * 0.30;
        float streak = exp(-abs(q.y) * 150.0) * exp(-abs(q.x) * 3.4) * 1.3 + exp(-abs(q.x) * 190.0) * exp(-abs(q.y) * 11.0) * 0.6;
        gl_FragColor = vec4((vec3(0.92, 0.94, 1.2) * core + vec3(0.42, 0.45, 1.5) * streak) * edge * uFlare, 1.0);
      }`,
  }));
  flare.renderOrder = 4; flare.frustumCulled = false;
  scene.add(flare);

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
        gl_FragColor = ignite(rel, chromeType(rel, vAt, uTurn) * 0.92, uReveal - vUv.x * 0.6);
      }`,
  }));
  title.renderOrder = 1;
  scene.add(title);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.20, 0.62, 1.35);
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom);
  // Shockwave: bends the finished picture outward along a growing ring and splits its colours.
  const wave = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uR: { value: 0 }, uA: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 uC; uniform float uR, uA, uAspect;
      void main(){
        vec2 d = (vUv - uC) * vec2(uAspect, 1.0); float l = length(d), w = exp(-pow((l - uR) * 7.0, 2.0)) * uA;
        vec2 o = d / max(l, 1e-3) / vec2(uAspect, 1.0) * w;
        vec3 c = vec3(texture2D(tDiffuse, vUv - o).r, texture2D(tDiffuse, vUv - o * 1.25).g, texture2D(tDiffuse, vUv - o * 1.5).b);
        gl_FragColor = vec4(c + vec3(0.30, 0.32, 0.75) * w * 1.6, 1.0);
      }`,
  });
  composer.addPass(wave); composer.addPass(new OutputPass());

  const home = new THREE.Vector3(); let scale = 1;
  const layout = () => {
    const box = host.getBoundingClientRect(), w = box.width, h = box.height;
    renderer.setPixelRatio(Math.min(devicePixelRatio, w < 700 ? 2 : 1.5));
    renderer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
    uPx.value = h * renderer.getPixelRatio(); wave.uniforms.uAspect.value = w / h;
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
  // One pulse at a time: the burst, then a small one wherever the visitor clicks. No centre means the sculpture itself.
  let pulse: { t: number; amp: number; at?: THREE.Vector2 } = { t: BURST, amp: 1 };
  let t = full ? 0 : BURST - 0.12, last = 0, frame = 0, rate = 1, visible = true, held = false;
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), v = new THREE.Vector3(), core = new THREE.Vector3(...CUBES[0][0]);

  const shoot = (scroll: number) => {
    // Rest: straight on, leaning a little with the pointer, sinking into the cubes as the page scrolls away.
    eye.set(pointer.sx * 0.16, -pointer.sy * 0.10, CAM - scroll * 1.5); look.set(0, 0, TITLE_Z);
    const back = ease(span(t, BURST - 0.05, 4.7));
    if (back < 1) {
      const chase = smootherstep(t, 0, BURST), stop = (k: 0 | 1, out: THREE.Vector3) => out.lerpVectors(MACRO[k], CHASE[k], chase).multiplyScalar(scale).add(home);
      eye.lerpVectors(stop(0, v), eye, back);
      look.lerpVectors(stop(1, v).lerp(uComet.value, 0.42 * smootherstep(t, DRAW, DRAW + 1.2)), look, back); // the head turns to follow the comet
      const shake = Math.max(0, t - BURST) * Math.exp(-(t - BURST) * 5) * 0.32;
      eye.x += Math.sin(t * 61) * shake; eye.y += Math.sin(t * 47 + 1) * shake;
    }
    camera.position.copy(eye); camera.lookAt(look);
    camera.rotateZ((1 - back) * lerp(-0.34, 0.12, smootherstep(t, 0, BURST)));
    camera.updateMatrixWorld();
  };

  const draw = () => {
    const boom = t - BURST;
    const out = span(t, BURST, BURST + 2.4), intro = ease(out), over = Math.sin(Math.PI * out) * (1 - out) * 1.1;
    const scroll = reduced ? 0 : clamp(-section.getBoundingClientRect().top / section.offsetHeight, 0, 1);
    const flash = boom < 0 ? 0 : Math.exp(-boom * 3.4) * (1 - span(t, END - 1, END)) * (0.45 + 0.55 * Math.min(1, camera.aspect)); // gentler on a phone, where the cube fills the screen
    const dark = boom < 0 ? 1 : 0;
    renderer.toneMappingExposure = 0.92 * (full ? smootherstep(t, 0, 0.6) : 1) * (1 + flash * 0.5);
    bloom.strength = 0.20 + flash * 0.75 + dark * 0.30;
    uPower.value = dark ? 0.06 + 0.62 * Math.sin(Math.PI * span(t, 0, 2.6)) : 1 + flash * 1.2;
    uHot.value = dark ? smootherstep(t, DRAW, DRAW + 0.5) : flash;
    shared.uTime.value = t;
    shared.uTurn.value = pointer.sx * 0.55 + scroll * 1.6 + Math.sin(t * 0.22) * 0.16 + (1 - intro) * 1.8 + Math.max(0, -boom) * 0.62;
    // Leaving the hero lets the letters cool back down to a filament.
    uReveal.value = reduced ? 9 : Math.min(t - TITLE, 2.1) - 1.75 * smootherstep(scroll, 0.42, 1);

    rig.position.copy(home); rig.position.y += scroll * 0.9;
    rig.scale.setScalar(scale);
    rig.rotation.set(pointer.sy * 0.10 + 0.04, pointer.sx * 0.16 + scroll * 0.5 + Math.sin(t * 0.17) * 0.10, 0);
    orbit.rotation.set(-1.22 + Math.sin(t * 0.3) * 0.02, 0.30, 0.08);
    const since = Math.max(0, t - pulse.t), kick = pulse.amp < 1 ? since * Math.exp(-since * 3) * 1.5 : 0;
    const spread = 1 + over + scroll * 0.75 + kick * 0.5;
    CUBES.forEach(([pos, rot, size], i) => {
      const w = i * 1.7, wild = (1 - intro) * 1.9 + scroll * 0.7 + kick - Math.min(0, boom) * 0.12;
      p.set(pos[0] * spread, pos[1] * spread + Math.sin(t * 0.6 + w) * 0.035, pos[2] * spread).lerp(core, 1 - intro); // all born inside the first
      e.set(rot[0] + wild * Math.sin(w + 1), rot[1] + wild * Math.cos(w), rot[2] + Math.sin(t * 0.35 + w) * 0.02);
      cubes.setMatrixAt(i, m.compose(p, q.setFromEuler(e), sc.setScalar(size * (i ? 0.2 + 0.8 * intro : 1))));
    });
    cubes.instanceMatrix.needsUpdate = true;
    rig.updateMatrixWorld(true);
    CUBES.forEach((_, i) => { cubes.getMatrixAt(i, m); inv[i].multiplyMatrices(cubes.matrixWorld, m).invert(); });
    ringInv.copy(orbit.matrixWorld).invert();

    // The comet runs one extra lap, faster and faster, and lands on its resting pace as the ring closes.
    uDraw.value = full ? span(t, DRAW, BURST) ** 1.7 : 1;
    ringMat.uniforms.uGain.value = 1 + uHot.value * 1.2;
    const lap = 0.03 + t * 0.022 - (1 - uDraw.value);
    uHead.value = ((lap % 1) + 1) % 1;
    stars.forEach((s, i) => {
      const a = (lap + s.userData.phase) * Math.PI * 2, born = i ? intro : full ? smootherstep(t, DRAW - 0.2, DRAW + 0.5) : intro;
      s.position.set(Math.cos(a) * RING, Math.sin(a) * RING, 0).applyMatrix4(orbit.matrixWorld);
      s.rotation.set(-pointer.sy * 0.3, pointer.sx * 0.5 + Math.sin(t * 0.7 + a) * 0.35, Math.sin(t * 0.4 + s.userData.phase * 9) * 0.14);
      s.scale.setScalar(s.userData.size * scale * born * (i || !dark ? 1 : 0.45) * (1 + Math.sin(t * 1.3 + s.userData.phase * 20) * 0.05));
    });
    uComet.value.copy(stars[0].position);
    shoot(scroll);
    uFlare.value = uHot.value * (full || !dark ? 1 : 0);
    flare.visible = !frame || uFlare.value > 0.002; // !frame: the very first draw warms up every shader
    flare.position.copy(stars[0].position); flare.quaternion.copy(camera.quaternion); flare.scale.setScalar(scale * (3.2 + flash * 5));

    const u = wave.uniforms;
    u.uA.value = t < pulse.t ? 0 : pulse.amp * 0.12 * Math.exp(-since * 2.3); u.uR.value = since * 1.25;
    wave.enabled = !frame || u.uA.value > 0.0008;
    if (pulse.at) u.uC.value.copy(pulse.at);
    else { v.copy(core).applyMatrix4(rig.matrixWorld).project(camera); u.uC.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5); }
    composer.render();
  };

  const loop = (now: number) => {
    const dt = Math.min(t < END ? 0.2 : 0.05, (now - last) / 1000 || 0); last = now; // a slow device drops frames, it does not wait longer
    if (!held) t += dt * rate;
    if (t >= UI) release();
    if (t >= END) rate = 1;
    const k = 1 - Math.exp(-dt * 4);
    pointer.sx += (pointer.x - pointer.sx) * k; pointer.sy += (pointer.y - pointer.sy) * k;
    draw();
    frame = visible ? requestAnimationFrame(loop) : 0;
  };

  layout();
  if (reduced) t = 12;
  draw(); // the first frame compiles every shader, while the screen is still black
  const relayout = () => { layout(); draw(); };
  new ResizeObserver(relayout).observe(host);
  document.fonts.ready.then(relayout); // a late font can move the title's slot
  if (reduced) return;
  frame = requestAnimationFrame(loop);

  // Any sign of impatience runs the rest of the shot at speed, instead of locking the page.
  const skip = (ev: Event) => {
    if (ev instanceof KeyboardEvent && ['Meta', 'Control', 'Alt', 'Shift'].includes(ev.key)) return;
    if (t < END) rate = 7;
  };
  for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(type, skip, { passive: true });
  addEventListener('pointermove', (ev) => {
    if (ev.pointerType === 'touch') return;
    pointer.x = (ev.clientX / innerWidth) * 2 - 1; pointer.y = (ev.clientY / innerHeight) * 2 - 1;
  }, { passive: true });
  section.addEventListener('click', (ev) => {
    if (t < END || (ev.target as HTMLElement).closest('a, button')) return;
    const r = host.getBoundingClientRect();
    pulse = { t, amp: 0.45, at: new THREE.Vector2((ev.clientX - r.left) / r.width, 1 - (ev.clientY - r.top) / r.height) };
  });
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (!visible) { t = Math.max(t, END); release(); } // scrolled past: never leave the page waiting
    else if (!frame) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }).observe(host);
  // Dev only: __hero(2.4) freezes the shot at 2.4 s, __hero() lets it run on.
  if (import.meta.env.DEV) Object.assign(window, { __hero: (s?: number) => { held = s !== undefined; if (s !== undefined) { t = s; draw(); } } });
}
