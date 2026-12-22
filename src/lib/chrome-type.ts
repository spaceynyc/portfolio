// Paints every [data-chrome] word or lettering as live liquid chrome.
// One hidden WebGL canvas does the work and hands the result to a small 2D canvas over each word.
import { STUDIO, paint, reducedMotion, svgRelief } from './chrome';

const MAX_W = 2048, MAX_H = 768, PAD = 6;
type Item = { el: HTMLElement; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex?: WebGLTexture; w: number; h: number; dpr: number; near: boolean; order: number; lit?: number };

export function mountChromeType(els: HTMLElement[]) {
  const glc = Object.assign(document.createElement('canvas'), { width: MAX_W, height: MAX_H });
  const gl = glc.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
  if (!gl) return; // the CSS gradient stays
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }'));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `precision highp float; varying vec2 uv; uniform sampler2D tex; uniform vec4 box; uniform float turn, k;
    ${STUDIO}
    void main(){
      vec4 rel = texture2D(tex, vec2(uv.x, 1.0 - uv.y));
      vec4 o = ignite(rel, chromeType(rel, box.xy + (uv - 0.5) * box.zw, turn), k - uv.x * 0.35);
      vec3 c = pow(1.0 - exp(-o.rgb * 1.35), vec3(0.62));
      gl_FragColor = vec4(c * o.a, o.a);
    }`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uBox = gl.getUniformLocation(prog, 'box'), uTurn = gl.getUniformLocation(prog, 'turn'), uK = gl.getUniformLocation(prog, 'k');
  const still = reducedMotion(), DONE = 1.8; // seconds until the last letter of a word has settled

  const build = (it: Item) => {
    const { el } = it, svg = el.querySelector('svg'), w = el.offsetWidth, h = el.offsetHeight;
    if (!w || !h) return;
    it.dpr = Math.min(devicePixelRatio || 1, 2, (MAX_W - 2) / (w + PAD * 2), (MAX_H - 2) / (h + PAD * 2));
    const d = it.dpr, cw = Math.round((w + PAD * 2) * d), ch = Math.round((h + PAD * 2) * d);
    const rel = svg ? svgRelief(svg, cw, PAD * d) : paint(cw, ch, (ctx) => {
      const cs = getComputedStyle(el);
      ctx.scale(d, d);
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
      const text = cs.textTransform === 'uppercase' ? el.textContent!.toUpperCase() : el.textContent!;
      const m = ctx.measureText(text), lh = parseFloat(cs.lineHeight) || h;
      ctx.fillText(text, PAD, PAD + (lh - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent);
    });
    it.w = it.canvas.width = rel.w; it.h = it.canvas.height = rel.h;
    it.canvas.style.cssText = `width:${rel.w / d}px;height:${rel.h / d}px;left:${-PAD}px;top:${-PAD}px`;
    it.tex ??= gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, it.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, rel.w, rel.h, 0, gl.RGBA, gl.FLOAT, rel.data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (!it.canvas.isConnected) el.append(it.canvas);
    el.dataset.on = '';
  };

  let mx = 0, my = 0, sx = 0, sy = 0, frame = 0;
  const draw = (now: number) => {
    frame = 0;
    let lighting = false;
    sx += (mx - sx) * 0.12; sy += (my - sy) * 0.12;
    for (const it of items) {
      if (!it.near || !it.tex) continue;
      const r = it.canvas.getBoundingClientRect();
      if (r.bottom < -40 || r.top > innerHeight + 40) continue;
      // The first time a word is properly on screen it is switched on, in reading order. See ignite() in chrome.ts.
      if (it.lit === undefined && (still || r.top + r.height / 2 < innerHeight * 0.88)) it.lit = now + it.order * 110;
      const k = still ? 9 : it.lit === undefined ? -1 : (now - it.lit) / 1000, busy = k < DONE;
      if (it.lit !== undefined) { lighting ||= busy; it.el.toggleAttribute('data-lit', busy); }
      gl.viewport(0, 0, it.w, it.h);
      gl.bindTexture(gl.TEXTURE_2D, it.tex);
      gl.uniform4f(uBox, ((r.left + r.width / 2) / innerWidth) * 2 - 1, 1 - ((r.top + r.height / 2) / innerHeight) * 2 + sy * 0.35, (r.width / innerWidth) * 2, (r.height / innerHeight) * 2);
      gl.uniform1f(uTurn, sx * 0.7 + (r.top / innerHeight) * 0.9);
      gl.uniform1f(uK, k);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      it.ctx.clearRect(0, 0, it.w, it.h);
      it.ctx.drawImage(glc, 0, MAX_H - it.h, it.w, it.h, 0, 0, it.w, it.h);
    }
    if (lighting || Math.abs(mx - sx) + Math.abs(my - sy) > 0.004) kick();
  };
  const kick = () => { frame ||= requestAnimationFrame(draw); };

  const items: Item[] = els.map((el) => {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    return { el, canvas, ctx: canvas.getContext('2d')!, w: 0, h: 0, dpr: 1, near: false, order: [...el.parentElement!.children].filter((c) => 'chrome' in (c as HTMLElement).dataset).indexOf(el) };
  });
  const of = new Map(items.map((i) => [i.el as Element, i]));
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => { const it = of.get(e.target)!; it.near = e.isIntersecting; if (it.near && !it.tex) build(it); });
    kick();
  }, { rootMargin: '300px' });
  const sizes = new Map<Element, number>();
  const ro = new ResizeObserver((es) => {
    es.forEach((e) => {
      const it = of.get(e.target)!, was = sizes.get(e.target), now = it.el.offsetWidth;
      sizes.set(e.target, now);
      if (was !== undefined && was !== now && it.tex) build(it);
    });
    kick();
  });
  items.forEach((i) => { io.observe(i.el); ro.observe(i.el); });
  addEventListener('scroll', kick, { passive: true });
  if (!still) addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1; kick();
  }, { passive: true });
}
