// Four sculptures in a row. An orthographic camera in CSS pixels keeps each one over its own slot.
import * as THREE from 'three';
import { ringMaterial, starGeometry, starMaterial } from './sculpture';
import { reducedMotion } from './chrome';
import { pace } from './motion';

export function mountServices(host: HTMLElement, slots: HTMLElement[]) {
  const reduced = reducedMotion();
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera();
  camera.position.z = 2000; camera.far = 4000;
  const shared = { uTurn: { value: 0 }, uTime: { value: 0 } }, uHead = { value: 0 };
  const starGeo = starGeometry(), foil = starMaterial(shared), blue = ringMaterial(shared, uHead, 1.25);
  const star = (s: number, x = 0, y = 0) => { const m = new THREE.Mesh(starGeo, foil); m.scale.setScalar(s); m.position.set(x, y, 0); return m; };
  const ring = (r: number, tube: number, mat: THREE.Material, rot: THREE.Vector3Tuple) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 20, 200), mat); m.rotation.set(...rot); return m; };
  // Experience: the gem is threaded on the hoop like a bead. It slides round, its weight tips the hoop, and it trails light.
  const HOOP = 0.80, uGem = { value: 0 }, hoop = new THREE.Group(), gem = star(0.38);
  hoop.add(ring(HOOP, 0.030, ringMaterial(shared, uGem, 1.35), [0, 0, 0]), ring(HOOP - 0.075, 0.012, foil, [0, 0, 0]));
  const ride = (clock: number, parentY: number) => {
    const lap = 0.55 + clock * 0.11, a = lap * Math.PI * 2;
    uGem.value = lap % 1;
    hoop.rotation.set(-1.02 + Math.sin(a) * 0.13, 0.38 + Math.cos(a) * 0.17, 0);
    gem.position.set(Math.cos(a) * HOOP, Math.sin(a) * HOOP, 0).applyEuler(hoop.rotation);
    gem.scale.setScalar(0.38 * (1 + gem.position.z * 0.28)); // nearer is bigger; this camera has no perspective of its own
    gem.rotation.set(0, Math.sin(a) * 0.45 - parentY, -Math.cos(a) * 0.22); // leans into the turn, always facing us
  };
  // Interfaces: three rings hinged inside each other like a gyroscope. They flip through one another in turn,
  // fold flat into a single disc for a beat, then open again.
  const pin = (x: number, y: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.15, 16), foil);
    m.position.set(x, y, 0); m.rotation.z = x ? Math.PI / 2 : 0;
    return m;
  };
  const outer = new THREE.Group(), middle = new THREE.Group(), inner = new THREE.Group();
  outer.add(ring(0.96, 0.032, blue, [0, 0, 0]), pin(0.88, 0), pin(-0.88, 0), middle);
  middle.add(ring(0.80, 0.032, foil, [0, 0, 0]), pin(0, 0.72), pin(0, -0.72), inner);
  inner.add(ring(0.64, 0.032, blue, [0, 0, 0]));
  const FLIP = 5.2, STAGGER = 0.75; // seconds per full round, and between one ring and the next
  const flip = (clock: number, n: number) => {
    const c = clock / FLIP, x = THREE.MathUtils.clamp((c % 1) * (FLIP / 2.9) - (n * STAGGER) / 2.9, 0, 1);
    return Math.PI * (Math.floor(c) + THREE.MathUtils.smootherstep(x, 0, 1));
  };
  const fold = (clock: number) => {
    outer.rotation.y = flip(clock, 0); middle.rotation.x = flip(clock, 1); inner.rotation.y = flip(clock, 2);
  };
  const make: Record<string, () => THREE.Object3D[]> = {
    brand: () => [star(1)],
    digital: () => [outer],
    content: () => [star(0.80, -0.22, -0.05), star(0.36, 0.62, 0.55), star(0.28, 0.58, -0.56)],
    experience: () => [hoop, gem],
  };
  const pieces = slots.map((slot) => {
    const g = new THREE.Group(); g.add(...make[slot.dataset.piece!]()); scene.add(g);
    const piece = { g, slot, size: 1, y: 0, hover: 0, on: 0, spin: 0, clock: 1.9 };
    const card = slot.parentElement!;
    card.addEventListener('pointerenter', () => { piece.on = 1; });
    card.addEventListener('pointerleave', () => { piece.on = 0; });
    return piece;
  });

  const layout = () => {
    const b = host.getBoundingClientRect(), w = b.width, h = b.height;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h);
    Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 }); camera.updateProjectionMatrix();
    pieces.forEach((p) => {
      const r = p.slot.getBoundingClientRect();
      p.size = r.height * 0.41; p.y = b.top + h / 2 - (r.top + r.height / 2);
      p.g.position.set(r.left + r.width / 2 - b.left - w / 2, p.y, 0);
    });
  };
  let t = 0, last = 0, frame = 0, seen = reduced ? -9 : Infinity; // seen: when the row first came properly into view
  const draw = () => {
    shared.uTime.value = t; uHead.value = (t * 0.05) % 1;
    const top = host.getBoundingClientRect().top / innerHeight;
    if (top < 0.72) seen = Math.min(seen, t);
    shared.uTurn.value = top * 1.1 + Math.sin(t * 0.3) * 0.2;
    pieces.forEach((p, i) => {
      // Each one spins up out of a point of light, one after the other.
      const born = 1 - (1 - THREE.MathUtils.clamp((t - seen - i * 0.16) / 1.5, 0, 1)) ** 4, whirl = (1 - born) * -5;
      p.g.visible = born > 0;
      p.g.scale.setScalar(p.size * born * (1 + p.hover * 0.10));
      p.g.position.y = p.y + Math.sin(t * 0.8 + i * 1.6) * 6;
      const id = p.slot.dataset.piece;
      if (id === 'experience') { p.g.rotation.y = Math.sin(t * 0.3) * 0.08 + whirl; ride(p.clock, p.g.rotation.y); }
      else if (id === 'digital') { p.g.rotation.set(-0.32, 0.30 + Math.sin(t * 0.35) * 0.12 + whirl, 0.20); fold(p.clock); }
      else p.g.rotation.set(Math.sin(t * 0.5 + i) * 0.12, Math.sin(t * 0.45 + i * 1.3) * 0.42 + p.spin + whirl, 0);
    });
    renderer.render(scene, camera);
  };
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    pieces.forEach((p) => { p.hover += (p.on - p.hover) * (1 - Math.exp(-dt * 6)); p.spin += p.hover * dt * 2.2; p.clock += dt * (1 + p.hover * 1.6 + pace.v * 4); p.spin += pace.v * dt * 5; });
    draw(); frame = requestAnimationFrame(loop);
  };
  layout(); draw();
  new ResizeObserver(() => { layout(); draw(); }).observe(host);
  if (reduced) return;
  new IntersectionObserver(([e]) => {
    cancelAnimationFrame(frame);
    if (e.isIntersecting) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }).observe(host);
}
